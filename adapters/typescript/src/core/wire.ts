// Generated from core/ by `lake exe render`. Don't edit it.

/*
 * Reads the types of the core from JSON and writes them. Whatever doesn't fit is an error that says where it is.
 */

import { Place, flag, int, list, nat, option, text } from "../place.ts";
import { jsonNumber } from "./data/json.ts";
import type { Json } from "./data/json.ts";
import { makeItem, makeValue, makeNeed, makeWork, makeFact, makePace, makeWording, makeTongue, makeAgent } from "./agent.ts";
import type { Rendering, Item, Value, Trust, Test, Need, Piece, Work, How, Fact, Pace, Wording, Tongue, Agent } from "./agent.ts";
import { makeKnown, makeRun, makeFailure, makeTurn, makeQuestion, makeNote, makeOmission, makeExchange, makeNotes, makeThought, makeLookout, makeAside, makeState } from "./state.ts";
import type { Input, Known, Run, Failure, Deed, Speaker, Hearing, Turn, Question, Note, Reading, Omission, Exchange, Suppose, Notes, Thought, Lookout, Message, Prompt, Effect, Aside, Admission, Repeat, State } from "./state.ts";
import type { Outcome, Event } from "./step.ts";

export function readJson({ value }: Place): Json {
  const inside = (value: unknown): Json => readJson(new Place(value, ""));
  if (value === null) return { kind: "null" };
  if (typeof value === "boolean") return { kind: "bool", value: value };
  if (typeof value === "number") return { kind: "num", text: jsonNumber(String(value)) };
  if (typeof value === "string") return { kind: "str", text: value.toWellFormed() };
  if (Array.isArray(value)) return { kind: "list", items: value.map(inside) };
  return { kind: "obj", fields: Object.entries(value as object).map(([name, value]) => [name.toWellFormed(), inside(value)] as const) };
}

export function writeJson(value: Json): unknown {
  switch (value.kind) {
    case "null": return null;
    case "num": return Number(value.text);
    case "list": return value.items.map(writeJson);
    case "obj": return Object.fromEntries(value.fields.map(([name, value]) => [name, writeJson(value)]));
    case "bool": return value.value;
    case "str": return value.text;
  }
}

export function readRendering(at: Place): Rendering {
  at.only("language", "text");
  return { language: at.field("language", text), text: at.field("text", text) };
}

export function readItem(at: Place): Item {
  at.only("data", "text", "number", "also");
  return makeItem({
    data: at.field("data", text),
    text: at.field("text", text),
    number: at.maybe("number", option(int)),
    also: at.maybe("also", list(readRendering))
  });
}

export function readValue(at: Place): Value {
  at.only("data", "text", "number", "items", "note", "also");
  return makeValue({
    data: at.field("data", text),
    text: at.field("text", text),
    number: at.maybe("number", option(int)),
    items: at.maybe("items", list(readItem)),
    note: at.maybe("note", text),
    also: at.maybe("also", list(readRendering))
  });
}

export function readTrust(at: Place): Trust {
  return at.oneOf("assumed", "heard", "verified");
}

export function readTest(at: Place): Test {
  const kind = at.field("kind", (at) => at.oneOf("holds", "known", "is", "isNot", "atMost", "atLeast"));
  switch (kind) {
    case "holds": {
      at.only("kind");
      return { kind };
    }
    case "known": {
      at.only("kind");
      return { kind };
    }
    case "is": {
      at.only("kind", "data");
      return { kind, data: at.field("data", text) };
    }
    case "isNot": {
      at.only("kind", "data");
      return { kind, data: at.field("data", text) };
    }
    case "atMost": {
      at.only("kind", "limit");
      return { kind, limit: at.field("limit", int) };
    }
    case "atLeast": {
      at.only("kind", "limit");
      return { kind, limit: at.field("limit", int) };
    }
  }
}

export function readNeed(at: Place): Need {
  at.only("fact", "trust", "test");
  return makeNeed({
    fact: at.field("fact", text),
    trust: at.maybe("trust", readTrust),
    test: at.maybe("test", readTest)
  });
}

export function readPiece(at: Place): Piece {
  const kind = at.field("kind", (at) => at.oneOf("words", "value"));
  switch (kind) {
    case "words": {
      at.only("kind", "text");
      return { kind, text: at.field("text", text) };
    }
    case "value": {
      at.only("kind", "facts");
      return { kind, facts: at.field("facts", list(text)) };
    }
  }
}

export function readWork(at: Place): Work {
  at.only("act", "wait", "done", "unsure", "tries", "changes", "limit", "away", "whatIf");
  return makeWork({
    act: at.maybe("act", flag),
    wait: at.maybe("wait", list(readPiece)),
    done: at.maybe("done", list(readPiece)),
    unsure: at.maybe("unsure", list(readPiece)),
    tries: at.maybe("tries", option(nat)),
    changes: at.maybe("changes", option(list(text))),
    limit: at.maybe("limit", option(nat)),
    away: at.maybe("away", flag),
    whatIf: at.maybe("whatIf", flag)
  });
}

export function readHow(at: Place): How {
  const kind = at.field("kind", (at) => at.oneOf(
    "ask",
    "infer",
    "pick",
    "run",
    "say",
    "confirm",
    "know",
    "given",
    "watch"
  ));
  switch (kind) {
    case "ask": {
      at.only("kind");
      return { kind };
    }
    case "infer": {
      at.only("kind");
      return { kind };
    }
    case "pick": {
      at.only("kind", "list");
      return { kind, list: at.field("list", text) };
    }
    case "run": {
      at.only("kind", "work");
      return { kind, work: at.field("work", readWork) };
    }
    case "say": {
      at.only("kind", "line");
      return { kind, line: at.field("line", list(readPiece)) };
    }
    case "confirm": {
      at.only("kind", "line", "button");
      return { kind, line: at.field("line", list(readPiece)), button: at.field("button", flag) };
    }
    case "know": {
      at.only("kind", "text");
      return { kind, text: at.field("text", text) };
    }
    case "given": {
      at.only("kind");
      return { kind };
    }
    case "watch": {
      at.only("kind");
      return { kind };
    }
  }
}

export function readFact(at: Place): Fact {
  at.only("name", "about", "how", "needs", "lasts", "secret", "chosen", "optional", "unasked", "slow");
  return makeFact({
    name: at.field("name", text),
    about: at.field("about", text),
    how: at.field("how", readHow),
    needs: at.maybe("needs", list(list(list(readNeed)))),
    lasts: at.maybe("lasts", option(nat)),
    secret: at.maybe("secret", flag),
    chosen: at.maybe("chosen", flag),
    optional: at.maybe("optional", option(text)),
    unasked: at.maybe("unasked", flag),
    slow: at.maybe("slow", flag)
  });
}

export function readPace(at: Place): Pace {
  at.only("first", "again", "limit", "quiet", "nudges", "watch");
  return makePace({
    first: at.maybe("first", nat),
    again: at.maybe("again", nat),
    limit: at.maybe("limit", nat),
    quiet: at.maybe("quiet", nat),
    nudges: at.maybe("nudges", nat),
    watch: at.maybe("watch", nat)
  });
}

export function readWording(at: Place): Wording {
  at.only("fact", "line", "wait", "done", "unsure", "blank");
  return makeWording({
    fact: at.field("fact", text),
    line: at.maybe("line", list(readPiece)),
    wait: at.maybe("wait", list(readPiece)),
    done: at.maybe("done", list(readPiece)),
    unsure: at.maybe("unsure", list(readPiece)),
    blank: at.maybe("blank", option(text))
  });
}

export function readTongue(at: Place): Tongue {
  at.only("language", "opening", "fillers", "fallback", "lines");
  return makeTongue({
    language: at.field("language", text),
    opening: at.maybe("opening", text),
    fillers: at.maybe("fillers", list(text)),
    fallback: at.maybe("fallback", text),
    lines: at.maybe("lines", list(readWording))
  });
}

export function readAgent(at: Place): Agent {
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
  return makeAgent({
    role: at.field("role", text),
    opening: at.maybe("opening", text),
    facts: at.field("facts", list(readFact)),
    can: at.maybe("can", list(text)),
    always: at.maybe("always", list(text)),
    guidance: at.maybe("guidance", list(text)),
    human: at.maybe("human", flag),
    bare: at.maybe("bare", flag),
    pace: at.maybe("pace", readPace),
    fillers: at.maybe("fillers", list(text)),
    fallback: at.maybe("fallback", text),
    language: at.maybe("language", option(text)),
    tongues: at.maybe("tongues", list(readTongue))
  });
}

export function readInput(at: Place): Input {
  at.only("fact", "value", "trust");
  return {
    fact: at.field("fact", text),
    value: at.field("value", readValue),
    trust: at.field("trust", readTrust)
  };
}

export function readKnown(at: Place): Known {
  at.only("fact", "value", "trust", "inputs", "since", "firm", "spent", "turn");
  return makeKnown({
    fact: at.field("fact", text),
    value: at.field("value", readValue),
    trust: at.field("trust", readTrust),
    inputs: at.maybe("inputs", list(readInput)),
    since: at.field("since", nat),
    firm: at.maybe("firm", flag),
    spent: at.maybe("spent", flag),
    turn: at.maybe("turn", nat)
  });
}

export function readRun(at: Place): Run {
  at.only("id", "fact", "inputs", "roots", "since", "told", "late", "aside", "again", "past");
  return makeRun({
    id: at.field("id", nat),
    fact: at.field("fact", text),
    inputs: at.field("inputs", list(readInput)),
    roots: at.maybe("roots", list(readInput)),
    since: at.field("since", nat),
    told: at.maybe("told", flag),
    late: at.maybe("late", flag),
    aside: at.maybe("aside", flag),
    again: at.maybe("again", flag),
    past: at.maybe("past", flag)
  });
}

export function readFailure(at: Place): Failure {
  at.only("id", "fact", "inputs", "roots", "reason", "broke", "again", "aside", "free", "worded", "stale");
  return makeFailure({
    id: at.field("id", nat),
    fact: at.field("fact", text),
    inputs: at.field("inputs", list(readInput)),
    roots: at.maybe("roots", list(readInput)),
    reason: at.field("reason", text),
    broke: at.maybe("broke", flag),
    again: at.maybe("again", flag),
    aside: at.maybe("aside", flag),
    free: at.maybe("free", flag),
    worded: at.maybe("worded", flag),
    stale: at.maybe("stale", list(text))
  });
}

export function readDeed(at: Place): Deed {
  at.only("fact", "inputs", "value", "since");
  return {
    fact: at.field("fact", text),
    inputs: at.field("inputs", list(readInput)),
    value: at.field("value", readValue),
    since: at.field("since", nat)
  };
}

export function readSpeaker(at: Place): Speaker {
  return at.oneOf("person", "agent");
}

export function readHearing(at: Place): Hearing {
  return at.oneOf("saying", "heard", "cut");
}

export function readTurn(at: Place): Turn {
  at.only(
    "id",
    "who",
    "text",
    "plain",
    "hearing",
    "own",
    "line",
    "inputs",
    "roots",
    "core",
    "receipt",
    "seen"
  );
  return makeTurn({
    id: at.maybe("id", nat),
    who: at.maybe("who", readSpeaker),
    text: at.field("text", text),
    plain: at.maybe("plain", text),
    hearing: at.maybe("hearing", readHearing),
    own: at.maybe("own", flag),
    line: at.maybe("line", option(text)),
    inputs: at.maybe("inputs", list(readInput)),
    roots: at.maybe("roots", list(readInput)),
    core: at.maybe("core", text),
    receipt: at.maybe("receipt", flag),
    seen: at.maybe("seen", option(nat))
  });
}

export function readQuestion(at: Place): Question {
  at.only("turn", "text", "fact", "inputs", "roots");
  return makeQuestion({
    turn: at.field("turn", nat),
    text: at.field("text", text),
    fact: at.field("fact", text),
    inputs: at.field("inputs", list(readInput)),
    roots: at.maybe("roots", list(readInput))
  });
}

export function readNote(at: Place): Note {
  at.only("fact", "value", "quote");
  return makeNote({
    fact: at.field("fact", text),
    value: at.field("value", readValue),
    quote: at.maybe("quote", text)
  });
}

export function readReading(at: Place): Reading {
  return at.oneOf("yes", "no", "other");
}

export function readOmission(at: Place): Omission {
  at.only("fact", "quote");
  return makeOmission({ fact: at.field("fact", text), quote: at.maybe("quote", text) });
}

export function readExchange(at: Place): Exchange {
  at.only("question", "reply", "without");
  return makeExchange({
    question: at.field("question", text),
    reply: at.field("reply", text),
    without: at.maybe("without", list(text))
  });
}

export function readSuppose(at: Place): Suppose {
  at.only("fact", "given");
  return { fact: at.field("fact", text), given: at.field("given", list(readNote)) };
}

export function readNotes(at: Place): Notes {
  at.only("facts", "want", "drop", "asked", "without", "suppose", "wait", "human", "bye", "faults");
  return makeNotes({
    facts: at.maybe("facts", list(readNote)),
    want: at.maybe("want", list(text)),
    drop: at.maybe("drop", list(text)),
    asked: at.maybe("asked", list(text)),
    without: at.maybe("without", list(readOmission)),
    suppose: at.maybe("suppose", list(readSuppose)),
    wait: at.maybe("wait", flag),
    human: at.maybe("human", flag),
    bye: at.maybe("bye", option(text)),
    faults: at.maybe("faults", list(text))
  });
}

export function readThought(at: Place): Thought {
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
  return makeThought({
    id: at.field("id", nat),
    since: at.field("since", nat),
    guess: at.maybe("guess", option(text)),
    draft: at.maybe("draft", text),
    question: at.maybe("question", option(readQuestion)),
    reading: at.maybe("reading", option(readReading)),
    words: at.maybe("words", text),
    muted: at.maybe("muted", flag),
    mending: at.maybe("mending", flag),
    shown: at.maybe("shown", list(text)),
    asked: at.maybe("asked", list(text)),
    wants: at.maybe("wants", list(text)),
    asides: at.maybe("asides", list(text)),
    failed: at.maybe("failed", list(nat)),
    due: at.maybe("due", flag),
    parting: at.maybe("parting", flag),
    vital: at.maybe("vital", flag),
    noted: at.maybe("noted", flag),
    notes: at.maybe("notes", option(readNotes)),
    finished: at.maybe("finished", flag)
  });
}

export function readLookout(at: Place): Lookout {
  at.only("id", "since", "guess", "late", "found");
  return makeLookout({
    id: at.field("id", nat),
    since: at.field("since", nat),
    guess: at.maybe("guess", option(text)),
    late: at.maybe("late", flag),
    found: at.maybe("found", option(list(readNote)))
  });
}

export function readMessage(at: Place): Message {
  at.only("who", "text");
  return { who: at.field("who", readSpeaker), text: at.field("text", text) };
}

export function readPrompt(at: Place): Prompt {
  at.only("system", "messages", "situation");
  return {
    system: at.field("system", text),
    messages: at.field("messages", list(readMessage)),
    situation: at.field("situation", text)
  };
}

export function readEffect(at: Place): Effect {
  const kind = at.field("kind", (at) => at.oneOf(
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
  ));
  switch (kind) {
    case "think": {
      at.only("kind", "id", "prompt", "exchange");
      return {
        kind,
        id: at.field("id", nat),
        prompt: at.field("prompt", readPrompt),
        exchange: at.field("exchange", option(readExchange))
      };
    }
    case "watch": {
      at.only("kind", "id", "exchange");
      return { kind, id: at.field("id", nat), exchange: at.field("exchange", readExchange) };
    }
    case "missed": {
      at.only("kind", "id");
      return { kind, id: at.field("id", nat) };
    }
    case "forget": {
      at.only("kind", "id");
      return { kind, id: at.field("id", nat) };
    }
    case "say": {
      at.only("kind", "id", "text");
      return { kind, id: at.field("id", nat), text: at.field("text", text) };
    }
    case "close": {
      at.only("kind", "id");
      return { kind, id: at.field("id", nat) };
    }
    case "hush": {
      at.only("kind");
      return { kind };
    }
    case "run": {
      at.only("kind", "id", "fact", "inputs");
      return {
        kind,
        id: at.field("id", nat),
        fact: at.field("fact", text),
        inputs: at.field("inputs", list(readInput))
      };
    }
    case "wake": {
      at.only("kind", "time");
      return { kind, time: at.field("time", nat) };
    }
    case "handoff": {
      at.only("kind", "reason");
      return { kind, reason: at.field("reason", text) };
    }
    case "leave": {
      at.only("kind");
      return { kind };
    }
  }
}

export function readAside(at: Place): Aside {
  at.only("fact", "inputs", "text", "turn");
  return makeAside({
    fact: at.field("fact", text),
    inputs: at.field("inputs", list(readInput)),
    text: at.field("text", text),
    turn: at.maybe("turn", option(nat))
  });
}

export function readAdmission(at: Place): Admission {
  at.only("run", "turn");
  return { run: at.field("run", nat), turn: at.field("turn", nat) };
}

export function readRepeat(at: Place): Repeat {
  at.only("fact", "since");
  return { fact: at.field("fact", text), since: at.field("since", nat) };
}

export function readState(at: Place): State {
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
  return makeState({
    known: at.maybe("known", list(readKnown)),
    wants: at.maybe("wants", list(text)),
    leaning: at.maybe("leaning", list(text)),
    runs: at.maybe("runs", list(readRun)),
    failures: at.maybe("failures", list(readFailure)),
    admitted: at.maybe("admitted", list(readAdmission)),
    deeds: at.maybe("deeds", list(readDeed)),
    asides: at.maybe("asides", list(readAside)),
    talk: at.maybe("talk", list(readTurn)),
    hidden: at.maybe("hidden", list(nat)),
    receipts: at.maybe("receipts", list(readTurn)),
    question: at.maybe("question", option(readQuestion)),
    asked: at.maybe("asked", list(readQuestion)),
    declined: at.maybe("declined", list(readQuestion)),
    thought: at.maybe("thought", option(readThought)),
    lookouts: at.maybe("lookouts", list(readLookout)),
    news: at.maybe("news", flag),
    unread: at.maybe("unread", flag),
    settled: at.maybe("settled", flag),
    offered: at.maybe("offered", list(text)),
    latest: at.maybe("latest", nat),
    due: at.maybe("due", flag),
    refused: at.maybe("refused", list(text)),
    extra: at.maybe("extra", nat),
    calls: at.maybe("calls", nat),
    lost: at.maybe("lost", nat),
    person: at.maybe("person", flag),
    owed: at.maybe("owed", option(nat)),
    unanswered: at.maybe("unanswered", flag),
    urged: at.maybe("urged", flag),
    agreed: at.maybe("agreed", option(text)),
    vain: at.maybe("vain", flag),
    fillers: at.maybe("fillers", nat),
    filled: at.maybe("filled", nat),
    missed: at.maybe("missed", nat),
    quiet: at.maybe("quiet", option(nat)),
    patient: at.maybe("patient", flag),
    recheck: at.maybe("recheck", list(readInput)),
    sought: at.maybe("sought", list(text)),
    begged: at.maybe("begged", list(text)),
    waived: at.maybe("waived", list(text)),
    hints: at.maybe("hints", list(readNote)),
    repeats: at.maybe("repeats", list(readRepeat)),
    rechecks: at.maybe("rechecks", nat),
    lacked: at.maybe("lacked", list(text)),
    nudged: at.maybe("nudged", nat),
    lull: at.maybe("lull", flag),
    leaving: at.maybe("leaving", flag),
    gone: at.maybe("gone", option(nat)),
    over: at.maybe("over", flag),
    nextId: at.maybe("nextId", nat),
    out: at.maybe("out", list(readEffect))
  });
}

export function readOutcome(at: Place): Outcome {
  const kind = at.field("kind", (at) => at.oneOf("ok", "no", "broke"));
  switch (kind) {
    case "ok": {
      at.only("kind", "value");
      return { kind, value: at.field("value", readValue) };
    }
    case "no": {
      at.only("kind", "reason", "tell", "stale", "free");
      return {
        kind,
        reason: at.field("reason", text),
        tell: at.field("tell", text),
        stale: at.field("stale", list(text)),
        free: at.field("free", flag)
      };
    }
    case "broke": {
      at.only("kind", "reason");
      return { kind, reason: at.field("reason", text) };
    }
  }
}

export function readEvent(at: Place): Event {
  const kind = at.field("kind", (at) => at.oneOf(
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
  ));
  switch (kind) {
    case "begin": {
      at.only("kind");
      return { kind };
    }
    case "speaking": {
      at.only("kind");
      return { kind };
    }
    case "maybe": {
      at.only("kind", "text", "plain");
      return { kind, text: at.field("text", text), plain: at.field("plain", text) };
    }
    case "said": {
      at.only("kind", "text", "plain", "seen");
      return {
        kind,
        text: at.field("text", text),
        plain: at.field("plain", text),
        seen: at.field("seen", option(nat))
      };
    }
    case "pressed": {
      at.only("kind", "yes", "turn");
      return { kind, yes: at.field("yes", flag), turn: at.field("turn", nat) };
    }
    case "heard": {
      at.only("kind", "id");
      return { kind, id: at.field("id", nat) };
    }
    case "cut": {
      at.only("kind", "id", "text");
      return { kind, id: at.field("id", nat), text: at.field("text", text) };
    }
    case "spoke": {
      at.only("kind", "call", "text");
      return { kind, call: at.field("call", nat), text: at.field("text", text) };
    }
    case "read": {
      at.only("kind", "call", "reading");
      return { kind, call: at.field("call", nat), reading: at.field("reading", readReading) };
    }
    case "noted": {
      at.only("kind", "call", "notes");
      return { kind, call: at.field("call", nat), notes: at.field("notes", readNotes) };
    }
    case "sensed": {
      at.only("kind", "lookout", "found");
      return { kind, lookout: at.field("lookout", nat), found: at.field("found", list(readNote)) };
    }
    case "thought": {
      at.only("kind", "call");
      return { kind, call: at.field("call", nat) };
    }
    case "lost": {
      at.only("kind", "call", "declined");
      return { kind, call: at.field("call", nat), declined: at.field("declined", flag) };
    }
    case "ran": {
      at.only("kind", "run", "outcome");
      return { kind, run: at.field("run", nat), outcome: at.field("outcome", readOutcome) };
    }
    case "told": {
      at.only("kind", "fact", "value");
      return { kind, fact: at.field("fact", text), value: at.field("value", option(readValue)) };
    }
    case "finish": {
      at.only("kind", "text");
      return { kind, text: at.field("text", text) };
    }
    case "gone": {
      at.only("kind", "atOnce");
      return { kind, atOnce: at.field("atOnce", flag) };
    }
    case "resumed": {
      at.only("kind");
      return { kind };
    }
    case "tick": {
      at.only("kind");
      return { kind };
    }
  }
}
