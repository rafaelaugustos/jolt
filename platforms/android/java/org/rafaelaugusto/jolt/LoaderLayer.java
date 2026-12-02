package org.rafaelaugusto.jolt;

import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.view.View;

/** Dots, bars or a ring of copies of one item, each a fixed share of the cycle behind the previous one. */
public final class LoaderLayer extends LoopLayer {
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
        float itemWidth = side * width, itemHeight = side * height;
        boolean moving = isAnimated();
        for (int i = 0; i < count; i++) {
            float current = 1f;
            if (moving) {
                float local = phase - i / stagger;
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
