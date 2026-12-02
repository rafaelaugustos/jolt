package org.rafaelaugusto.jolt;

import android.os.Build;
import android.os.SystemClock;
import android.view.Choreographer;
import android.view.View;
import androidx.activity.BackEventCompat;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.OnBackPressedDispatcherOwner;
import androidx.activity.ViewTreeOnBackPressedDispatcherOwner;

/** Back progress moves the sheet panel and dims its backdrop without crossing JS per sample. */
public final class SheetBackPreview extends OnBackPressedCallback implements
        Choreographer.FrameCallback, View.OnAttachStateChangeListener {
    public interface Listener { void onState(int state, double offset); }
    // started=1, cancelled=2, committed=3. Offsets are DIPs below the resting position.
    private final View panel, backdrop;
    private final OnBackPressedDispatcherOwner owner;
    private final SpringState spring = new SpringState(0, 0);
    private final float density;
    private Listener listener;
    private double distance, travel, stiffness = 300, damping = 30, mass = 1, speed = 1, offset;
    private boolean reduced, captured, tracking, settling, suppressed, scheduled, disposed, wanted, forwarding;
    private float baseY, baseAlpha;
    private long lastAt, previousFrame, settleAt;
    private static int callbacks, progressEvents;

    public static SheetBackPreview attach(View panel, View backdrop, Listener listener) {
        if (Build.VERSION.SDK_INT < 34 || panel == null || !panel.isAttachedToWindow()) return null;
        OnBackPressedDispatcherOwner owner = ViewTreeOnBackPressedDispatcherOwner.get(panel);
        return owner == null ? null : new SheetBackPreview(panel, backdrop, owner, listener);
    }
    private SheetBackPreview(View panel, View backdrop, OnBackPressedDispatcherOwner owner, Listener listener) {
        super(false);
        this.panel = panel; this.backdrop = backdrop; this.owner = owner; this.listener = listener;
        density = panel.getResources().getDisplayMetrics().density;
        callbacks++;
        panel.addOnAttachStateChangeListener(this);
    }
    public static int callbackCount() { return callbacks; }
    public static int progressEventCount() { return progressEvents; }
    public double getOffset() { return captured ? offset : 0; }

    public void configure(double distance, double travel, double stiffness, double damping, double mass, boolean reduced, double timeScale) {
        if (disposed) return;
        this.distance = Math.max(0, distance); this.travel = Math.max(0, travel);
        this.stiffness = stiffness; this.damping = damping; this.mass = mass;
        this.reduced = reduced; this.speed = timeScale;
        if (captured && reduced) reset();
    }
    /** The most recently activated sheet answers back first. */
    public void setActive(boolean value) {
        if (disposed) return;
        wanted = value;
        if (forwarding || value == isEnabled()) return;
        if (value) { remove(); owner.getOnBackPressedDispatcher().addCallback(owner, this); }
        else reset();
        setEnabled(value);
    }
    /** Keeps this gesture's commit while leaving the panel still. */
    public void suppress() { if (tracking) { suppressed = true; spring.position = 0; spring.velocity = 0; apply(); } }
    /** Hands the presented position to the caller without restoring it. */
    public void adopt() { unschedule(); captured = tracking = settling = suppressed = false; offset = 0; }
    public void reset() {
        unschedule();
        if (captured) { panel.setTranslationY(baseY); if (backdrop != null) backdrop.setAlpha(baseAlpha); }
        captured = tracking = settling = suppressed = false; offset = 0;
    }
    private void emit(int state, double value) { if (listener != null) listener.onState(state, value); }
    private void apply() {
        double p = reduced || suppressed ? 0 : Math.max(0, Math.min(1, spring.position));
        double reach = Math.min(distance, travel);
        offset = reach * (1 - (1 - p) * (1 - p));
        panel.setTranslationY(baseY + (float)(offset * density));
        if (backdrop != null && travel > 0) backdrop.setAlpha(baseAlpha * (float)(1 - offset / travel));
    }
    @Override public void handleOnBackStarted(BackEventCompat event) {
        if (disposed) return;
        reset();
        if (reduced) return;
        baseY = panel.getTranslationY(); baseAlpha = backdrop == null ? 1 : backdrop.getAlpha();
        captured = tracking = true; spring.position = 0; spring.velocity = 0;
        lastAt = SystemClock.uptimeMillis();
        emit(1, 0);
    }
    @Override public void handleOnBackProgressed(BackEventCompat event) {
        if (disposed || !tracking || suppressed) return;
        progressEvents++;
        long now = SystemClock.uptimeMillis();
        double next = Math.max(0, Math.min(1, event.getProgress()));
        if (now > lastAt) spring.velocity = (next - spring.position) * 1000 / (now - lastAt);
        lastAt = now; spring.position = next;
        apply();
    }
    @Override public void handleOnBackCancelled() {
        if (disposed || !tracking) return;
        tracking = false;
        if (suppressed || reduced || offset <= 0) { reset(); emit(2, 0); return; }
        if (SystemClock.uptimeMillis() - lastAt > 100) spring.velocity = 0;
        settling = true; settleAt = SystemClock.uptimeMillis(); previousFrame = 0;
        schedule();
    }
    @Override public void handleOnBackPressed() {
        if (disposed) return;
        unschedule(); tracking = settling = false;
        if (!captured) { forward(); return; }
        if (listener == null) { reset(); return; }
        emit(3, offset);
        reset();
    }
    private void forward() {
        forwarding = true;
        setEnabled(false);
        try { owner.getOnBackPressedDispatcher().onBackPressed(); }
        finally {
            forwarding = false;
            if (!disposed && wanted) setEnabled(true);
        }
    }
    private void schedule() {
        if (scheduled || disposed || !settling) return;
        scheduled = true; Choreographer.getInstance().postFrameCallback(this);
    }
    private void unschedule() { if (scheduled) Choreographer.getInstance().removeFrameCallback(this); scheduled = false; }
    @Override public void doFrame(long nanos) {
        scheduled = false;
        if (disposed || !settling) return;
        double seconds = previousFrame == 0 ? 1.0 / 60 : Math.max(0, (nanos - previousFrame) / 1e9);
        previousFrame = nanos;
        spring.advance(0, stiffness * speed * speed, damping * speed, mass, seconds);
        boolean rest = !Double.isFinite(spring.position) || !Double.isFinite(spring.velocity)
            || (Math.abs(spring.position) < .0005 && Math.abs(spring.velocity) < .005)
            || SystemClock.uptimeMillis() - settleAt >= 1500;
        if (rest) { reset(); emit(2, 0); }
        else { apply(); schedule(); }
    }
    public void dispose() {
        if (disposed) return;
        reset(); disposed = true; callbacks--; remove(); setEnabled(false);
        panel.removeOnAttachStateChangeListener(this); listener = null;
    }
    @Override public void onViewDetachedFromWindow(View view) { dispose(); }
    @Override public void onViewAttachedToWindow(View view) { }
}
