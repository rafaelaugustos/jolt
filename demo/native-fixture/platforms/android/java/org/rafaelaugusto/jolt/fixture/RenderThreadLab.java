package org.rafaelaugusto.jolt.fixture;

import android.animation.Animator;
import android.annotation.TargetApi;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.ImageDecoder;
import android.graphics.Paint;
import android.graphics.RuntimeShader;
import android.graphics.SurfaceTexture;
import android.graphics.drawable.Animatable;
import android.graphics.drawable.AnimatedImageDrawable;
import android.graphics.drawable.AnimatedVectorDrawable;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Process;
import android.os.StrictMode;
import android.os.SystemClock;
import android.view.Choreographer;
import android.view.Surface;
import android.view.SurfaceHolder;
import android.view.SurfaceView;
import android.view.TextureView;
import android.view.View;
import android.view.animation.LinearInterpolator;
import android.widget.ImageView;
import java.lang.reflect.Constructor;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Research only: Android paths that might keep drawing while the main thread is blocked. */
public final class RenderThreadLab {
    static final String SHADER =
        "uniform float time; uniform float2 size;"
            + "half4 main(float2 p) { float2 uv = p / size;"
            + " float band = step(0.5, fract(uv.x * 3.0 - time * 1.5));"
            + " float glow = 0.5 + 0.5 * sin(uv.y * 6.0 + time * 4.0);"
            + " return half4(band, 0.25 + 0.3 * glow, 1.0 - band, 1.0); }";
    static final int BACKGROUND = 0xff27272a;
    static final float PERIOD_MS = 1800f;

    private RenderThreadLab() {}

    private interface Lookup {
        Object find() throws Exception;
    }

    private static JSONObject member(Lookup lookup) throws JSONException {
        JSONObject result = new JSONObject();
        try {
            Object found = lookup.find();
            result.put("reachable", true);
            if (found instanceof Integer) result.put("value", found);
            else result.put("member", String.valueOf(found));
        } catch (Throwable error) {
            result.put("reachable", false);
            result.put("error", error.getClass().getName() + ": " + error.getMessage());
        }
        return result;
    }

    private static JSONObject inspect(final String name) throws JSONException {
        JSONObject result = new JSONObject();
        result.put("class", name);
        final Class<?> type;
        try {
            type = Class.forName(name);
        } catch (Throwable error) {
            result.put("found", false);
            result.put("error", error.getClass().getName() + ": " + error.getMessage());
            return result;
        }
        result.put("found", true);
        result.put("superclass", type.getSuperclass() == null ? null : type.getSuperclass().getName());
        result.put("constructor", member(() -> type.getDeclaredConstructor(int.class, float.class)));
        result.put("setTargetView", member(() -> type.getMethod("setTarget", View.class)));
        result.put("setStartValue", member(() -> type.getMethod("setStartValue", float.class)));
        result.put("rotationConstant", member(() -> type.getField("ROTATION").getInt(null)));
        JSONArray declared = new JSONArray();
        try {
            for (Method method : type.getDeclaredMethods()) declared.put(method.getName());
        } catch (Throwable error) {
            declared.put("error " + error);
        }
        result.put("visibleDeclaredMethods", declared);
        return result;
    }

    /** Reflection reachability, with StrictMode's non-SDK usage reports on API 28+. */
    public static String hiddenApi(Context context) throws JSONException {
        JSONObject result = new JSONObject();
        final List<String> violations = Collections.synchronizedList(new ArrayList<String>());
        StrictMode.VmPolicy previous = StrictMode.getVmPolicy();
        if (Build.VERSION.SDK_INT >= 28) {
            StrictMode.setVmPolicy(
                new StrictMode.VmPolicy.Builder()
                    .detectNonSdkApiUsage()
                    .penaltyListener(Runnable::run, violation -> violations.add(String.valueOf(violation.getMessage())))
                    .build());
        }
        try {
            result.put("sdk", Build.VERSION.SDK_INT);
            result.put("targetSdk", context.getApplicationInfo().targetSdkVersion);
            JSONArray classes = new JSONArray();
            classes.put(inspect("android.view.RenderNodeAnimator"));
            classes.put(inspect("android.graphics.animation.RenderNodeAnimator"));
            result.put("classes", classes);
        } finally {
            StrictMode.setVmPolicy(previous);
        }
        result.put("strictModeViolations", new JSONArray(violations));
        return result.toString();
    }

    /** android.view.RenderNodeAnimator on a view's rotation, through plain reflection only. */
    public static Animator renderNodeRotation(View target, long duration) throws Exception {
        Class<?> type = Class.forName("android.view.RenderNodeAnimator");
        int rotation;
        try {
            Field field = type.getField("ROTATION");
            rotation = field.getInt(null);
        } catch (NoSuchFieldException error) {
            rotation = 5;
        }
        Constructor<?> constructor = type.getDeclaredConstructor(int.class, float.class);
        Animator animator = (Animator) constructor.newInstance(rotation, 360f);
        type.getMethod("setTarget", View.class).invoke(animator, target);
        animator.setDuration(duration);
        animator.setInterpolator(new LinearInterpolator());
        animator.start();
        return animator;
    }

    public static View vector(Context context) {
        ImageView view = new ImageView(context);
        int id = context.getResources().getIdentifier("jolt_rt_vector", "drawable", context.getPackageName());
        view.setImageDrawable(context.getDrawable(id));
        return view;
    }

    public static String startDrawable(View view) {
        Drawable drawable = ((ImageView) view).getDrawable();
        if (Build.VERSION.SDK_INT >= 28 && drawable instanceof AnimatedImageDrawable)
            ((AnimatedImageDrawable) drawable).setRepeatCount(AnimatedImageDrawable.REPEAT_INFINITE);
        if (drawable instanceof AnimatedVectorDrawable) ((AnimatedVectorDrawable) drawable).reset();
        if (drawable instanceof Animatable) ((Animatable) drawable).start();
        return drawable == null ? "none" : drawable.getClass().getName();
    }

    public static void stopDrawable(View view) {
        Drawable drawable = ((ImageView) view).getDrawable();
        if (drawable instanceof Animatable) ((Animatable) drawable).stop();
    }

    @TargetApi(28)
    public static View animatedImage(Context context) throws Exception {
        ImageView view = new ImageView(context);
        int id = context.getResources().getIdentifier("jolt_rt_loop", "raw", context.getPackageName());
        view.setImageDrawable(ImageDecoder.decodeDrawable(ImageDecoder.createSource(context.getResources(), id)));
        view.setScaleType(ImageView.ScaleType.FIT_CENTER);
        return view;
    }

    @TargetApi(33)
    public static View shaderView(Context context) {
        return new ShaderView(context);
    }

    @TargetApi(33)
    static final class ShaderView extends View implements Runner {
        private final RuntimeShader shader = new RuntimeShader(SHADER);
        private final Paint paint = new Paint();
        private boolean running;
        private long started;
        private long draws;

        ShaderView(Context context) {
            super(context);
            paint.setShader(shader);
        }

        @Override public void start() {
            started = SystemClock.uptimeMillis();
            running = true;
            draws = 0;
            invalidate();
        }

        @Override public void stop() {
            running = false;
        }

        @Override public long frames() {
            return draws;
        }

        @Override public long thread() {
            return Process.myTid();
        }

        @Override protected void onDraw(Canvas canvas) {
            float time = running ? (SystemClock.uptimeMillis() - started) / 1000f : 0f;
            shader.setFloatUniform("time", time);
            shader.setFloatUniform("size", Math.max(1, getWidth()), Math.max(1, getHeight()));
            canvas.drawRect(0, 0, getWidth(), getHeight(), paint);
            if (running) {
                draws++;
                postInvalidateOnAnimation();
            }
        }
    }

    public interface Runner {
        void start();
        void stop();
        long frames();
        long thread();
    }

    /** A surface fed by its own thread at display vsync: TextureView or SurfaceView, bar or shader. */
    public static final class Producer implements Runner, Choreographer.FrameCallback, SurfaceHolder.Callback, TextureView.SurfaceTextureListener {
        private final View view;
        private final boolean shaded;
        private final HandlerThread thread;
        private final Handler handler;
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private Object shader;
        private Surface surface;
        private SurfaceHolder holder;
        private int width, height;
        private volatile boolean running;
        private volatile long frames;
        private volatile long producerThread;
        private long started;

        public Producer(Context context, boolean texture, boolean shaded) {
            this.shaded = shaded;
            thread = new HandlerThread(texture ? "jolt-rt-texture" : "jolt-rt-surface");
            thread.start();
            handler = new Handler(thread.getLooper());
            paint.setColor(0xff38bdf8);
            if (texture) {
                TextureView textureView = new TextureView(context);
                textureView.setSurfaceTextureListener(this);
                view = textureView;
            } else {
                SurfaceView surfaceView = new SurfaceView(context);
                surfaceView.getHolder().addCallback(this);
                view = surfaceView;
            }
            if (shaded && Build.VERSION.SDK_INT >= 33) handler.post(() -> shader = new RuntimeShader(SHADER));
        }

        public View view() {
            return view;
        }

        @Override public long frames() {
            return frames;
        }

        @Override public long thread() {
            return producerThread;
        }

        @Override public void start() {
            handler.post(() -> {
                started = SystemClock.uptimeMillis();
                frames = 0;
                running = true;
                Choreographer.getInstance().postFrameCallback(this);
            });
        }

        @Override public void stop() {
            handler.post(() -> {
                running = false;
                Choreographer.getInstance().removeFrameCallback(this);
                draw(0);
            });
        }

        public void dispose() {
            stop();
            handler.post(thread::quitSafely);
        }

        @Override public void doFrame(long frameTimeNanos) {
            if (!running) return;
            draw((SystemClock.uptimeMillis() - started) / 1000f);
            frames++;
            Choreographer.getInstance().postFrameCallback(this);
        }

        private void draw(float seconds) {
            producerThread = Process.myTid();
            Canvas canvas = null;
            try {
                if (holder != null) canvas = holder.lockHardwareCanvas();
                else if (surface != null) canvas = surface.lockHardwareCanvas();
                if (canvas == null) return;
                if (shaded && shader != null && Build.VERSION.SDK_INT >= 33) {
                    RuntimeShader runtime = (RuntimeShader) shader;
                    runtime.setFloatUniform("time", seconds);
                    runtime.setFloatUniform("size", Math.max(1, width), Math.max(1, height));
                    paint.setShader(runtime);
                    canvas.drawRect(0, 0, width, height, paint);
                } else {
                    canvas.drawColor(BACKGROUND);
                    float side = Math.min(width, height) * 0.62f;
                    canvas.save();
                    canvas.rotate(seconds * 1000f / PERIOD_MS * 360f, width / 2f, height / 2f);
                    canvas.drawRect((width - side) / 2f, (height - side) / 2f, (width + side) / 2f, (height + side) / 2f, paint);
                    canvas.restore();
                }
            } catch (RuntimeException error) {
                canvas = null;
            } finally {
                if (canvas != null) {
                    if (holder != null) holder.unlockCanvasAndPost(canvas);
                    else surface.unlockCanvasAndPost(canvas);
                }
            }
        }

        private void attach(SurfaceHolder nextHolder, Surface nextSurface, int nextWidth, int nextHeight) {
            CountDownLatch done = new CountDownLatch(1);
            handler.post(() -> {
                holder = nextHolder;
                surface = nextSurface;
                width = nextWidth;
                height = nextHeight;
                if (!running) draw(0);
                done.countDown();
            });
            try {
                done.await(500, TimeUnit.MILLISECONDS);
            } catch (InterruptedException error) {
                Thread.currentThread().interrupt();
            }
        }

        @Override public void surfaceCreated(SurfaceHolder created) {}

        @Override public void surfaceChanged(SurfaceHolder changed, int format, int nextWidth, int nextHeight) {
            attach(changed, null, nextWidth, nextHeight);
        }

        @Override public void surfaceDestroyed(SurfaceHolder destroyed) {
            attach(null, null, 0, 0);
        }

        @Override public void onSurfaceTextureAvailable(SurfaceTexture texture, int nextWidth, int nextHeight) {
            attach(null, new Surface(texture), nextWidth, nextHeight);
        }

        @Override public void onSurfaceTextureSizeChanged(SurfaceTexture texture, int nextWidth, int nextHeight) {
            attach(null, surface, nextWidth, nextHeight);
        }

        @Override public boolean onSurfaceTextureDestroyed(SurfaceTexture texture) {
            Surface previous = surface;
            attach(null, null, 0, 0);
            if (previous != null) previous.release();
            return true;
        }

        @Override public void onSurfaceTextureUpdated(SurfaceTexture texture) {}
    }
}
