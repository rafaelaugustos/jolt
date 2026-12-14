package org.rafaelaugusto.jolt.fixture;

import android.app.Activity;
import android.view.Choreographer;
import android.view.MotionEvent;
import android.view.View;
import android.view.Window;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Proxy;
import java.util.Locale;

/**
 * Demo-only measurement. Records every real touch sample the window receives, with its
 * timestamp in screen pixels, and the card's translation on every frame callback with the
 * frame time and the time the callback ran.
 */
public final class PredictionTrace implements Choreographer.FrameCallback {
    private final Window window;
    private final Window.Callback original;
    private final View card;
    private final StringBuilder touches = new StringBuilder();
    private final StringBuilder frames = new StringBuilder();
    private int touchCount, frameCount;
    private boolean running = true;

    public static PredictionTrace start(Activity activity, View card) {
        return new PredictionTrace(activity.getWindow(), card);
    }

    private PredictionTrace(Window window, View card) {
        this.window = window;
        this.card = card;
        original = window.getCallback();
        window.setCallback((Window.Callback) Proxy.newProxyInstance(
            Window.Callback.class.getClassLoader(), new Class<?>[] {Window.Callback.class},
            (proxy, method, args) -> {
                if (running && method.getName().equals("dispatchTouchEvent")) record((MotionEvent) args[0]);
                try {
                    return method.invoke(original, args);
                } catch (InvocationTargetException error) {
                    throw error.getCause();
                }
            }));
        Choreographer.getInstance().postFrameCallback(this);
    }

    public int touchCount() { return touchCount; }
    public int frameCount() { return frameCount; }

    private void sample(double millis, float x, float y, int phase) {
        if (touchCount++ > 0) touches.append(',');
        touches.append(String.format(Locale.ROOT, "[%.3f,%.2f,%.2f,%d,%.3f]", millis, x, y, phase,
            System.nanoTime() / 1e6));
    }

    private void record(MotionEvent event) {
        int action = event.getActionMasked();
        if (event.getPointerCount() != 1 && action != MotionEvent.ACTION_UP) return;
        float dx = event.getRawX() - event.getX(), dy = event.getRawY() - event.getY();
        int phase = action == MotionEvent.ACTION_DOWN ? 0 : action == MotionEvent.ACTION_MOVE ? 1 : 2;
        for (int i = 0; i < event.getHistorySize(); i++)
            sample(event.getHistoricalEventTime(i), event.getHistoricalX(i) + dx, event.getHistoricalY(i) + dy, 1);
        sample(event.getEventTime(), event.getRawX(), event.getRawY(), phase);
    }

    @Override
    public void doFrame(long frameTimeNanos) {
        if (!running) return;
        if (frameCount++ > 0) frames.append(',');
        frames.append(String.format(Locale.ROOT, "[%.3f,%.2f,%.2f,%.3f]", frameTimeNanos / 1e6,
            card.getTranslationX(), card.getTranslationY(), System.nanoTime() / 1e6));
        Choreographer.getInstance().postFrameCallback(this);
    }

    public String stop() {
        running = false;
        if (window.getCallback() != original) window.setCallback(original);
        Choreographer.getInstance().removeFrameCallback(this);
        float density = card.getResources().getDisplayMetrics().density;
        float rate = card.getDisplay() != null ? card.getDisplay().getRefreshRate() : 60;
        return "{\"density\":" + density + ",\"refreshRate\":" + rate + ",\"touches\":[" + touches + "],\"frames\":[" + frames + "]}";
    }
}
