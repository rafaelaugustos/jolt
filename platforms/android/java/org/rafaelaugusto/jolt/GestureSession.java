package org.rafaelaugusto.jolt;

import android.graphics.Rect;
import android.view.GestureDetector;
import android.view.MotionEvent;
import android.view.VelocityTracker;
import android.view.View;
import org.json.JSONObject;
import org.json.JSONException;

/** Native arbitration, pointer rebasing and NestedScrollView consumption. */
public final class GestureSession {
    public interface Listener { void onState(int state, double velocityX, double velocityY); }
    /** Receives the pan natively instead of moving the four live values; used by interaction graphs. */
    public interface Driver {
        void contact(boolean down);
        void begin();
        void move(double dx, double dy, double velocityX, double velocityY);
        void end(double velocityX, double velocityY, boolean cancelled);
    }
    private Driver driver;
    void setDriver(Driver value) { driver = value; }
    private static void hold(LiveSpring node, double value, double velocity) { if (node != null) node.holdInput(value, velocity); }
    private static void release(LiveSpring node) { if (node != null) node.releaseInput(node.getPosition(), 0); }
    private static double position(LiveSpring node) { return node == null ? 0 : node.getPosition(); }
    private final GestureSurface surface;
    private final View scroll;
    private final LiveSpring x, y, scale, rotation;
    private final Listener listener;
    private final GestureDetector taps;
    private final double density, threshold, failOffset;
    private final int axis;
    private final boolean pinch, rotate, tapEnabled, doubleEnabled, contactEvents, replayOnly;
    private double minX, maxX, minY, maxY, minScale, maxScale;
    private double downX, downY, lastX, lastY, lastSpan, lastAngle, velocityX, velocityY, replayRemainder;
    private boolean enabled = true, disposed, active, rejected, fromScroll, contact, ending, panelOwnsVelocity;
    private final boolean manualScroll, previousNested;
    private VelocityTracker velocity;
    private final GesturePeer panPeer = new GesturePeer(this::cancel);
    private final GesturePeer pinchPeer = new GesturePeer(this::cancel);
    private final GesturePeer rotatePeer = new GesturePeer(this::cancel);
    private final GesturePeer tapPeer = new GesturePeer(this::cancel);
    public GesturePeer recognizer(String kind) {
        switch(kind) { case "pan": return panPeer; case "pinch": return pinchPeer;
            case "rotate": return rotatePeer; case "tap": return tapPeer; default: return null; }
    }
    private void tap(int state) { tapPeer.request(() -> { emit(state); tapPeer.finish(); }); }

    public GestureSession(GestureSurface surface, View scroll, LiveSpring x, LiveSpring y, LiveSpring scale, LiveSpring rotation, String options, Listener listener) {
        if (scroll != null && !(scroll instanceof androidx.core.view.NestedScrollingChild3) && !(scroll instanceof android.widget.ListView) && !(scroll instanceof android.widget.HorizontalScrollView))
            throw new IllegalArgumentException("Scroll handoff needs Core ScrollView/ListView or a nested CollectionView");
        this.surface = surface; this.scroll = scroll; this.x = x; this.y = y; this.scale = scale; this.rotation = rotation; this.listener = listener;
        density = surface.getResources().getDisplayMetrics().density;
        try {
            JSONObject config = new JSONObject(options);
            axis = config.getInt("axis"); threshold = config.getDouble("threshold"); failOffset = config.getDouble("failOffset");
            pinch = config.getBoolean("pinch"); rotate = config.getBoolean("rotate");
            tapEnabled = config.getBoolean("tap"); doubleEnabled = config.getBoolean("doubleTap");
            contactEvents = config.optBoolean("contactEvents", false);
            replayOnly = config.optBoolean("replay", false);
            minX = config.getDouble("minX"); maxX = config.getDouble("maxX"); minY = config.getDouble("minY"); maxY = config.getDouble("maxY");
            minScale = config.getDouble("minScale"); maxScale = config.getDouble("maxScale");
        } catch (JSONException error) { throw new IllegalArgumentException(error); }
        manualScroll=scroll instanceof android.widget.HorizontalScrollView;
        previousNested=scroll!=null && scroll.isNestedScrollingEnabled();
        if(scroll!=null && (manualScroll && axis!=1 || scroll instanceof android.widget.ListView && axis!=2))
            throw new IllegalArgumentException("Scroll handoff axis does not match the native widget");
        taps = new GestureDetector(surface.getContext(), new GestureDetector.SimpleOnGestureListener() {
            @Override public boolean onDown(MotionEvent event) { return true; }
            @Override public boolean onSingleTapUp(MotionEvent event) { if (tapEnabled && !doubleEnabled) tap(4); return true; }
            @Override public boolean onSingleTapConfirmed(MotionEvent event) { if (tapEnabled) tap(4); return true; }
            @Override public boolean onDoubleTapEvent(MotionEvent event) { if (event.getActionMasked() == MotionEvent.ACTION_UP) tap(5); return true; }
        });
        if (!doubleEnabled) taps.setOnDoubleTapListener(null);
        if (replayOnly && surface.hasSession())
            throw new IllegalStateException("Replay requires an unowned gesture surface");
        if(scroll!=null && !manualScroll)scroll.setNestedScrollingEnabled(true);
        surface.setSession(this);
    }
    public static boolean supportsContactEvents() { return true; }
    public static boolean supportsScrollAdapters() { return true; }
    public boolean isActive() { return active; }
    boolean intercepts() { return enabled && active && (fromScroll && manualScroll || !fromScroll && !panPeer.isCoordinated() && !pinchPeer.isCoordinated() && !rotatePeer.isCoordinated()); }
    boolean accepts(View target) { return enabled && !disposed && target == scroll; }
    int scrollAxis() { return axis; }
    boolean atStart() { return axis==1?!scroll.canScrollHorizontally(-1):!scroll.canScrollVertically(-1); }
    void childConsumed(int dx,int dy) {
        if((axis==1?dx:dy)!=0) {
            panelOwnsVelocity=false;
            if(active) {
                LiveSpring panel=axis==1?x:y;
                panel.holdInput(panel.getPosition(),0);
            }
        }
    }
    private static double clamp(double value, double min, double max) { return Math.max(min, Math.min(max, value)); }
    private void emit(int state) { if (!disposed && listener != null) listener.onState(state, velocityX, velocityY); }
    private void begin() {
        begin(panPeer);
    }
    private void begin(GesturePeer peer) {
        if (peer.isCoordinated()) peer.request(this::activate); else activate();
    }
    private void activate() {
        if (active || !enabled || disposed) return;
        active = true;
        hold(x, position(x), 0); hold(y, position(y), 0);
        hold(scale, position(scale), 0); hold(rotation, position(rotation), 0);
        if (surface.getParent() != null) surface.getParent().requestDisallowInterceptTouchEvent(true);
        if (driver != null) driver.begin();
        emit(1);
    }
    void before(MotionEvent event) {
        if (replayOnly || !enabled || disposed) return;
        if (!surface.isEnabled()) { cancel(); return; }
        int action = event.getActionMasked();
        if (action == MotionEvent.ACTION_DOWN) {
            cancel(); if (disposed || !enabled) return;
            contact = true; rejected = false; velocityX = velocityY = replayRemainder = 0; panelOwnsVelocity=false;
            for (GesturePeer peer : new GesturePeer[]{panPeer,pinchPeer,rotatePeer,tapPeer}) peer.begin(event.getDownTime());
            velocity = VelocityTracker.obtain();
            fromScroll = false;
            if (scroll != null) {
                Rect bounds = new Rect(); scroll.getDrawingRect(bounds); surface.offsetDescendantRectToMyCoords(scroll, bounds);
                fromScroll = bounds.contains((int)event.getX(), (int)event.getY());
            }
            rebase(event, -1); downX = lastX; downY = lastY;
            if (driver != null) driver.contact(true);
            if (contactEvents) emit(6);
        }
        if (!contact) return;
        if (velocity != null) {
            MotionEvent raw = MotionEvent.obtain(event);
            raw.offsetLocation(event.getRawX() - event.getX(), event.getRawY() - event.getY());
            velocity.addMovement(raw); raw.recycle();
            if (action == MotionEvent.ACTION_UP) {
                velocity.computeCurrentVelocity(1000);
                velocityX = (axis & 1) != 0 ? velocity.getXVelocity(event.getPointerId(0)) / density : 0;
                velocityY = (axis & 2) != 0 ? velocity.getYVelocity(event.getPointerId(0)) / density : 0;
            }
        }
        if (tapEnabled || doubleEnabled) taps.onTouchEvent(event);
        if (disposed || !enabled) return;
        if (action == MotionEvent.ACTION_POINTER_DOWN || action == MotionEvent.ACTION_POINTER_UP) {
            rebase(event, action == MotionEvent.ACTION_POINTER_UP ? event.getActionIndex() : -1);
            if (!active) { downX = lastX; downY = lastY; }
            if (velocity != null) velocity.clear();
            if (!fromScroll && (pinch || rotate) && event.getPointerCount() >= 2 && action == MotionEvent.ACTION_POINTER_DOWN) begin(pinch ? pinchPeer : rotatePeer);
            return;
        }
        if (action != MotionEvent.ACTION_MOVE) return;
        double cx = 0, cy = 0;
        for (int index = 0; index < event.getPointerCount(); index++) { cx += event.getX(index); cy += event.getY(index); }
        cx /= event.getPointerCount() * density; cy /= event.getPointerCount() * density;
        cx += (event.getRawX() - event.getX()) / density; cy += (event.getRawY() - event.getY()) / density;
        if (velocity != null) {
            velocity.computeCurrentVelocity(1000);
            velocityX = (axis & 1) != 0 ? velocity.getXVelocity(event.getPointerId(0)) / density : 0;
            velocityY = (axis & 2) != 0 ? velocity.getYVelocity(event.getPointerId(0)) / density : 0;
        }
        if (!active && (!fromScroll || manualScroll) && !rejected) {
            double dx = Math.abs(cx - downX), dy = Math.abs(cy - downY);
            if (axis == 1 && dy > failOffset || axis == 2 && dx > failOffset) { rejected = true; panPeer.fail(); }
            else if (axis != 0 && (axis == 1 ? dx : axis == 2 ? dy : Math.hypot(dx, dy)) >= threshold) begin();
        }
        if(active && fromScroll && manualScroll && !disposed) {
            double pixels=-(cx-lastX)*density+replayRemainder;
            int remaining=(int)Math.round(pixels);replayRemainder=pixels-remaining;
            remaining-=consume(remaining,atStart());
            int before=scroll.getScrollX();scroll.scrollBy(remaining,0);
            int consumed=scroll.getScrollX()-before;childConsumed(consumed,0);remaining-=consumed;
            consume(remaining,true);
        }
        if (active && !fromScroll && !disposed && driver != null)
            driver.move((axis & 1) != 0 ? cx - lastX : 0, (axis & 2) != 0 ? cy - lastY : 0, velocityX, velocityY);
        else if (active && !fromScroll && !disposed) {
            if ((axis & 1) != 0) x.holdInput(clamp(x.getPosition() + cx - lastX, minX, maxX), velocityX);
            if ((axis & 2) != 0) y.holdInput(clamp(y.getPosition() + cy - lastY, minY, maxY), velocityY);
            if (event.getPointerCount() >= 2) {
                double dx = event.getX(1) - event.getX(0), dy = event.getY(1) - event.getY(0);
                double span = Math.hypot(dx, dy), angle = Math.atan2(dy, dx);
                if (pinch && lastSpan > 0) scale.holdInput(clamp(scale.getPosition() * span / lastSpan, minScale, maxScale), 0);
                if (rotate && lastSpan > 0) rotation.holdInput(rotation.getPosition() + Math.atan2(Math.sin(angle - lastAngle), Math.cos(angle - lastAngle)) * 180 / Math.PI, 0);
                lastSpan = span; lastAngle = angle;
            }
        }
        lastX = cx; lastY = cy;
    }
    private void rebase(MotionEvent event, int excluding) {
        double cx = 0, cy = 0; int count = 0, a = -1, b = -1;
        for (int index = 0; index < event.getPointerCount(); index++) if (index != excluding) {
            cx += event.getX(index); cy += event.getY(index); count++;
            if (a < 0) a = index; else if (b < 0) b = index;
        }
        if (count > 0) { lastX = (cx / count + event.getRawX() - event.getX()) / density; lastY = (cy / count + event.getRawY() - event.getY()) / density; }
        lastSpan = b < 0 ? 0 : Math.hypot(event.getX(b) - event.getX(a), event.getY(b) - event.getY(a));
        lastAngle = b < 0 ? 0 : Math.atan2(event.getY(b) - event.getY(a), event.getX(b) - event.getX(a));
    }
    void after(MotionEvent event) {
        if (replayOnly) return;
        int action = event.getActionMasked();
        if (action == MotionEvent.ACTION_UP) finish(false);
        else if (action == MotionEvent.ACTION_CANCEL) finish(true);
    }
    int consume(int pixels, boolean atTop) {
        if (!contact || pixels == 0 || pixels < 0 && !atTop) return 0;
        LiveSpring panel=axis==1?x:y;
        double before = panel.getPosition(), next = clamp(before - pixels / density, axis==1?minX:minY, axis==1?maxX:maxY);
        int consumed = (int)Math.round((before - next) * density);
        if (consumed == 0) return 0;
        begin();
        if (disposed || !enabled || !active) return 0;
        panelOwnsVelocity=true;
        panel.holdInput(before - consumed / density, axis==1?velocityX:velocityY);
        return consumed;
    }
    boolean preFling(float vx, float vy) {
        if (!active) return false;
        velocityX = axis==1?-vx/density:0; velocityY = axis==2?-vy/density:0;
        return panelOwnsVelocity || (axis==1?x.getPosition()>minX+.01:y.getPosition()>minY+.01);
    }
    private void finish(boolean cancelled) {
        boolean hadContact = contact;
        boolean coast=active && fromScroll && manualScroll && !panelOwnsVelocity && !cancelled;
        double coastVelocity=velocityX;
        contact = false;
        for (GesturePeer peer : new GesturePeer[]{panPeer,pinchPeer,rotatePeer}) {
            if (cancelled) peer.fail(); else peer.finish();
        }
        if (cancelled) tapPeer.fail();
        if (velocity != null) { velocity.recycle(); velocity = null; }
        if (!active) {
            if (hadContact && driver != null) driver.contact(false);
            if (hadContact && contactEvents) emit(7);
            return;
        }
        active = false;
        if(fromScroll && !panelOwnsVelocity)velocityX=velocityY=0;
        release(x); release(y); release(scale); release(rotation);
        if (surface.getParent() != null) surface.getParent().requestDisallowInterceptTouchEvent(false);
        if (driver != null) driver.end(velocityX, velocityY, cancelled);
        ending = !cancelled;
        try { emit(cancelled ? 3 : 2); } finally { ending = false; }
        if (hadContact && contactEvents) emit(7);
        if(coast && !disposed && enabled)((android.widget.HorizontalScrollView)scroll).fling((int)Math.round(-coastVelocity*density));
    }
    public static boolean supportsScrollReplay() { return true; }
    /** Semantic replay uses the same pre-scroll / child / post-scroll consumption as GestureSurface. */
    public void replayScroll(int phase, double delta, double speed) {
        if (!replayOnly || disposed || scroll == null || !Double.isFinite(delta) || !Double.isFinite(speed))
            throw new IllegalStateException("Scroll replay needs an isolated replay session and finite input");
        if (phase == 1) {
            cancel(); contact = true; fromScroll = true; velocityX = velocityY = replayRemainder = 0; begin();
        } else if (phase == 2 && contact) {
            velocityY = speed;
            // Carry fractions between samples, just as a cumulative OS coordinate does.
            double pixels = -delta * density + replayRemainder;
            int remaining = (int)Math.round(pixels);
            replayRemainder = pixels - remaining;
            remaining -= consume(remaining, !scroll.canScrollVertically(-1));
            int before = scroll.getScrollY();
            scroll.scrollBy(0, remaining);
            int consumed = scroll.getScrollY() - before;
            childConsumed(0, consumed);
            remaining -= consumed;
            consume(remaining, true);
        } else if (phase == 3 || phase == 4) finish(phase == 4);
    }
    public void replayScrollOffset(double offset) {
        if (!replayOnly || disposed || !Double.isFinite(offset))
            throw new IllegalStateException("Invalid scroll replay offset");
        scroll.scrollTo(scroll.getScrollX(), (int)Math.round(offset * density));
    }
    public void cancel() {
        if (active) finish(true);
        else {
            finish(true);
            release(x); release(y); release(scale); release(rotation);
        }
    }
    public void setEnabled(boolean value) { enabled = value; if (!value) cancel(); }
    public void settle(double tx, double ty, double ts, double tr, boolean animated) {
        if (disposed) return;
        double vx = ending ? velocityX : x.getVelocity(), vy = ending ? velocityY : y.getVelocity();
        cancel();
        double[] targets = {clamp(tx, minX, maxX), clamp(ty, minY, maxY), clamp(ts, minScale, maxScale), tr};
        LiveSpring[] nodes = {x, y, scale, rotation};
        for (int index = 0; index < nodes.length; index++) {
            if (!animated) nodes[index].holdInput(targets[index], 0);
            nodes[index].releaseInput(targets[index], animated ? index == 0 ? vx : index == 1 ? vy : 0 : 0);
        }
    }
    public void updateBounds(double left, double right, double top, double bottom) { minX = left; maxX = right; minY = top; maxY = bottom; }
    public void dispose() {
        if (disposed) return;
        cancel(); disposed = true; surface.setSession(null);
        if(scroll!=null && !manualScroll && scroll.isNestedScrollingEnabled())scroll.setNestedScrollingEnabled(previousNested);
        for (GesturePeer peer : new GesturePeer[]{panPeer,pinchPeer,rotatePeer,tapPeer}) peer.dispose();
        MotionEvent cancel = MotionEvent.obtain(0, 0, MotionEvent.ACTION_CANCEL, 0, 0, 0);
        taps.onTouchEvent(cancel); cancel.recycle();
    }
}
