package com.decorumhq.decorum.conformance;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.concurrent.FutureTask;
import java.util.zip.GZIPInputStream;
import org.junit.jupiter.api.Test;

class ReplayTest {
  private static String stored(String name) throws IOException {
    try (var in = new GZIPInputStream(Files.newInputStream(Path.of("../../conformance", name)))) {
      return new String(in.readAllBytes(), StandardCharsets.UTF_8);
    }
  }

  private static Replay replay(String text) throws IOException, Replay.Difference {
    var done = new Replay();
    done.run(new ByteArrayInputStream(text.getBytes(StandardCharsets.UTF_8)));
    return done;
  }

  /** Everything has to work with 256 KB of the stack. One of the operations is a step with 2,000 moves. */
  private static Replay replayOnSmallStack(String name) throws Exception {
    var text = stored(name);
    var replayed = new FutureTask<>(() -> replay(text));
    new Thread(null, replayed, name, 256 << 10).start();
    return replayed.get();
  }

  @Test
  void operations() throws Exception {
    var done = replayOnSmallStack("operations.jsonl.gz");
    assertTrue(done.calls > 5000 && done.reads > 5000, "only " + done.calls + " calls and " + done.reads + " readings");
  }

  @Test
  void traces() throws Exception {
    var done = replayOnSmallStack("traces.jsonl.gz");
    assertTrue(done.steps > 1000, "only " + done.steps + " steps");
  }

  /** What the core does with texts, JSON, days, languages and kinds of values. */
  @Test
  void texts() throws Exception {
    var done = replayOnSmallStack("texts.jsonl.gz");
    assertTrue(done.calls > 5000, "only " + done.calls + " calls");
  }

  /** If the replay didn't notice differences, the tests above would be worth nothing. */
  @Test
  void noticesMistakes() throws Exception {
    var traces = stored("traces.jsonl.gz");
    var operations = stored("operations.jsonl.gz");
    notices(traces, "\"pending\":false", "\"pending\":true", "pending");
    notices(traces, "\"missing\":[]", "\"missing\":[\"day\"]", "missing");
    notices(traces, "\"problems\":[]", "\"problems\":[\"a problem\"]", "problems");
    notices(traces, "\"over\":false", "\"over\":true", "state.over");
    notices(operations, "\"value\":true", "\"value\":false", "value");
    notices(operations, "is missing\"", "is there\"", "the error");
  }

  private static void notices(String text, String right, String wrong, String where) {
    int at = text.indexOf(right);
    assertTrue(at >= 0, "the recording doesn't have " + right);
    var changed = text.substring(0, at) + wrong + text.substring(at + right.length());
    var error = assertThrows(Replay.Difference.class, () -> replay(changed), wrong);
    // The line itself is at the end of the message, and has the place in it for sure.
    var message = error.getMessage().substring(0, error.getMessage().indexOf("\nin "));
    assertTrue(message.contains(where), message);
  }
}
