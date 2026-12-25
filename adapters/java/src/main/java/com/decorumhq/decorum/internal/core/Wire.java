// Generated from core/ by `lake exe render`. Don't edit it.

package com.decorumhq.decorum.internal.core;

import static com.decorumhq.decorum.internal.core.DataJsonCore.*;
import static com.decorumhq.decorum.internal.core.AgentCore.*;
import static com.decorumhq.decorum.internal.core.StateCore.*;
import static com.decorumhq.decorum.internal.core.StepCore.*;

import com.decorumhq.decorum.internal.Json;
import com.decorumhq.decorum.internal.Place;
import com.decorumhq.decorum.internal.Prelude;
import com.decorumhq.decorum.internal.Writer;

/*
 * Reads the types of the core from JSON and writes them. Whatever doesn't fit is an error that says where it is.
 */
public final class Wire {
  private Wire() {}

  public static Json_ readJson_(Place at) {
    return switch (at.value()) {
      case Json.Null it -> new Json_.Null();
      case Json.Flag it -> new Json_.Bool(it.value());
      case Json.Number it -> new Json_.Num(jsonNumber(it.text()));
      case Json.Text it -> new Json_.Str(it.text());
      case Json.Items it -> new Json_.List(Place.list(Wire::readJson_).apply(at));
      case Json.Fields it -> new Json_.Obj(at.fields(Wire::readJson_));
    };
  }

  public static void writeJson_(Writer to, Json_ x) {
    switch (x) {
      case Json_.Null it -> to.none();
      case Json_.Bool it -> to.flag(it.value());
      case Json_.Num it -> to.raw(it.text());
      case Json_.Str it -> to.text(it.text());
      case Json_.List it -> Writer.list(Wire::writeJson_).accept(to, it.items());
      case Json_.Obj it -> to.fields(it.fields(), Wire::writeJson_);
    }
  }

  public static Rendering readRendering(Place at) {
    at.only("language", "text");
    return new Rendering(at.field("language", Place::text), at.field("text", Place::text));
  }

  public static void writeRendering(Writer to, Rendering x) {
    to.open();
    to.field("language", x.language(), Writer::text);
    to.field("text", x.text(), Writer::text);
    to.close();
  }

  public static Item readItem(Place at) {
    at.only("data", "text", "number", "also");
    var other = Item.builder(null, null).build();
    return new Item(
      at.field("data", Place::text),
      at.field("text", Place::text),
      at.fieldOr("number", Place.option(Place::integer), other.number()),
      at.fieldOr("also", Place.list(Wire::readRendering), other.also())
    );
  }

  public static void writeItem(Writer to, Item x) {
    to.open();
    to.field("data", x.data(), Writer::text);
    to.field("text", x.text(), Writer::text);
    to.field("number", x.number(), Writer.option(Writer::number));
    to.field("also", x.also(), Writer.list(Wire::writeRendering));
    to.close();
  }

  public static Value readValue(Place at) {
    at.only("data", "text", "number", "items", "note", "also");
    var other = Value.builder(null, null).build();
    return new Value(
      at.field("data", Place::text),
      at.field("text", Place::text),
      at.fieldOr("number", Place.option(Place::integer), other.number()),
      at.fieldOr("items", Place.list(Wire::readItem), other.items()),
      at.fieldOr("note", Place::text, other.note()),
      at.fieldOr("also", Place.list(Wire::readRendering), other.also())
    );
  }

  public static void writeValue(Writer to, Value x) {
    to.open();
    to.field("data", x.data(), Writer::text);
    to.field("text", x.text(), Writer::text);
    to.field("number", x.number(), Writer.option(Writer::number));
    to.field("items", x.items(), Writer.list(Wire::writeItem));
    to.field("note", x.note(), Writer::text);
    to.field("also", x.also(), Writer.list(Wire::writeRendering));
    to.close();
  }

  public static Trust readTrust(Place at) {
    return switch (at.oneOf("assumed", "heard", "verified")) {
      case "assumed" -> Trust.ASSUMED;
      case "heard" -> Trust.HEARD;
      case "verified" -> Trust.VERIFIED;
      default -> throw Prelude.unreachable();
    };
  }

  public static void writeTrust(Writer to, Trust x) {
    to.text(switch (x) {
      case ASSUMED -> "assumed";
      case HEARD -> "heard";
      case VERIFIED -> "verified";
    });
  }

  public static Test readTest(Place at) {
    return switch (at.kind("holds", "known", "is", "isNot", "atMost", "atLeast")) {
      case "holds" -> {
        at.only("kind");
        yield new Test.Holds();
      }
      case "known" -> {
        at.only("kind");
        yield new Test.Known();
      }
      case "is" -> {
        at.only("kind", "data");
        yield new Test.Is(at.field("data", Place::text));
      }
      case "isNot" -> {
        at.only("kind", "data");
        yield new Test.IsNot(at.field("data", Place::text));
      }
      case "atMost" -> {
        at.only("kind", "limit");
        yield new Test.AtMost(at.field("limit", Place::integer));
      }
      case "atLeast" -> {
        at.only("kind", "limit");
        yield new Test.AtLeast(at.field("limit", Place::integer));
      }
      default -> throw Prelude.unreachable();
    };
  }

  public static void writeTest(Writer to, Test x) {
    to.open();
    switch (x) {
      case Test.Holds it -> to.kind("holds");
      case Test.Known it -> to.kind("known");
      case Test.Is it -> {
        to.kind("is");
        to.field("data", it.data(), Writer::text);
      }
      case Test.IsNot it -> {
        to.kind("isNot");
        to.field("data", it.data(), Writer::text);
      }
      case Test.AtMost it -> {
        to.kind("atMost");
        to.field("limit", it.limit(), Writer::number);
      }
      case Test.AtLeast it -> {
        to.kind("atLeast");
        to.field("limit", it.limit(), Writer::number);
      }
    }
    to.close();
  }

  public static Need readNeed(Place at) {
    at.only("fact", "trust", "test");
    var other = Need.builder(null).build();
    return new Need(
      at.field("fact", Place::text),
      at.fieldOr("trust", Wire::readTrust, other.trust()),
      at.fieldOr("test", Wire::readTest, other.test())
    );
  }

  public static void writeNeed(Writer to, Need x) {
    to.open();
    to.field("fact", x.fact(), Writer::text);
    to.field("trust", x.trust(), Wire::writeTrust);
    to.field("test", x.test(), Wire::writeTest);
    to.close();
  }

  public static Piece readPiece(Place at) {
    return switch (at.kind("words", "value")) {
      case "words" -> {
        at.only("kind", "text");
        yield new Piece.Words(at.field("text", Place::text));
      }
      case "value" -> {
        at.only("kind", "facts");
        yield new Piece.Value(at.field("facts", Place.list(Place::text)));
      }
      default -> throw Prelude.unreachable();
    };
  }

  public static void writePiece(Writer to, Piece x) {
    to.open();
    switch (x) {
      case Piece.Words it -> {
        to.kind("words");
        to.field("text", it.text(), Writer::text);
      }
      case Piece.Value it -> {
        to.kind("value");
        to.field("facts", it.facts(), Writer.list(Writer::text));
      }
    }
    to.close();
  }

  public static Work readWork(Place at) {
    at.only("act", "wait", "done", "unsure", "tries", "changes", "limit", "away", "whatIf");
    var other = Work.builder().build();
    return new Work(
      at.fieldOr("act", Place::flag, other.act()),
      at.fieldOr("wait", Place.list(Wire::readPiece), other.wait_()),
      at.fieldOr("done", Place.list(Wire::readPiece), other.done()),
      at.fieldOr("unsure", Place.list(Wire::readPiece), other.unsure()),
      at.fieldOr("tries", Place.option(Place::nat), other.tries()),
      at.fieldOr("changes", Place.option(Place.list(Place::text)), other.changes()),
      at.fieldOr("limit", Place.option(Place::nat), other.limit()),
      at.fieldOr("away", Place::flag, other.away()),
      at.fieldOr("whatIf", Place::flag, other.whatIf())
    );
  }

  public static void writeWork(Writer to, Work x) {
    to.open();
    to.field("act", x.act(), Writer::flag);
    to.field("wait", x.wait_(), Writer.list(Wire::writePiece));
    to.field("done", x.done(), Writer.list(Wire::writePiece));
    to.field("unsure", x.unsure(), Writer.list(Wire::writePiece));
    to.field("tries", x.tries(), Writer.option(Writer::number));
    to.field("changes", x.changes(), Writer.option(Writer.list(Writer::text)));
    to.field("limit", x.limit(), Writer.option(Writer::number));
    to.field("away", x.away(), Writer::flag);
    to.field("whatIf", x.whatIf(), Writer::flag);
    to.close();
  }

  public static How readHow(Place at) {
    return switch (at.kind("ask", "infer", "pick", "run", "say", "confirm", "know", "given", "watch")) {
      case "ask" -> {
        at.only("kind");
        yield new How.Ask();
      }
      case "infer" -> {
        at.only("kind");
        yield new How.Infer();
      }
      case "pick" -> {
        at.only("kind", "list");
        yield new How.Pick(at.field("list", Place::text));
      }
      case "run" -> {
        at.only("kind", "work");
        yield new How.Run(at.field("work", Wire::readWork));
      }
      case "say" -> {
        at.only("kind", "line");
        yield new How.Say(at.field("line", Place.list(Wire::readPiece)));
      }
      case "confirm" -> {
        at.only("kind", "line", "button");
        yield new How.Confirm(at.field("line", Place.list(Wire::readPiece)), at.field("button", Place::flag));
      }
      case "know" -> {
        at.only("kind", "text");
        yield new How.Know(at.field("text", Place::text));
      }
      case "given" -> {
        at.only("kind");
        yield new How.Given();
      }
      case "watch" -> {
        at.only("kind");
        yield new How.Watch();
      }
      default -> throw Prelude.unreachable();
    };
  }

  public static void writeHow(Writer to, How x) {
    to.open();
    switch (x) {
      case How.Ask it -> to.kind("ask");
      case How.Infer it -> to.kind("infer");
      case How.Pick it -> {
        to.kind("pick");
        to.field("list", it.list(), Writer::text);
      }
      case How.Run it -> {
        to.kind("run");
        to.field("work", it.work(), Wire::writeWork);
      }
      case How.Say it -> {
        to.kind("say");
        to.field("line", it.line(), Writer.list(Wire::writePiece));
      }
      case How.Confirm it -> {
        to.kind("confirm");
        to.field("line", it.line(), Writer.list(Wire::writePiece));
        to.field("button", it.button(), Writer::flag);
      }
      case How.Know it -> {
        to.kind("know");
        to.field("text", it.text(), Writer::text);
      }
      case How.Given it -> to.kind("given");
      case How.Watch it -> to.kind("watch");
    }
    to.close();
  }

  public static Fact readFact(Place at) {
    at.only("name", "about", "how", "needs", "lasts", "secret", "chosen", "optional", "unasked", "slow");
    var other = Fact.builder(null, null, null).build();
    return new Fact(
      at.field("name", Place::text),
      at.field("about", Place::text),
      at.field("how", Wire::readHow),
      at.fieldOr("needs", Place.list(Place.list(Place.list(Wire::readNeed))), other.needs()),
      at.fieldOr("lasts", Place.option(Place::nat), other.lasts()),
      at.fieldOr("secret", Place::flag, other.secret()),
      at.fieldOr("chosen", Place::flag, other.chosen()),
      at.fieldOr("optional", Place.option(Place::text), other.optional()),
      at.fieldOr("unasked", Place::flag, other.unasked()),
      at.fieldOr("slow", Place::flag, other.slow())
    );
  }

  public static void writeFact(Writer to, Fact x) {
    to.open();
    to.field("name", x.name(), Writer::text);
    to.field("about", x.about(), Writer::text);
    to.field("how", x.how(), Wire::writeHow);
    to.field("needs", x.needs(), Writer.list(Writer.list(Writer.list(Wire::writeNeed))));
    to.field("lasts", x.lasts(), Writer.option(Writer::number));
    to.field("secret", x.secret(), Writer::flag);
    to.field("chosen", x.chosen(), Writer::flag);
    to.field("optional", x.optional(), Writer.option(Writer::text));
    to.field("unasked", x.unasked(), Writer::flag);
    to.field("slow", x.slow(), Writer::flag);
    to.close();
  }

  public static Pace readPace(Place at) {
    at.only("first", "again", "limit", "quiet", "nudges", "watch");
    var other = Pace.builder().build();
    return new Pace(
      at.fieldOr("first", Place::nat, other.first()),
      at.fieldOr("again", Place::nat, other.again()),
      at.fieldOr("limit", Place::nat, other.limit()),
      at.fieldOr("quiet", Place::nat, other.quiet()),
      at.fieldOr("nudges", Place::nat, other.nudges()),
      at.fieldOr("watch", Place::nat, other.watch())
    );
  }

  public static void writePace(Writer to, Pace x) {
    to.open();
    to.field("first", x.first(), Writer::number);
    to.field("again", x.again(), Writer::number);
    to.field("limit", x.limit(), Writer::number);
    to.field("quiet", x.quiet(), Writer::number);
    to.field("nudges", x.nudges(), Writer::number);
    to.field("watch", x.watch(), Writer::number);
    to.close();
  }

  public static Wording readWording(Place at) {
    at.only("fact", "line", "wait", "done", "unsure", "blank");
    var other = Wording.builder(null).build();
    return new Wording(
      at.field("fact", Place::text),
      at.fieldOr("line", Place.list(Wire::readPiece), other.line()),
      at.fieldOr("wait", Place.list(Wire::readPiece), other.wait_()),
      at.fieldOr("done", Place.list(Wire::readPiece), other.done()),
      at.fieldOr("unsure", Place.list(Wire::readPiece), other.unsure()),
      at.fieldOr("blank", Place.option(Place::text), other.blank())
    );
  }

  public static void writeWording(Writer to, Wording x) {
    to.open();
    to.field("fact", x.fact(), Writer::text);
    to.field("line", x.line(), Writer.list(Wire::writePiece));
    to.field("wait", x.wait_(), Writer.list(Wire::writePiece));
    to.field("done", x.done(), Writer.list(Wire::writePiece));
    to.field("unsure", x.unsure(), Writer.list(Wire::writePiece));
    to.field("blank", x.blank(), Writer.option(Writer::text));
    to.close();
  }

  public static Tongue readTongue(Place at) {
    at.only("language", "opening", "fillers", "fallback", "lines");
    var other = Tongue.builder(null).build();
    return new Tongue(
      at.field("language", Place::text),
      at.fieldOr("opening", Place::text, other.opening()),
      at.fieldOr("fillers", Place.list(Place::text), other.fillers()),
      at.fieldOr("fallback", Place::text, other.fallback()),
      at.fieldOr("lines", Place.list(Wire::readWording), other.lines())
    );
  }

  public static void writeTongue(Writer to, Tongue x) {
    to.open();
    to.field("language", x.language(), Writer::text);
    to.field("opening", x.opening(), Writer::text);
    to.field("fillers", x.fillers(), Writer.list(Writer::text));
    to.field("fallback", x.fallback(), Writer::text);
    to.field("lines", x.lines(), Writer.list(Wire::writeWording));
    to.close();
  }

  public static Agent readAgent(Place at) {
    at.only(
      "role",
      "opening",
      "facts",
      "can",
      "always",
      "guidance",
      "human",
      "bare",
      "pace",
      "fillers",
      "fallback",
      "language",
      "tongues"
    );
    var other = Agent.builder(null, null).build();
    return new Agent(
      at.field("role", Place::text),
      at.fieldOr("opening", Place::text, other.opening()),
      at.field("facts", Place.list(Wire::readFact)),
      at.fieldOr("can", Place.list(Place::text), other.can()),
      at.fieldOr("always", Place.list(Place::text), other.always()),
      at.fieldOr("guidance", Place.list(Place::text), other.guidance()),
      at.fieldOr("human", Place::flag, other.human()),
      at.fieldOr("bare", Place::flag, other.bare()),
      at.fieldOr("pace", Wire::readPace, other.pace()),
      at.fieldOr("fillers", Place.list(Place::text), other.fillers()),
      at.fieldOr("fallback", Place::text, other.fallback()),
      at.fieldOr("language", Place.option(Place::text), other.language()),
      at.fieldOr("tongues", Place.list(Wire::readTongue), other.tongues())
    );
  }

  public static void writeAgent(Writer to, Agent x) {
    to.open();
    to.field("role", x.role(), Writer::text);
    to.field("opening", x.opening(), Writer::text);
    to.field("facts", x.facts(), Writer.list(Wire::writeFact));
    to.field("can", x.can(), Writer.list(Writer::text));
    to.field("always", x.always(), Writer.list(Writer::text));
    to.field("guidance", x.guidance(), Writer.list(Writer::text));
    to.field("human", x.human(), Writer::flag);
    to.field("bare", x.bare(), Writer::flag);
    to.field("pace", x.pace(), Wire::writePace);
    to.field("fillers", x.fillers(), Writer.list(Writer::text));
    to.field("fallback", x.fallback(), Writer::text);
    to.field("language", x.language(), Writer.option(Writer::text));
    to.field("tongues", x.tongues(), Writer.list(Wire::writeTongue));
    to.close();
  }

  public static Input readInput(Place at) {
    at.only("fact", "value", "trust");
    return new Input(
      at.field("fact", Place::text),
      at.field("value", Wire::readValue),
      at.field("trust", Wire::readTrust)
    );
  }

  public static void writeInput(Writer to, Input x) {
    to.open();
    to.field("fact", x.fact(), Writer::text);
    to.field("value", x.value(), Wire::writeValue);
    to.field("trust", x.trust(), Wire::writeTrust);
    to.close();
  }

  public static Known readKnown(Place at) {
    at.only("fact", "value", "trust", "inputs", "since", "firm", "spent", "turn");
    var other = Known.builder(null, null, null, 0).build();
    return new Known(
      at.field("fact", Place::text),
      at.field("value", Wire::readValue),
      at.field("trust", Wire::readTrust),
      at.fieldOr("inputs", Place.list(Wire::readInput), other.inputs()),
      at.field("since", Place::nat),
      at.fieldOr("firm", Place::flag, other.firm()),
      at.fieldOr("spent", Place::flag, other.spent()),
      at.fieldOr("turn", Place::nat, other.turn())
    );
  }

  public static void writeKnown(Writer to, Known x) {
    to.open();
    to.field("fact", x.fact(), Writer::text);
    to.field("value", x.value(), Wire::writeValue);
    to.field("trust", x.trust(), Wire::writeTrust);
    to.field("inputs", x.inputs(), Writer.list(Wire::writeInput));
    to.field("since", x.since(), Writer::number);
    to.field("firm", x.firm(), Writer::flag);
    to.field("spent", x.spent(), Writer::flag);
    to.field("turn", x.turn(), Writer::number);
    to.close();
  }

  public static Run readRun(Place at) {
    at.only("id", "fact", "inputs", "roots", "since", "told", "late", "aside", "again", "past");
    var other = Run.builder(0, null, null, 0).build();
    return new Run(
      at.field("id", Place::nat),
      at.field("fact", Place::text),
      at.field("inputs", Place.list(Wire::readInput)),
      at.fieldOr("roots", Place.list(Wire::readInput), other.roots()),
      at.field("since", Place::nat),
      at.fieldOr("told", Place::flag, other.told()),
      at.fieldOr("late", Place::flag, other.late()),
      at.fieldOr("aside", Place::flag, other.aside()),
      at.fieldOr("again", Place::flag, other.again()),
      at.fieldOr("past", Place::flag, other.past())
    );
  }

  public static void writeRun(Writer to, Run x) {
    to.open();
    to.field("id", x.id(), Writer::number);
    to.field("fact", x.fact(), Writer::text);
    to.field("inputs", x.inputs(), Writer.list(Wire::writeInput));
    to.field("roots", x.roots(), Writer.list(Wire::writeInput));
    to.field("since", x.since(), Writer::number);
    to.field("told", x.told(), Writer::flag);
    to.field("late", x.late(), Writer::flag);
    to.field("aside", x.aside(), Writer::flag);
    to.field("again", x.again(), Writer::flag);
    to.field("past", x.past(), Writer::flag);
    to.close();
  }

  public static Failure readFailure(Place at) {
    at.only("id", "fact", "inputs", "roots", "reason", "broke", "again", "aside", "free", "worded", "stale");
    var other = Failure.builder(0, null, null, null).build();
    return new Failure(
      at.field("id", Place::nat),
      at.field("fact", Place::text),
      at.field("inputs", Place.list(Wire::readInput)),
      at.fieldOr("roots", Place.list(Wire::readInput), other.roots()),
      at.field("reason", Place::text),
      at.fieldOr("broke", Place::flag, other.broke()),
      at.fieldOr("again", Place::flag, other.again()),
      at.fieldOr("aside", Place::flag, other.aside()),
      at.fieldOr("free", Place::flag, other.free()),
      at.fieldOr("worded", Place::flag, other.worded()),
      at.fieldOr("stale", Place.list(Place::text), other.stale())
    );
  }

  public static void writeFailure(Writer to, Failure x) {
    to.open();
    to.field("id", x.id(), Writer::number);
    to.field("fact", x.fact(), Writer::text);
    to.field("inputs", x.inputs(), Writer.list(Wire::writeInput));
    to.field("roots", x.roots(), Writer.list(Wire::writeInput));
    to.field("reason", x.reason(), Writer::text);
    to.field("broke", x.broke(), Writer::flag);
    to.field("again", x.again(), Writer::flag);
    to.field("aside", x.aside(), Writer::flag);
    to.field("free", x.free(), Writer::flag);
    to.field("worded", x.worded(), Writer::flag);
    to.field("stale", x.stale(), Writer.list(Writer::text));
    to.close();
  }

  public static Deed readDeed(Place at) {
    at.only("fact", "inputs", "value", "since");
    return new Deed(
      at.field("fact", Place::text),
      at.field("inputs", Place.list(Wire::readInput)),
      at.field("value", Wire::readValue),
      at.field("since", Place::nat)
    );
  }

  public static void writeDeed(Writer to, Deed x) {
    to.open();
    to.field("fact", x.fact(), Writer::text);
    to.field("inputs", x.inputs(), Writer.list(Wire::writeInput));
    to.field("value", x.value(), Wire::writeValue);
    to.field("since", x.since(), Writer::number);
    to.close();
  }

  public static Speaker readSpeaker(Place at) {
    return switch (at.oneOf("person", "agent")) {
      case "person" -> Speaker.PERSON;
      case "agent" -> Speaker.AGENT;
      default -> throw Prelude.unreachable();
    };
  }

  public static void writeSpeaker(Writer to, Speaker x) {
    to.text(switch (x) {
      case PERSON -> "person";
      case AGENT -> "agent";
    });
  }

  public static Hearing readHearing(Place at) {
    return switch (at.oneOf("saying", "heard", "cut")) {
      case "saying" -> Hearing.SAYING;
      case "heard" -> Hearing.HEARD;
      case "cut" -> Hearing.CUT;
      default -> throw Prelude.unreachable();
    };
  }

  public static void writeHearing(Writer to, Hearing x) {
    to.text(switch (x) {
      case SAYING -> "saying";
      case HEARD -> "heard";
      case CUT -> "cut";
    });
  }

  public static Turn readTurn(Place at) {
    at.only("id", "who", "text", "plain", "hearing", "own", "line", "inputs", "roots", "core", "receipt", "seen");
    var other = Turn.builder(null).build();
    return new Turn(
      at.fieldOr("id", Place::nat, other.id()),
      at.fieldOr("who", Wire::readSpeaker, other.who()),
      at.field("text", Place::text),
      at.fieldOr("plain", Place::text, other.plain()),
      at.fieldOr("hearing", Wire::readHearing, other.hearing()),
      at.fieldOr("own", Place::flag, other.own()),
      at.fieldOr("line", Place.option(Place::text), other.line()),
      at.fieldOr("inputs", Place.list(Wire::readInput), other.inputs()),
      at.fieldOr("roots", Place.list(Wire::readInput), other.roots()),
      at.fieldOr("core", Place::text, other.core()),
      at.fieldOr("receipt", Place::flag, other.receipt()),
      at.fieldOr("seen", Place.option(Place::nat), other.seen())
    );
  }

  public static void writeTurn(Writer to, Turn x) {
    to.open();
    to.field("id", x.id(), Writer::number);
    to.field("who", x.who(), Wire::writeSpeaker);
    to.field("text", x.text(), Writer::text);
    to.field("plain", x.plain(), Writer::text);
    to.field("hearing", x.hearing(), Wire::writeHearing);
    to.field("own", x.own(), Writer::flag);
    to.field("line", x.line(), Writer.option(Writer::text));
    to.field("inputs", x.inputs(), Writer.list(Wire::writeInput));
    to.field("roots", x.roots(), Writer.list(Wire::writeInput));
    to.field("core", x.core(), Writer::text);
    to.field("receipt", x.receipt(), Writer::flag);
    to.field("seen", x.seen(), Writer.option(Writer::number));
    to.close();
  }

  public static Question readQuestion(Place at) {
    at.only("turn", "text", "fact", "inputs", "roots");
    var other = Question.builder(0, null, null, null).build();
    return new Question(
      at.field("turn", Place::nat),
      at.field("text", Place::text),
      at.field("fact", Place::text),
      at.field("inputs", Place.list(Wire::readInput)),
      at.fieldOr("roots", Place.list(Wire::readInput), other.roots())
    );
  }

  public static void writeQuestion(Writer to, Question x) {
    to.open();
    to.field("turn", x.turn(), Writer::number);
    to.field("text", x.text(), Writer::text);
    to.field("fact", x.fact(), Writer::text);
    to.field("inputs", x.inputs(), Writer.list(Wire::writeInput));
    to.field("roots", x.roots(), Writer.list(Wire::writeInput));
    to.close();
  }

  public static Note readNote(Place at) {
    at.only("fact", "value", "quote");
    var other = Note.builder(null, null).build();
    return new Note(
      at.field("fact", Place::text),
      at.field("value", Wire::readValue),
      at.fieldOr("quote", Place::text, other.quote())
    );
  }

  public static void writeNote(Writer to, Note x) {
    to.open();
    to.field("fact", x.fact(), Writer::text);
    to.field("value", x.value(), Wire::writeValue);
    to.field("quote", x.quote(), Writer::text);
    to.close();
  }

  public static Reading readReading(Place at) {
    return switch (at.oneOf("yes", "no", "other")) {
      case "yes" -> Reading.YES;
      case "no" -> Reading.NO;
      case "other" -> Reading.OTHER;
      default -> throw Prelude.unreachable();
    };
  }

  public static void writeReading(Writer to, Reading x) {
    to.text(switch (x) {
      case YES -> "yes";
      case NO -> "no";
      case OTHER -> "other";
    });
  }

  public static Omission readOmission(Place at) {
    at.only("fact", "quote");
    var other = Omission.builder(null).build();
    return new Omission(at.field("fact", Place::text), at.fieldOr("quote", Place::text, other.quote()));
  }

  public static void writeOmission(Writer to, Omission x) {
    to.open();
    to.field("fact", x.fact(), Writer::text);
    to.field("quote", x.quote(), Writer::text);
    to.close();
  }

  public static Exchange readExchange(Place at) {
    at.only("question", "reply", "without");
    var other = Exchange.builder(null, null).build();
    return new Exchange(
      at.field("question", Place::text),
      at.field("reply", Place::text),
      at.fieldOr("without", Place.list(Place::text), other.without())
    );
  }

  public static void writeExchange(Writer to, Exchange x) {
    to.open();
    to.field("question", x.question(), Writer::text);
    to.field("reply", x.reply(), Writer::text);
    to.field("without", x.without(), Writer.list(Writer::text));
    to.close();
  }

  public static Suppose readSuppose(Place at) {
    at.only("fact", "given");
    return new Suppose(at.field("fact", Place::text), at.field("given", Place.list(Wire::readNote)));
  }

  public static void writeSuppose(Writer to, Suppose x) {
    to.open();
    to.field("fact", x.fact(), Writer::text);
    to.field("given", x.given(), Writer.list(Wire::writeNote));
    to.close();
  }

  public static Notes readNotes(Place at) {
    at.only("facts", "want", "drop", "asked", "without", "suppose", "wait", "human", "bye", "faults");
    var other = Notes.builder().build();
    return new Notes(
      at.fieldOr("facts", Place.list(Wire::readNote), other.facts()),
      at.fieldOr("want", Place.list(Place::text), other.want()),
      at.fieldOr("drop", Place.list(Place::text), other.drop()),
      at.fieldOr("asked", Place.list(Place::text), other.asked()),
      at.fieldOr("without", Place.list(Wire::readOmission), other.without()),
      at.fieldOr("suppose", Place.list(Wire::readSuppose), other.suppose()),
      at.fieldOr("wait", Place::flag, other.wait_()),
      at.fieldOr("human", Place::flag, other.human()),
      at.fieldOr("bye", Place.option(Place::text), other.bye()),
      at.fieldOr("faults", Place.list(Place::text), other.faults())
    );
  }

  public static void writeNotes(Writer to, Notes x) {
    to.open();
    to.field("facts", x.facts(), Writer.list(Wire::writeNote));
    to.field("want", x.want(), Writer.list(Writer::text));
    to.field("drop", x.drop(), Writer.list(Writer::text));
    to.field("asked", x.asked(), Writer.list(Writer::text));
    to.field("without", x.without(), Writer.list(Wire::writeOmission));
    to.field("suppose", x.suppose(), Writer.list(Wire::writeSuppose));
    to.field("wait", x.wait_(), Writer::flag);
    to.field("human", x.human(), Writer::flag);
    to.field("bye", x.bye(), Writer.option(Writer::text));
    to.field("faults", x.faults(), Writer.list(Writer::text));
    to.close();
  }

  public static Thought readThought(Place at) {
    at.only(
      "id",
      "since",
      "guess",
      "draft",
      "question",
      "reading",
      "words",
      "muted",
      "mending",
      "shown",
      "asked",
      "wants",
      "asides",
      "failed",
      "due",
      "parting",
      "vital",
      "noted",
      "notes",
      "finished"
    );
    var other = Thought.builder(0, 0).build();
    return new Thought(
      at.field("id", Place::nat),
      at.field("since", Place::nat),
      at.fieldOr("guess", Place.option(Place::text), other.guess()),
      at.fieldOr("draft", Place::text, other.draft()),
      at.fieldOr("question", Place.option(Wire::readQuestion), other.question()),
      at.fieldOr("reading", Place.option(Wire::readReading), other.reading()),
      at.fieldOr("words", Place::text, other.words()),
      at.fieldOr("muted", Place::flag, other.muted()),
      at.fieldOr("mending", Place::flag, other.mending()),
      at.fieldOr("shown", Place.list(Place::text), other.shown()),
      at.fieldOr("asked", Place.list(Place::text), other.asked()),
      at.fieldOr("wants", Place.list(Place::text), other.wants()),
      at.fieldOr("asides", Place.list(Place::text), other.asides()),
      at.fieldOr("failed", Place.list(Place::nat), other.failed()),
      at.fieldOr("due", Place::flag, other.due()),
      at.fieldOr("parting", Place::flag, other.parting()),
      at.fieldOr("vital", Place::flag, other.vital()),
      at.fieldOr("noted", Place::flag, other.noted()),
      at.fieldOr("notes", Place.option(Wire::readNotes), other.notes()),
      at.fieldOr("finished", Place::flag, other.finished())
    );
  }

  public static void writeThought(Writer to, Thought x) {
    to.open();
    to.field("id", x.id(), Writer::number);
    to.field("since", x.since(), Writer::number);
    to.field("guess", x.guess(), Writer.option(Writer::text));
    to.field("draft", x.draft(), Writer::text);
    to.field("question", x.question(), Writer.option(Wire::writeQuestion));
    to.field("reading", x.reading(), Writer.option(Wire::writeReading));
    to.field("words", x.words(), Writer::text);
    to.field("muted", x.muted(), Writer::flag);
    to.field("mending", x.mending(), Writer::flag);
    to.field("shown", x.shown(), Writer.list(Writer::text));
    to.field("asked", x.asked(), Writer.list(Writer::text));
    to.field("wants", x.wants(), Writer.list(Writer::text));
    to.field("asides", x.asides(), Writer.list(Writer::text));
    to.field("failed", x.failed(), Writer.list(Writer::number));
    to.field("due", x.due(), Writer::flag);
    to.field("parting", x.parting(), Writer::flag);
    to.field("vital", x.vital(), Writer::flag);
    to.field("noted", x.noted(), Writer::flag);
    to.field("notes", x.notes(), Writer.option(Wire::writeNotes));
    to.field("finished", x.finished(), Writer::flag);
    to.close();
  }

  public static Lookout readLookout(Place at) {
    at.only("id", "since", "guess", "late", "found");
    var other = Lookout.builder(0, 0).build();
    return new Lookout(
      at.field("id", Place::nat),
      at.field("since", Place::nat),
      at.fieldOr("guess", Place.option(Place::text), other.guess()),
      at.fieldOr("late", Place::flag, other.late()),
      at.fieldOr("found", Place.option(Place.list(Wire::readNote)), other.found())
    );
  }

  public static void writeLookout(Writer to, Lookout x) {
    to.open();
    to.field("id", x.id(), Writer::number);
    to.field("since", x.since(), Writer::number);
    to.field("guess", x.guess(), Writer.option(Writer::text));
    to.field("late", x.late(), Writer::flag);
    to.field("found", x.found(), Writer.option(Writer.list(Wire::writeNote)));
    to.close();
  }

  public static Message readMessage(Place at) {
    at.only("who", "text");
    return new Message(at.field("who", Wire::readSpeaker), at.field("text", Place::text));
  }

  public static void writeMessage(Writer to, Message x) {
    to.open();
    to.field("who", x.who(), Wire::writeSpeaker);
    to.field("text", x.text(), Writer::text);
    to.close();
  }

  public static Prompt readPrompt(Place at) {
    at.only("system", "messages", "situation");
    return new Prompt(
      at.field("system", Place::text),
      at.field("messages", Place.list(Wire::readMessage)),
      at.field("situation", Place::text)
    );
  }

  public static void writePrompt(Writer to, Prompt x) {
    to.open();
    to.field("system", x.system(), Writer::text);
    to.field("messages", x.messages(), Writer.list(Wire::writeMessage));
    to.field("situation", x.situation(), Writer::text);
    to.close();
  }

  public static Effect readEffect(Place at) {
    return switch (at.kind(
      "think",
      "watch",
      "missed",
      "forget",
      "say",
      "close",
      "hush",
      "run",
      "wake",
      "handoff",
      "leave"
    )) {
      case "think" -> {
        at.only("kind", "id", "prompt", "exchange");
        yield new Effect.Think(
          at.field("id", Place::nat),
          at.field("prompt", Wire::readPrompt),
          at.field("exchange", Place.option(Wire::readExchange))
        );
      }
      case "watch" -> {
        at.only("kind", "id", "exchange");
        yield new Effect.Watch(at.field("id", Place::nat), at.field("exchange", Wire::readExchange));
      }
      case "missed" -> {
        at.only("kind", "id");
        yield new Effect.Missed(at.field("id", Place::nat));
      }
      case "forget" -> {
        at.only("kind", "id");
        yield new Effect.Forget(at.field("id", Place::nat));
      }
      case "say" -> {
        at.only("kind", "id", "text");
        yield new Effect.Say(at.field("id", Place::nat), at.field("text", Place::text));
      }
      case "close" -> {
        at.only("kind", "id");
        yield new Effect.Close(at.field("id", Place::nat));
      }
      case "hush" -> {
        at.only("kind");
        yield new Effect.Hush();
      }
      case "run" -> {
        at.only("kind", "id", "fact", "inputs");
        yield new Effect.Run(
          at.field("id", Place::nat),
          at.field("fact", Place::text),
          at.field("inputs", Place.list(Wire::readInput))
        );
      }
      case "wake" -> {
        at.only("kind", "time");
        yield new Effect.Wake(at.field("time", Place::nat));
      }
      case "handoff" -> {
        at.only("kind", "reason");
        yield new Effect.Handoff(at.field("reason", Place::text));
      }
      case "leave" -> {
        at.only("kind");
        yield new Effect.Leave();
      }
      default -> throw Prelude.unreachable();
    };
  }

  public static void writeEffect(Writer to, Effect x) {
    to.open();
    switch (x) {
      case Effect.Think it -> {
        to.kind("think");
        to.field("id", it.id(), Writer::number);
        to.field("prompt", it.prompt(), Wire::writePrompt);
        to.field("exchange", it.exchange(), Writer.option(Wire::writeExchange));
      }
      case Effect.Watch it -> {
        to.kind("watch");
        to.field("id", it.id(), Writer::number);
        to.field("exchange", it.exchange(), Wire::writeExchange);
      }
      case Effect.Missed it -> {
        to.kind("missed");
        to.field("id", it.id(), Writer::number);
      }
      case Effect.Forget it -> {
        to.kind("forget");
        to.field("id", it.id(), Writer::number);
      }
      case Effect.Say it -> {
        to.kind("say");
        to.field("id", it.id(), Writer::number);
        to.field("text", it.text(), Writer::text);
      }
      case Effect.Close it -> {
        to.kind("close");
        to.field("id", it.id(), Writer::number);
      }
      case Effect.Hush it -> to.kind("hush");
      case Effect.Run it -> {
        to.kind("run");
        to.field("id", it.id(), Writer::number);
        to.field("fact", it.fact(), Writer::text);
        to.field("inputs", it.inputs(), Writer.list(Wire::writeInput));
      }
      case Effect.Wake it -> {
        to.kind("wake");
        to.field("time", it.time(), Writer::number);
      }
      case Effect.Handoff it -> {
        to.kind("handoff");
        to.field("reason", it.reason(), Writer::text);
      }
      case Effect.Leave it -> to.kind("leave");
    }
    to.close();
  }

  public static Aside readAside(Place at) {
    at.only("fact", "inputs", "text", "turn");
    var other = Aside.builder(null, null, null).build();
    return new Aside(
      at.field("fact", Place::text),
      at.field("inputs", Place.list(Wire::readInput)),
      at.field("text", Place::text),
      at.fieldOr("turn", Place.option(Place::nat), other.turn())
    );
  }

  public static void writeAside(Writer to, Aside x) {
    to.open();
    to.field("fact", x.fact(), Writer::text);
    to.field("inputs", x.inputs(), Writer.list(Wire::writeInput));
    to.field("text", x.text(), Writer::text);
    to.field("turn", x.turn(), Writer.option(Writer::number));
    to.close();
  }

  public static Admission readAdmission(Place at) {
    at.only("run", "turn");
    return new Admission(at.field("run", Place::nat), at.field("turn", Place::nat));
  }

  public static void writeAdmission(Writer to, Admission x) {
    to.open();
    to.field("run", x.run(), Writer::number);
    to.field("turn", x.turn(), Writer::number);
    to.close();
  }

  public static Repeat readRepeat(Place at) {
    at.only("fact", "since");
    return new Repeat(at.field("fact", Place::text), at.field("since", Place::nat));
  }

  public static void writeRepeat(Writer to, Repeat x) {
    to.open();
    to.field("fact", x.fact(), Writer::text);
    to.field("since", x.since(), Writer::number);
    to.close();
  }

  public static State readState(Place at) {
    at.only(
      "known",
      "wants",
      "leaning",
      "runs",
      "failures",
      "admitted",
      "deeds",
      "asides",
      "talk",
      "hidden",
      "receipts",
      "question",
      "asked",
      "declined",
      "thought",
      "lookouts",
      "news",
      "unread",
      "settled",
      "offered",
      "latest",
      "due",
      "refused",
      "extra",
      "calls",
      "lost",
      "person",
      "owed",
      "unanswered",
      "urged",
      "agreed",
      "vain",
      "fillers",
      "filled",
      "missed",
      "quiet",
      "patient",
      "recheck",
      "sought",
      "begged",
      "waived",
      "hints",
      "repeats",
      "rechecks",
      "lacked",
      "nudged",
      "lull",
      "leaving",
      "gone",
      "over",
      "nextId",
      "out"
    );
    var other = State.builder().build();
    return new State(
      at.fieldOr("known", Place.list(Wire::readKnown), other.known()),
      at.fieldOr("wants", Place.list(Place::text), other.wants()),
      at.fieldOr("leaning", Place.list(Place::text), other.leaning()),
      at.fieldOr("runs", Place.list(Wire::readRun), other.runs()),
      at.fieldOr("failures", Place.list(Wire::readFailure), other.failures()),
      at.fieldOr("admitted", Place.list(Wire::readAdmission), other.admitted()),
      at.fieldOr("deeds", Place.list(Wire::readDeed), other.deeds()),
      at.fieldOr("asides", Place.list(Wire::readAside), other.asides()),
      at.fieldOr("talk", Place.list(Wire::readTurn), other.talk()),
      at.fieldOr("hidden", Place.list(Place::nat), other.hidden()),
      at.fieldOr("receipts", Place.list(Wire::readTurn), other.receipts()),
      at.fieldOr("question", Place.option(Wire::readQuestion), other.question()),
      at.fieldOr("asked", Place.list(Wire::readQuestion), other.asked()),
      at.fieldOr("declined", Place.list(Wire::readQuestion), other.declined()),
      at.fieldOr("thought", Place.option(Wire::readThought), other.thought()),
      at.fieldOr("lookouts", Place.list(Wire::readLookout), other.lookouts()),
      at.fieldOr("news", Place::flag, other.news()),
      at.fieldOr("unread", Place::flag, other.unread()),
      at.fieldOr("settled", Place::flag, other.settled()),
      at.fieldOr("offered", Place.list(Place::text), other.offered()),
      at.fieldOr("latest", Place::nat, other.latest()),
      at.fieldOr("due", Place::flag, other.due()),
      at.fieldOr("refused", Place.list(Place::text), other.refused()),
      at.fieldOr("extra", Place::nat, other.extra()),
      at.fieldOr("calls", Place::nat, other.calls()),
      at.fieldOr("lost", Place::nat, other.lost()),
      at.fieldOr("person", Place::flag, other.person()),
      at.fieldOr("owed", Place.option(Place::nat), other.owed()),
      at.fieldOr("unanswered", Place::flag, other.unanswered()),
      at.fieldOr("urged", Place::flag, other.urged()),
      at.fieldOr("agreed", Place.option(Place::text), other.agreed()),
      at.fieldOr("vain", Place::flag, other.vain()),
      at.fieldOr("fillers", Place::nat, other.fillers()),
      at.fieldOr("filled", Place::nat, other.filled()),
      at.fieldOr("missed", Place::nat, other.missed()),
      at.fieldOr("quiet", Place.option(Place::nat), other.quiet()),
      at.fieldOr("patient", Place::flag, other.patient()),
      at.fieldOr("recheck", Place.list(Wire::readInput), other.recheck()),
      at.fieldOr("sought", Place.list(Place::text), other.sought()),
      at.fieldOr("begged", Place.list(Place::text), other.begged()),
      at.fieldOr("waived", Place.list(Place::text), other.waived()),
      at.fieldOr("hints", Place.list(Wire::readNote), other.hints()),
      at.fieldOr("repeats", Place.list(Wire::readRepeat), other.repeats()),
      at.fieldOr("rechecks", Place::nat, other.rechecks()),
      at.fieldOr("lacked", Place.list(Place::text), other.lacked()),
      at.fieldOr("nudged", Place::nat, other.nudged()),
      at.fieldOr("lull", Place::flag, other.lull()),
      at.fieldOr("leaving", Place::flag, other.leaving()),
      at.fieldOr("gone", Place.option(Place::nat), other.gone()),
      at.fieldOr("over", Place::flag, other.over()),
      at.fieldOr("nextId", Place::nat, other.nextId()),
      at.fieldOr("out", Place.list(Wire::readEffect), other.out())
    );
  }

  public static void writeState(Writer to, State x) {
    to.open();
    to.field("known", x.known(), Writer.list(Wire::writeKnown));
    to.field("wants", x.wants(), Writer.list(Writer::text));
    to.field("leaning", x.leaning(), Writer.list(Writer::text));
    to.field("runs", x.runs(), Writer.list(Wire::writeRun));
    to.field("failures", x.failures(), Writer.list(Wire::writeFailure));
    to.field("admitted", x.admitted(), Writer.list(Wire::writeAdmission));
    to.field("deeds", x.deeds(), Writer.list(Wire::writeDeed));
    to.field("asides", x.asides(), Writer.list(Wire::writeAside));
    to.field("talk", x.talk(), Writer.list(Wire::writeTurn));
    to.field("hidden", x.hidden(), Writer.list(Writer::number));
    to.field("receipts", x.receipts(), Writer.list(Wire::writeTurn));
    to.field("question", x.question(), Writer.option(Wire::writeQuestion));
    to.field("asked", x.asked(), Writer.list(Wire::writeQuestion));
    to.field("declined", x.declined(), Writer.list(Wire::writeQuestion));
    to.field("thought", x.thought(), Writer.option(Wire::writeThought));
    to.field("lookouts", x.lookouts(), Writer.list(Wire::writeLookout));
    to.field("news", x.news(), Writer::flag);
    to.field("unread", x.unread(), Writer::flag);
    to.field("settled", x.settled(), Writer::flag);
    to.field("offered", x.offered(), Writer.list(Writer::text));
    to.field("latest", x.latest(), Writer::number);
    to.field("due", x.due(), Writer::flag);
    to.field("refused", x.refused(), Writer.list(Writer::text));
    to.field("extra", x.extra(), Writer::number);
    to.field("calls", x.calls(), Writer::number);
    to.field("lost", x.lost(), Writer::number);
    to.field("person", x.person(), Writer::flag);
    to.field("owed", x.owed(), Writer.option(Writer::number));
    to.field("unanswered", x.unanswered(), Writer::flag);
    to.field("urged", x.urged(), Writer::flag);
    to.field("agreed", x.agreed(), Writer.option(Writer::text));
    to.field("vain", x.vain(), Writer::flag);
    to.field("fillers", x.fillers(), Writer::number);
    to.field("filled", x.filled(), Writer::number);
    to.field("missed", x.missed(), Writer::number);
    to.field("quiet", x.quiet(), Writer.option(Writer::number));
    to.field("patient", x.patient(), Writer::flag);
    to.field("recheck", x.recheck(), Writer.list(Wire::writeInput));
    to.field("sought", x.sought(), Writer.list(Writer::text));
    to.field("begged", x.begged(), Writer.list(Writer::text));
    to.field("waived", x.waived(), Writer.list(Writer::text));
    to.field("hints", x.hints(), Writer.list(Wire::writeNote));
    to.field("repeats", x.repeats(), Writer.list(Wire::writeRepeat));
    to.field("rechecks", x.rechecks(), Writer::number);
    to.field("lacked", x.lacked(), Writer.list(Writer::text));
    to.field("nudged", x.nudged(), Writer::number);
    to.field("lull", x.lull(), Writer::flag);
    to.field("leaving", x.leaving(), Writer::flag);
    to.field("gone", x.gone(), Writer.option(Writer::number));
    to.field("over", x.over(), Writer::flag);
    to.field("nextId", x.nextId(), Writer::number);
    to.field("out", x.out(), Writer.list(Wire::writeEffect));
    to.close();
  }

  public static Outcome readOutcome(Place at) {
    return switch (at.kind("ok", "no", "broke")) {
      case "ok" -> {
        at.only("kind", "value");
        yield new Outcome.Ok(at.field("value", Wire::readValue));
      }
      case "no" -> {
        at.only("kind", "reason", "tell", "stale", "free");
        yield new Outcome.No(
          at.field("reason", Place::text),
          at.field("tell", Place::text),
          at.field("stale", Place.list(Place::text)),
          at.field("free", Place::flag)
        );
      }
      case "broke" -> {
        at.only("kind", "reason");
        yield new Outcome.Broke(at.field("reason", Place::text));
      }
      default -> throw Prelude.unreachable();
    };
  }

  public static void writeOutcome(Writer to, Outcome x) {
    to.open();
    switch (x) {
      case Outcome.Ok it -> {
        to.kind("ok");
        to.field("value", it.value(), Wire::writeValue);
      }
      case Outcome.No it -> {
        to.kind("no");
        to.field("reason", it.reason(), Writer::text);
        to.field("tell", it.tell(), Writer::text);
        to.field("stale", it.stale(), Writer.list(Writer::text));
        to.field("free", it.free(), Writer::flag);
      }
      case Outcome.Broke it -> {
        to.kind("broke");
        to.field("reason", it.reason(), Writer::text);
      }
    }
    to.close();
  }

  public static Event readEvent(Place at) {
    return switch (at.kind(
      "begin",
      "speaking",
      "maybe",
      "said",
      "pressed",
      "heard",
      "cut",
      "spoke",
      "read",
      "noted",
      "sensed",
      "thought",
      "lost",
      "ran",
      "told",
      "finish",
      "gone",
      "resumed",
      "tick"
    )) {
      case "begin" -> {
        at.only("kind");
        yield new Event.Begin();
      }
      case "speaking" -> {
        at.only("kind");
        yield new Event.Speaking();
      }
      case "maybe" -> {
        at.only("kind", "text", "plain");
        yield new Event.Maybe(at.field("text", Place::text), at.field("plain", Place::text));
      }
      case "said" -> {
        at.only("kind", "text", "plain", "seen");
        yield new Event.Said(
          at.field("text", Place::text),
          at.field("plain", Place::text),
          at.field("seen", Place.option(Place::nat))
        );
      }
      case "pressed" -> {
        at.only("kind", "yes", "turn");
        yield new Event.Pressed(at.field("yes", Place::flag), at.field("turn", Place::nat));
      }
      case "heard" -> {
        at.only("kind", "id");
        yield new Event.Heard(at.field("id", Place::nat));
      }
      case "cut" -> {
        at.only("kind", "id", "text");
        yield new Event.Cut(at.field("id", Place::nat), at.field("text", Place::text));
      }
      case "spoke" -> {
        at.only("kind", "call", "text");
        yield new Event.Spoke(at.field("call", Place::nat), at.field("text", Place::text));
      }
      case "read" -> {
        at.only("kind", "call", "reading");
        yield new Event.Read(at.field("call", Place::nat), at.field("reading", Wire::readReading));
      }
      case "noted" -> {
        at.only("kind", "call", "notes");
        yield new Event.Noted(at.field("call", Place::nat), at.field("notes", Wire::readNotes));
      }
      case "sensed" -> {
        at.only("kind", "lookout", "found");
        yield new Event.Sensed(at.field("lookout", Place::nat), at.field("found", Place.list(Wire::readNote)));
      }
      case "thought" -> {
        at.only("kind", "call");
        yield new Event.Thought(at.field("call", Place::nat));
      }
      case "lost" -> {
        at.only("kind", "call", "declined");
        yield new Event.Lost(at.field("call", Place::nat), at.field("declined", Place::flag));
      }
      case "ran" -> {
        at.only("kind", "run", "outcome");
        yield new Event.Ran(at.field("run", Place::nat), at.field("outcome", Wire::readOutcome));
      }
      case "told" -> {
        at.only("kind", "fact", "value");
        yield new Event.Told(at.field("fact", Place::text), at.field("value", Place.option(Wire::readValue)));
      }
      case "finish" -> {
        at.only("kind", "text");
        yield new Event.Finish(at.field("text", Place::text));
      }
      case "gone" -> {
        at.only("kind", "atOnce");
        yield new Event.Gone(at.field("atOnce", Place::flag));
      }
      case "resumed" -> {
        at.only("kind");
        yield new Event.Resumed();
      }
      case "tick" -> {
        at.only("kind");
        yield new Event.Tick();
      }
      default -> throw Prelude.unreachable();
    };
  }

  public static void writeEvent(Writer to, Event x) {
    to.open();
    switch (x) {
      case Event.Begin it -> to.kind("begin");
      case Event.Speaking it -> to.kind("speaking");
      case Event.Maybe it -> {
        to.kind("maybe");
        to.field("text", it.text(), Writer::text);
        to.field("plain", it.plain(), Writer::text);
      }
      case Event.Said it -> {
        to.kind("said");
        to.field("text", it.text(), Writer::text);
        to.field("plain", it.plain(), Writer::text);
        to.field("seen", it.seen(), Writer.option(Writer::number));
      }
      case Event.Pressed it -> {
        to.kind("pressed");
        to.field("yes", it.yes(), Writer::flag);
        to.field("turn", it.turn(), Writer::number);
      }
      case Event.Heard it -> {
        to.kind("heard");
        to.field("id", it.id(), Writer::number);
      }
      case Event.Cut it -> {
        to.kind("cut");
        to.field("id", it.id(), Writer::number);
        to.field("text", it.text(), Writer::text);
      }
      case Event.Spoke it -> {
        to.kind("spoke");
        to.field("call", it.call(), Writer::number);
        to.field("text", it.text(), Writer::text);
      }
      case Event.Read it -> {
        to.kind("read");
        to.field("call", it.call(), Writer::number);
        to.field("reading", it.reading(), Wire::writeReading);
      }
      case Event.Noted it -> {
        to.kind("noted");
        to.field("call", it.call(), Writer::number);
        to.field("notes", it.notes(), Wire::writeNotes);
      }
      case Event.Sensed it -> {
        to.kind("sensed");
        to.field("lookout", it.lookout(), Writer::number);
        to.field("found", it.found(), Writer.list(Wire::writeNote));
      }
      case Event.Thought it -> {
        to.kind("thought");
        to.field("call", it.call(), Writer::number);
      }
      case Event.Lost it -> {
        to.kind("lost");
        to.field("call", it.call(), Writer::number);
        to.field("declined", it.declined(), Writer::flag);
      }
      case Event.Ran it -> {
        to.kind("ran");
        to.field("run", it.run(), Writer::number);
        to.field("outcome", it.outcome(), Wire::writeOutcome);
      }
      case Event.Told it -> {
        to.kind("told");
        to.field("fact", it.fact(), Writer::text);
        to.field("value", it.value(), Writer.option(Wire::writeValue));
      }
      case Event.Finish it -> {
        to.kind("finish");
        to.field("text", it.text(), Writer::text);
      }
      case Event.Gone it -> {
        to.kind("gone");
        to.field("atOnce", it.atOnce(), Writer::flag);
      }
      case Event.Resumed it -> to.kind("resumed");
      case Event.Tick it -> to.kind("tick");
    }
    to.close();
  }
}
