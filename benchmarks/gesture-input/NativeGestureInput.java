import android.os.SystemClock;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.MotionEvent;
import java.lang.reflect.Method;

/** Shell-only test helper: injects real OS multi-pointer events into a dedicated emulator. */
public final class NativeGestureInput {
    private static Object manager;
    private static Method inject;
    private static long down;
    private static void send(int action, float... positions) throws Exception {
        int count = positions.length / 2;
        MotionEvent.PointerProperties[] properties = new MotionEvent.PointerProperties[count];
        MotionEvent.PointerCoords[] coordinates = new MotionEvent.PointerCoords[count];
        for (int i = 0; i < count; i++) {
            properties[i] = new MotionEvent.PointerProperties(); properties[i].id = i; properties[i].toolType = MotionEvent.TOOL_TYPE_FINGER;
            coordinates[i] = new MotionEvent.PointerCoords(); coordinates[i].x = positions[i * 2]; coordinates[i].y = positions[i * 2 + 1]; coordinates[i].pressure = 1; coordinates[i].size = .04f;
        }
        MotionEvent event = MotionEvent.obtain(down, SystemClock.uptimeMillis(), action, count, properties, coordinates, 0, 0, 1, 1, 0, 0, InputDevice.SOURCE_TOUCHSCREEN, 0);
        if (!((Boolean)inject.invoke(manager, event, 2))) throw new IllegalStateException("Input injection failed");
        event.recycle(); SystemClock.sleep(16);
    }
    private static void at(long time, int action, float x, float y) throws Exception {
        while (SystemClock.uptimeMillis() < time) SystemClock.sleep(1);
        MotionEvent.PointerProperties[] properties = { new MotionEvent.PointerProperties() };
        properties[0].id = 0; properties[0].toolType = MotionEvent.TOOL_TYPE_FINGER;
        MotionEvent.PointerCoords[] coordinates = { new MotionEvent.PointerCoords() };
        coordinates[0].x = x; coordinates[0].y = y; coordinates[0].pressure = 1; coordinates[0].size = .04f;
        MotionEvent event = MotionEvent.obtain(down, time, action, 1, properties, coordinates, 0, 0, 1, 1, 0, 0, InputDevice.SOURCE_TOUCHSCREEN, 0);
        if (!((Boolean)inject.invoke(manager, event, 0))) throw new IllegalStateException("Input injection failed");
        event.recycle();
    }
    /** One contact through `points` (x, y pairs in pixels), one sample every 8 ms, without waiting for the app. */
    private static void path(float[] points) throws Exception {
        down = SystemClock.uptimeMillis();
        long time = down;
        at(time, MotionEvent.ACTION_DOWN, points[0], points[1]);
        time += 250;
        for (int i = 0; i < points.length; i += 2) at(time += 8, MotionEvent.ACTION_MOVE, points[i], points[i + 1]);
        time += 250;
        at(time, MotionEvent.ACTION_MOVE, points[points.length - 2], points[points.length - 1]);
        at(time + 20, MotionEvent.ACTION_UP, points[points.length - 2], points[points.length - 1]);
    }
    private static float[] line(float x, float y, float dx, float dy, float speed, float density) {
        int steps = Math.max(2, Math.round((float) Math.hypot(dx, dy) / speed / .008f));
        float[] points = new float[(steps + 1) * 2];
        for (int i = 0; i <= steps; i++) {
            points[i * 2] = x + dx * density * i / steps; points[i * 2 + 1] = y + dy * density * i / steps;
        }
        return points;
    }
    private static float[] prediction(String name, float cx, float cy, float d) {
        switch (name) {
            case "slow": return line(cx, cy, 140, 0, 400, d);
            case "medium": return line(cx, cy, -140, 0, 1000, d);
            case "fast": return line(cx, cy, 0, 220, 2000, d);
            case "zigzag": {
                float[] legs = { 100, -200, 200, -200, 100 };
                java.util.ArrayList<Float> all = new java.util.ArrayList<>();
                all.add(cx); all.add(cy);
                for (int leg = 0; leg < legs.length; leg++) {
                    float[] part = line(all.get(all.size() - 2), all.get(all.size() - 1), legs[leg], leg % 2 == 0 ? 30 : -30, 1000, d);
                    for (int i = 2; i < part.length; i++) all.add(part[i]);
                }
                float[] points = new float[all.size()];
                for (int i = 0; i < points.length; i++) points[i] = all.get(i);
                return points;
            }
            case "circle": {
                int steps = Math.round(.7f / .008f);
                float[] points = new float[(steps + 1) * 2];
                for (int i = 0; i <= steps; i++) {
                    double angle = 2 * Math.PI * i / steps;
                    points[i * 2] = cx + (float) (80 * d * Math.sin(angle)); points[i * 2 + 1] = cy + (float) (80 * d * (1 - Math.cos(angle)));
                }
                return points;
            }
            default: {
                float[] points = new float[49 * 2];
                for (int i = 0; i <= 48; i++) {
                    double t = i / 48.0, eased = 1 - Math.pow(1 - t, 3);
                    points[i * 2] = cx - (float) (150 * d * eased); points[i * 2 + 1] = cy + (float) (150 * d * eased);
                }
                return points;
            }
        }
    }
    private static float[] join(float[]... parts) {
        int length = 0;
        for (int i = 0; i < parts.length; i++) length += parts[i].length - (i > 0 ? 2 : 0);
        float[] points = new float[length];
        int at = 0;
        for (int i = 0; i < parts.length; i++) {
            int from = i > 0 ? 2 : 0;
            System.arraycopy(parts[i], from, points, at, parts[i].length - from);
            at += parts[i].length - from;
        }
        return points;
    }
    private static float[] hold(float x, float y, int millis) {
        float[] points = new float[(millis / 8 + 1) * 2];
        for (int i = 0; i < points.length; i += 2) { points[i] = x; points[i + 1] = y; }
        return points;
    }
    /** The guided prediction session's exercises, from the card's center. */
    private static float[] session(String name, float cx, float cy, float d) {
        switch (name) {
            case "line": return join(line(cx, cy, 120, 0, 120, d), line(cx + 120 * d, cy, -240, 0, 120, d));
            case "shake": {
                float[][] legs = new float[7][];
                legs[0] = line(cx, cy, 80, 0, 700, d);
                for (int leg = 1; leg < legs.length; leg++)
                    legs[leg] = line(cx + (leg % 2 == 1 ? 80 : -80) * d, cy, leg % 2 == 1 ? -160 : 160, 0, 700, d);
                return join(legs);
            }
            case "circle": {
                float[] start = line(cx, cy, 0, -100, 300, d);
                int steps = Math.round(3f / .008f);
                float[] points = new float[(steps + 1) * 2];
                for (int i = 0; i <= steps; i++) {
                    double angle = 4 * Math.PI * i / steps;
                    points[i * 2] = cx + (float) (100 * d * Math.sin(angle)); points[i * 2 + 1] = cy - (float) (100 * d * Math.cos(angle));
                }
                return join(start, points);
            }
            default: return join(line(cx, cy, -120, 0, 250, d), line(cx - 120 * d, cy, 240, 0, 1200, d), hold(cx + 120 * d, cy, 1000));
        }
    }
    public static void main(String[] args) throws Exception {
        Class<?> type;
        try { type = Class.forName("android.hardware.input.InputManagerGlobal"); }
        catch (ClassNotFoundException older) { type = Class.forName("android.hardware.input.InputManager"); }
        manager = type.getMethod("getInstance").invoke(null);
        inject = type.getMethod("injectInputEvent", InputEvent.class, int.class);
        float cx = Float.parseFloat(args[0]), cy = Float.parseFloat(args[1]);
        if (args.length > 5 && args[2].equals("session")) {
            float density = Float.parseFloat(args[3]);
            for (int i = 0; i < Integer.parseInt(args[5]); i++) { path(session(args[4], cx, cy, density)); SystemClock.sleep(900); }
            return;
        }
        if (args.length > 3 && args[2].equals("prediction")) {
            float density = Float.parseFloat(args[3]);
            for (int i = 4; i < args.length; i++) { path(prediction(args[i], cx, cy, density)); SystemClock.sleep(1000); }
            return;
        }
        if(args.length>7 && args[2].equals("scroll-contact")) {
            float dx=Float.parseFloat(args[3]),dy=Float.parseFloat(args[4]);
            float rx=Float.parseFloat(args[5]),ry=Float.parseFloat(args[6]);
            down=SystemClock.uptimeMillis();send(MotionEvent.ACTION_DOWN,cx,cy);
            SystemClock.sleep(Long.parseLong(args[7]));
            for(int i=1;i<=40;i++)send(MotionEvent.ACTION_MOVE,cx+dx*i/40,cy+dy*i/40);
            if(args.length>8)SystemClock.sleep(Long.parseLong(args[8]));
            if(rx!=0 || ry!=0)for(int i=1;i<=40;i++)send(MotionEvent.ACTION_MOVE,cx+dx+rx*i/40,cy+dy+ry*i/40);
            if(args.length>9)SystemClock.sleep(Long.parseLong(args[9]));
            SystemClock.sleep(200);send(MotionEvent.ACTION_UP,cx+dx+rx,cy+dy+ry);return;
        }
        if(args.length>2 && args[2].equals("photo-interrupt")) {
            down=SystemClock.uptimeMillis();send(MotionEvent.ACTION_DOWN,cx,cy);send(MotionEvent.ACTION_UP,cx,cy);
            SystemClock.sleep(70);down=SystemClock.uptimeMillis();send(MotionEvent.ACTION_DOWN,cx,cy);send(MotionEvent.ACTION_UP,cx,cy);
            SystemClock.sleep(40);down=SystemClock.uptimeMillis();send(MotionEvent.ACTION_DOWN,cx,cy);
            for(int i=1;i<=15;i++)send(MotionEvent.ACTION_MOVE,cx-i*6,cy+i*2);
            SystemClock.sleep(200);send(MotionEvent.ACTION_UP,cx-90,cy+30);return;
        }
        if (args.length > 3 && args[2].startsWith("back")) {
            float delta = Float.parseFloat(args[3]);
            down = SystemClock.uptimeMillis(); send(MotionEvent.ACTION_DOWN, cx, cy);
            for (int i = 1; i <= 40; i++) send(MotionEvent.ACTION_MOVE, cx + delta * i / 40, cy);
            SystemClock.sleep(280);
            float end = cx + delta;
            if (args[2].equals("back-cancel")) {
                for (int i = 1; i <= 30; i++) send(MotionEvent.ACTION_MOVE, cx + delta * (1 - .8f * i / 30f), cy);
                end = cx + delta * .2f;
            }
            SystemClock.sleep(100); send(MotionEvent.ACTION_UP, end, cy);
            return;
        }
        if (args.length > 3 && args[2].startsWith("reorder")) {
            float endY = Float.parseFloat(args[3]);
            long hold = args.length > 4 ? Long.parseLong(args[4]) : 200;
            down = SystemClock.uptimeMillis(); send(MotionEvent.ACTION_DOWN, cx, cy);
            SystemClock.sleep(600);
            int steps = args[2].equals("reorder-fast") ? 4 : 35;
            for (int i = 1; i <= steps; i++) send(MotionEvent.ACTION_MOVE, cx, cy + (endY - cy) * i / steps);
            SystemClock.sleep(hold);
            send(args[2].equals("reorder-cancel") ? MotionEvent.ACTION_CANCEL : MotionEvent.ACTION_UP, cx, endY);
            return;
        }
        if (args.length > 6 && args[2].equals("pinch-turn")) {
            float radius = Float.parseFloat(args[3]), scale = Float.parseFloat(args[4]);
            double degrees = Double.parseDouble(args[5]);
            int steps = Math.max(2, Integer.parseInt(args[6]) / 16);
            down = SystemClock.uptimeMillis();
            send(MotionEvent.ACTION_DOWN, cx - radius, cy);
            send(MotionEvent.ACTION_POINTER_DOWN | (1 << MotionEvent.ACTION_POINTER_INDEX_SHIFT), cx - radius, cy, cx + radius, cy);
            float ax = cx - radius, ay = cy, bx = cx + radius, by = cy;
            for (int i = 1; i <= steps; i++) {
                double t = (double) i / steps, angle = t * degrees * Math.PI / 180, r = radius * (1 + (scale - 1) * t);
                ax = (float) (cx - Math.cos(angle) * r); ay = (float) (cy - Math.sin(angle) * r);
                bx = (float) (cx + Math.cos(angle) * r); by = (float) (cy + Math.sin(angle) * r);
                send(MotionEvent.ACTION_MOVE, ax, ay, bx, by);
            }
            SystemClock.sleep(300);
            send(MotionEvent.ACTION_POINTER_UP | (1 << MotionEvent.ACTION_POINTER_INDEX_SHIFT), ax, ay, bx, by);
            send(MotionEvent.ACTION_UP, ax, ay);
            return;
        }
        if (args.length > 2 && args[2].equals("double")) {
            down = SystemClock.uptimeMillis(); send(MotionEvent.ACTION_DOWN, cx, cy); send(MotionEvent.ACTION_UP, cx, cy);
            SystemClock.sleep(70);
            down = SystemClock.uptimeMillis(); send(MotionEvent.ACTION_DOWN, cx, cy); send(MotionEvent.ACTION_UP, cx, cy);
            return;
        }
        if (args.length > 2 && args[2].equals("sheet-interrupt")) {
            down = SystemClock.uptimeMillis(); send(MotionEvent.ACTION_DOWN, cx, cy);
            for (int i = 1; i <= 6; i++) send(MotionEvent.ACTION_MOVE, cx, cy - i * 36);
            send(MotionEvent.ACTION_UP, cx, cy - 216);
            SystemClock.sleep(30);
            down = SystemClock.uptimeMillis(); send(MotionEvent.ACTION_DOWN, cx, cy);
            SystemClock.sleep(580); send(MotionEvent.ACTION_UP, cx, cy);
            return;
        }
        boolean cancel = args.length > 2 && args[2].equals("cancel");
        float half = args.length > 2 && args[2].equals("photo-pinch") ? 200 : 100;
        down = SystemClock.uptimeMillis();
        float x = cx - half, y = cy;
        send(MotionEvent.ACTION_DOWN, x, y);
        if(args.length<3 || !args[2].equals("photo-pinch")) {
            for (int i = 1; i <= 20; i++) send(MotionEvent.ACTION_MOVE, x + i * 2, y - i);
            x += 40; y -= 20;
        }
        if (cancel) { send(MotionEvent.ACTION_CANCEL, x, y); return; }
        float secondX = x + half * 2, secondY = y;
        send(MotionEvent.ACTION_POINTER_DOWN | (1 << MotionEvent.ACTION_POINTER_INDEX_SHIFT), x, y, secondX, secondY);
        float finalX = x, finalY = y, otherX = secondX, otherY = secondY;
        for (int i = 1; i <= 50; i++) {
            double t = i / 50.0, angle = t * Math.PI / 6, radius = half * (1 + .5 * t);
            double centerX = x + half + 80 * t, centerY = y - 50 * t;
            finalX = (float)(centerX - Math.cos(angle) * radius); finalY = (float)(centerY - Math.sin(angle) * radius);
            otherX = (float)(centerX + Math.cos(angle) * radius); otherY = (float)(centerY + Math.sin(angle) * radius);
            send(MotionEvent.ACTION_MOVE, finalX, finalY, otherX, otherY);
        }
        send(MotionEvent.ACTION_POINTER_UP | (1 << MotionEvent.ACTION_POINTER_INDEX_SHIFT), finalX, finalY, otherX, otherY);
        for (int i = 1; i <= 20; i++) send(MotionEvent.ACTION_MOVE, finalX + i * 2, finalY + i);
        send(MotionEvent.ACTION_UP, finalX + 40, finalY + 20);
    }
}
