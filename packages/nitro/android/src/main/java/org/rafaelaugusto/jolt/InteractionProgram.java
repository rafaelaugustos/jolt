package org.rafaelaugusto.jolt;

/** The program shape the Nitro adapter needs from the executor, which keeps it package-private. */
public final class InteractionProgram {
    private InteractionProgram() {}
    public static int inputs(InteractionCore core) { return core.inputCount; }
    public static int nodes(InteractionCore core) { return core.nodeCount; }
    public static int kind(InteractionCore core, int input) { return core.inputKind(input); }
    public static int axis(InteractionCore core, int input) { return core.inputAxis(input); }
    public static long frames(InteractionCore core) { return core.frames; }
}
