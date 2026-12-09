package com.margelo.nitro.joltmotion

import android.animation.Animator
import android.animation.AnimatorListenerAdapter
import android.animation.Keyframe
import android.animation.ObjectAnimator
import android.animation.PropertyValuesHolder
import android.animation.ValueAnimator
import android.util.Property
import android.view.View
import android.view.animation.LinearInterpolator
import com.margelo.nitro.core.Callback
import com.margelo.nitro.core.RuntimeResources
import com.margelo.nitro.core.callSync
import com.margelo.nitro.renderer.HybridViewSpec
import com.margelo.nitro.renderer.NativeView
import java.lang.ref.WeakReference

class HybridJoltChannel : HybridJoltChannelSpec(), AutoCloseable {
  private var target = WeakReference<View>(null)
  private lateinit var property: Property<View, Float>
  private var unit = 1.0
  private var animator: ObjectAnimator? = null

  override fun attach(view: HybridViewSpec, property: String) {
    stop()
    val native = (view as NativeView).nativeState.view
    target = WeakReference(native)
    unit = if (property == "x" || property == "y") native.resources.displayMetrics.density.toDouble() else 1.0
    this.property = when (property) {
      "x" -> View.TRANSLATION_X
      "y" -> View.TRANSLATION_Y
      "scaleX" -> View.SCALE_X
      "scaleY" -> View.SCALE_Y
      "rotate" -> View.ROTATION
      "opacity" -> View.ALPHA
      else -> throw IllegalArgumentException("Unsupported Jolt property: " + property)
    }
  }

  override fun read(): Double = property.get(checkNotNull(target.get())).toDouble() / unit
  override fun write(value: Double) { property.set(checkNotNull(target.get()), (value * unit).toFloat()) }
  override fun reducedMotion(): Boolean = !ValueAnimator.areAnimatorsEnabled()
  override fun elapsedMs(): Double = animator?.currentPlayTime?.toDouble() ?: 0.0

  override fun play(times: DoubleArray, values: DoubleArray, durationMs: Double, loop: Boolean,
                    finished: Callback<() -> Unit>) {
    require(times.size == values.size && times.size >= 2 && durationMs > 0)
    stop()
    val frames = Array(times.size) { i -> Keyframe.ofFloat(times[i].toFloat(), (values[i] * unit).toFloat()) }
    val holder = PropertyValuesHolder.ofKeyframe(property, *frames)
    val next = ObjectAnimator.ofPropertyValuesHolder(checkNotNull(target.get()), holder)
    next.duration = durationMs.toLong().coerceAtLeast(1L)
    next.interpolator = LinearInterpolator()
    if (loop) next.repeatCount = ValueAnimator.INFINITE
    next.addListener(object : AnimatorListenerAdapter() {
      override fun onAnimationEnd(animation: Animator) {
        if (animator !== next) return
        animator = null
        RuntimeResources.unregister(this@HybridJoltChannel)
        next.removeAllListeners()
        RuntimeResources.whenActive { finished.callSync() }
      }
    })
    animator = next
    RuntimeResources.register(this)
    write(values.first())
    next.start()
  }

  override fun stop() {
    val old = animator ?: return
    animator = null
    RuntimeResources.unregister(this)
    old.removeAllListeners()
    old.cancel()
  }

  override fun close() = stop()

  companion object : HybridJoltChannelSpec.Companion {
    override fun constructor() = HybridJoltChannel()
  }
}
