import android.app.UiAutomation;
import android.os.HandlerThread;
import android.os.Looper;
import android.os.SystemClock;
import android.view.accessibility.AccessibilityNodeInfo;
import java.lang.reflect.Constructor;
import java.util.ArrayDeque;

/**
 * Performs an accessibility action on a node through UiAutomation, as an assistive service would.
 * Usage: app_process /system/bin AccessibilityAction CONTENT_DESCRIPTION_PREFIX ACTION_LABEL
 * Prints the node's description before and after, then the action labels it offers.
 */
public final class AccessibilityAction {
    public static void main(String[] args) throws Exception {
        Looper.prepareMainLooper();
        HandlerThread thread = new HandlerThread("accessibility-action");
        thread.start();
        Object connection = Class.forName("android.app.UiAutomationConnection").getConstructor().newInstance();
        UiAutomation automation = null;
        for (Constructor<?> constructor : UiAutomation.class.getDeclaredConstructors()) {
            Class<?>[] types = constructor.getParameterTypes();
            if (types.length == 2 && types[0] == Looper.class) {
                constructor.setAccessible(true);
                automation = (UiAutomation) constructor.newInstance(thread.getLooper(), connection);
            }
        }
        if (automation == null) throw new IllegalStateException("No UiAutomation constructor");
        UiAutomation.class.getMethod("connect").invoke(automation);
        try {
            AccessibilityNodeInfo node = find(automation, args[0]);
            if (node == null) throw new IllegalStateException("No node described as " + args[0]);
            StringBuilder labels = new StringBuilder();
            AccessibilityNodeInfo.AccessibilityAction chosen = null;
            for (AccessibilityNodeInfo.AccessibilityAction action : node.getActionList()) {
                if (action.getLabel() == null) continue;
                labels.append(action.getLabel()).append(';');
                if (action.getLabel().toString().equals(args[1])) chosen = action;
            }
            System.out.println("before " + node.getContentDescription());
            System.out.println("actions " + labels);
            if (chosen == null) throw new IllegalStateException("No action " + args[1]);
            System.out.println("performed " + node.performAction(chosen.getId()));
            SystemClock.sleep(1800);
            AccessibilityNodeInfo after = find(automation, args[0]);
            System.out.println("after " + (after == null ? null : after.getContentDescription()));
        } finally {
            UiAutomation.class.getMethod("disconnect").invoke(automation);
            thread.quitSafely();
        }
    }

    private static AccessibilityNodeInfo find(UiAutomation automation, String prefix) {
        for (int attempt = 0; attempt < 20; attempt++) {
            AccessibilityNodeInfo root = automation.getRootInActiveWindow();
            ArrayDeque<AccessibilityNodeInfo> queue = new ArrayDeque<>();
            if (root != null) queue.add(root);
            while (!queue.isEmpty()) {
                AccessibilityNodeInfo node = queue.poll();
                CharSequence description = node.getContentDescription();
                if (description != null && description.toString().startsWith(prefix)) return node;
                for (int index = 0; index < node.getChildCount(); index++) {
                    AccessibilityNodeInfo child = node.getChild(index);
                    if (child != null) queue.add(child);
                }
            }
            SystemClock.sleep(250);
        }
        return null;
    }
}
