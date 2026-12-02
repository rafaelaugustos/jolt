package org.rafaelaugusto.jolt;

import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;
import android.graphics.Shader;
import android.view.View;

/** Dims the target outside a travelling band. The mask needs the target in an offscreen layer. */
public final class ShimmerMask extends LoopLayer {
    private final Paint paint = new Paint();
    private final Matrix matrix = new Matrix();
    private final int dim;
    private final float from, to, band;
    private LinearGradient shader;
    private float span;
    private boolean layered;

    /** `from`, `to` and `band` are the band's center positions and half width, in widths of the target. */
    public ShimmerMask(View target, double duration, float opacity, float from, float to, float band) {
        super(target, duration);
        dim = Math.round(Math.max(0f, Math.min(1f, opacity)) * 255) << 24;
        this.from = from;
        this.to = to;
        this.band = band;
        paint.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.DST_IN));
    }

    public boolean ownsLayer() { return layered; }

    @Override
    protected void changed() {
        if (isAnimated()) tick();
        else if (layered) {
            layered = false;
            if (target.getLayerType() == View.LAYER_TYPE_HARDWARE) target.setLayerType(View.LAYER_TYPE_NONE, null);
        }
    }

    @Override
    protected void tick() {
        if (target.getLayerType() != View.LAYER_TYPE_NONE) return;
        target.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        layered = true;
    }

    @Override
    protected void paint(Canvas canvas, float width, float height) {
        if (!isAnimated() || target.getLayerType() == View.LAYER_TYPE_NONE) return;
        float length = band * 2 * width;
        if (shader == null || length != span) {
            span = length;
            shader = new LinearGradient(0, 0, length, 0, new int[] { dim, 0xff000000, dim }, null, Shader.TileMode.CLAMP);
            paint.setShader(shader);
        }
        matrix.setTranslate((from + (to - from) * phase - band) * width, 0);
        shader.setLocalMatrix(matrix);
        canvas.drawRect(0, 0, width, height, paint);
    }
}
