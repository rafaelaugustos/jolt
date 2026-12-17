package org.rafaelaugusto.jolt;

import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.drawable.AnimatedVectorDrawable;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.os.SystemClock;
import android.provider.Settings;
import android.view.View;
import android.view.ViewTreeObserver;

/** Dots, bars or a ring of copies of one item, each a fixed share of the cycle behind the previous one. */
public final class LoaderLayer extends LoopLayer implements Drawable.Callback,
        ViewTreeObserver.OnPreDrawListener, View.OnAttachStateChangeListener {
    private final boolean defaultCycle;
    private AnimatedVectorDrawable vector;
    private ViewTreeObserver tree;
    private long started;
    private float scale;

    public static final int SCALE = 0, SCALE_Y = 1, OPACITY = 2;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF item = new RectF();
    private final boolean ring;
    private final int alpha, count, property;
    private final float size, width, height, stagger, rest;
    private final float[] values, times;

    /** `size` is in pixels; `width` and `height` are fractions of the fitted side. */
    public LoaderLayer(View target, double duration, int color, float size, boolean ring, int count,
            float width, float height, float stagger, int property, float[] values, float[] times, float rest) {
        super(target, duration);
        defaultCycle = duration == 1200;
        this.size = size;
        this.ring = ring;
        this.count = count;
        this.width = width;
        this.height = height;
        this.stagger = stagger;
        this.property = property;
        this.values = values;
        this.times = times;
        this.rest = rest;
        alpha = color >>> 24;
        paint.setColor(color);
    }

    public float getSide() { return Math.min(size, Math.min(target.getWidth(), target.getHeight())); }

    public boolean isVector() { return vector != null; }

    @Override protected boolean startIndependent() {
        if (!defaultCycle || isHeld() || Build.VERSION.SDK_INT < 25 || !target.isHardwareAccelerated()
                || target.getLayerType() == View.LAYER_TYPE_SOFTWARE || !visible()) return false;
        String resource = ring ? "jolt_loader_ring" : property == SCALE ? "jolt_loader_dots" : "jolt_loader_bars";
        int id = target.getResources().getIdentifier(resource, "drawable", target.getContext().getPackageName());
        if (id == 0) return false;
        try {
            Drawable drawable = target.getContext().getDrawable(id);
            if (!(drawable instanceof AnimatedVectorDrawable)) return false;
            vector = (AnimatedVectorDrawable) drawable.mutate();
            vector.setTint(paint.getColor() | 0xff000000);
            vector.setAlpha(alpha);
            vector.setCallback(this);
        } catch (RuntimeException unsupported) {
            vector = null;
            return false;
        }
        tree = target.getViewTreeObserver();
        tree.addOnPreDrawListener(this);
        target.addOnAttachStateChangeListener(this);
        return true;
    }

    @Override protected void stopIndependent() {
        if (vector == null) return;
        if (tree.isAlive()) tree.removeOnPreDrawListener(this);
        tree = null;
        target.removeOnAttachStateChangeListener(this);
        vector.setCallback(null);
        vector.stop();
        vector = null;
        started = 0;
    }

    // AnimatedVectorDrawable has no public seek or pause. Transfer the current
    // phase to the seekable clock, then hand back at its next cycle boundary.
    @Override protected void holdIndependent() {
        if (vector == null) return;
        float at = getPhase();
        stopIndependent();
        startAnimator(at);
        invalidateSelf();
    }

    @Override public float getPhase() {
        return started == 0 ? super.getPhase() :
                ((SystemClock.uptimeMillis() - started) / (1200f * scale)) % 1f;
    }

    private boolean visible() {
        return target.isShown() && target.getWindowVisibility() == View.VISIBLE
                && target.getAlpha() > 0 && getSide() > 0;
    }

    @Override public boolean onPreDraw() {
        if (vector != null && !visible()) holdIndependent();
        return true;
    }

    @Override public void onViewDetachedFromWindow(View v) { holdIndependent(); }
    @Override public void onViewAttachedToWindow(View v) { }
    @Override public void invalidateDrawable(Drawable d) { invalidateSelf(); }
    @Override public void scheduleDrawable(Drawable d, Runnable r, long at) { scheduleSelf(r, at); }
    @Override public void unscheduleDrawable(Drawable d, Runnable r) { unscheduleSelf(r); }

    private float value(float local) {
        for (int i = 1; i < times.length; i++) {
            if (local > times[i]) continue;
            float span = times[i] - times[i - 1];
            float t = span > 0 ? (local - times[i - 1]) / span : 1f;
            return values[i - 1] + (values[i] - values[i - 1]) * t;
        }
        return values[values.length - 1];
    }

    @Override
    protected void paint(Canvas canvas, float viewWidth, float viewHeight) {
        float side = Math.min(size, Math.min(viewWidth, viewHeight));
        if (side <= 0) return;
        float left = (viewWidth - side) / 2f, top = (viewHeight - side) / 2f;
        if (vector != null && canvas.isHardwareAccelerated()) {
            if (started == 0) {
                scale = Settings.Global.getFloat(target.getContext().getContentResolver(),
                        Settings.Global.ANIMATOR_DURATION_SCALE, 1);
                if (scale <= 0) return;
                started = SystemClock.uptimeMillis();
                vector.start();
            }
            int bounds = Math.max(1, Math.round(side));
            vector.setBounds(0, 0, bounds, bounds);
            int saved = canvas.save();
            canvas.translate(left, top);
            canvas.scale(side / bounds, side / bounds);
            vector.draw(canvas);
            canvas.restoreToCount(saved);
            return;
        }
        float itemWidth = side * width, itemHeight = side * height;
        boolean moving = isAnimated();
        for (int i = 0; i < count; i++) {
            float current = 1f;
            if (moving) {
                float local = getPhase() - i / stagger;
                current = value(local - (float) Math.floor(local));
            }
            float scale = moving && property != OPACITY ? current : 1f;
            float opacity = moving && property == OPACITY ? current : rest;
            float x, y;
            if (ring) {
                double angle = 2 * Math.PI * i / count;
                float orbit = (side - itemHeight) / 2f;
                x = left + side / 2f + orbit * (float) Math.sin(angle);
                y = top + side / 2f - orbit * (float) Math.cos(angle);
            } else {
                x = left + itemWidth / 2f + (count > 1 ? i * (side - itemWidth) / (count - 1) : 0);
                y = top + side / 2f;
            }
            float halfWidth = itemWidth * (property == SCALE ? scale : 1f) / 2f, halfHeight = itemHeight * scale / 2f;
            paint.setAlpha(Math.round(alpha * Math.max(0f, Math.min(1f, opacity))));
            item.set(x - halfWidth, y - halfHeight, x + halfWidth, y + halfHeight);
            canvas.drawRoundRect(item, halfWidth, itemWidth * scale / 2f, paint);
        }
    }
}
