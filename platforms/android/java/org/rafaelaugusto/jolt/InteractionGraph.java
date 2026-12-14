package org.rafaelaugusto.jolt;

import android.view.MotionEvent;
import android.view.VelocityTracker;
import android.view.View;
import android.view.ViewParent;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Runs one compiled interaction on the live spring clock. Pan, pinch and rotate input come from
 * a graph-owned handler on each GestureSurface, press input from an observing touch listener,
 * values reach views through live bindings, and only declared events cross to JavaScript.
 */
public final class InteractionGraph implements LiveSpring.FrameObserver {
    public interface Listener { void onEvent(int event, double value); }

    private InteractionCore core;
    private final Listener listener;
    private final LiveSpring[] sinks;
    private final int[] sinkNodes;
    private final View[] boundViews;
    private final LiveSpring.Binding[] bound;
    private final LinkedHashMap<View, Touch> touches = new LinkedHashMap<>();
    private final ArrayList<Press> presses = new ArrayList<>();
    private final GesturePeer[] peers;
    private boolean disposed, enabled = true;
    private long delivered, framesBefore;

    public static boolean supported() { return true; }

    public InteractionGraph(String packed, View[] inputs, View.OnTouchListener[] previous, String bindings, View[] views,
                            boolean reduced, Listener listener) {
        core = new InteractionCore(packed);
        core.setReduced(reduced);
        this.listener = listener;
        if (inputs.length != core.inputCount) throw new IllegalArgumentException("Every interaction input needs a view");
        peers = new GesturePeer[inputs.length];
        boundViews = views;
        bound = new LiveSpring.Binding[views.length];
        ArrayList<Integer> nodes = new ArrayList<>();
        try {
            JSONArray list = new JSONArray(bindings);
            if (list.length() != views.length) throw new IllegalArgumentException("Every interaction binding needs a view");
            for (int i = 0; i < list.length(); i++) {
                int node = list.getJSONObject(i).getInt("node");
                if (node < 0 || node >= core.nodeCount) throw new IllegalArgumentException("Binding node out of range");
                if (!nodes.contains(node)) nodes.add(node);
            }
            sinkNodes = new int[nodes.size()];
            sinks = new LiveSpring[nodes.size()];
            for (int i = 0; i < sinks.length; i++) {
                sinkNodes[i] = nodes.get(i);
                sinks[i] = new LiveSpring(core.value(sinkNodes[i]), 100, 20, 1, InteractionCore.REST_DELTA, InteractionCore.REST_SPEED, true);
                sinks[i].drive(core.value(sinkNodes[i]), 0, false);
            }
            bindAll(list);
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

    private int sinkOf(int node) {
        for (int i = 0; i < sinkNodes.length; i++) if (sinkNodes[i] == node) return i;
        throw new IllegalArgumentException("Binding node out of range");
    }
    private void bindAll(JSONArray list) throws JSONException {
        if (list.length() != boundViews.length) throw new IllegalArgumentException("Every interaction binding needs a view");
        for (int i = 0; i < list.length(); i++) {
            JSONObject binding = list.getJSONObject(i);
            LiveSpring sink = sinks[sinkOf(binding.getInt("node"))];
            JSONArray maps = new JSONArray();
            if (!binding.isNull("map")) maps.put(binding.getJSONObject("map"));
            if (bound[i] != null) bound[i].cancel();
            bound[i] = sink.bind(boundViews[i], binding.getString("property"), maps.toString());
        }
    }

    private void attach(final int input, View view, View.OnTouchListener previous) {
        int kind = core.inputKind(input);
        if (kind == InteractionCore.PRESS) {
            Press press = new Press(input, view, previous);
            presses.add(press);
            peers[input] = press.peer;
            return;
        }
        if (!(view instanceof GestureSurface))
            throw new IllegalArgumentException("A pan, pinch or rotate input needs a GestureSurface on Android");
        Touch touch = touches.get(view);
        if (touch == null) {
            touch = new Touch((GestureSurface) view);
            touches.put(view, touch);
        }
        peers[input] = touch.add(input, kind, core.inputAxis(input));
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

    public long getFrames() { return framesBefore + core.frames; }
    public long getEvents() { return delivered; }
    public double value(int node) { return node >= 0 && node < core.nodeCount ? core.value(node) : 0; }
    public double velocity(int node) { return node >= 0 && node < core.nodeCount ? core.velocity(node) : 0; }
    /** The arbitration peer of one input, for gesture relations. */
    public GesturePeer recognizer(int input) { return input >= 0 && input < peers.length && !disposed ? peers[input] : null; }

    /** Move a drag value to `target` with its own spring; a NaN `velocity` keeps the current one. */
    public boolean to(int node, double target, double velocity, boolean animated) {
        if (disposed || !core.isDrag(node)) return false;
        boolean moved = core.to(node, target, velocity, animated);
        changed();
        return moved;
    }

    /**
     * Swap in a program compiled from new parameters. Recognizers and their relations stay; the
     * current contact ends first, as for cancel(), and bindings take the new mappings.
     */
    public void replace(String packed, String bindings) {
        if (disposed) return;
        InteractionCore next = new InteractionCore(packed);
        boolean same = next.inputCount == core.inputCount && next.nodeCount == core.nodeCount;
        for (int input = 0; same && input < core.inputCount; input++)
            same = next.inputKind(input) == core.inputKind(input) && next.inputAxis(input) == core.inputAxis(input);
        if (!same) throw new IllegalArgumentException("The replacement program has a different shape");
        cancel();
        try {
            bindAll(new JSONArray(bindings));
        } catch (JSONException error) {
            throw new IllegalArgumentException(error);
        }
        next.setReduced(core.reduced());
        framesBefore += core.frames;
        core = next;
        changed();
    }

    public void setReduced(boolean value) { if (!disposed) { core.setReduced(value); changed(); } }
    public void setEnabled(boolean value) {
        if (disposed || enabled == value) return;
        enabled = value;
        if (!value) cancel();
    }
    public void cancel() {
        if (disposed) return;
        for (Touch touch : touches.values()) touch.cancel();
        for (Press press : presses) press.cancel();
        core.cancel();
        changed();
    }
    private void disposeSinks() {
        if (sinks == null) return;
        for (LiveSpring sink : sinks) if (sink != null) sink.dispose();
    }
    public void dispose() {
        if (disposed) return;
        for (Touch touch : touches.values()) touch.dispose();
        for (Press press : presses) press.dispose();
        disposed = true;
        LiveSpring.unobserve(this);
        disposeSinks();
        touches.clear(); presses.clear();
    }

    /** Velocity of a cumulative value over the last 80 ms of samples, as the Web adapter measures it. */
    private static final class Track {
        private final ArrayDeque<double[]> samples = new ArrayDeque<>();
        void reset(double time, double value) { samples.clear(); samples.add(new double[]{time, value}); }
        void add(double time, double value) {
            samples.add(new double[]{time, value});
            while (samples.size() > 2 && samples.peekFirst()[0] < time - 80) samples.pollFirst();
        }
        double velocity(double now) {
            double[] first = samples.peekFirst(), last = samples.peekLast();
            if (first == null || last == null || now - last[0] > 80 || last[0] - first[0] < 8) return 0;
            return (last[1] - first[1]) / ((last[0] - first[0]) / 1000);
        }
    }

    private static final class Recognizer {
        final int input, kind, axis;
        final GesturePeer peer;
        final Track track = new Track();
        boolean active, done;
        double total, span, angle;
        Recognizer(int input, int kind, int axis, GesturePeer peer) {
            this.input = input; this.kind = kind; this.axis = axis == 0 ? 1 : axis == 1 ? 2 : 3; this.peer = peer;
        }
    }

    /**
     * Pan, pinch and rotate inputs that share one surface. They recognize together unless a
     * relation says otherwise; a pan follows the centroid of every finger, pinch and rotate the
     * first two. Distances are in dp; the pointer location is the centroid in the surface's own
     * coordinates, so it is relative to the view's top-left corner.
     */
    private final class Touch implements GestureSurface.Owner {
        private final GestureSurface surface;
        private final GestureSurface.Owner replaced;
        private final ArrayList<Recognizer> recognizers = new ArrayList<>();
        private final float density;
        private VelocityTracker tracker;
        private boolean contact, released;
        private double downX, downY, lastX, lastY, lastSpan, lastAngle;
        private int first = -1, second = -1;

        Touch(GestureSurface surface) {
            this.surface = surface;
            density = surface.getResources().getDisplayMetrics().density;
            replaced = surface.getOwner();
            surface.setOwner(this);
        }
        GesturePeer add(int input, int kind, int axis) {
            final Recognizer[] holder = new Recognizer[1];
            GesturePeer peer = new GesturePeer(() -> reject(holder[0]));
            holder[0] = new Recognizer(input, kind, axis, peer);
            recognizers.add(holder[0]);
            return peer;
        }
        private void reject(Recognizer recognizer) {
            if (recognizer == null || recognizer.done) return;
            recognizer.done = true;
            boolean wasActive = recognizer.active;
            recognizer.active = false;
            if (disposed) return;
            if (wasActive) core.end(recognizer.input, 0, 0, true);
            else if (recognizer.kind == InteractionCore.PAN) core.contact(recognizer.input, false, true);
            changed();
        }
        @Override public boolean intercepts() {
            if (!enabled || disposed) return false;
            for (Recognizer recognizer : recognizers) if (recognizer.active && !recognizer.peer.isContested()) return true;
            return false;
        }
        private double offsetX(MotionEvent event) { return event.getRawX() - event.getX(); }
        private double offsetY(MotionEvent event) { return event.getRawY() - event.getY(); }
        private boolean pair(MotionEvent event, int excluding) {
            int a = first < 0 ? -1 : event.findPointerIndex(first), b = second < 0 ? -1 : event.findPointerIndex(second);
            if (a < 0 || b < 0 || a == excluding || b == excluding) return false;
            lastSpan = Math.hypot(event.getX(b) - event.getX(a), event.getY(b) - event.getY(a)) / density;
            lastAngle = Math.atan2(event.getY(b) - event.getY(a), event.getX(b) - event.getX(a));
            return true;
        }
        /** Centroid in dp: on the screen when `local` is false, else in the surface's own coordinates. */
        private double[] centroid(MotionEvent event, int excluding, boolean local) {
            double cx = 0, cy = 0; int count = 0;
            for (int index = 0; index < event.getPointerCount(); index++) if (index != excluding) { cx += event.getX(index); cy += event.getY(index); count++; }
            if (count == 0) return null;
            cx /= count; cy /= count;
            if (!local) { cx += offsetX(event); cy += offsetY(event); }
            return new double[]{cx / density, cy / density};
        }
        private void locate(MotionEvent event, int excluding) {
            double[] point = centroid(event, excluding, true);
            if (point == null) return;
            for (Recognizer recognizer : recognizers)
                if (recognizer.kind == InteractionCore.PAN && !recognizer.done) core.locate(recognizer.input, point[0], point[1]);
        }
        private void rebase(MotionEvent event, int excluding) {
            double[] point = centroid(event, excluding, false);
            if (point != null) { lastX = point[0]; lastY = point[1]; }
            pair(event, excluding);
        }
        @Override public void before(MotionEvent event) {
            if (!live()) return;
            if (!surface.isEnabled()) { cancel(); return; }
            int action = event.getActionMasked();
            double time = event.getEventTime();
            if (action == MotionEvent.ACTION_DOWN) {
                cancel();
                contact = true;
                tracker = VelocityTracker.obtain();
                first = event.getPointerId(0); second = -1;
                rebase(event, -1); downX = lastX; downY = lastY;
                locate(event, -1);
                for (Recognizer recognizer : recognizers) {
                    recognizer.active = recognizer.done = false;
                    recognizer.span = 0;
                    recognizer.peer.begin(event.getDownTime());
                    if (recognizer.kind == InteractionCore.PAN) core.contact(recognizer.input, true, false);
                }
                changed();
            }
            if (!contact || !live()) return;
            if (tracker != null) {
                MotionEvent raw = MotionEvent.obtain(event);
                raw.offsetLocation((float) offsetX(event), (float) offsetY(event));
                tracker.addMovement(raw); raw.recycle();
            }
            if (action == MotionEvent.ACTION_POINTER_DOWN || action == MotionEvent.ACTION_POINTER_UP) {
                int index = event.getActionIndex(), id = event.getPointerId(index);
                boolean up = action == MotionEvent.ACTION_POINTER_UP;
                if (!up && second < 0 && id != first) second = id;
                if (up && (id == first || id == second)) {
                    for (Recognizer recognizer : recognizers)
                        if (recognizer.kind != InteractionCore.PAN) end(recognizer, time, false);
                    first = second = -1;
                }
                rebase(event, up ? index : -1);
                if (!up && pair(event, -1))
                    for (Recognizer recognizer : recognizers)
                        if (recognizer.kind != InteractionCore.PAN) { recognizer.span = lastSpan; recognizer.angle = lastAngle; }
                locate(event, up ? index : -1);
                if (tracker != null) tracker.clear();
                boolean panning = false;
                for (Recognizer recognizer : recognizers) panning |= recognizer.kind == InteractionCore.PAN && recognizer.active;
                if (!panning) { downX = lastX; downY = lastY; }
                changed();
                return;
            }
            if (action == MotionEvent.ACTION_MOVE) move(event, time);
        }
        private void move(MotionEvent event, double time) {
            double[] point = centroid(event, -1, false);
            double cx = point[0], cy = point[1];
            double vx = 0, vy = 0;
            if (tracker != null) {
                tracker.computeCurrentVelocity(1000);
                vx = tracker.getXVelocity(event.getPointerId(0)) / density; vy = tracker.getYVelocity(event.getPointerId(0)) / density;
            }
            boolean paired = pair(event, -1);
            locate(event, -1);
            for (Recognizer recognizer : new ArrayList<>(recognizers)) {
                if (recognizer.done || !live()) continue;
                if (recognizer.kind == InteractionCore.PAN) {
                    boolean starting = !recognizer.active;
                    if (starting) {
                        double dx = Math.abs(cx - downX), dy = Math.abs(cy - downY);
                        if (recognizer.axis == 1 && dy > 12 && dx < 8 || recognizer.axis == 2 && dx > 12 && dy < 8) {
                            recognizer.done = true; recognizer.peer.fail();
                            core.contact(recognizer.input, false, true);
                            continue;
                        }
                        if ((recognizer.axis == 1 ? dx : recognizer.axis == 2 ? dy : Math.hypot(dx, dy)) < 8) continue;
                        if (!activate(recognizer, time, 0)) continue;
                    }
                    double fromX = starting ? downX : lastX, fromY = starting ? downY : lastY;
                    core.move(recognizer.input, (recognizer.axis & 1) != 0 ? cx - fromX : 0, (recognizer.axis & 2) != 0 ? cy - fromY : 0,
                        (recognizer.axis & 1) != 0 ? vx : 0, (recognizer.axis & 2) != 0 ? vy : 0);
                } else if (paired && recognizer.span > 0) {
                    double turn = Math.atan2(Math.sin(lastAngle - recognizer.angle), Math.cos(lastAngle - recognizer.angle));
                    if (!recognizer.active) {
                        double travel = recognizer.kind == InteractionCore.PINCH ? Math.abs(lastSpan - recognizer.span) : Math.abs(turn) * lastSpan / 2;
                        if (travel < 8 || !activate(recognizer, time, recognizer.kind == InteractionCore.PINCH ? 1 : 0)) continue;
                    }
                    if (recognizer.kind == InteractionCore.PINCH) {
                        double factor = lastSpan / recognizer.span;
                        recognizer.total *= factor;
                        recognizer.track.add(time, recognizer.total);
                        core.pinch(recognizer.input, factor, recognizer.track.velocity(time));
                    } else {
                        double degrees = turn * 180 / Math.PI;
                        recognizer.total += degrees;
                        recognizer.track.add(time, recognizer.total);
                        core.rotate(recognizer.input, degrees, recognizer.track.velocity(time));
                    }
                    recognizer.span = lastSpan; recognizer.angle = lastAngle;
                }
            }
            lastX = cx; lastY = cy;
            changed();
        }
        private boolean activate(Recognizer recognizer, double time, double initial) {
            boolean ready = recognizer.peer.request(() -> {});
            if (!ready || recognizer.done) return false;
            recognizer.active = true;
            recognizer.total = initial;
            recognizer.track.reset(time, initial);
            ViewParent parent = surface.getParent();
            if (parent != null) parent.requestDisallowInterceptTouchEvent(true);
            core.begin(recognizer.input);
            return true;
        }
        private void end(Recognizer recognizer, double time, boolean cancelled) {
            if (recognizer.done) return;
            recognizer.done = true;
            if (cancelled) recognizer.peer.fail(); else recognizer.peer.finish();
            if (!recognizer.active) {
                if (recognizer.kind == InteractionCore.PAN) core.contact(recognizer.input, false, cancelled);
                return;
            }
            recognizer.active = false;
            if (recognizer.kind == InteractionCore.PAN) {
                double vx = 0, vy = 0;
                if (tracker != null && !cancelled) {
                    tracker.computeCurrentVelocity(1000);
                    vx = tracker.getXVelocity() / density; vy = tracker.getYVelocity() / density;
                }
                core.end(recognizer.input, (recognizer.axis & 1) != 0 ? vx : 0, (recognizer.axis & 2) != 0 ? vy : 0, cancelled);
            } else core.end(recognizer.input, cancelled ? 0 : recognizer.track.velocity(time), 0, cancelled);
        }
        @Override public void after(MotionEvent event) {
            int action = event.getActionMasked();
            if (action == MotionEvent.ACTION_UP) finish(event.getEventTime(), false);
            else if (action == MotionEvent.ACTION_CANCEL) finish(event.getEventTime(), true);
        }
        private void finish(double time, boolean cancelled) {
            if (!contact) return;
            contact = false;
            for (Recognizer recognizer : recognizers) end(recognizer, time, cancelled || !enabled);
            if (tracker != null) { tracker.recycle(); tracker = null; }
            ViewParent parent = surface.getParent();
            if (parent != null) parent.requestDisallowInterceptTouchEvent(false);
            first = second = -1;
            changed();
        }
        @Override public void cancel() { finish(android.os.SystemClock.uptimeMillis(), true); }
        void dispose() {
            if (released) return;
            cancel();
            released = true;
            for (Recognizer recognizer : recognizers) recognizer.peer.dispose();
            if (surface.getOwner() == this) surface.setOwner(replaced);
        }
    }

    /** Observes contact on any view without taking it from the view or its existing listener. */
    private final class Press implements View.OnTouchListener {
        private final int input;
        private final View view;
        private final View.OnTouchListener previous;
        final GesturePeer peer;
        private boolean released, down;
        Press(int input, View view, View.OnTouchListener previous) {
            this.input = input; this.view = view; this.previous = previous;
            peer = new GesturePeer(this::lift);
            view.setOnTouchListener(this);
        }
        private void lift() {
            if (!down) return;
            down = false;
            if (!disposed) { core.press(input, false); changed(); }
        }
        void cancel() { if (down) { peer.fail(); lift(); } }
        @Override public boolean onTouch(View target, MotionEvent event) {
            if (!released && live()) {
                int action = event.getActionMasked();
                if (action == MotionEvent.ACTION_DOWN) { peer.begin(event.getDownTime()); down = true; core.press(input, true); changed(); }
                else if (action == MotionEvent.ACTION_UP && down) { peer.request(peer::finish); lift(); }
                else if (action == MotionEvent.ACTION_CANCEL) cancel();
            }
            boolean handled = previous != null && previous.onTouch(target, event);
            if (!handled) target.onTouchEvent(event);
            return true;
        }
        void dispose() {
            if (released) return;
            released = true;
            peer.dispose();
            view.setOnTouchListener(previous);
        }
    }
}
