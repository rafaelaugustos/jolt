package org.rafaelaugusto.jolt;

/**
 * Interaction executor, a port of src/core/interaction-core.ts. It reads the packed program
 * from compileInteraction, takes input from the adapter, steps springs on the adapter's frame
 * clock and queues only declared events. No Android dependency, so host tests run it.
 */
public final class InteractionCore {
    static final double REST_DELTA = 0.001, REST_SPEED = 0.01;
    private static final int CHANNEL = 0, DRAG = 1, SPRING = 2, PROGRAM = 3;

    final int inputCount, nodeCount, eventCount;
    private final int[] inputKind, inputAxis;
    private final boolean[] active, touching;
    private final double[] translation;

    private final int[] kind, source, channel, axis, dismissEvent, crossEvent, crossNode, crossDirection;
    private final double[] min, max, rubberband, stiffness, damping, mass, projection;
    private final double[][] snaps;
    private final boolean[] hasSmaller, hasLarger;
    private final double[] smaller, larger, dismissDistance, dismissVelocity;
    private final int[][] sources, op, a, b, stops;
    private final boolean[][] clamp;
    private final double[][] constant, slotValue, slotVelocity;
    private final double[][][] mapInput, mapOutput;
    private final SpringState[] state;
    private final double[] target, start, finger, extent, resume, crossAt, crossLast;
    private final boolean[] held, moving, interrupted;
    private double[] queue = new double[16];
    private int queued;
    private boolean reduced, dirty = true;
    long frames;

    private final double[] data;
    private int at;

    public InteractionCore(String packed) { this(parse(packed)); }

    static double[] parse(String packed) {
        String body = packed.trim();
        if (!body.startsWith("[") || !body.endsWith("]")) throw new IllegalArgumentException("The interaction program must be a JSON number array");
        body = body.substring(1, body.length() - 1).trim();
        if (body.isEmpty()) return new double[0];
        String[] parts = body.split(",");
        double[] result = new double[parts.length];
        for (int i = 0; i < parts.length; i++) result[i] = Double.parseDouble(parts[i].trim());
        return result;
    }

    private double next() {
        if (at >= data.length) throw new IllegalArgumentException("The interaction program is truncated");
        double value = data[at++];
        if (!Double.isFinite(value)) throw new IllegalArgumentException("The interaction program is not finite");
        return value;
    }
    private static int index(double value, int limit) {
        if (value != Math.floor(value) || value < 0 || value >= limit) throw new IllegalArgumentException("The interaction program references a later node");
        return (int) value;
    }

    public InteractionCore(double[] packed) {
        data = packed;
        if (next() != 1) throw new IllegalArgumentException("The interaction program has an unknown format");
        inputCount = (int) next(); nodeCount = (int) next();
        int crossings = (int) next(); eventCount = (int) next();
        if (inputCount < 0 || nodeCount < 0 || crossings < 0 || eventCount < 0) throw new IllegalArgumentException("Invalid interaction program");
        inputKind = new int[inputCount]; inputAxis = new int[inputCount];
        active = new boolean[inputCount]; touching = new boolean[inputCount]; translation = new double[inputCount * 2];
        for (int i = 0; i < inputCount; i++) { inputKind[i] = (int) next(); inputAxis[i] = (int) next(); }
        int n = nodeCount;
        kind = new int[n]; source = new int[n]; channel = new int[n]; axis = new int[n]; dismissEvent = new int[n];
        min = new double[n]; max = new double[n]; rubberband = new double[n]; stiffness = new double[n]; damping = new double[n];
        mass = new double[n]; projection = new double[n]; snaps = new double[n][];
        hasSmaller = new boolean[n]; hasLarger = new boolean[n]; smaller = new double[n]; larger = new double[n];
        dismissDistance = new double[n]; dismissVelocity = new double[n];
        sources = new int[n][]; op = new int[n][]; a = new int[n][]; b = new int[n][]; stops = new int[n][];
        clamp = new boolean[n][]; constant = new double[n][]; slotValue = new double[n][]; slotVelocity = new double[n][];
        mapInput = new double[n][][]; mapOutput = new double[n][][];
        state = new SpringState[n]; target = new double[n]; start = new double[n]; finger = new double[n];
        extent = new double[n]; resume = new double[n];
        held = new boolean[n]; moving = new boolean[n]; interrupted = new boolean[n];
        for (int i = 0; i < n; i++) {
            kind[i] = (int) next(); source[i] = -1; channel[i] = -1; mass[i] = 1; dismissEvent[i] = -1;
            snaps[i] = new double[0]; sources[i] = new int[0];
            double initial = 0; boolean hasInitial = true;
            if (kind[i] == CHANNEL) {
                source[i] = index(next(), inputCount); channel[i] = (int) next();
            } else if (kind[i] == DRAG) {
                source[i] = index(next(), inputCount); axis[i] = (int) next(); initial = next();
                min[i] = next(); max[i] = next(); rubberband[i] = next();
                stiffness[i] = next(); damping[i] = next(); mass[i] = next(); projection[i] = next();
                double count = next();
                if (count < 0 || count > 1024) throw new IllegalArgumentException("Invalid snap count");
                snaps[i] = new double[(int) count];
                for (int s = 0; s < snaps[i].length; s++) snaps[i][s] = next();
                double event = next();
                if (event >= 0) {
                    dismissEvent[i] = index(event, eventCount);
                    hasSmaller[i] = next() != 0; smaller[i] = next();
                    hasLarger[i] = next() != 0; larger[i] = next();
                    dismissDistance[i] = next(); dismissVelocity[i] = next();
                }
            } else if (kind[i] == SPRING) {
                source[i] = index(next(), i); hasInitial = next() != 0; initial = next();
                stiffness[i] = next(); damping[i] = next(); mass[i] = next();
            } else if (kind[i] == PROGRAM) {
                double count = next();
                if (count < 0 || count > 1024) throw new IllegalArgumentException("Invalid program sources");
                sources[i] = new int[(int) count];
                for (int s = 0; s < sources[i].length; s++) sources[i][s] = index(next(), i);
                double length = next();
                if (length < 1 || length > 1024) throw new IllegalArgumentException("A scalar program needs 1-1024 nodes");
                int size = (int) length;
                op[i] = new int[size]; a[i] = new int[size]; b[i] = new int[size]; stops[i] = new int[size];
                clamp[i] = new boolean[size]; constant[i] = new double[size];
                slotValue[i] = new double[size]; slotVelocity[i] = new double[size];
                mapInput[i] = new double[size][]; mapOutput[i] = new double[size][];
                for (int s = 0; s < size; s++) {
                    op[i][s] = (int) next(); double ai = next(), bi = next(); constant[i][s] = next();
                    if (op[i][s] == 2) {
                        double count2 = next();
                        clamp[i][s] = next() != 0;
                        if (count2 < 2 || count2 > 1024) throw new IllegalArgumentException("A scalar map needs two stops");
                        stops[i][s] = (int) count2;
                        mapInput[i][s] = new double[stops[i][s]]; mapOutput[i][s] = new double[stops[i][s]];
                        for (int p = 0; p < stops[i][s]; p++) mapInput[i][s][p] = next();
                        for (int p = 0; p < stops[i][s]; p++) mapOutput[i][s][p] = next();
                    }
                    if (op[i][s] < 0 || op[i][s] > 13) throw new IllegalArgumentException("Unknown scalar operation");
                    a[i][s] = op[i][s] == 1 ? (int) ai : index(ai, op[i][s] == 0 ? sources[i].length : s);
                    b[i][s] = bi >= 0 ? index(bi, s) : -1;
                }
            } else throw new IllegalArgumentException("The interaction program has an unknown node");
            double position = kind[i] == SPRING && !hasInitial ? state[source[i]].position : initial;
            state[i] = new SpringState(position, 0);
            target[i] = start[i] = finger[i] = resume[i] = position;
            if (kind[i] == PROGRAM) evaluate(i);
        }
        crossEvent = new int[crossings]; crossNode = new int[crossings]; crossDirection = new int[crossings];
        crossAt = new double[crossings]; crossLast = new double[crossings];
        for (int i = 0; i < crossings; i++) {
            crossEvent[i] = index(next(), eventCount); crossNode[i] = index(next(), nodeCount);
            crossAt[i] = next(); crossDirection[i] = (int) next();
            crossLast[i] = state[crossNode[i]].position;
        }
        if (at != data.length) throw new IllegalArgumentException("The interaction program has extra data");
    }

    int inputKind(int input) { return inputKind[input]; }
    int inputAxis(int input) { return inputAxis[input]; }
    public double value(int node) { return state[node].position; }
    public double velocity(int node) { return state[node].velocity; }
    public void setReduced(boolean value) { reduced = value; }
    public boolean isMoving() {
        if (dirty) return true;
        for (boolean value : moving) if (value) return true;
        for (boolean value : active) if (value) return true;
        return false;
    }
    /** Events since the last drain as [event, value] pairs. */
    public double[] drain() {
        double[] result = java.util.Arrays.copyOf(queue, queued);
        queued = 0;
        return result;
    }
    private void push(int event, double value) {
        if (queued + 2 > queue.length) queue = java.util.Arrays.copyOf(queue, queue.length * 2);
        queue[queued++] = event; queue[queued++] = value;
    }
    private void set(int node, double value, double velocity) { state[node].position = value; state[node].velocity = velocity; }

    private void channels(int input, double vx, double vy) {
        for (int i = 0; i < nodeCount; i++) {
            if (kind[i] != CHANNEL || source[i] != input) continue;
            double tx = translation[input * 2], ty = translation[input * 2 + 1];
            switch (channel[i]) {
                case 0: set(i, tx, vx); break;
                case 1: set(i, ty, vy); break;
                case 2: set(i, vx, 0); break;
                case 3: set(i, vy, 0); break;
                case 4: set(i, active[input] ? 1 : 0, 0); break;
                case 5: set(i, touching[input] ? 1 : 0, 0); break;
                default: break;
            }
        }
    }
    private void detect() { dirty = true; scan(); }

    private double extentOf(int node) {
        double span = max[node] - min[node];
        return span > 0 && span < 1e8 ? span : 200;
    }
    private double resist(int node, double value) {
        double edge = Math.max(min[node], Math.min(max[node], value));
        if (rubberband[node] <= 0) return edge;
        double distance = value - edge;
        return edge + (distance * rubberband[node]) / (1 + Math.abs(distance) / extent[node]);
    }

    public void press(int input, boolean down) {
        if (input < 0 || input >= inputCount || inputKind[input] != 1 || touching[input] == down) return;
        touching[input] = down;
        channels(input, 0, 0);
        detect();
    }

    public void contact(int input, boolean down) {
        if (input < 0 || input >= inputCount) return;
        if (inputKind[input] != 0) { press(input, down); return; }
        if (down) {
            if (touching[input]) return;
            touching[input] = true;
            for (int i = 0; i < nodeCount; i++) {
                if (kind[i] != DRAG || source[i] != input) continue;
                interrupted[i] = moving[i] && !held[i];
                resume[i] = target[i];
                state[i].velocity = 0; target[i] = state[i].position; moving[i] = false;
            }
        } else {
            if (!touching[input]) return;
            touching[input] = false;
            if (active[input]) return;
            for (int i = 0; i < nodeCount; i++) {
                if (kind[i] != DRAG || source[i] != input || !interrupted[i]) continue;
                interrupted[i] = false; target[i] = resume[i]; moving[i] = true;
            }
        }
        detect();
    }

    public void begin(int input) {
        if (input < 0 || input >= inputCount || inputKind[input] != 0 || active[input]) return;
        active[input] = true; touching[input] = true;
        translation[input * 2] = translation[input * 2 + 1] = 0;
        for (int i = 0; i < nodeCount; i++) {
            if (kind[i] != DRAG || source[i] != input) continue;
            double position = state[i].position;
            held[i] = true; moving[i] = true; interrupted[i] = false; state[i].velocity = 0;
            start[i] = position; extent[i] = extentOf(i);
            double edge = Math.max(min[i], Math.min(max[i], position)), over = position - edge;
            if (over == 0 || rubberband[i] <= 0) finger[i] = rubberband[i] <= 0 ? edge : position;
            else {
                extent[i] = Math.max(extent[i], 2 * Math.abs(over) / rubberband[i]);
                double distance = Math.abs(over) / (rubberband[i] - Math.abs(over) / extent[i]);
                finger[i] = edge + (over > 0 ? distance : -distance);
            }
            target[i] = position;
        }
        channels(input, 0, 0);
        detect();
    }

    public void move(int input, double dx, double dy, double vx, double vy) {
        if (input < 0 || input >= inputCount || !active[input]) return;
        translation[input * 2] += dx; translation[input * 2 + 1] += dy;
        for (int i = 0; i < nodeCount; i++) {
            if (kind[i] != DRAG || source[i] != input) continue;
            finger[i] += axis[i] == 0 ? dx : dy;
            double position = resist(i, finger[i]);
            set(i, position, axis[i] == 0 ? vx : vy);
            target[i] = position;
        }
        channels(input, vx, vy);
        detect();
    }

    private double rest(int node, double from) {
        double[] list = snaps[node];
        if (list.length == 0) return Math.max(min[node], Math.min(max[node], from));
        double best = list[0];
        for (double stop : list) if (Math.abs(stop - from) < Math.abs(best - from)) best = stop;
        return best;
    }
    private boolean far(int node, double past, double speed) {
        return (dismissDistance[node] >= 0 && past >= dismissDistance[node]) ||
               (dismissVelocity[node] >= 0 && speed >= dismissVelocity[node] && past >= 0);
    }
    private double release(int node, double velocity) {
        double position = state[node].position;
        if (dismissEvent[node] >= 0) {
            double low = start[node], high = start[node];
            if (snaps[node].length > 0) {
                low = high = snaps[node][0];
                for (double stop : snaps[node]) { low = Math.min(low, stop); high = Math.max(high, stop); }
            }
            Double to = null;
            if (hasLarger[node] && far(node, position - high, velocity)) to = larger[node];
            else if (hasSmaller[node] && far(node, low - position, -velocity)) to = smaller[node];
            if (to != null) { push(dismissEvent[node], to); return to; }
        }
        return rest(node, position + velocity * projection[node]);
    }

    public void end(int input, double vx, double vy, boolean cancelled) {
        if (input < 0 || input >= inputCount) return;
        if (!active[input]) { contact(input, false); return; }
        active[input] = false; touching[input] = false;
        for (int i = 0; i < nodeCount; i++) {
            if (kind[i] != DRAG || source[i] != input) continue;
            held[i] = false; moving[i] = true;
            double velocity = cancelled ? 0 : axis[i] == 0 ? vx : vy;
            target[i] = cancelled ? rest(i, start[i]) : release(i, velocity);
            state[i].velocity = velocity;
            if (target[i] == state[i].position && velocity == 0) moving[i] = false;
        }
        channels(input, 0, 0);
        detect();
    }

    public void cancel() {
        for (int input = 0; input < inputCount; input++) {
            if (inputKind[input] == 0) { if (active[input]) end(input, 0, 0, true); else contact(input, false); }
            else press(input, false);
        }
    }

    private void evaluate(int node) {
        boolean anyMoving = false;
        double[] values = slotValue[node], speeds = slotVelocity[node];
        for (int i = 0; i < values.length; i++) {
            int code = op[node][i], ai = a[node][i], bi = b[node][i];
            boolean reads = code != 0 && code != 1;
            double x = reads ? values[ai] : 0, xv = reads ? speeds[ai] : 0;
            double y = bi >= 0 ? values[bi] : 0, yv = bi >= 0 ? speeds[bi] : 0;
            double value = 0, velocity = 0;
            switch (code) {
                case 0: { int from = sources[node][ai]; value = state[from].position; velocity = state[from].velocity; anyMoving |= moving[from]; break; }
                case 1: value = constant[node][i]; break;
                case 2: {
                    double[] in = mapInput[node][i], out = mapOutput[node][i];
                    int last = in.length - 1;
                    if (clamp[node][i] && x <= in[0]) value = out[0];
                    else if (clamp[node][i] && x >= in[last]) value = out[last];
                    else {
                        int k = 0;
                        while (k < last - 1 && x > in[k + 1]) k++;
                        double slope = (out[k + 1] - out[k]) / (in[k + 1] - in[k]);
                        value = out[k] + (x - in[k]) * slope; velocity = xv * slope;
                    }
                    break;
                }
                case 3: value = x + y; velocity = xv + yv; break;
                case 4: value = x - y; velocity = xv - yv; break;
                case 5: value = x * y; velocity = xv * y + x * yv; break;
                case 6: if (y != 0) { value = x / y; velocity = (xv * y - x * yv) / (y * y); } break;
                case 7: value = Math.min(x, y); velocity = x < y ? xv : x > y ? yv : 0; break;
                case 8: value = Math.max(x, y); velocity = x > y ? xv : x < y ? yv : 0; break;
                case 9: { double maximum = constant[node][i]; value = Math.min(maximum, Math.max(y, x)); velocity = x <= y || x >= maximum ? 0 : xv; break; }
                case 10: value = Math.abs(x); velocity = (x < 0 ? -1 : x > 0 ? 1 : 0) * xv; break;
                case 11: value = Math.sin(x); velocity = Math.cos(x) * xv; break;
                case 12: value = Math.cos(x); velocity = -Math.sin(x) * xv; break;
                case 13: value = xv; break;
                default: break;
            }
            speeds[i] = Double.isFinite(value) && Double.isFinite(velocity) ? velocity : 0;
            values[i] = Double.isFinite(value) ? value : 0;
        }
        set(node, values[values.length - 1], speeds[values.length - 1]);
        moving[node] = anyMoving;
    }

    private void advance(int node, double seconds) {
        int type = kind[node];
        if (type == CHANNEL) return;
        if (type == PROGRAM) { evaluate(node); return; }
        if (type == DRAG && held[node]) return;
        double goal = type == SPRING ? state[source[node]].position : target[node];
        boolean following = type == SPRING && moving[source[node]];
        if (type == DRAG && !moving[node]) return;
        SpringState current = state[node];
        if (reduced) { current.position = goal; current.velocity = 0; }
        else current.advance(goal, stiffness[node], damping[node], mass[node], seconds);
        boolean rest = Math.abs(current.position - goal) <= REST_DELTA && Math.abs(current.velocity) <= REST_SPEED;
        if (rest && !following) { current.position = goal; current.velocity = 0; }
        moving[node] = following || !rest;
    }

    /** Advance one frame of `seconds`, in the same 1/240 s substeps as live springs. */
    public boolean step(double seconds) {
        frames++; dirty = false;
        double remaining = Math.max(0, seconds);
        if (remaining <= 1e-9) for (int i = 0; i < nodeCount; i++) advance(i, 0);
        while (remaining > 1e-9) {
            double dt = Math.min(remaining, 1.0 / 240);
            remaining -= dt;
            for (int i = 0; i < nodeCount; i++) advance(i, dt);
        }
        scan();
        return isMoving();
    }

    private void scan() {
        for (int i = 0; i < crossEvent.length; i++) {
            double value = state[crossNode[i]].position, last = crossLast[i], at = crossAt[i];
            boolean up = last < at && value >= at, down = last > at && value <= at;
            if ((crossDirection[i] >= 0 && up) || (crossDirection[i] <= 0 && down)) push(crossEvent[i], value);
            crossLast[i] = value;
        }
    }
}
