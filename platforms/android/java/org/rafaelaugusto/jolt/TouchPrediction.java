package org.rafaelaugusto.jolt;

import android.view.MotionEvent;
import android.view.View;
import androidx.input.motionprediction.MotionEventPredictor;

/**
 * Predicts where the first pointer is heading with androidx.input, which the app adds
 * to its own dependencies. Events are recorded in screen coordinates, so moving the
 * view under the finger does not feed back into the prediction.
 */
public final class TouchPrediction {
    private final MotionEventPredictor predictor;
    private final float[] offset = new float[2];
    private long recorded = Long.MIN_VALUE;
    private int action = -1;

    public TouchPrediction(View view) {
        predictor = MotionEventPredictor.newInstance(view);
    }

    public void record(MotionEvent event) {
        int next = event.getActionMasked();
        long time = event.getEventTime();
        if (time == recorded && next == action) return;
        recorded = time;
        action = next;
        MotionEvent screen = MotionEvent.obtain(event);
        screen.setLocation(event.getRawX(), event.getRawY());
        predictor.record(screen);
        screen.recycle();
    }

    /** Predicted minus real position of the first pointer, in pixels; zero without a prediction. */
    public float[] offset(MotionEvent event) {
        record(event);
        offset[0] = 0;
        offset[1] = 0;
        MotionEvent predicted = predictor.predict();
        if (predicted == null) return offset;
        offset[0] = predicted.getX() - event.getRawX();
        offset[1] = predicted.getY() - event.getRawY();
        predicted.recycle();
        return offset;
    }
}
