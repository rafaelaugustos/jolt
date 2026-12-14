package org.rafaelaugusto.jolt;

/**
 * Interaction executor, a port of src/core/interaction-core.ts. It reads the packed program
 * from compileInteraction (layout in benchmarks/interaction-program.md), takes input and
 * app-set targets from the adapter, steps springs on the adapter's frame clock and queues
 * only declared events. No Android dependency, so host tests run it.
 */
public final class InteractionCore {
    static final double REST_DELTA = 0.001, REST_SPEED = 0.01;
    static final int FORMAT = 2;
    private static final int CHANNEL = 0, DRAG = 1, SPRING = 2, PROGRAM = 3;
    static final int PAN = 0, PRESS = 1, PINCH = 2, ROTATE = 3;

    final int inputCount, nodeCount, eventCount;
    private final int[] inputKind, inputAxis;
    private final boolean[] active, touching;
    private final double[] translation, pointer, speed, scale, rotation;

    private final int[] kind, source, channel, axis, dismissEvent, releaseEvent, settleEvent, crossEvent, crossNode, crossDirection;
    private final boolean[] fromPointer;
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
    private final boolean[] held, moving, interrupted, jumped, settling;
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
        if (next() != FORMAT) throw new IllegalArgumentException("The interaction program has an unknown format");
        inputCount = (int) next(); nodeCount = (int) next();
        int crossings = (int) next(); eventCount = (int) next();
        int motions = (int) next();
        if (inputCount < 0 || nodeCount < 0 || crossings < 0 || eventCount < 0 || motions < 0) throw new IllegalArgumentException("Invalid interaction program");
        inputKind = new int[inputCount]; inputAxis = new int[inputCount];
        active = new boolean[inputCount]; touching = new boolean[inputCount];
        translation = new double[inputCount * 2]; pointer = new double[inputCount * 2]; speed = new double[inputCount * 2];
        scale = new double[inputCount]; rotation = new double[inputCount];
        for (int i = 0; i < inputCount; i++) {
            inputKind[i] = (int) next(); inputAxis[i] = (int) next(); scale[i] = 1;
            if (inputKind[i] < PAN || inputKind[i] > ROTATE) throw new IllegalArgumentException("The interaction program has an unknown input");
        }
        int n = nodeCount;
        kind = new int[n]; source = new int[n]; channel = new int[n]; axis = new int[n]; dismissEvent = new int[n];
        releaseEvent = new int[n]; settleEvent = new int[n]; fromPointer = new boolean[n];
        min = new double[n]; max = new double[n]; rubberband = new double[n]; stiffness = new double[n]; damping = new double[n];
        mass = new double[n]; projection = new double[n]; snaps = new double[n][];
        hasSmaller = new boolean[n]; hasLarger = new boolean[n]; smaller = new double[n]; larger = new double[n];
        dismissDistance = new double[n]; dismissVelocity = new double[n];
        sources = new int[n][]; op = new int[n][]; a = new int[n][]; b = new int[n][]; stops = new int[n][];
        clamp = new boolean[n][]; constant = new double[n][]; slotValue = new double[n][]; slotVelocity = new double[n][];
        mapInput = new double[n][][]; mapOutput = new double[n][][];
        state = new SpringState[n]; target = new double[n]; start = new double[n]; finger = new double[n];
        extent = new double[n]; resume = new double[n];
        held = new boolean[n]; moving = new boolean[n]; interrupted = new boolean[n]; jumped = new boolean[n]; settling = new boolean[n];
        for (int i = 0; i < n; i++) {
            kind[i] = (int) next(); source[i] = -1; channel[i] = -1; mass[i] = 1;
            dismissEvent[i] = -1; releaseEvent[i] = -1; settleEvent[i] = -1;
            snaps[i] = new double[0]; sources[i] = new int[0];
            double initial = 0; boolean hasInitial = true;
            if (kind[i] == CHANNEL) {
                source[i] = index(next(), inputCount); channel[i] = (int) next();
                if (channel[i] == 8) initial = 1;
            } else if (kind[i] == DRAG) {
                source[i] = index(next(), inputCount); axis[i] = (int) next();
                int input = inputKind[source[i]];
                if (input == PRESS || input == PAN && axis[i] != 0 && axis[i] != 1 || input == PINCH && axis[i] != 2 || input == ROTATE && axis[i] != 3)
                    throw new IllegalArgumentException("A drag value does not match its input");
                fromPointer[i] = next() != 0; initial = next();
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
        for (int i = 0; i < motions; i++) {
            int event = index(next(), eventCount), node = index(next(), nodeCount);
            double when = next();
            if (kind[node] != DRAG || when != 0 && when != 1) throw new IllegalArgumentException("A release or settle event needs a drag value");
            if (when == 0) releaseEvent[node] = event; else settleEvent[node] = event;
        }
        if (at != data.length) throw new IllegalArgumentException("The interaction program has extra data");
    }

    int inputKind(int input) { return inputKind[input]; }
    int inputAxis(int input) { return inputAxis[input]; }
    boolean isDrag(int node) { return node >= 0 && node < nodeCount && kind[node] == DRAG; }
    public double value(int node) { return state[node].position; }
    public double velocity(int node) { return state[node].velocity; }
    public void setReduced(boolean value) { reduced = value; }
    boolean reduced() { return reduced; }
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

    private void channels(int input) {
        double vx = speed[input * 2], vy = speed[input * 2 + 1];
        for (int i = 0; i < nodeCount; i++) {
            if (kind[i] != CHANNEL || source[i] != input) continue;
            double tx = translation[input * 2], ty = translation[input * 2 + 1];
            double px = pointer[input * 2], py = pointer[input * 2 + 1];
            switch (channel[i]) {
                case 0: set(i, tx, vx); break;
                case 1: set(i, ty, vy); break;
                case 2: set(i, vx, 0); break;
                case 3: set(i, vy, 0); break;
                case 4: set(i, active[input] ? 1 : 0, 0); break;
                case 5: set(i, touching[input] ? 1 : 0, 0); break;
                case 6: set(i, px, vx); break;
                case 7: set(i, py, vy); break;
                case 8: set(i, scale[input], vx); break;
                case 9: set(i, vx, 0); break;
                case 10: set(i, rotation[input], vx); break;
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
    private boolean follows(int node, int input) { return kind[node] == DRAG && source[node] == input; }
    private double pointed(int node) { return pointer[source[node] * 2 + axis[node]]; }

    /** Where the pointer is on a pan's view, from its top-left corner; reported before contact and every move. */
    public void locate(int input, double x, double y) {
        if (input < 0 || input >= inputCount || inputKind[input] != PAN) return;
        pointer[input * 2] = x; pointer[input * 2 + 1] = y;
        for (int i = 0; i < nodeCount; i++) {
            if (!follows(i, input) || !jumped[i] || held[i]) continue;
            extent[i] = extentOf(i);
            finger[i] = pointed(i);
            double position = resist(i, finger[i]);
            set(i, position, 0);
            target[i] = position;
        }
        channels(input);
        detect();
    }

    public void press(int input, boolean down) {
        if (input < 0 || input >= inputCount || inputKind[input] != PRESS || touching[input] == down) return;
        touching[input] = down;
        channels(input);
        detect();
    }

    public void contact(int input, boolean down, boolean cancelled) {
        if (input < 0 || input >= inputCount) return;
        if (inputKind[input] == PRESS) { press(input, down); return; }
        if (down) {
            if (touching[input]) return;
            touching[input] = true;
            for (int i = 0; i < nodeCount; i++) {
                if (!follows(i, input)) continue;
                if (fromPointer[i]) {
                    interrupted[i] = false; jumped[i] = true; settling[i] = false;
                    resume[i] = start[i] = state[i].position;
                    extent[i] = extentOf(i);
                    finger[i] = pointed(i);
                    state[i].position = resist(i, finger[i]);
                } else {
                    interrupted[i] = moving[i] && !held[i];
                    resume[i] = target[i];
                }
                state[i].velocity = 0; target[i] = state[i].position; moving[i] = false;
            }
        } else {
            if (!touching[input]) return;
            touching[input] = false;
            if (active[input]) return;
            for (int i = 0; i < nodeCount; i++) {
                if (!follows(i, input)) continue;
                if (jumped[i]) {
                    jumped[i] = false; moving[i] = true; settling[i] = true;
                    if (cancelled) target[i] = resume[i];
                    else {
                        target[i] = release(i, 0);
                        if (releaseEvent[i] >= 0) push(releaseEvent[i], target[i]);
                    }
                    continue;
                }
                if (!interrupted[i]) continue;
                interrupted[i] = false; target[i] = resume[i]; moving[i] = true;
            }
        }
        detect();
    }

    public void begin(int input) {
        if (input < 0 || input >= inputCount || inputKind[input] == PRESS || active[input]) return;
        active[input] = true; touching[input] = true;
        translation[input * 2] = translation[input * 2 + 1] = 0;
        speed[input * 2] = speed[input * 2 + 1] = 0;
        scale[input] = 1; rotation[input] = 0;
        for (int i = 0; i < nodeCount; i++) {
            if (!follows(i, input)) continue;
            double position = state[i].position;
            held[i] = true; moving[i] = true; interrupted[i] = false; settling[i] = false; state[i].velocity = 0;
            extent[i] = extentOf(i);
            if (jumped[i]) {
                jumped[i] = false; start[i] = resume[i]; finger[i] = pointed(i); target[i] = position;
                continue;
            }
            start[i] = position;
            double edge = Math.max(min[i], Math.min(max[i], position)), over = position - edge;
            if (over == 0 || rubberband[i] <= 0) finger[i] = rubberband[i] <= 0 ? edge : position;
            else {
                extent[i] = Math.max(extent[i], 2 * Math.abs(over) / rubberband[i]);
                double distance = Math.abs(over) / (rubberband[i] - Math.abs(over) / extent[i]);
                finger[i] = edge + (over > 0 ? distance : -distance);
            }
            target[i] = position;
        }
        channels(input);
        detect();
    }

    public void move(int input, double dx, double dy, double vx, double vy) {
        if (input < 0 || input >= inputCount || inputKind[input] != PAN || !active[input]) return;
        translation[input * 2] += dx; translation[input * 2 + 1] += dy;
        speed[input * 2] = vx; speed[input * 2 + 1] = vy;
        for (int i = 0; i < nodeCount; i++) {
            if (!follows(i, input) || !held[i]) continue;
            finger[i] = fromPointer[i] ? pointed(i) : finger[i] + (axis[i] == 0 ? dx : dy);
            double position = resist(i, finger[i]);
            set(i, position, axis[i] == 0 ? vx : vy);
            target[i] = position;
        }
        channels(input);
        detect();
    }

    /** Pinch scale change since the last call, as a factor, with the pinch velocity in scale/s. */
    public void pinch(int input, double factor, double velocity) {
        if (input < 0 || input >= inputCount || inputKind[input] != PINCH || !active[input]) return;
        if (!(factor > 0) || !Double.isFinite(factor)) return;
        scale[input] *= factor;
        speed[input * 2] = velocity; speed[input * 2 + 1] = 0;
        for (int i = 0; i < nodeCount; i++) {
            if (!follows(i, input) || !held[i]) continue;
            finger[i] *= factor;
            double position = resist(i, finger[i]);
            set(i, position, velocity * finger[i] / scale[input]);
            target[i] = position;
        }
        channels(input);
        detect();
    }

    /** Rotation since the last call in degrees, with the rotation velocity in degrees/s. */
    public void rotate(int input, double degrees, double velocity) {
        if (input < 0 || input >= inputCount || inputKind[input] != ROTATE || !active[input]) return;
        rotation[input] += degrees;
        speed[input * 2] = velocity; speed[input * 2 + 1] = 0;
        for (int i = 0; i < nodeCount; i++) {
            if (!follows(i, input) || !held[i]) continue;
            finger[i] += degrees;
            double position = resist(i, finger[i]);
            set(i, position, velocity);
            target[i] = position;
        }
        channels(input);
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
        if (inputKind[input] == PRESS) { press(input, false); return; }
        if (!active[input]) { contact(input, false, cancelled); return; }
        active[input] = false; touching[input] = false;
        int type = inputKind[input];
        for (int i = 0; i < nodeCount; i++) {
            if (!follows(i, input) || !held[i]) continue;
            held[i] = false; moving[i] = true; settling[i] = true;
            double velocity = cancelled ? 0 : type == PINCH ? vx * finger[i] / scale[input] : axis[i] == 1 ? vy : vx;
            target[i] = cancelled ? rest(i, start[i]) : release(i, velocity);
            state[i].velocity = velocity;
            if (!cancelled && releaseEvent[i] >= 0) push(releaseEvent[i], target[i]);
            if (target[i] == state[i].position && velocity == 0) moving[i] = false;
        }
        speed[input * 2] = speed[input * 2 + 1] = 0;
        channels(input);
        detect();
    }

    /** Moves a drag value to `goal` within its bounds with its own spring; a NaN `velocity` keeps the current one. */
    public boolean to(int node, double goal, double velocity, boolean animated) {
        if (node < 0 || node >= nodeCount || kind[node] != DRAG || !Double.isFinite(goal)) return false;
        double clamped = Math.max(min[node], Math.min(max[node], goal));
        held[node] = false; jumped[node] = false; interrupted[node] = false; settling[node] = true; target[node] = clamped;
        if (!animated) { set(node, clamped, 0); moving[node] = false; }
        else {
            if (Double.isFinite(velocity)) state[node].velocity = velocity;
            moving[node] = state[node].position != clamped || state[node].velocity != 0;
        }
        detect();
        return true;
    }

    public void cancel() {
        for (int input = 0; input < inputCount; input++) {
            if (inputKind[input] == PRESS) press(input, false);
            else if (active[input]) end(input, 0, 0, true);
            else contact(input, false, true);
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
        for (int i = 0; i < nodeCount; i++) {
            if (!settling[i] || moving[i] || held[i] || touching[source[i]]) continue;
            settling[i] = false;
            if (settleEvent[i] >= 0) push(settleEvent[i], state[i].position);
        }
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
