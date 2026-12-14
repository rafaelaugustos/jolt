package org.rafaelaugusto.jolt.fixture;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.BatteryManager;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.PowerManager;
import android.os.SystemClock;
import android.view.Display;
import android.view.FrameMetrics;
import android.view.Window;
import java.util.Locale;

/**
 * Demo-only measurement for unplugged power runs. Once a second, on its own thread, it
 * reads the fuel gauge (current, voltage, charge counter), the battery level and
 * temperature, the thermal status and the display refresh rate, and counts the frames
 * the window drew in that second. Segments mark where each policy block starts.
 */
public final class PowerProbe implements Window.OnFrameMetricsAvailableListener, Runnable {
    private final Context context;
    private final Window window;
    private final HandlerThread thread = new HandlerThread("JoltPowerProbe");
    private final Handler handler;
    private final BatteryManager battery;
    private final PowerManager power;
    private final StringBuilder samples = new StringBuilder();
    private final StringBuilder segments = new StringBuilder();
    private int frames, slowFrames, sampleCount, segmentCount;
    private long lastVsync;
    private double intervalSum;
    private int intervalCount;
    private volatile boolean running = true;

    public static PowerProbe start(Activity activity) {
        return new PowerProbe(activity);
    }

    private PowerProbe(Activity activity) {
        context = activity.getApplicationContext();
        window = activity.getWindow();
        battery = (BatteryManager) context.getSystemService(Context.BATTERY_SERVICE);
        power = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        thread.start();
        handler = new Handler(thread.getLooper());
        window.addOnFrameMetricsAvailableListener(this, handler);
        handler.postDelayed(this, 1000);
    }

    @Override
    public void onFrameMetricsAvailable(Window window, FrameMetrics metrics, int dropCount) {
        frames += 1 + dropCount;
        if (metrics.getMetric(FrameMetrics.TOTAL_DURATION) > 16_700_000L) slowFrames++;
        long vsync = metrics.getMetric(FrameMetrics.VSYNC_TIMESTAMP);
        if (lastVsync > 0 && vsync > lastVsync) {
            intervalSum += (vsync - lastVsync) / 1e6;
            intervalCount++;
        }
        lastVsync = vsync;
    }

    /** One sample a second; the frame count covers the second before it. */
    @Override
    public void run() {
        if (!running) return;
        Intent status = context.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        int voltage = status != null ? status.getIntExtra(BatteryManager.EXTRA_VOLTAGE, -1) : -1;
        int temperature = status != null ? status.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, -1) : -1;
        int plugged = status != null ? status.getIntExtra(BatteryManager.EXTRA_PLUGGED, -1) : -1;
        Display display = window.getWindowManager().getDefaultDisplay();
        float refresh = display != null ? display.getRefreshRate() : 0;
        int thermal = android.os.Build.VERSION.SDK_INT >= 29 ? power.getCurrentThermalStatus() : -1;
        double interval = intervalCount > 0 ? intervalSum / intervalCount : 0;
        if (sampleCount++ > 0) samples.append(',');
        samples.append(String.format(Locale.ROOT, "[%d,%d,%d,%d,%d,%d,%d,%d,%.2f,%d,%d,%.3f,%d]",
            SystemClock.elapsedRealtime(),
            battery.getIntProperty(BatteryManager.BATTERY_PROPERTY_CURRENT_NOW),
            battery.getIntProperty(BatteryManager.BATTERY_PROPERTY_CURRENT_AVERAGE),
            voltage,
            battery.getIntProperty(BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER),
            battery.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY),
            temperature,
            plugged,
            refresh,
            thermal,
            frames,
            interval,
            slowFrames));
        frames = 0;
        slowFrames = 0;
        intervalSum = 0;
        intervalCount = 0;
        handler.postDelayed(this, 1000);
    }

    public void mark(String label) {
        String line = String.format(Locale.ROOT, "[%d,\"%s\"]", SystemClock.elapsedRealtime(), label);
        handler.post(() -> {
            if (segmentCount++ > 0) segments.append(',');
            segments.append(line);
        });
    }

    public String stop() {
        running = false;
        window.removeOnFrameMetricsAvailableListener(this);
        final String[] result = new String[1];
        Runnable collect = () -> {
            handler.removeCallbacks(this);
            result[0] = "{\"columns\":[\"elapsedMs\",\"currentNowMicroA\",\"currentAverageMicroA\",\"voltageMilliV\","
                + "\"chargeCounterMicroAh\",\"capacityPercent\",\"temperatureDeciC\",\"plugged\",\"refreshHz\","
                + "\"thermalStatus\",\"frames\",\"meanFrameIntervalMs\",\"framesOver16ms\"],\"samples\":["
                + samples + "],\"segments\":[" + segments + "]}";
            synchronized (result) { result.notify(); }
        };
        synchronized (result) {
            handler.post(collect);
            try {
                if (result[0] == null) result.wait(5000);
            } catch (InterruptedException ignored) {
            }
        }
        thread.quitSafely();
        return result[0];
    }
}
