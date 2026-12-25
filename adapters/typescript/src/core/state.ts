// Generated from core/ by `lake exe render`. Don't edit it.

/*
 * # What the engine remembers
 *
 * The state is a plain value. Together with the agent it determines everything the engine does next, so a
 * conversation can be stored, resumed, replayed and tested without a model or a microphone.
 */

import { filterMap, has, mapSome, unreachable, withDefaults } from "../prelude.ts";
import type { Init } from "../prelude.ts";
import { webOrder } from "./order.ts";
import type { Links } from "./order.ts";
import { valueTextIn, valueIsNothing, trustCovers, testPasses, agentInTongue, agentFind, factAllNeeds, factPicksFrom, factOpen, factSupplied, agentIsConfirm, agentLeads, agentDepth } from "./agent.ts";
import type { Time, Value, Trust, Need, Piece, Line, Fact, Tongue, Agent } from "./agent.ts";

/** A value that something else was made from. */
export interface Input {
  readonly fact: string;
  readonly value: Value;
  readonly trust: Trust;
}

/**
 * An entry in the notebook: the value of a fact and everything it was made from. It only counts while all of
 * its inputs still count and have the same values; see `look`.
 */
export interface Known {
  readonly fact: string;
  readonly value: Value;
  readonly trust: Trust;
  readonly inputs: readonly Input[];
  readonly since: Time;
  /**
   * Whether this is a finished act. Its `inputs` are what the user gave for it. It stays done when one of
   * them is forgotten, but it no longer counts when one of them gets another value.
   */
  readonly firm: boolean;
  /**
   * Whether this no longer counts: an act or a "no" has made it out of date, or the user has left it out
   * since, or has named another value that couldn't be noted yet.
   */
  readonly spent: boolean;
  /**
   * What the user says from this turn on was said after this was noted, so it can correct this value. For
   * something that was looked up or supplied, `turn` tells whether the value is new since the model last
   * spoke.
   */
  readonly turn: number;
}

/** Builds Known, with the defaults of the core for the fields that are left out. */
export function makeKnown(init: Init<Known, "inputs" | "firm" | "spent" | "turn">): Known {
  return withDefaults<Known, "inputs" | "firm" | "spent" | "turn">({
    inputs: [],
    firm: false,
    spent: false,
    turn: 0
  }, init);
}

/** Application code that has been started and hasn't returned yet. */
export interface Run {
  readonly id: number;
  readonly fact: string;
  readonly inputs: readonly Input[];
  /** What the user, the application and the model gave for it, traced back through any lookups in between. */
  readonly roots: readonly Input[];
  readonly since: Time;
  /** Whether the user has been told to wait for this. */
  readonly told: boolean;
  /** Whether it took too long. The engine no longer waits for it, but a late result still counts. */
  readonly late: boolean;
  /** Whether this is a what-if. Its result is told to the model and doesn't change anything that is known. */
  readonly aside: boolean;
  /** Whether the user asked for it once more while it was running. */
  readonly again: boolean;
  /**
   * Whether the user asked for something else while it was running. New values are then taken to be for that
   * other request.
   */
  readonly past: boolean;
}

/** Builds Run, with the defaults of the core for the fields that are left out. */
export function makeRun(init: Init<Run, "roots" | "told" | "late" | "aside" | "again" | "past">): Run {
  return withDefaults<Run, "roots" | "told" | "late" | "aside" | "again" | "past">({
    roots: [],
    told: false,
    late: false,
    aside: false,
    again: false,
    past: false
  }, init);
}

export interface Failure {
  /** The id of the run that failed. */
  readonly id: number;
  readonly fact: string;
  readonly inputs: readonly Input[];
  readonly roots: readonly Input[];
  readonly reason: string;
  /**
   * Whether this was an error or a timeout, as opposed to a "no". For an act this means that it's unclear
   * whether it was done.
   */
  readonly broke: boolean;
  /** Whether the user wants it tried again with the same values. It still counts as an attempt. */
  readonly again: boolean;
  /** Whether this was a what-if. */
  readonly aside: boolean;
  /** Whether this doesn't count as an attempt. */
  readonly free: boolean;
  /** Whether the application code gave the exact words in which the user is told about this. */
  readonly worded: boolean;
  /** The facts that application code declared out of date with this "no". */
  readonly stale: readonly string[];
}

/** Builds Failure, with the defaults of the core for the fields that are left out. */
export function makeFailure(
  init: Init<Failure, "roots" | "broke" | "again" | "aside" | "free" | "worded" | "stale">
): Failure {
  return withDefaults<Failure, "roots" | "broke" | "again" | "aside" | "free" | "worded" | "stale">({
    roots: [],
    broke: false,
    again: false,
    aside: false,
    free: false,
    worded: false,
    stale: []
  }, init);
}

/** An act that is done. */
export interface Deed {
  readonly fact: string;
  readonly inputs: readonly Input[];
  readonly value: Value;
  readonly since: Time;
}

export type Speaker = "person" | "agent";

export type Hearing =
  /** It's being played or shown. */
  | "saying"
  | "heard"
  /** It was interrupted. `text` is only the part that the user heard. */
  | "cut";

/** One turn of the conversation: something that the user or the agent said. */
export interface Turn {
  readonly id: number;
  readonly who: Speaker;
  readonly text: string;
  /** The user's words in lower case and without punctuation. Quotes are looked up in this. */
  readonly plain: string;
  readonly hearing: Hearing;
  /** Whether these are the model's own words. */
  readonly own: boolean;
  /** The fact that this line belongs to, if it's a line of the configuration. */
  readonly line: string | null;
  readonly inputs: readonly Input[];
  /** What the user, the application and the model gave for the values in this line. */
  readonly roots: readonly Input[];
  /** The part that the user has to hear even if they interrupt the rest: everything up to the last value. */
  readonly core: string;
  /**
   * Whether this tells the user the result of an act or a lookup. If the user doesn't hear it, it's said
   * again.
   */
  readonly receipt: boolean;
  /** The last turn of the agent that the user had seen when they started to say this, if the host knows. */
  readonly seen: number | null;
}

/** Builds Turn, with the defaults of the core for the fields that are left out. */
export function makeTurn(
  init: Init<Turn, "id" | "who" | "plain" | "hearing" | "own" | "line" | "inputs" | "roots" | "core" | "receipt" | "seen">
): Turn {
  return withDefaults<Turn, "id" | "who" | "plain" | "hearing" | "own" | "line" | "inputs" | "roots" | "core" | "receipt" | "seen">({
    id: 0,
    who: "agent",
    plain: "",
    hearing: "heard",
    own: false,
    line: null,
    inputs: [],
    roots: [],
    core: "",
    receipt: false,
    seen: null
  }, init);
}

/**
 * Whether this can be an answer to turn `turn`: the user said it after that turn, and they had already seen
 * that turn when they started. Pressing a button doesn't count as words.
 */
export function turnAnswers(t: Turn, turn: number): boolean {
  return t.who === "person" && !(t.plain === "") && turn < t.id && turn <= (t.seen ?? turn);
}

/** Whether these are the model's own words from this call. */
export function turnIsOf(t: Turn, call: number): boolean {
  return t.id === call && t.own;
}

/**
 * A `confirm` line that the user has heard, with the values in it. New words only count as an answer while
 * this is the last thing the agent said, because a later "yes" may be meant for something else.
 */
export interface Question {
  /** The turn in which it was asked. */
  readonly turn: number;
  /** The part that the user heard. */
  readonly text: string;
  readonly fact: string;
  readonly inputs: readonly Input[];
  /** What the user, the application and the model gave for the values in the question. */
  readonly roots: readonly Input[];
}

/** Builds Question, with the defaults of the core for the fields that are left out. */
export function makeQuestion(init: Init<Question, "roots">): Question {
  return withDefaults<Question, "roots">({ roots: [] }, init);
}

/** Whether the question contains a value of `fact`, or one that was made from it. */
export function questionIsAbout(q: Question, fact: string): boolean {
  return [...q.inputs, ...q.roots].some((i) => i.fact === fact);
}

/** A value that the model noted for a fact. */
export interface Note {
  readonly fact: string;
  readonly value: Value;
  /** The user's own words for it, in the same normalized form as `Turn.plain`. */
  readonly quote: string;
}

/** Builds Note, with the defaults of the core for the fields that are left out. */
export function makeNote(init: Init<Note, "quote">): Note {
  return withDefaults<Note, "quote">({ quote: "" }, init);
}

/** How the reply to a `confirm` question was read. */
export type Reading =
  /** A clear yes to exactly this question. */
  | "yes"
  | "no"
  /** Anything else, such as a question, a condition, a correction, or something unrelated. */
  | "other";

/** A fact that the user leaves out, because they don't have it or don't want to say. */
export interface Omission {
  readonly fact: string;
  /** The words in which the user said so, in the same normalized form as `Turn.plain`. */
  readonly quote: string;
}

/** Builds Omission, with the defaults of the core for the fields that are left out. */
export function makeOmission(init: Init<Omission, "quote">): Omission {
  return withDefaults<Omission, "quote">({ quote: "" }, init);
}

/**
 * A question and the reply to it. A separate model call reads them without the rest of the conversation, so
 * that nothing said earlier can influence the result.
 */
export interface Exchange {
  readonly question: string;
  readonly reply: string;
  /**
   * Descriptions of the facts that the user had left out when the question was asked. If the reply now gives
   * one of them, it isn't a yes to exactly this question.
   */
  readonly without: readonly string[];
}

/** Builds Exchange, with the defaults of the core for the fields that are left out. */
export function makeExchange(init: Init<Exchange, "without">): Exchange {
  return withDefaults<Exchange, "without">({ without: [] }, init);
}

/**
 * A lookup with other values than the ones that are known, for a question like "and what would it be for
 * fifty?"
 */
export interface Suppose {
  readonly fact: string;
  readonly given: readonly Note[];
}

/** Everything that a model can pass to the engine in one note, apart from the words to say. */
export interface Notes {
  readonly facts: readonly Note[];
  /** What the user asks for. The first one is what they want most. */
  readonly want: readonly string[];
  readonly drop: readonly string[];
  /** The facts that the model has just asked the user for. */
  readonly asked: readonly string[];
  /** What the user leaves out. */
  readonly without: readonly Omission[];
  readonly suppose: readonly Suppose[];
  /** Whether the user asked for a moment. */
  readonly wait: boolean;
  /** Whether the user asked for a person, or needs one. */
  readonly human: boolean;
  /** The words with which the user says goodbye, or that they need nothing more. */
  readonly bye: string | null;
  /** What the host couldn't parse, such as a date that isn't one. The model is told about it. */
  readonly faults: readonly string[];
}

/** Builds Notes, with the defaults of the core for the fields that are left out. */
export function makeNotes(
  init: Init<Notes, "facts" | "want" | "drop" | "asked" | "without" | "suppose" | "wait" | "human" | "bye" | "faults">
): Notes {
  return withDefaults<Notes, "facts" | "want" | "drop" | "asked" | "without" | "suppose" | "wait" | "human" | "bye" | "faults">({
    facts: [],
    want: [],
    drop: [],
    asked: [],
    without: [],
    suppose: [],
    wait: false,
    human: false,
    bye: null,
    faults: []
  }, init);
}

/** A model call in progress. */
export interface Thought {
  readonly id: number;
  readonly since: Time;
  /**
   * The user's words so far in their normalized form, if the call was started before it was certain that the
   * user had finished. `draft` has the same words as they were written.
   */
  readonly guess: string | null;
  readonly draft: string;
  /** The question that the user may have just answered. A separate call reads whether the reply was a yes. */
  readonly question: Question | null;
  readonly reading: Reading | null;
  /** Words of the model that are held back until `thoughtHeld` is false and the check for `watch` facts is done. */
  readonly words: string;
  /**
   * Whether the rest of the model's words are dropped. This is the case when the user said yes and the
   * engine goes ahead, when the answer was cut off and the rest would leave a gap, or when `mending` is set.
   */
  readonly muted: boolean;
  /**
   * Whether the model has already asked the user something and is only called again to correct its note. Its
   * words aren't said, because it would ask the same question again.
   */
  readonly mending: boolean;
  /** The facts that the model was told are missing, and in `asked` the ones that it says it asked for. */
  readonly shown: readonly string[];
  readonly asked: readonly string[];
  /** The requests that the model was told about. If it notes one of them again, that isn't a new request. */
  readonly wants: readonly string[];
  /** The results of what-ifs that the model was told. */
  readonly asides: readonly string[];
  /** The runs that the model was told have failed. */
  readonly failed: readonly number[];
  /** Whether the model was told something that the user has to hear before the engine may ask for a yes. */
  readonly due: boolean;
  /** Whether the model was asked if the user really wants to leave. */
  readonly parting: boolean;
  /**
   * Whether the model still has to note something that the user said. Such a call goes on even after the
   * user has left.
   */
  readonly vital: boolean;
  /** Whether the model has written its note. Any words that come after it are ignored. */
  readonly noted: boolean;
  /** The note, while it's held back together with the words. */
  readonly notes: Notes | null;
  readonly finished: boolean;
}

/** Builds Thought, with the defaults of the core for the fields that are left out. */
export function makeThought(
  init: Init<Thought, "guess" | "draft" | "question" | "reading" | "words" | "muted" | "mending" | "shown" | "asked" | "wants" | "asides" | "failed" | "due" | "parting" | "vital" | "noted" | "notes" | "finished">
): Thought {
  return withDefaults<Thought, "guess" | "draft" | "question" | "reading" | "words" | "muted" | "mending" | "shown" | "asked" | "wants" | "asides" | "failed" | "due" | "parting" | "vital" | "noted" | "notes" | "finished">({
    guess: null,
    draft: "",
    question: null,
    reading: null,
    words: "",
    muted: false,
    mending: false,
    shown: [],
    asked: [],
    wants: [],
    asides: [],
    failed: [],
    due: false,
    parting: false,
    vital: false,
    noted: false,
    notes: null,
    finished: false
  }, init);
}

/**
 * Whether the words and the note have to be held back: it isn't certain yet that the user had finished, or
 * their reply to a question is still being read.
 */
export function thoughtHeld(t: Thought): boolean {
  return t.guess !== null || t.question !== null && t.reading === null;
}

/** A separate model call that checks the user's words for the `watch` facts. */
export interface Lookout {
  readonly id: number;
  readonly since: Time;
  /** The user's words, if the call was started before it was certain that the user had finished. */
  readonly guess: string | null;
  /**
   * Whether it took too long. The reply no longer waits for it, but the result still counts when it
   * arrives.
   */
  readonly late: boolean;
  /** The result, while it isn't certain yet that the user has said these words. */
  readonly found: readonly Note[] | null;
}

/** Builds Lookout, with the defaults of the core for the fields that are left out. */
export function makeLookout(init: Init<Lookout, "guess" | "late" | "found">): Lookout {
  return withDefaults<Lookout, "guess" | "late" | "found">({ guess: null, late: false, found: null }, init);
}

/** One message of the conversation, as the model sees it. */
export interface Message {
  readonly who: Speaker;
  readonly text: string;
}

export interface Prompt {
  /** The instructions. They stay the same for the whole conversation, so providers can cache them. */
  readonly system: string;
  /** The conversation so far. It only grows, so providers can cache this too. */
  readonly messages: readonly Message[];
  /** The current situation. It comes last. */
  readonly situation: string;
}

/** Something that the host has to do. */
export type Effect =
  /**
   * Call the model, and stream back `spoke`, `noted` and `thought` with this id. If there is an `exchange`,
   * also make a separate call at the same time that reads whether the reply is a yes, and report `read`.
   */
  | { readonly kind: "think"; readonly id: number; readonly prompt: Prompt; readonly exchange: Exchange | null }
  /**
   * Make a separate model call that checks this reply for the agent's `watch` facts. Run it at the same time
   * as everything else, and report `sensed`.
   */
  | { readonly kind: "watch"; readonly id: number; readonly exchange: Exchange }
  /**
   * The check with this id takes too long, so the reply goes out without it. Its result still counts when it
   * arrives.
   */
  | { readonly kind: "missed"; readonly id: number }
  /** Cancel this model call. Nothing more follows under its id. */
  | { readonly kind: "forget"; readonly id: number }
  /** Say this next. More text may follow under the same id. */
  | { readonly kind: "say"; readonly id: number; readonly text: string }
  /** Nothing more follows under this id. */
  | { readonly kind: "close"; readonly id: number }
  /** Stop talking at once, and report `cut` for what was playing. */
  | { readonly kind: "hush" }
  /** Run the application code of this fact, and report `ran`. */
  | { readonly kind: "run"; readonly id: number; readonly fact: string; readonly inputs: readonly Input[] }
  /** Send `tick` at this time. This replaces the previous alarm. */
  | { readonly kind: "wake"; readonly time: Time }
  /** Hand the conversation over to a person. */
  | { readonly kind: "handoff"; readonly reason: string }
  /**
   * End the conversation once everything has been played. If it isn't over yet, there's still something to
   * check, so report `gone`.
   */
  | { readonly kind: "leave" };

/** The result of a what-if. */
export interface Aside {
  readonly fact: string;
  readonly inputs: readonly Input[];
  /** The result as the model is told. */
  readonly text: string;
  /** The turn in which the model told the user about this. They may not have heard it yet. */
  readonly turn: number | null;
}

/** Builds Aside, with the defaults of the core for the fields that are left out. */
export function makeAside(init: Init<Aside, "turn">): Aside {
  return withDefaults<Aside, "turn">({ turn: null }, init);
}

/** A record that the user has been told about a failed run. */
export interface Admission {
  readonly run: number;
  /** The turn in which the model told the user about this. They may not have heard it yet. */
  readonly turn: number;
}

/**
 * The model noted a request for an act that was already done or running, and it couldn't know that when it was called. The
 * note may only have been about the act that the user was waiting for.
 */
export interface Repeat {
  readonly fact: string;
  /** The number of the first model call that can know it. That call decides whether the user wants it once more. */
  readonly since: number;
}

export interface State {
  /** The notebook. Use `look` to read it, because not every entry in it still counts. */
  readonly known: readonly Known[];
  /**
   * What the user has asked for, latest first. When the latest request is done, the engine goes back to the
   * one before.
   */
  readonly wants: readonly string[];
  /**
   * The facts that the user has given or was asked for, latest first. This decides which way the engine
   * continues with if there are several.
   */
  readonly leaning: readonly string[];
  readonly runs: readonly Run[];
  readonly failures: readonly Failure[];
  readonly admitted: readonly Admission[];
  readonly deeds: readonly Deed[];
  /** The results of what-ifs. */
  readonly asides: readonly Aside[];
  /** Everything that was said, oldest first. */
  readonly talk: readonly Turn[];
  /**
   * The ids of the user's turns that the model has declined to answer. It isn't shown them again, because it
   * would decline every time.
   */
  readonly hidden: readonly number[];
  /**
   * Lines about results that haven't been said yet: a `done` or `unsure` line, or the words that came with a
   * "no".
   */
  readonly receipts: readonly Turn[];
  /** The question that the user has heard and that is waiting for a yes. */
  readonly question: Question | null;
  /**
   * The questions that the user has heard so far. This is how the engine knows when to stop asking the same
   * thing.
   */
  readonly asked: readonly Question[];
  /** The questions that the user said no to. */
  readonly declined: readonly Question[];
  readonly thought: Thought | null;
  /** The running checks for `watch` facts. */
  readonly lookouts: readonly Lookout[];
  /** Whether something happened that the model should respond to. */
  readonly news: boolean;
  /**
   * Whether the user has said something that no model call has noted yet. Until then, the engine doesn't ask
   * for a yes, and it starts no acts except those that the user has just agreed to and those that are
   * `urgent`.
   */
  readonly unread: boolean;
  /**
   * Whether the user's last words have been noted without anything left to correct. A new request in a later
   * note is then the model's own idea, until the user speaks again.
   */
  readonly settled: boolean;
  /** What the model has offered the user, and they haven't answered yet. It isn't done until they accept. */
  readonly offered: readonly string[];
  /** The first turn of what the user said last. Quotes from this turn on can change what is known. */
  readonly latest: number;
  /**
   * Whether there is something that the model hasn't been told yet, and that the user has to hear before the
   * engine may ask for a yes.
   */
  readonly due: boolean;
  /** The mistakes in the model's last note, for the model to correct. */
  readonly refused: readonly string[];
  /**
   * The number of extra model calls to correct something, since the user last spoke or the application
   * supplied something that was missing.
   */
  readonly extra: number;
  /**
   * The number of all model calls since then. Each call can lead to more work and that to the next call, so
   * there is a limit.
   */
  readonly calls: number;
  /** The number of model calls that have failed in a row. */
  readonly lost: number;
  /** Whether the user is talking right now. */
  readonly person: boolean;
  /** The time by which the user has to hear something, if they're waiting. */
  readonly owed: Time | null;
  /**
   * Whether the user has said something or is waiting for a result, and hasn't had an answer since. A filler
   * doesn't count as an answer.
   */
  readonly unanswered: boolean;
  /** Whether the model was called again because it had said nothing to the user. */
  readonly urged: boolean;
  /** The question that the user said yes to with their last words. */
  readonly agreed: string | null;
  /** Whether nothing has been done after that yes so far, and the user doesn't know it. */
  readonly vain: boolean;
  readonly fillers: number;
  /** The number of fillers said in the whole conversation. This is used to take turns between them. */
  readonly filled: number;
  /** How many times in a row the agent was cut off although nobody interrupted it. */
  readonly missed: number;
  /** The time to check in, if nobody is talking. */
  readonly quiet: Time | null;
  /** Whether the user asked for a moment. The engine then waits longer before it checks in. */
  readonly patient: boolean;
  /**
   * The values that the model has asked the user back about. Until the user has answered or the value has
   * changed, the engine doesn't ask for a yes, because their answer could be taken for one.
   */
  readonly recheck: readonly Input[];
  /**
   * What the model has asked the user for since they last spoke. While that is missing, the engine doesn't
   * ask a question of its own, and the model is told not to ask again.
   */
  readonly sought: readonly string[];
  /**
   * What the model has asked the user for so far. A fact is in here once for each time the user said
   * something after being asked for it.
   */
  readonly begged: readonly string[];
  /** The facts that the user leaves out, because they don't have them or don't want to say. */
  readonly waived: readonly string[];
  /**
   * What the user has said for a choice before the list was there, as the model noted it. The model is
   * reminded of it as soon as the list is there. This is cleared when the user says something else, because they
   * may have changed their mind.
   */
  readonly hints: readonly Note[];
  /** Requests that only count if the model notes them again. */
  readonly repeats: readonly Repeat[];
  /**
   * In how many of the user's turns in a row the model has asked back. This is limited, so that a model that
   * always lists something can't keep the engine from asking for a yes.
   */
  readonly rechecks: number;
  /**
   * The facts that were missing when the application last supplied something that the model hasn't seen
   * yet.
   */
  readonly lacked: readonly string[];
  readonly nudged: number;
  /** Whether the user has been silent for so long that the agent should check in. */
  readonly lull: boolean;
  /** Whether the conversation ends once the current work is done. */
  readonly leaving: boolean;
  /**
   * Set once the user has left. Nothing is said any more, and the engine works on their last words until
   * this time.
   */
  readonly gone: Time | null;
  readonly over: boolean;
  readonly nextId: number;
  /** The effects of the current step, in order. */
  readonly out: readonly Effect[];
}

/** Builds State, with the defaults of the core for the fields that are left out. */
export function makeState(
  init: Init<State, "known" | "wants" | "leaning" | "runs" | "failures" | "admitted" | "deeds" | "asides" | "talk" | "hidden" | "receipts" | "question" | "asked" | "declined" | "thought" | "lookouts" | "news" | "unread" | "settled" | "offered" | "latest" | "due" | "refused" | "extra" | "calls" | "lost" | "person" | "owed" | "unanswered" | "urged" | "agreed" | "vain" | "fillers" | "filled" | "missed" | "quiet" | "patient" | "recheck" | "sought" | "begged" | "waived" | "hints" | "repeats" | "rechecks" | "lacked" | "nudged" | "lull" | "leaving" | "gone" | "over" | "nextId" | "out">
): State {
  return withDefaults<State, "known" | "wants" | "leaning" | "runs" | "failures" | "admitted" | "deeds" | "asides" | "talk" | "hidden" | "receipts" | "question" | "asked" | "declined" | "thought" | "lookouts" | "news" | "unread" | "settled" | "offered" | "latest" | "due" | "refused" | "extra" | "calls" | "lost" | "person" | "owed" | "unanswered" | "urged" | "agreed" | "vain" | "fillers" | "filled" | "missed" | "quiet" | "patient" | "recheck" | "sought" | "begged" | "waived" | "hints" | "repeats" | "rechecks" | "lacked" | "nudged" | "lull" | "leaving" | "gone" | "over" | "nextId" | "out">({
    known: [],
    wants: [],
    leaning: [],
    runs: [],
    failures: [],
    admitted: [],
    deeds: [],
    asides: [],
    talk: [],
    hidden: [],
    receipts: [],
    question: null,
    asked: [],
    declined: [],
    thought: null,
    lookouts: [],
    news: false,
    unread: false,
    settled: false,
    offered: [],
    latest: 0,
    due: false,
    refused: [],
    extra: 0,
    calls: 0,
    lost: 0,
    person: false,
    owed: null,
    unanswered: false,
    urged: false,
    agreed: null,
    vain: false,
    fillers: 0,
    filled: 0,
    missed: 0,
    quiet: null,
    patient: false,
    recheck: [],
    sought: [],
    begged: [],
    waived: [],
    hints: [],
    repeats: [],
    rechecks: 0,
    lacked: [],
    nudged: 0,
    lull: false,
    leaving: false,
    gone: null,
    over: false,
    nextId: 1,
    out: []
  }, init);
}

/** Whether the agent has to be silent, because the user is talking or has left. */
export function stateHushed(s: State): boolean {
  return s.person || s.gone !== null;
}

/**
 * Whether the user has said something since the question was asked. A model decides whether that was a
 * yes.
 */
export function questionReplied(q: Question, s: State): boolean {
  return s.talk.some((t) => turnAnswers(t, q.turn));
}

/** Whether the turn that tells the user about this is still being played. */
export function asideTelling(x: Aside, s: State): boolean {
  const id = x.turn;
  return id !== null && s.talk.some((t) => t.id === id && t.hearing === "saying");
}

/** Whether this is dealt with: the user has heard it, or the model chose not to mention it. */
export function asideTold(x: Aside, s: State): boolean {
  return x.turn !== null && !asideTelling(x, s);
}

/**
 * Whether the user has been told that `fact` failed for this `reason`. With `telling`, it's enough that it's
 * being said right now.
 */
export function stateKnows(s: State, fact: string, reason: string, telling: boolean): boolean {
  const x = s.failures.toReversed().find((x2) => x2.fact === fact && x2.reason === reason) ?? null;
  return x !== null &&
      s.admitted.some(
        (y) => y.run === x.id && (telling || !s.talk.some((t) => t.id === y.turn && t.hearing === "saying"))
      );
}

/** Whether the application code gave the exact words in which the user is told about this failure. */
export function stateWorded(s: State, fact: string, reason: string): boolean {
  const x = s.failures.toReversed().find((x2) => x2.fact === fact && x2.reason === reason) ?? null;
  return x !== null && x.worded;
}

/**
 * The failure with which application code rejected the value of `fact`, unless a new value has been noted
 * since.
 */
export function stateTurnedDown(s: State, fact: string): Failure | null {
  const k = s.known.find((k2) => k2.fact === fact) ?? null;
  if (k === null) return null;
  return !k.spent
    ? null
    : s.failures.toReversed().find((x) => x.stale.includes(fact) && k.turn <= x.id) ?? null;
}

/**
 * What is known about `fact` now. An entry stops counting when one of its inputs changes, and counts again
 * when the old value comes back.
 */
export function look(known: readonly Known[], fact: string): Known | null {
  const k = known.find((k2) => k2.fact === fact) ?? null;
  if (k === null) return null;
  return k.inputs.length === 0 ? k.spent ? null : k : counting(known).find((x) => x.fact === fact) ?? null;
}

/** Whether an entry counts, if `live` has everything that counts among its inputs. */
function knownCounts(k: Known, live: readonly Known[]): boolean {
  return !k.spent &&
      k.inputs.every((i) => {
        const x = live.find((x2) => x2.fact === i.fact) ?? null;
        if (x !== null) return x.value.data === i.value.data;
        return k.firm;
      });
}

/** The facts in the notebook, and which others in it each of them was made from. The oldest come first. */
function origins(known: readonly Known[]): readonly Links[] {
  return known.toReversed().map((k): Links => {
    const inputs = mapSome(known.find((x) => x.fact === k.fact) ?? null, (x): readonly Input[] => x.inputs) ??
    [];
    return {
      name: k.fact,
      needs: inputs.map((i) => i.fact).filter((fact) => known.some((x) => x.fact === fact))
    };
  });
}

/** Adds the entry for `fact` to `live` if it counts. */
function addLive(known: readonly Known[], live: readonly Known[], fact: string): readonly Known[] {
  const k = known.find((k2) => k2.fact === fact) ?? null;
  if (k !== null) return knownCounts(k, live) ? [k, ...live] : live;
  return live;
}

/** Checks all entries, given the ones that counted so far. */
function recount(known: readonly Known[], live: readonly Known[]): readonly Known[] {
  return filterMap(known, (k): Known | null => known.find((x) => x.fact === k.fact) ?? null).filter(
    (k) => knownCounts(k, live)
  );
}

/**
 * All entries that count. If entries were made from each other in a circle, there is no order, and they're
 * checked as often as `alive` would do it.
 */
export function counting(known: readonly Known[]): readonly Known[] {
  const order = webOrder(origins(known));
  return order.left.length === 0
    ? order.names.reduce<readonly Known[]>((live, fact): readonly Known[] => addLive(known, live, fact), [])
    : recount(known, known.reduce<readonly Known[]>((live, x): readonly Known[] => recount(known, live), []));
}

/** What is known about `fact`, or `null` if the user has left it out. */
export function stated(known: readonly Known[], fact: string): Known | null {
  const k = look(known, fact);
  if (k !== null) return valueIsNothing(k.value) ? null : k;
  return null;
}

/** The language that the user speaks, or `null` if that's the agent's first language. */
function agentTongue(a: Agent, known: readonly Known[]): Tongue | null {
  return mapSome(
    mapSome(a.language, (l): Known | null => look(known, l)),
    (k): Tongue | null => a.tongues.find((t) => t.language === k.value.data) ?? null
  );
}

/** That language as `renderingPick` expects it. */
export function agentSpoken(a: Agent, known: readonly Known[]): string | null {
  return mapSome(agentTongue(a, known), (t) => t.language);
}

/** The agent in the language that the user speaks. */
export function agentSpeaking(a: Agent, known: readonly Known[]): Agent {
  const t = agentTongue(a, known);
  if (t !== null) return agentInTongue(a, t);
  return a;
}

/** Stores an entry and removes the old one for the same fact. */
export function learn(known: readonly Known[], k: Known): readonly Known[] {
  return [k, ...known.filter((other) => other.fact !== k.fact)];
}

export function forget(known: readonly Known[], facts: readonly string[]): readonly Known[] {
  return known.filter((k) => !facts.includes(k.fact));
}

/**
 * Marks these facts as out of date. The entries stay in the notebook, so the engine still knows what they
 * were based on.
 */
export function retire(known: readonly Known[], facts: readonly string[]): readonly Known[] {
  return known.map((k): Known => facts.includes(k.fact) ? { ...k, spent: true } : k);
}

/** Whether all inputs are still known with the same values. */
export function current(inputs: readonly Input[], known: readonly Known[]): boolean {
  if (inputs.length === 0) return true;
  const live = counting(known);
  return inputs.every((i) => {
    const k = live.find((k2) => k2.fact === i.fact) ?? null;
    if (k !== null) return k.value.data === i.value.data;
    return false;
  });
}

/** Whether none of the inputs has another value now. Inputs that are no longer known don't matter. */
export function undisturbed(inputs: readonly Input[], known: readonly Known[]): boolean {
  return inputs.every((i) => {
    const k = look(known, i.fact);
    if (k !== null) return k.value.data === i.value.data;
    return true;
  });
}

/** The facts whose values a line mentions. */
export function lineFacts(line: Line): readonly string[] {
  return line.flatMap((p) => {
    if (p.kind === "value") {
      const facts = p.facts;
      return facts;
    }
    if (p.kind === "words") return [];
    return unreachable();
  });
}

/** The facts whose values are mentioned in the question of a `confirm` fact. */
function factNamed(f: Fact): readonly string[] {
  if (f.how.kind === "confirm") {
    const line = f.how.line;
    return lineFacts(line);
  }
  return [];
}

/** Whether a value that the question mentions has changed since, so that a yes to it no longer counts. */
export function questionOutdated(a: Agent, q: Question, known: readonly Known[]): boolean {
  const named = mapSome(agentFind(a, q.fact), (f) => factNamed(f)) ?? [];
  return !undisturbed(q.inputs.filter((i) => named.includes(i.fact)), known);
}

/**
 * Whether something that the known value depends on has changed, so that the user has to give an answer
 * again. The list of a `pick` doesn't matter here: if it's looked up again, what the user said may still fit an
 * item on it.
 */
export function factLapsed(f: Fact, known: readonly Known[]): boolean {
  const k = known.find((k2) => k2.fact === f.name) ?? null;
  if (k === null) return false;
  return !current(k.inputs.filter((i) => !factPicksFrom(f, i.fact)), known);
}

/**
 * Whether an act has already used this value, or the value is out of date because of an act. If the user
 * asked for two things at once, their words still count for the other one.
 */
export function factUsed(f: Fact, value: Value, s: State): boolean {
  return s.deeds.some((d) => d.inputs.some((i) => i.fact === f.name && i.value.data === value.data)) ||
      s.known.some((k) => k.fact === f.name && k.spent && k.value.data === value.data);
}

/**
 * Whether anything the user has said so far can count for `fact`, and not only their last words. Older words
 * don't count if an act has been done with a value for it, because they may have been about that act. They also
 * don't count if the old value expires or no longer counts, because `keepSaid` wouldn't accept them.
 */
export function recalls(a: Agent, s: State, fact: string): boolean {
  return (mapSome(agentFind(a, fact), (f) => f.lasts === null && !factLapsed(f, s.known)) ?? false) &&
      !s.deeds.some((d) => agentLeads(a, agentDepth(a), d.fact, fact)) &&
      !s.known.some((k) => k.fact === fact && k.spent);
}

export function needHolds(n: Need, known: readonly Known[]): boolean {
  const k = look(known, n.fact);
  if (k !== null) return trustCovers(k.trust, n.trust) && testPasses(n.test, k.value);
  return false;
}

/** Whether everything `f` needs is known, trusted enough, and passes its tests. */
export function factReady(f: Fact, known: readonly Known[]): boolean {
  if (factAllNeeds(f).length === 0) return true;
  const live = counting(known);
  return factAllNeeds(f).every((group) => group.some((way) => way.every((n) => needHoldsIn(n, live))));
}

/** `needHolds`, if `live` has everything that is known now. */
export function needHoldsIn(n: Need, live: readonly Known[]): boolean {
  const k = live.find((k2) => k2.fact === n.fact) ?? null;
  if (k !== null) return trustCovers(k.trust, n.trust) && testPasses(n.test, k.value);
  return false;
}

/** Removes repeated facts and keeps the first of each. */
function distinct(inputs: readonly Input[]): readonly Input[] {
  return inputs.reduce<readonly Input[]>(
    (all, i): readonly Input[] => all.some((x) => x.fact === i.fact) ? all : [...all, i],
    []
  );
}

/**
 * The values that meet the needs of `f`. This is what the value of `f` will be made from. Ways that aren't
 * met as a whole are left out.
 */
export function factGather(f: Fact, known: readonly Known[]): readonly Input[] {
  if (factAllNeeds(f).length === 0) return [];
  const live = counting(known);
  return distinct(
    factAllNeeds(f).flatMap(
      (group): readonly Input[] => group.filter((way) => way.every((n) => needHoldsIn(n, live))).flatMap(
        (way): readonly Input[] => filterMap(
          way,
          (n): Input | null => mapSome(
            live.find((k) => k.fact === n.fact) ?? null,
            (k): Input => ({ fact: k.fact, value: k.value, trust: k.trust })
          )
        )
      )
    )
  );
}

/** Whether `inputs` alone meet this need. */
export function needMetBy(n: Need, inputs: readonly Input[]): boolean {
  return inputs.some(
    (i) => i.fact === n.fact && trustCovers(i.trust, n.trust) && testPasses(n.test, i.value)
  );
}

/** Whether `inputs` alone meet everything `f` needs. */
export function factMetBy(f: Fact, inputs: readonly Input[]): boolean {
  return factAllNeeds(f).every((group) => group.some((way) => way.every((n) => needMetBy(n, inputs))));
}

/**
 * If there is a yes among the inputs, this removes everything that the yes doesn't cover. Another way to
 * meet a need may have been met since the question was asked.
 */
export function agreed(a: Agent, known: readonly Known[], inputs: readonly Input[]): readonly Input[] {
  const yeses = inputs.filter((i) => agentIsConfirm(a, i.fact));
  return inputs.filter(
    (i) => yeses.every(
      (yes) => yes.fact === i.fact ||
          (mapSome(look(known, yes.fact), (k): readonly Input[] => k.inputs) ?? []).some(
            (x) => x.fact === i.fact
          )
    )
  );
}

/** Traces `inputs` back to what the user, the application or the model gave. `fuel` limits the depth. */
export function rootsOf(
  a: Agent,
  known: readonly Known[],
  fuel: number,
  inputs: readonly Input[]
): readonly Input[] {
  if (fuel === 0) return [];
  const order = webOrder(origins(known));
  const live = counting(known);
  if (order.left.length === 0 && order.names.length < fuel)
    return rootsAmong(
      a,
      order.names.reduce<readonly (readonly [string, readonly Input[]])[]>(
        (found, fact): readonly (readonly [string, readonly Input[]])[] => addRoots(a, live, found, fact),
        []
      ),
      inputs
    );
  return rootsAmong(a, rootsWithin(a, live, Math.max(0, fuel - 1)), inputs);
}

/** What `rootsOf` gives for these inputs if `found` has what it gives for the inputs of each of them. */
function rootsAmong(
  a: Agent,
  found: readonly (readonly [string, readonly Input[]])[],
  inputs: readonly Input[]
): readonly Input[] {
  return distinct(
    inputs.flatMap(
      (i): readonly Input[] => [
        ...(mapSome(agentFind(a, i.fact), (f) => factOpen(f) || factSupplied(f)) ?? false
          ? [i]
          : []) satisfies readonly Input[],
        ...mapSome(found.find((x) => x[0] === i.fact) ?? null, (x): readonly Input[] => x[1]) ?? []
      ]
    )
  );
}

function addRoots(
  a: Agent,
  live: readonly Known[],
  found: readonly (readonly [string, readonly Input[]])[],
  fact: string
): readonly (readonly [string, readonly Input[]])[] {
  return [
    [
      fact,
      rootsAmong(
        a,
        found,
        mapSome(live.find((k) => k.fact === fact) ?? null, (k): readonly Input[] => k.inputs) ?? []
      )
    ],
    ...found
  ];
}

/** The roots of everything in `live`, if entries were made from each other in a circle. */
function rootsWithin(
  a: Agent,
  live: readonly Known[],
  n: number
): readonly (readonly [string, readonly Input[]])[] {
  if (n === 0) return [];
  const fuel = n - 1;
  const found = rootsWithin(a, live, fuel);
  return live.map((k): readonly [string, readonly Input[]] => [k.fact, rootsAmong(a, found, k.inputs)]);
}

function pieceFill(p: Piece, tongue: string | null, inputs: readonly Input[]): string {
  if (p.kind === "words") {
    const text = p.text;
    return text;
  }
  if (p.kind === "value") {
    const facts = p.facts;
    const texts = filterMap(
      facts,
      (fact) => mapSome(inputs.find((i) => i.fact === fact) ?? null, (i) => valueTextIn(i.value, tongue))
    );
    return texts.length === 0 ? "…" : texts.join(", ");
  }
  return unreachable();
}

/** The text of a line with its values filled in. `tongue` is the language of the line. */
export function fill(tongue: string | null, line: Line, inputs: readonly Input[]): string {
  return line.reduce<string>((text, piece) => `${text}${pieceFill(piece, tongue, inputs)}`, "");
}

export interface Split {
  readonly seen: Line;
  readonly kept: Line;
}

/** Builds Split, with the defaults of the core for the fields that are left out. */
export function makeSplit(init: Init<Split, "seen" | "kept">): Split {
  return withDefaults<Split, "seen" | "kept">({ seen: [], kept: [] }, init);
}

/**
 * The line up to and including its last value, or the whole line if it has none. People often start to
 * answer before the rest of the line is over.
 */
export function gist(line: Line): Line {
  const split_ = line.reduce<Split>(
    (s, piece): Split => {
      const seen: Line = [...s.seen, piece];
      if (piece.kind === "words") return { ...s, seen };
      if (piece.kind === "value") return { seen, kept: seen };
      return unreachable();
    },
    { seen: [], kept: [] }
  );
  return split_.kept.length === 0 ? line : split_.kept;
}

/**
 * Whether the user has said these words, in this order, since turn `first`. The words may be spread over
 * several of their turns. This is how the engine checks the quotes in the model's notes.
 */
export function quoted(talk: readonly Turn[], first: number, quote: string): boolean {
  const theirs = talk.filter((t) => t.who === "person" && first <= t.id && !(t.plain === ""));
  return !(quote === "") && has(` ${theirs.map((t) => t.plain).join(" ")} `, ` ${quote} `);
}

/** Whether the user said this for `fact` only before application code rejected the same value. */
export function stateSaidBefore(s: State, fact: string, value: Value, quote: string): boolean {
  const x = stateTurnedDown(s, fact);
  if (x !== null)
    return s.known.some((k) => k.fact === fact && k.value.data === value.data) && quoted(s.talk, 0, quote) &&
        !quoted(s.talk, x.id, quote);
  return false;
}
