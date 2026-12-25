package com.decorumhq.decorum.conformance;

import com.decorumhq.decorum.internal.Json;
import com.decorumhq.decorum.internal.Place;
import com.decorumhq.decorum.internal.Writer;
import com.decorumhq.decorum.internal.core.AgentCore.Agent;
import com.decorumhq.decorum.internal.core.Cases;
import com.decorumhq.decorum.internal.core.CheckCore;
import com.decorumhq.decorum.internal.core.PlanCore;
import com.decorumhq.decorum.internal.core.StateCore.State;
import com.decorumhq.decorum.internal.core.StepCore;
import com.decorumhq.decorum.internal.core.Wire;
import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.util.function.BiConsumer;
import java.util.function.Function;

/**
 * Replays what Lean has recorded, and stops at the first difference. conformance/README.steps.md describes the lines.
 *
 * <pre>lake exe traces 7 400 80 | java -cp target/classes:target/test-classes com.decorumhq.decorum.conformance.Replay</pre>
 */
public final class Replay {
  /** Where Java and Lean aren't the same, or a line that isn't right. */
  static final class Difference extends Exception {
    private static final long serialVersionUID = 1;

    Difference(String message) {
      super(message);
    }
  }

  int steps = 0;
  int calls = 0;
  int reads = 0;

  // What the next step starts from
  private Agent agent;
  private State state;

  public static void main(String[] args) throws IOException {
    try {
      var done = new Replay();
      done.run(System.in);
      if (done.steps + done.calls + done.reads == 0) throw new Difference("the input is empty");
      System.out.println(done.steps + " steps, " + done.calls + " calls and " + done.reads + " readings, all the same");
    } catch (Difference e) {
      System.err.println(e.getMessage());
      System.exit(1);
    }
  }

  void run(InputStream from) throws IOException, Difference {
    // A BufferedReader would also split at a carriage return.
    var in = new BufferedInputStream(from, 1 << 16);
    var bytes = new ByteArrayOutputStream();
    int number = 1;
    for (int b = 0; b >= 0; ) {
      b = in.read();
      if (b >= 0 && b != '\n') {
        bytes.write(b);
        continue;
      }
      var line = bytes.toString("UTF-8");
      bytes.reset();
      try {
        if (!line.isEmpty()) check(line);
      } catch (Difference | RuntimeException e) {
        var why = e instanceof Difference || e instanceof Json.Refused ? e.getMessage() : e.toString();
        var difference = new Difference("line " + number + ": " + why + "\nin " + line.substring(0, Math.min(3000, line.length())));
        difference.initCause(e);
        throw difference;
      }
      number++;
    }
  }

  private void check(String line) throws Difference {
    var entry = Json.parse(line);
    var at = new Place(entry, "line");
    var kind = at.field("kind", Place::text);
    switch (kind) {
      case "call" -> {
        var name = at.field("name", Place::text);
        var call = Cases.call(name);
        if (call == null) throw new Difference("there is no function " + name);
        calls++;
        same(entry, "value", convert(field(entry, "args"), name, call));
      }
      case "read" -> {
        reads++;
        read(entry);
      }
      case "broken" -> {
        reads++;
        refuse(at.field("json", Place::text));
      }
      case "agent" -> {
        agent = part(entry, "agent", Wire::readAgent);
        state = State.builder().build();
        same(entry, "problems", Writer.write(CheckCore.agentAllProblems(agent), Writer.list(Writer::text)));
      }
      case "resume" -> agent = part(entry, "agent", Wire::readAgent);
      case "step" -> {
        state = StepCore.step(agent, part(entry, "now", Place::nat), part(entry, "event", Wire::readEvent), state);
        steps++;
        same(entry, "state", Writer.write(state, Wire::writeState));
        same(entry, "missing", Writer.write(PlanCore.missing(agent, state), Writer.list(Writer::text)));
        same(entry, "pending", Writer.write(StepCore.pending(agent, state), Writer::flag));
        // Reading a state and writing it again changes nothing.
        same(entry, "state", Writer.write(part(entry, "state", Wire::readState), Wire::writeState));
      }
      default -> throw new Difference("the kind " + kind + " is unknown");
    }
  }

  private static void refuse(String text) throws Difference {
    try {
      Json.parse(text);
    } catch (Json.Refused e) {
      return;
    }
    throw new Difference("this isn't JSON, but it was read");
  }

  private static void read(Json entry) throws Difference {
    var at = new Place(entry, "line");
    var name = at.field("type", Place::text);
    var type = Cases.type(name);
    if (type == null) throw new Difference("there is no type " + name);
    var value = Json.parse(at.field("json", Place::text));
    var expected = at.fieldOr("error", Place::text, null);
    String ours = null;
    String error = null;
    try {
      ours = convert(value, name, type);
    } catch (Json.Refused e) {
      error = e.getMessage();
    }
    if (expected == null ? error != null : !expected.equals(error)) {
      throw new Difference("the error\n    Lean: " + expected + "\n    Java: " + error);
    }
    if (error == null) same(entry, "value", ours);
  }

  private static Json field(Json entry, String name) {
    return new Place(entry, "line").field(name, Place::value);
  }

  private static <A> A part(Json entry, String name, Function<Place, A> read) {
    return read.apply(new Place(field(entry, name), name));
  }

  /** Reads a value, does something with it, and writes the result. */
  private static String convert(Json value, String name, BiConsumer<Place, Writer> convert) {
    var to = new Writer();
    convert.accept(new Place(value, name), to);
    return to.toString();
  }

  /** Compares a field of the line with what Java gives. */
  private static void same(Json entry, String name, String ours) throws Difference {
    compare(field(entry, name), Json.parse(ours), name);
  }

  private static void compare(Json lean, Json ours, String path) throws Difference {
    // The path takes longer than the comparison, so it's only made for values that are different.
    if (lean.equals(ours)) return;
    switch (lean) {
      case Json.Items a when ours instanceof Json.Items b && a.items().size() == b.items().size() -> {
        for (int i = 0; i < a.items().size(); i++) compare(a.items().get(i), b.items().get(i), path + "[" + i + "]");
      }
      case Json.Fields a when ours instanceof Json.Fields b -> {
        for (var name : a.fields().keySet()) {
          if (!b.fields().containsKey(name)) differ(path + "." + name, a.fields().get(name), null);
          compare(a.fields().get(name), b.fields().get(name), path + "." + name);
        }
        for (var name : b.fields().keySet()) if (!a.fields().containsKey(name)) differ(path + "." + name, null, b.fields().get(name));
      }
      // "1" and "1.0" are the same number.
      case Json.Number a when ours instanceof Json.Number b && new BigDecimal(a.text()).compareTo(new BigDecimal(b.text())) == 0 -> {}
      default -> differ(path, lean, ours);
    }
  }

  private static void differ(String path, Json lean, Json ours) throws Difference {
    throw new Difference(path + "\n    Lean: " + (lean == null ? "nothing" : lean) + "\n    Java: " + (ours == null ? "nothing" : ours));
  }
}
