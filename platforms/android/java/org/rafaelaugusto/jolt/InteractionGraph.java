package org.rafaelaugusto.jolt;

import android.view.MotionEvent;
import android.view.View;
import java.util.ArrayList;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Runs one compiled interaction on the live spring clock. Pan input comes from GestureSession,
 * press input from an observing touch listener, values reach views through live bindings, and
 * only declared events cross to JavaScript.
 */
public final class InteractionGraph implements LiveSpring.FrameObserver {
    public interface Listener { void onEvent(int event, double value); }

    private final InteractionCore core;
    private final Listener listener;
    private final LiveSpring[] sinks;
    private final int[] sinkNodes;
    private final ArrayList<GestureSession> sessions = new ArrayList<>();
    private final ArrayList<Press> presses = new ArrayList<>();
    private boolean disposed, enabled = true;
    private long delivered;

    public static boolean supported() { return true; }

    public InteractionGraph(String packed, View[] inputs, View.OnTouchListener[] previous, String bindings, View[] views,
                            boolean reduced, Listener listener) {
        core = new InteractionCore(packed);
        core.setReduced(reduced);
        this.listener = listener;
        if (inputs.length != core.inputCount) throw new IllegalArgumentException("Every interaction input needs a view");
        ArrayList<Integer> bound = new ArrayList<>();
        try {
            JSONArray list = new JSONArray(bindings);
            if (list.length() != views.length) throw new IllegalArgumentException("Every interaction binding needs a view");
            for (int i = 0; i < list.length(); i++) {
                int node = list.getJSONObject(i).getInt("node");
                if (node < 0 || node >= core.nodeCount) throw new IllegalArgumentException("Binding node out of range");
                if (!bound.contains(node)) bound.add(node);
            }
            sinkNodes = new int[bound.size()];
            sinks = new LiveSpring[bound.size()];
            for (int i = 0; i < sinks.length; i++) {
                sinkNodes[i] = bound.get(i);
                sinks[i] = new LiveSpring(core.value(sinkNodes[i]), 100, 20, 1, InteractionCore.REST_DELTA, InteractionCore.REST_SPEED, true);
                sinks[i].drive(core.value(sinkNodes[i]), 0, false);
            }
            for (int i = 0; i < list.length(); i++) {
                JSONObject binding = list.getJSONObject(i);
                LiveSpring sink = sinks[bound.indexOf(binding.getInt("node"))];
                JSONArray maps = new JSONArray();
                if (!binding.isNull("map")) maps.put(binding.getJSONObject("map"));
                sink.bind(views[i], binding.getString("property"), maps.toString());
            }
        } catch (JSONException error) {
            disposeSinks();
            throw new IllegalArgumentException(error);
        } catch (RuntimeException error) {
            disposeSinks();
            throw error;
        }
        try {
            for (int input = 0; input < inputs.length; input++) attach(input, inputs[input], previous == null ? null : previous[input]);
        } catch (RuntimeException error) {
            dispose();
            throw error;
        }
        LiveSpring.observe(this);
    }

    private void attach(final int input, View view, View.OnTouchListener previous) {
        if (core.inputKind(input) == 0) {
            if (!(view instanceof GestureSurface))
                throw new IllegalArgumentException("A pan input needs a GestureSurface on Android");
            int axis = core.inputAxis(input);
            String options = "{\"axis\":" + (axis == 0 ? 1 : axis == 1 ? 2 : 3) + ",\"threshold\":8,\"failOffset\":12,\"pinch\":false,\"rotate\":false," +
                "\"tap\":false,\"doubleTap\":false,\"contactEvents\":false,\"minX\":-1e9,\"maxX\":1e9,\"minY\":-1e9,\"maxY\":1e9,\"minScale\":0.25,\"maxScale\":4}";
            GestureSession session = new GestureSession((GestureSurface) view, null, null, null, null, null, options, null);
            session.setDriver(new GestureSession.Driver() {
                @Override public void contact(boolean down) { if (live()) { core.contact(input, down); changed(); } }
                @Override public void begin() { if (live()) { core.begin(input); changed(); } }
                @Override public void move(double dx, double dy, double vx, double vy) { if (live()) { core.move(input, dx, dy, vx, vy); changed(); } }
                @Override public void end(double vx, double vy, boolean cancelled) { if (!disposed) { core.end(input, vx, vy, cancelled || !enabled); changed(); } }
            });
            sessions.add(session);
        } else presses.add(new Press(input, view, previous));
    }

    private boolean live() { return !disposed && enabled; }

    /** Present new values now, deliver events, and keep the clock running while anything moves. */
    private void changed() {
        if (disposed) return;
        present(true);
        deliver();
        LiveSpring.wakeClock();
    }
    private void present(boolean apply) {
        for (int i = 0; i < sinks.length; i++) sinks[i].drive(core.value(sinkNodes[i]), core.velocity(sinkNodes[i]), apply);
    }
    private void deliver() {
        double[] events = core.drain();
        for (int i = 0; i + 1 < events.length && !disposed; i += 2) {
            delivered++;
            if (listener != null) listener.onEvent((int) events[i], events[i + 1]);
        }
    }

    @Override public boolean frame(double now, double seconds) {
        if (disposed || !core.isMoving()) return false;
        boolean moving = core.step(seconds);
        present(false);
        deliver();
        return moving && !disposed;
    }

    public long getFrames() { return core.frames; }
    public long getEvents() { return delivered; }
    public double value(int node) { return node >= 0 && node < core.nodeCount ? core.value(node) : 0; }

    public void setReduced(boolean value) { if (!disposed) { core.setReduced(value); changed(); } }
    public void setEnabled(boolean value) {
        if (disposed || enabled == value) return;
        enabled = value;
        if (!value) cancel();
    }
    public void cancel() {
        if (disposed) return;
        for (GestureSession session : sessions) session.cancel();
        core.cancel();
        changed();
    }
    private void disposeSinks() {
        if (sinks == null) return;
        for (LiveSpring sink : sinks) if (sink != null) sink.dispose();
    }
    public void dispose() {
        if (disposed) return;
        for (GestureSession session : sessions) session.dispose();
        for (Press press : presses) press.dispose();
        disposed = true;
        LiveSpring.unobserve(this);
        disposeSinks();
        sessions.clear(); presses.clear();
    }

    /** Observes contact on any view without taking it from the view or its existing listener. */
    private final class Press implements View.OnTouchListener {
        private final int input;
        private final View view;
        private final View.OnTouchListener previous;
        private boolean released;
        Press(int input, View view, View.OnTouchListener previous) {
            this.input = input; this.view = view; this.previous = previous;
            view.setOnTouchListener(this);
        }
        @Override public boolean onTouch(View target, MotionEvent event) {
            if (!released && live()) {
                int action = event.getActionMasked();
                if (action == MotionEvent.ACTION_DOWN) { core.press(input, true); changed(); }
                else if (action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_CANCEL) { core.press(input, false); changed(); }
            }
            boolean handled = previous != null && previous.onTouch(target, event);
            if (!handled) target.onTouchEvent(event);
            return true;
        }
        void dispose() {
            if (released) return;
            released = true;
            view.setOnTouchListener(previous);
        }
    }
}
