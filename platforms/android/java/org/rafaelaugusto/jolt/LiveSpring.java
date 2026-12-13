package org.rafaelaugusto.jolt;

import android.os.SystemClock;
import android.view.Choreographer;
import android.view.View;
import java.lang.ref.WeakReference;
import java.util.ArrayList;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Persistent native follower graph. The frame callback never enters JavaScript. */
public final class LiveSpring {
    private static final ArrayList<LiveSpring> nodes = new ArrayList<>();
    private static boolean scheduled;
    private static long previousFrame;
    private static final Choreographer.FrameCallback clock = new Choreographer.FrameCallback() {
        @Override public void doFrame(long nanos) {
            scheduled = false;
            double now = nanos / 1e6;
            double remaining = previousFrame == 0 ? 1.0 / 120 : Math.min(.064, Math.max(0, (nanos - previousFrame) / 1e9));
            previousFrame = nanos;
            boolean observed = false;
            if (!observers.isEmpty())
                for (FrameObserver observer : observers.toArray(new FrameObserver[0])) observed |= observer.frame(now, remaining);
            // Older nodes precede their followers. Substeps bound chain phase error at 60/120Hz.
            while (remaining > 1e-9) {
                double dt = Math.min(remaining, 1.0 / 240);
                remaining -= dt;
                // An instant node only needs the frame's final time; springs integrate every substep.
                for (int i = 0; i < nodes.size(); i++) {
                    LiveSpring node = nodes.get(i);
                    if (!node.reduced || remaining <= 1e-9) node.step(now - remaining * 1000, dt);
                }
            }
            boolean active = observed;
            for (int i = 0; i < nodes.size(); i++) {
                LiveSpring node = nodes.get(i);
                node.apply();
                active |= node.moving || node.layersMoving(now);
            }
            if (active) schedule(); else previousFrame = 0;
        }
    };
    /** Native executors that step on this clock before its nodes apply. */
    public interface FrameObserver { boolean frame(double now, double seconds); }
    private static final ArrayList<FrameObserver> observers = new ArrayList<>();
    static void observe(FrameObserver observer) { if (!observers.contains(observer)) observers.add(observer); wakeClock(); }
    static void unobserve(FrameObserver observer) { observers.remove(observer); }
    static void wakeClock() { schedule(); }
    private static void schedule() {
        if (scheduled || nodes.isEmpty() && observers.isEmpty()) return;
        scheduled = true;
        Choreographer.getInstance().postFrameCallback(clock);
    }

    private final SpringState state;
    private final double stiffness, damping, mass, restDelta, restSpeed;
    private final ArrayList<Binding> bindings = new ArrayList<>();
    private LiveSpring source;
    private LiveSpring[] graphSources;
    private ScalarProgram graph;
    private double[] graphValues, graphVelocities;
    private Mapping[] sourceMaps = new Mapping[0];
    private static final SampledInput[] NONE = new SampledInput[0];
    private SampledInput[] inputs = NONE;
    private double inputRest;
    private boolean direct = true;
    private double targetValue, dataTime;
    private boolean dataInput;
    private boolean moving, reduced, disposed, paused, inputHeld, sensorInput;

    public LiveSpring(double initial, double stiffness, double damping, double mass,
                      double restDelta, double restSpeed, boolean reduced) {
        state = new SpringState(initial, 0);
        this.stiffness = stiffness; this.damping = damping; this.mass = mass;
        this.restDelta = restDelta; this.restSpeed = restSpeed; this.reduced = reduced;
        targetValue = initial;
        nodes.add(this);
    }
    public double getPosition() { return state.position; }
    public double getVelocity() { return state.velocity; }
    public boolean isMoving() { return moving; }
    public static int activeCount() { return scheduled ? 1 : 0; }
    public static int nodeCount() { return nodes.size(); }

    public void follow(LiveSpring parent, String mappings) {
        if (disposed || parent.disposed || nodes.indexOf(parent) >= nodes.indexOf(this))
            throw new IllegalArgumentException("A spring can only follow an existing live node");
        sourceMaps = maps(mappings);
        source = parent;
        wake();
    }
    public void compute(LiveSpring[] sources, String program) {
        for (LiveSpring parent : sources)
            if (parent == null || parent.disposed || nodes.indexOf(parent) >= nodes.indexOf(this))
                throw new IllegalArgumentException("Scalar inputs must precede their output");
        ScalarProgram next = new ScalarProgram(program, sources.length);
        graphSources = sources.clone(); graphValues = new double[sources.length]; graphVelocities = new double[sources.length]; graph = next;
        wake();
    }
    public void updateInput(String snapshot) {
        if (disposed) return;
        try { inputs = new SampledInput[]{ new SampledInput(new JSONObject(snapshot)) }; }
        catch (JSONException error) { throw new IllegalArgumentException(error); }
        inputRest = 0; sensorInput = false; direct = false;
        wake();
    }
    /** The target is a rest value plus sampled inputs that each keep their own clock. */
    public void setInputs(double rest, String snapshots) {
        if (disposed) return;
        try {
            JSONArray array = new JSONArray(snapshots);
            SampledInput[] next = new SampledInput[array.length()];
            for (int i = 0; i < next.length; i++) next[i] = new SampledInput(array.getJSONObject(i));
            inputs = next;
        } catch (JSONException error) { throw new IllegalArgumentException(error); }
        inputRest = rest; sensorInput = false; direct = false;
        wake();
    }
    private double inputValue(double now) {
        double value = inputRest;
        for (SampledInput input : inputs) value += input.value(now);
        return value;
    }
    private boolean inputMoving(double now) {
        for (SampledInput input : inputs) if (input.running(now)) return true;
        return false;
    }
    public void setDataInput(double value, double velocity) {
        if(disposed || !Double.isFinite(value) || !Double.isFinite(velocity))return;
        dataInput=true; dataTime=SystemClock.uptimeMillis(); sensorInput=true; inputHeld=true; direct=true; inputs=NONE;
        targetValue=value; state.position=value; state.velocity=velocity; moving=velocity!=0; schedule();
    }
    public void setSensorInput(double value) {
        if (disposed || !Double.isFinite(value) || (sensorInput && inputHeld && state.position == value)) return;
        dataInput = false; sensorInput = true; inputHeld = true; direct = true; targetValue = value; inputs = NONE;
        state.position = value; state.velocity = 0; moving = false;
        schedule();
    }
    public void setTarget(double value) {
        if (disposed) return;
        sensorInput = false; direct = true; targetValue = value; inputs = NONE;
        wake();
    }
    public void holdInput(double value, double velocity) {
        if (disposed) return;
        dataInput = false; sensorInput = false; inputHeld = true; direct = true; targetValue = value; inputs = NONE;
        state.position = value; state.velocity = velocity; moving = true;
        apply(); schedule();
    }
    /** Shows a value computed elsewhere, such as an interaction executor; never starts the clock. */
    void drive(double value, double velocity, boolean present) {
        if (disposed) return;
        dataInput = false; sensorInput = true; inputHeld = true; direct = true; inputs = NONE;
        targetValue = value; state.position = value; state.velocity = velocity; moving = false;
        if (present) apply();
    }
    public void releaseInput(double target, double velocity) {
        if (disposed) return;
        inputHeld = false; state.velocity = velocity; setTarget(target);
    }
    public void setReduced(boolean value) { reduced = value; wake(); }
    public void rest() { state.velocity = 0; }
    public void setPaused(boolean value) {
        paused = value;
        if (value) moving = false; else wake();
    }
    private void wake() {
        // Sensor inputs are held data; policy changes must not start an endless frame clock.
        if (disposed || paused || sensorInput) return;
        moving = true;
        if (reduced) { step(SystemClock.uptimeMillis(), 0); apply(); }
        schedule();
    }
    private void step(double now, double dt) {
        if (disposed || paused) return;
        if (inputHeld) {
            if(dataInput && now-dataTime>=100) { state.velocity=0; moving=false; }
            return;
        }
        if (graph != null) {
            boolean active = false;
            for (int i=0; i<graphSources.length; i++) {
                LiveSpring input = graphSources[i];
                graphValues[i] = input.state.position; graphVelocities[i] = input.disposed || input.paused ? 0 : input.state.velocity;
                active |= input.moving;
            }
            graph.evaluate(graphValues, graphVelocities);
            state.position = graph.value(); state.velocity = graph.velocity(); moving = active;
            return;
        }
        double target = source == null ? (direct ? targetValue : inputValue(now)) : map(source.state.position, sourceMaps);
        boolean inputMoving = source == null ? !direct && inputMoving(now) : source.moving;
        if (reduced) {
            state.position = target;
            state.velocity = source == null ? (direct ? 0 : (inputValue(now + .5) - inputValue(now - .5)) * 1000) : mapVelocity(source.state.position, source.state.velocity, sourceMaps);
        }
        else state.advance(target, stiffness, damping, mass, dt);
        boolean rest = Math.abs(state.position - target) <= restDelta && Math.abs(state.velocity) <= restSpeed;
        if (rest && !inputMoving) { state.position = target; state.velocity = 0; }
        moving = inputMoving || !rest;
    }
    public Binding bind(View view, String property, String mappings) {
        if (disposed) throw new IllegalStateException("Spring disposed");
        Binding binding = new Binding(view, property, maps(mappings));
        bindings.add(binding);
        binding.apply();
        return binding;
    }
    public Binding bindImage(ImageEffect effect, String parameter) {
        if (disposed) throw new IllegalStateException("Spring disposed");
        Binding binding=new Binding(effect.targetView(),parameter,new Mapping[0]);
        binding.imageEffect=new WeakReference<>(effect); bindings.add(binding); effect.retainBinding(binding); binding.apply(); return binding;
    }
    private void apply() {
        for (int i = bindings.size() - 1; i >= 0; i--) {
            Binding binding = bindings.get(i);
            if (binding.view.get() == null) bindings.remove(i); else binding.apply();
        }
    }
    private boolean layersMoving(double now) {
        for (int i = 0; i < bindings.size(); i++)
            for (SampledInput layer : bindings.get(i).layers)
                if (layer.running(now)) return true;
        return false;
    }
    public static void sync(View view) {
        for (int i = 0; i < nodes.size(); i++) {
            LiveSpring node = nodes.get(i);
            for (int j = 0; j < node.bindings.size(); j++) {
                Binding binding = node.bindings.get(j);
                if (binding.view.get() == view) binding.apply();
            }
        }
    }
    public void dispose() {
        if (disposed) return;
        disposed = true; moving = false;
        while (!bindings.isEmpty()) bindings.get(bindings.size()-1).cancel();
        nodes.remove(this);
        // A retained child continues from its own state toward the parent's last value.
        for (int i = 0; i < nodes.size(); i++) {
            LiveSpring child = nodes.get(i);
            if (child.source == this) {
                child.source = null;
                child.setTarget(map(state.position, child.sourceMaps));
            }
        }
        source = null; graph = null; graphSources = null; graphValues = graphVelocities = null;
        if (nodes.isEmpty() && observers.isEmpty() && scheduled) {
            Choreographer.getInstance().removeFrameCallback(clock);
            scheduled = false; previousFrame = 0;
        }
    }

    public final class Binding {
        private final WeakReference<View> view;
        private final String property;
        private final Mapping[] mappings;
        private final float density;
        private boolean stopped;
        private WeakReference<ImageEffect> imageEffect;
        private ColorTarget colorTarget;
        private DecorationTarget decorationTarget;
        private SampledInput[] layers = new SampledInput[0];
        Binding(View view, String property, Mapping[] mappings) {
            this.view = new WeakReference<>(view); this.property = property; this.mappings = mappings;
            density = view.getResources().getDisplayMetrics().density;
            if (property.equals("backgroundColor") || property.equals("borderColor") || property.equals("color")) {
                colorTarget = new ColorTarget(view, property.equals("backgroundColor") ? 0 : property.equals("borderColor") ? 1 : 2, (int)(long)getValue());
                if (!colorTarget.isSupported()) throw new IllegalArgumentException("Unsupported live color target");
                if (!property.equals("color") && view.getBackground() == null) view.setBackgroundColor(0);
            } else if (property.startsWith("border")) {
                String[] names={"borderRadius","borderWidth","elevation","translationZ","borderTopLeftRadius","borderTopRightRadius","borderBottomRightRadius","borderBottomLeftRadius","borderTopWidth","borderRightWidth","borderBottomWidth","borderLeftWidth"};
                int channel=-1;for(int i=0;i<names.length;i++)if(names[i].equals(property))channel=i;
                if(channel<0)throw new IllegalArgumentException("Unsupported live decoration "+property);
                decorationTarget = new DecorationTarget(view, channel, (float)getValue()*density, 0);
                if (!decorationTarget.isSupported()) throw new IllegalArgumentException("Unsupported live paint drawable");
                decorationTarget.acquire();
            }
        }
        public double getValue() {
            double value = map(state.position, mappings);
            return property.endsWith("Radius") || property.endsWith("Width") ? Math.max(0, value) : value;
        }
        public void setLayers(String inputs) {
            try {
                JSONArray array = new JSONArray(inputs);
                SampledInput[] next = new SampledInput[array.length()];
                for (int i = 0; i < next.length; i++) next[i] = new SampledInput(array.getJSONObject(i));
                layers = next;
            } catch (JSONException error) { throw new IllegalArgumentException(error); }
            apply(); schedule();
        }
        public void cancel() {
            if (stopped) return;
            stopped = true; bindings.remove(this);
            if(imageEffect!=null){ImageEffect effect=imageEffect.get();if(effect!=null)effect.releaseBinding(this);imageEffect.clear();}
            if (decorationTarget != null) decorationTarget.release();
        }
        private void apply() {
            View target = view.get();
            if (stopped || target == null || !target.isAttachedToWindow()) return;
            double composed = getValue();
            boolean multiply = property.equals("opacity") || property.startsWith("scale");
            double now = SystemClock.uptimeMillis();
            for (SampledInput layer : layers) composed = multiply ? composed * layer.value(now) : composed + layer.value(now);
            float value = (float)composed;
            if(imageEffect != null) { ImageEffect effect=imageEffect.get(); if(effect!=null) effect.setParameter(property,value); return; }
            if(colorTarget != null) { colorTarget.setColor((int)(long)composed);return; }
            if(decorationTarget != null) { decorationTarget.setValue(value*density);return; }
            switch (property) {
                case "x": target.setTranslationX(value * density); break;
                case "y": target.setTranslationY(value * density); break;
                case "scaleX": target.setScaleX(value); break;
                case "scaleY": target.setScaleY(value); break;
                case "rotate": target.setRotation(value); break;
                case "rotateX": target.setRotationX(value); break;
                case "rotateY": target.setRotationY(value); break;
                case "opacity": target.setAlpha(Math.max(0, Math.min(1, value))); break;
                default: throw new IllegalArgumentException("Unsupported live property " + property);
            }
        }
    }
    private static final class Mapping {
        final double[] input, output;
        final boolean clamp;
        final ColorMath.Stop[] colors;
        Mapping(JSONObject json) throws JSONException {
            input = array(json.getJSONArray("input")); output = array(json.getJSONArray("output"));
            clamp = json.getBoolean("clamp");
            colors = json.optBoolean("color") ? new ColorMath.Stop[output.length] : null;
            if (colors != null) for (int i=0; i<colors.length; i++) colors[i]=new ColorMath.Stop((long)output[i]);
        }
        double value(double value) {
            if (clamp && value <= input[0]) return output[0];
            if (clamp && value >= input[input.length - 1]) return output[output.length - 1];
            int index = 0;
            while (index < input.length - 2 && value > input[index + 1]) index++;
            double span = input[index + 1] - input[index];
            double fraction = span > 0 ? (value - input[index]) / span : value < input[index] ? 0 : 1;
            if (colors != null) return ColorMath.mix(colors[index], colors[index+1], fraction);
            return output[index] + (output[index + 1] - output[index]) * fraction;
        }
    }
    private static Mapping[] maps(String json) {
        try {
            JSONArray array = new JSONArray(json);
            Mapping[] result = new Mapping[array.length()];
            for (int i = 0; i < result.length; i++) result[i] = new Mapping(array.getJSONObject(i));
            return result;
        } catch (JSONException error) { throw new IllegalArgumentException(error); }
    }
    private static double map(double value, Mapping[] maps) {
        for (Mapping mapping : maps) value = mapping.value(value);
        return value;
    }
    private static double mapVelocity(double value, double velocity, Mapping[] maps) {
        for (Mapping mapping : maps) {
            if (mapping.colors != null || (mapping.clamp && (value<=mapping.input[0] || value>=mapping.input[mapping.input.length-1]))) velocity=0;
            else {
                int k=0; while(k<mapping.input.length-2 && value>mapping.input[k+1]) k++;
                velocity *= (mapping.output[k+1]-mapping.output[k])/(mapping.input[k+1]-mapping.input[k]);
            }
            value = mapping.value(value);
        }
        return Double.isFinite(velocity)?velocity:0;
    }
    private static double[] array(JSONArray input) throws JSONException {
        double[] result = new double[input.length()];
        for (int i = 0; i < result.length; i++) result[i] = input.getDouble(i);
        return result;
    }
    private static final class SampledInput {
        final double value, anchor, elapsed, duration, delay, repeat, end;
        final double[] values, times;
        final boolean reverse, playing;
        SampledInput(JSONObject json) throws JSONException {
            value = json.getDouble("value");
            anchor = SystemClock.uptimeMillis(); elapsed = json.getDouble("elapsed");
            playing = json.getBoolean("running");
            duration = json.getDouble("duration"); delay = json.getDouble("delay");
            repeat = json.getDouble("repeat"); end = json.getDouble("to");
            reverse = json.getBoolean("reverse");
            values = array(json.getJSONArray("values")); times = array(json.getJSONArray("times"));
        }
        boolean running(double now) { return playing && (repeat < 0 || now - anchor + elapsed < delay + duration * (repeat + 1)); }
        double value(double now) {
            if (!playing || values.length < 2) return value;
            if (!running(now)) return end;
            double time = Math.max(0, now - anchor + elapsed - delay);
            double iteration = Math.floor(time / Math.max(1, duration));
            double progress = (time % Math.max(1, duration)) / Math.max(1, duration);
            if (reverse && iteration % 2 >= 1) progress = 1 - progress;
            int lo = 0, hi = times.length - 1;
            while (lo + 1 < hi) { int mid = (lo + hi) / 2; if (times[mid] <= progress) lo = mid; else hi = mid; }
            double fraction = times[hi] > times[lo] ? (progress - times[lo]) / (times[hi] - times[lo]) : 1;
            return values[lo] + (values[hi] - values[lo]) * Math.max(0, Math.min(1, fraction));
        }
    }
}
