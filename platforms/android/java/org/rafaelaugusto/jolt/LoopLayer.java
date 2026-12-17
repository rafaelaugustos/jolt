package org.rafaelaugusto.jolt;

import android.animation.ValueAnimator;
import android.database.ContentObserver;
import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.PixelFormat;
import android.graphics.drawable.Drawable;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.View;
import android.view.animation.LinearInterpolator;

/** A ViewOverlay drawable on an endless native cycle. Its clock idles while nothing draws it. */
public abstract class LoopLayer extends Drawable implements ValueAnimator.AnimatorUpdateListener, View.OnLayoutChangeListener {
    private static int active;
    protected final View target;
    protected float phase;
    private final long duration;
    private ValueAnimator animator;
    private boolean wanted, animated, held, idle, disposed;
    private final ContentObserver scale = new ContentObserver(new Handler(Looper.getMainLooper())) {
        @Override public void onChange(boolean selfChange) { refresh(); }
    };
    private int starved;
    private long frames, draws;

    protected LoopLayer(View target, double duration) {
        this.target = target;
        this.duration = Math.max(1, Math.round(duration));
        setBounds(0, 0, target.getWidth(), target.getHeight());
        target.addOnLayoutChangeListener(this);
        target.getOverlay().add(this);
        target.getContext().getContentResolver().registerContentObserver(
                Settings.Global.getUriFor(Settings.Global.ANIMATOR_DURATION_SCALE), false, scale);
        active++;
    }

    public static int getActiveCount() { return active; }
    public boolean isAnimated() { return animated; }
    public boolean isHeld() { return held; }
    public boolean isIdle() { return idle; }
    public boolean isDisposed() { return disposed; }
    public float getPhase() { return phase; }
    public long getFrameCount() { return frames; }
    public long getDrawCount() { return draws; }

    /** Without motion the layer keeps its static pose. An animator duration scale of zero also stops it. */
    public void setAnimated(boolean value) {
        wanted = value;
        refresh();
    }

    private boolean disabled() {
        return Settings.Global.getFloat(target.getContext().getContentResolver(), Settings.Global.ANIMATOR_DURATION_SCALE, 1) == 0;
    }

    private void refresh() {
        boolean value = wanted && !disabled();
        if (disposed || value == animated) return;
        animated = value;
        cancel();
        phase = 0;
        if (value && !startIndependent()) startAnimator(0);
        changed();
        invalidateSelf();
    }

    // A loader with a compiled recipe can run without the UI thread clock.
    protected boolean startIndependent() { return false; }
    protected void stopIndependent() { }
    protected void holdIndependent() { }

    protected final void startAnimator(float from) {
        animator = ValueAnimator.ofFloat(0f, 1f);
        animator.setDuration(duration);
        animator.setInterpolator(new LinearInterpolator());
        animator.setRepeatCount(ValueAnimator.INFINITE);
        if (from > 0) animator.setCurrentFraction(from);
        animator.addUpdateListener(this);
        animator.start();
        if (held) animator.pause();
    }

    public void setHeld(boolean value) {
        if (disposed || value == held) return;
        held = value;
        if (held && animated && animator == null) holdIndependent();
        if (animator == null || idle) return;
        if (value) animator.pause();
        else animator.resume();
    }

    public void dispose() {
        if (disposed) return;
        disposed = true;
        active--;
        target.getContext().getContentResolver().unregisterContentObserver(scale);
        cancel();
        if (animated) {
            animated = false;
            changed();
        }
        target.removeOnLayoutChangeListener(this);
        target.getOverlay().remove(this);
        target.invalidate();
    }

    private void cancel() {
        stopIndependent();
        ValueAnimator running = animator;
        animator = null;
        idle = false;
        starved = 0;
        if (running != null) {
            running.removeAllUpdateListeners();
            running.cancel();
        }
    }

    protected void changed() { }
    protected void tick() { }
    protected abstract void paint(Canvas canvas, float width, float height);

    @Override
    public void onAnimationUpdate(ValueAnimator updated) {
        float next = updated.getAnimatedFraction();
        // After a hold, finish only the interrupted cycle on the UI thread.
        if (next < phase && !held && startIndependent()) {
            updated.removeAllUpdateListeners();
            updated.cancel();
            animator = null;
            phase = 0;
            invalidateSelf();
            return;
        }
        phase = next;
        frames++;
        tick();
        // A hidden, detached or backgrounded target is never drawn: stop the clock until it is.
        if (++starved > 2) {
            idle = true;
            updated.pause();
        }
        invalidateSelf();
    }

    @Override
    public void draw(Canvas canvas) {
        starved = 0;
        draws++;
        if (idle) {
            idle = false;
            if (!held && animator != null) animator.resume();
        }
        float width = target.getWidth(), height = target.getHeight();
        if (!disposed && width > 0 && height > 0) paint(canvas, width, height);
    }

    @Override
    public void onLayoutChange(View view, int left, int top, int right, int bottom, int oldLeft, int oldTop, int oldRight, int oldBottom) {
        setBounds(0, 0, right - left, bottom - top);
        invalidateSelf();
    }

    @Override public void setAlpha(int alpha) { }
    @Override public void setColorFilter(ColorFilter filter) { }
    @Override public int getOpacity() { return PixelFormat.TRANSLUCENT; }
}
