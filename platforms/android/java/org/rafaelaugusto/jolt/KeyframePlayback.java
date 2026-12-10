package org.rafaelaugusto.jolt;

import android.animation.Animator;
import android.animation.AnimatorListenerAdapter;
import android.animation.ObjectAnimator;
import android.animation.ValueAnimator;
import android.util.Property;
import android.view.View;

/**
 * Plays sampled tracks without a JavaScript object per animation. A curve is
 * converted once and shared by every animator that plays it; events reach
 * JavaScript through one listener, tagged with the id the caller chose.
 */
public final class KeyframePlayback {
    public static final int START = 0;
    public static final int RELEASE = 1;
    public static final int END = 2;
    public static final int MARKER = 3;

    public static final int SEEK = 0;
    public static final int PAUSE = 1;
    public static final int PLAY = 2;

    public interface Listener {
        void onEvent(int id, int event);
    }

    /** A track's times and values, converted once and immutable afterwards. */
    public static final class Curve {
        final double[] times;
        final double[] values;
        final double unit;
        final float first;

        Curve(double[] times, double[] values, double unit) {
            this.times = times;
            this.values = values;
            this.unit = unit;
            this.first = (float) (values[0] * unit);
        }
    }

    private static Listener listener;

    public static void setListener(Listener next) {
        listener = next;
    }

    public static Curve curve(double[] times, double[] values, double unit) {
        if (times.length != values.length || values.length < 2) {
            throw new IllegalArgumentException("A track needs matching times and at least two values");
        }
        return new Curve(times, values, unit);
    }

    private static void emit(int id, int event) {
        Listener current = listener;
        if (current != null) current.onEvent(id, event);
    }

    private final ValueAnimator animator;
    private final int id;
    private final double trackDelay;
    private final boolean notifyStart;
    private final boolean notifyRelease;
    private boolean suppressed;
    private boolean stopped;
    private boolean started;
    private boolean acquired;
    private boolean holding;
    private double held;
    private double origin;
    private double delay;

    private KeyframePlayback(ValueAnimator animator, int id, double delay,
            boolean notifyStart, boolean notifyRelease) {
        this.animator = animator;
        this.id = id;
        this.trackDelay = delay;
        this.delay = delay;
        this.notifyStart = notifyStart;
        this.notifyRelease = notifyRelease;
        animator.addListener(new AnimatorListenerAdapter() {
            @Override public void onAnimationStart(Animator animation) {
                if (suppressed || stopped) return;
                started = true;
                if (!acquired) {
                    acquired = true;
                    if (KeyframePlayback.this.notifyStart) emit(KeyframePlayback.this.id, START);
                }
            }

            @Override public void onAnimationCancel(Animator animation) {
                if (!suppressed && !stopped && KeyframePlayback.this.notifyRelease) {
                    emit(KeyframePlayback.this.id, RELEASE);
                }
            }

            @Override public void onAnimationEnd(Animator animation) {
                if (suppressed || stopped || holding) return;
                stopped = true;
                emit(KeyframePlayback.this.id, END);
            }
        });
    }

    /**
     * Sets the property to the curve's first value and starts playback, like the
     * animator from {@link KeyframeFactory#createCompact} with the track's timing.
     */
    public static KeyframePlayback start(View view, Property<View, Float> property, Curve curve,
            double duration, double delay, double repeat, boolean reverse, int id,
            boolean notifyStart, boolean notifyRelease) {
        ObjectAnimator animator = KeyframeFactory.createCompact(view, property, curve.times, curve.values, curve.unit);
        animator.setDuration(Math.max(Math.round(duration), 1));
        animator.setStartDelay(Math.max(Math.round(delay), 0));
        if (repeat > 0) {
            animator.setRepeatCount(Double.isInfinite(repeat) ? ValueAnimator.INFINITE : (int) repeat);
            animator.setRepeatMode(reverse ? ValueAnimator.REVERSE : ValueAnimator.RESTART);
        }
        property.set(view, curve.first);
        KeyframePlayback playback = new KeyframePlayback(animator, id, delay, notifyStart, notifyRelease);
        animator.start();
        return playback;
    }

    public double elapsed() {
        if (holding) return held;
        return started ? origin + delay + animator.getCurrentPlayTime() : origin;
    }

    public void control(double position, boolean paused, int command) {
        if (stopped) return;
        if (command == PAUSE) {
            holding = true;
            held = position;
            animator.pause();
            return;
        }
        if (command == PLAY) {
            holding = false;
            animator.resume();
            return;
        }
        suppressed = true;
        animator.cancel();
        started = false;
        origin = Math.min(position, trackDelay);
        delay = Math.max(0, trackDelay - position);
        animator.setStartDelay(Math.round(delay));
        holding = paused;
        held = position;
        suppressed = false;
        animator.start();
        if (paused) animator.pause();
        if (position >= trackDelay) {
            animator.setCurrentPlayTime(Math.max(0, Math.round(position - trackDelay)));
        }
    }

    /** Stops without calling back: the caller already knows. */
    public void cancel() {
        if (stopped) return;
        stopped = true;
        animator.cancel();
    }

    /**
     * A timer that follows the animator duration scale, including changes during
     * playback. It reports {@link #MARKER} with the given id unless cancelled.
     */
    public static ValueAnimator marker(double ms, final int id) {
        final ValueAnimator marker = ValueAnimator.ofFloat(0f, 1f);
        marker.setDuration(Math.max(Math.round(ms), 0));
        marker.addListener(new AnimatorListenerAdapter() {
            private boolean cancelled;

            @Override public void onAnimationCancel(Animator animation) {
                cancelled = true;
            }

            @Override public void onAnimationEnd(Animator animation) {
                if (!cancelled) emit(id, MARKER);
            }
        });
        marker.start();
        return marker;
    }
}
