package org.rafaelaugusto.jolt;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.util.ArrayList;
import java.util.Locale;

public final class Trace {
    private static final StringBuilder out = new StringBuilder();
    private static void events(InteractionCore core) {
        double[] drained = core.drain();
        if (drained.length == 0) return;
        out.append('E');
        for (double value : drained) out.append(' ').append(format(value));
        out.append('\n');
    }
    private static String format(double value) { return String.format(Locale.ROOT, "%.17g", value); }
    public static void main(String[] args) throws Exception {
        BufferedReader reader = new BufferedReader(new InputStreamReader(System.in));
        ArrayList<String> tokens = new ArrayList<>();
        for (String line; (line = reader.readLine()) != null; )
            for (String token : line.trim().split("\\s+")) if (!token.isEmpty()) tokens.add(token);
        int at = 0, count = Integer.parseInt(tokens.get(at++));
        double[] packed = new double[count];
        for (int i = 0; i < count; i++) packed[i] = Double.parseDouble(tokens.get(at++));
        InteractionCore core = new InteractionCore(packed);
        while (at < tokens.size()) {
            String command = tokens.get(at++);
            switch (command) {
                case "c": core.contact(Integer.parseInt(tokens.get(at++)), Integer.parseInt(tokens.get(at++)) != 0, Integer.parseInt(tokens.get(at++)) != 0); break;
                case "l": core.locate(Integer.parseInt(tokens.get(at++)), Double.parseDouble(tokens.get(at++)), Double.parseDouble(tokens.get(at++))); break;
                case "n": core.pinch(Integer.parseInt(tokens.get(at++)), Double.parseDouble(tokens.get(at++)), Double.parseDouble(tokens.get(at++))); break;
                case "o": core.rotate(Integer.parseInt(tokens.get(at++)), Double.parseDouble(tokens.get(at++)), Double.parseDouble(tokens.get(at++))); break;
                case "t": core.to(Integer.parseInt(tokens.get(at++)), Double.parseDouble(tokens.get(at++)), Double.parseDouble(tokens.get(at++)), Integer.parseInt(tokens.get(at++)) != 0); break;
                case "b": core.begin(Integer.parseInt(tokens.get(at++))); break;
                case "m": core.move(Integer.parseInt(tokens.get(at++)), Double.parseDouble(tokens.get(at++)), Double.parseDouble(tokens.get(at++)), Double.parseDouble(tokens.get(at++)), Double.parseDouble(tokens.get(at++))); break;
                case "e": core.end(Integer.parseInt(tokens.get(at++)), Double.parseDouble(tokens.get(at++)), Double.parseDouble(tokens.get(at++)), Integer.parseInt(tokens.get(at++)) != 0); break;
                case "p": core.press(Integer.parseInt(tokens.get(at++)), Integer.parseInt(tokens.get(at++)) != 0); break;
                case "x": core.cancel(); break;
                case "r": core.setReduced(Integer.parseInt(tokens.get(at++)) != 0); break;
                case "s": {
                    boolean moving = core.step(Double.parseDouble(tokens.get(at++)));
                    events(core);
                    out.append("S ").append(moving ? 1 : 0).append(' ').append(core.frames);
                    for (int i = 0; i < core.nodeCount; i++) out.append(' ').append(format(core.value(i))).append(' ').append(format(core.velocity(i)));
                    out.append('\n');
                    continue;
                }
                default: throw new IllegalArgumentException(command);
            }
            events(core);
        }
        System.out.print(out);
    }
}
