package com.margelo.nitro.joltmotion

import android.animation.ValueAnimator
import android.view.Choreographer
import android.view.MotionEvent
import android.view.VelocityTracker
import android.view.View
import com.margelo.nitro.core.Callback
import com.margelo.nitro.core.RuntimeResources
import com.margelo.nitro.core.callSync
import com.margelo.nitro.renderer.HybridViewSpec
import com.margelo.nitro.renderer.NativeView
import java.lang.ref.WeakReference
import org.json.JSONArray
import org.rafaelaugusto.jolt.InteractionCore
import org.rafaelaugusto.jolt.InteractionProgram

/**
 * Runs one compiled interaction on Choreographer frames with the same Java executor as the
 * NativeScript Android plugin. Touches, springs and view writes stay native; only declared
 * events call into JavaScript.
 */
class HybridJoltInteraction : HybridJoltInteractionSpec(), AutoCloseable {
  private class Binding(
    view: View,
    val property: String,
    val node: Int,
    val input: DoubleArray,
    val output: DoubleArray,
    val clamp: Boolean,
  ) {
    val view = WeakReference(view)
    val density = view.resources.displayMetrics.density

    fun sample(value: Double): Double {
      if (input.size < 2) return value
      val last = input.size - 1
      if (clamp && value <= input[0]) return output[0]
      if (clamp && value >= input[last]) return output[last]
      var k = 0
      while (k < last - 1 && value > input[k + 1]) k++
      return output[k] + (value - input[k]) * (output[k + 1] - output[k]) / (input[k + 1] - input[k])
    }

    fun write(raw: Double) {
      val target = view.get() ?: return
      val value = sample(raw).toFloat()
      when (property) {
        "x" -> target.translationX = value * density
        "y" -> target.translationY = value * density
        "scaleX" -> target.scaleX = value
        "scaleY" -> target.scaleY = value
        "rotate" -> target.rotation = value
        "rotateX" -> target.rotationX = value
        "rotateY" -> target.rotationY = value
        "opacity" -> target.alpha = value.coerceIn(0f, 1f)
      }
    }
  }

  /** The pan rules of GestureSession: 8 dp to activate along the axis, 12 dp across fails. */
  private inner class Pan(val input: Int, val view: View, val axis: Int) : View.OnTouchListener {
    private val density = view.resources.displayMetrics.density
    private var tracker: VelocityTracker? = null
    private var contact = false
    private var active = false
    private var rejected = false
    private var downX = 0.0
    private var downY = 0.0
    private var lastX = 0.0
    private var lastY = 0.0
    private var velocityX = 0.0
    private var velocityY = 0.0

    init { view.setOnTouchListener(this) }

    override fun onTouch(target: View, event: MotionEvent): Boolean {
      val action = event.actionMasked
      if (action == MotionEvent.ACTION_DOWN) {
        finish(true)
        if (!live) return false
        contact = true
        rejected = false
        velocityX = 0.0
        velocityY = 0.0
        tracker = VelocityTracker.obtain()
        rebase(event, -1)
        downX = lastX
        downY = lastY
        contact(input, true)
      }
      if (!contact) return false
      tracker?.let { tracker ->
        val raw = MotionEvent.obtain(event)
        raw.offsetLocation(event.rawX - event.x, event.rawY - event.y)
        tracker.addMovement(raw)
        raw.recycle()
        if (action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_MOVE) {
          tracker.computeCurrentVelocity(1000)
          val pointer = event.getPointerId(0)
          velocityX = if (axis and 1 != 0) tracker.getXVelocity(pointer) / density.toDouble() else 0.0
          velocityY = if (axis and 2 != 0) tracker.getYVelocity(pointer) / density.toDouble() else 0.0
        }
      }
      when (action) {
        MotionEvent.ACTION_POINTER_DOWN, MotionEvent.ACTION_POINTER_UP -> {
          rebase(event, if (action == MotionEvent.ACTION_POINTER_UP) event.actionIndex else -1)
          if (!active) {
            downX = lastX
            downY = lastY
          }
          tracker?.clear()
        }
        MotionEvent.ACTION_MOVE -> moved(event)
        MotionEvent.ACTION_UP -> finish(false)
        MotionEvent.ACTION_CANCEL -> finish(true)
      }
      return true
    }

    private fun moved(event: MotionEvent) {
      var cx = 0.0
      var cy = 0.0
      for (index in 0 until event.pointerCount) {
        cx += event.getX(index)
        cy += event.getY(index)
      }
      cx = cx / (event.pointerCount * density) + (event.rawX - event.x) / density
      cy = cy / (event.pointerCount * density) + (event.rawY - event.y) / density
      if (!active && !rejected) {
        val dx = Math.abs(cx - downX)
        val dy = Math.abs(cy - downY)
        if (axis == 1 && dy > 12 || axis == 2 && dx > 12) rejected = true
        else if ((if (axis == 1) dx else if (axis == 2) dy else Math.hypot(dx, dy)) >= 8) {
          if (live) {
            active = true
            view.parent?.requestDisallowInterceptTouchEvent(true)
            begin(input)
          }
        }
      }
      if (active)
        move(input, if (axis and 1 != 0) cx - lastX else 0.0, if (axis and 2 != 0) cy - lastY else 0.0, velocityX, velocityY)
      lastX = cx
      lastY = cy
    }

    private fun rebase(event: MotionEvent, excluding: Int) {
      var cx = 0.0
      var cy = 0.0
      var count = 0
      for (index in 0 until event.pointerCount) {
        if (index == excluding) continue
        cx += event.getX(index)
        cy += event.getY(index)
        count++
      }
      if (count > 0) {
        lastX = (cx / count + event.rawX - event.x) / density
        lastY = (cy / count + event.rawY - event.y) / density
      }
    }

    fun finish(cancelled: Boolean) {
      val had = contact
      contact = false
      tracker?.recycle()
      tracker = null
      if (!active) {
        if (had) contact(input, false, cancelled || rejected)
        return
      }
      active = false
      view.parent?.requestDisallowInterceptTouchEvent(false)
      end(input, velocityX, velocityY, cancelled)
    }

    fun dispose() {
      finish(true)
      view.setOnTouchListener(null)
    }
  }

  /** Observes contact without taking the view's own touch handling. */
  private inner class Press(val input: Int, val view: View) : View.OnTouchListener {
    private var down = false

    init { view.setOnTouchListener(this) }

    override fun onTouch(target: View, event: MotionEvent): Boolean {
      when (event.actionMasked) {
        MotionEvent.ACTION_DOWN -> if (live) {
          down = true
          press(input, true)
        }
        MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> release()
      }
      target.onTouchEvent(event)
      return true
    }

    fun release() {
      if (!down) return
      down = false
      press(input, false)
    }

    fun dispose() {
      release()
      view.setOnTouchListener(null)
    }
  }

  private var core: InteractionCore? = null
  private val bindings = ArrayList<Binding>()
  private val pans = ArrayList<Pan>()
  private val presses = ArrayList<Press>()
  private var onEvent: Callback<(Double, Double) -> Unit>? = null
  private var delivered = 0L
  private var enabled = true
  private var disposed = false
  private var scheduled = false
  private var previousFrame = 0L
  private val clock = Choreographer.FrameCallback { nanos -> frame(nanos) }

  private val live: Boolean get() = core != null && !disposed && enabled

  override fun platform(): String = "android"

  override fun reducedMotion(): Boolean = !ValueAnimator.areAnimatorsEnabled()

  override fun attach(
    program: DoubleArray,
    inputs: Array<HybridViewSpec>,
    bindings: String,
    views: Array<HybridViewSpec>,
    reduced: Boolean,
    onEvent: Callback<(Double, Double) -> Unit>,
  ) {
    check(core == null && !disposed) { "This Jolt interaction is already attached." }
    val created = InteractionCore(program)
    require(InteractionProgram.inputs(created) == inputs.size) { "Every interaction input needs a view." }
    val list = JSONArray(bindings)
    require(list.length() == views.size) { "Every interaction binding needs a view." }
    val bound = ArrayList<Binding>()
    val properties = setOf("x", "y", "scaleX", "scaleY", "rotate", "rotateX", "rotateY", "opacity")
    for (i in 0 until list.length()) {
      val entry = list.getJSONObject(i)
      val node = entry.getInt("node")
      val property = entry.getString("property")
      require(node >= 0 && node < InteractionProgram.nodes(created) && property in properties) {
        "Invalid Jolt interaction binding."
      }
      val map = entry.optJSONObject("map")
      val input = map?.getJSONArray("input")
      val output = map?.getJSONArray("output")
      bound.add(
        Binding(
          native(views[i]),
          property,
          node,
          DoubleArray(input?.length() ?: 0) { input!!.getDouble(it) },
          DoubleArray(output?.length() ?: 0) { output!!.getDouble(it) },
          map?.optBoolean("clamp", true) ?: true,
        ),
      )
    }
    created.setReduced(reduced)
    core = created
    this.bindings.addAll(bound)
    this.onEvent = onEvent
    for (index in inputs.indices) {
      val view = native(inputs[index])
      if (InteractionProgram.kind(created, index) == 0)
        pans.add(Pan(index, view, intArrayOf(1, 2, 3)[InteractionProgram.axis(created, index)]))
      else presses.add(Press(index, view))
    }
    RuntimeResources.register(this)
    present()
  }

  private fun native(view: HybridViewSpec): View = (view as NativeView).nativeState.view

  private fun contact(input: Int, down: Boolean, cancelled: Boolean = false) {
    val core = core ?: return
    if (!live) return
    core.contact(input, down, cancelled)
    changed()
  }

  private fun begin(input: Int) {
    val core = core ?: return
    if (!live) return
    core.begin(input)
    changed()
  }

  private fun move(input: Int, dx: Double, dy: Double, vx: Double, vy: Double) {
    val core = core ?: return
    if (!live) return
    core.move(input, dx, dy, vx, vy)
    changed()
  }

  private fun end(input: Int, vx: Double, vy: Double, cancelled: Boolean) {
    val core = core ?: return
    if (disposed) return
    core.end(input, vx, vy, cancelled || !enabled)
    changed()
  }

  private fun press(input: Int, down: Boolean) {
    val core = core ?: return
    if (!live) return
    core.press(input, down)
    changed()
  }

  private fun present() {
    val core = core ?: return
    for (binding in bindings) binding.write(core.value(binding.node))
  }

  private fun deliver() {
    val core = core ?: return
    val events = core.drain()
    var i = 0
    while (i + 1 < events.size && !disposed) {
      delivered++
      val event = events[i]
      val value = events[i + 1]
      onEvent?.let { callback -> RuntimeResources.whenActive { callback.callSync(event, value) } }
      i += 2
    }
  }

  private fun changed() {
    if (disposed) return
    present()
    deliver()
    wake()
  }

  private fun wake() {
    val core = core ?: return
    if (disposed || scheduled || !core.isMoving) return
    scheduled = true
    previousFrame = 0L
    Choreographer.getInstance().postFrameCallback(clock)
  }

  private fun frame(nanos: Long) {
    scheduled = false
    val core = core ?: return
    if (disposed || !core.isMoving) {
      previousFrame = 0L
      return
    }
    val seconds =
      if (previousFrame == 0L) 1.0 / 120 else Math.min(.064, Math.max(0.0, (nanos - previousFrame) / 1e9))
    previousFrame = nanos
    val moving = core.step(seconds)
    present()
    deliver()
    if (moving && !disposed) {
      scheduled = true
      Choreographer.getInstance().postFrameCallback(clock)
    } else previousFrame = 0L
  }

  override fun frames(): Double = core?.let { InteractionProgram.frames(it).toDouble() } ?: 0.0

  override fun events(): Double = delivered.toDouble()

  override fun value(node: Double): Double {
    val core = core ?: return 0.0
    val index = node.toInt()
    return if (index >= 0 && index < InteractionProgram.nodes(core)) core.value(index) else 0.0
  }

  override fun setReduced(reduced: Boolean) {
    val core = core ?: return
    if (disposed) return
    core.setReduced(reduced)
    changed()
  }

  override fun setEnabled(enabled: Boolean) {
    if (disposed || this.enabled == enabled) return
    this.enabled = enabled
    if (!enabled) cancel()
  }

  override fun cancel() {
    val core = core ?: return
    if (disposed) return
    for (pan in pans) pan.finish(true)
    core.cancel()
    changed()
  }

  override fun release() {
    if (disposed) return
    for (pan in pans) pan.dispose()
    for (press in presses) press.dispose()
    disposed = true
    if (scheduled) Choreographer.getInstance().removeFrameCallback(clock)
    scheduled = false
    pans.clear()
    presses.clear()
    bindings.clear()
    onEvent = null
    RuntimeResources.unregister(this)
  }

  override fun close() = release()

  companion object : HybridJoltInteractionSpec.Companion {
    override fun constructor() = HybridJoltInteraction()
  }
}
