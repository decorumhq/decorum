// Generated from core/ by `lake exe render`. Don't edit it.

// # What the engine remembers
//
// The state is a plain value. Together with the agent it determines everything the engine does next, so a
// conversation can be stored, resumed, replayed and tested without a model or a microphone.
#pragma once

#include "core/agent.hpp"
#include "prelude.hpp"

namespace decorum::core {

/// A value that something else was made from.
struct Input {
  std::string fact;
  Value value;
  Trust trust;

  bool operator==(const Input&) const = default;
};

/// An entry in the notebook: the value of a fact and everything it was made from. It only counts while all of
/// its inputs still count and have the same values; see `look`.
struct Known {
  std::string fact;
  Value value;
  Trust trust;
  List<Input> inputs = {};
  std::int64_t since;
  /// Whether this is a finished act. Its `inputs` are what the user gave for it. It stays done when one of
  /// them is forgotten, but it no longer counts when one of them gets another value.
  bool firm = false;
  /// Whether this no longer counts: an act or a "no" has made it out of date, or the user has left it out
  /// since, or has named another value that couldn't be noted yet.
  bool spent = false;
  /// What the user says from this turn on was said after this was noted, so it can correct this value. For
  /// something that was looked up or supplied, `turn` tells whether the value is new since the model last
  /// spoke.
  std::int64_t turn = 0;

  bool operator==(const Known&) const = default;
};

/// Application code that has been started and hasn't returned yet.
struct Run {
  std::int64_t id;
  std::string fact;
  List<Input> inputs;
  /// What the user, the application and the model gave for it, traced back through any lookups in between.
  List<Input> roots = {};
  std::int64_t since;
  /// Whether the user has been told to wait for this.
  bool told = false;
  /// Whether it took too long. The engine no longer waits for it, but a late result still counts.
  bool late = false;
  /// Whether this is a what-if. Its result is told to the model and doesn't change anything that is known.
  bool aside = false;
  /// Whether the user asked for it once more while it was running.
  bool again = false;
  /// Whether the user asked for something else while it was running. New values are then taken to be for that
  /// other request.
  bool past = false;

  bool operator==(const Run&) const = default;
};

struct Failure {
  /// The id of the run that failed.
  std::int64_t id;
  std::string fact;
  List<Input> inputs;
  List<Input> roots = {};
  std::string reason;
  /// Whether this was an error or a timeout, as opposed to a "no". For an act this means that it's unclear
  /// whether it was done.
  bool broke = false;
  /// Whether the user wants it tried again with the same values. It still counts as an attempt.
  bool again = false;
  /// Whether this was a what-if.
  bool aside = false;
  /// Whether this doesn't count as an attempt.
  bool free = false;
  /// Whether the application code gave the exact words in which the user is told about this.
  bool worded = false;
  /// The facts that application code declared out of date with this "no".
  List<std::string> stale = {};

  bool operator==(const Failure&) const = default;
};

/// An act that is done.
struct Deed {
  std::string fact;
  List<Input> inputs;
  Value value;
  std::int64_t since;

  bool operator==(const Deed&) const = default;
};

enum class Speaker {
  person,
  agent,
};

enum class Hearing {
  /// It's being played or shown.
  saying,
  heard,
  /// It was interrupted. `text` is only the part that the user heard.
  cut,
};

/// One turn of the conversation: something that the user or the agent said.
struct Turn {
  std::int64_t id = 0;
  Speaker who = Speaker::agent;
  std::string text;
  /// The user's words in lower case and without punctuation. Quotes are looked up in this.
  std::string plain = "";
  Hearing hearing = Hearing::heard;
  /// Whether these are the model's own words.
  bool own = false;
  /// The fact that this line belongs to, if it's a line of the configuration.
  std::optional<std::string> line = std::nullopt;
  List<Input> inputs = {};
  /// What the user, the application and the model gave for the values in this line.
  List<Input> roots = {};
  /// The part that the user has to hear even if they interrupt the rest: everything up to the last value.
  std::string core = "";
  /// Whether this tells the user the result of an act or a lookup. If the user doesn't hear it, it's said
  /// again.
  bool receipt = false;
  /// The last turn of the agent that the user had seen when they started to say this, if the host knows.
  std::optional<std::int64_t> seen = std::nullopt;

  bool operator==(const Turn&) const = default;
};

/// Whether this can be an answer to turn `turn`: the user said it after that turn, and they had already seen
/// that turn when they started. Pressing a button doesn't count as words.
bool turn_answers(const Turn& t, std::int64_t turn);

/// Whether these are the model's own words from this call.
bool turn_is_of(const Turn& t, std::int64_t call);

/// A `confirm` line that the user has heard, with the values in it. New words only count as an answer while
/// this is the last thing the agent said, because a later "yes" may be meant for something else.
struct Question {
  /// The turn in which it was asked.
  std::int64_t turn;
  /// The part that the user heard.
  std::string text;
  std::string fact;
  List<Input> inputs;
  /// What the user, the application and the model gave for the values in the question.
  List<Input> roots = {};

  bool operator==(const Question&) const = default;
};

/// Whether the question contains a value of `fact`, or one that was made from it.
bool question_is_about(const Question& q, const std::string& fact);

/// A value that the model noted for a fact.
struct Note {
  std::string fact;
  Value value;
  /// The user's own words for it, in the same normalized form as `Turn.plain`.
  std::string quote = "";

  bool operator==(const Note&) const = default;
};

/// How the reply to a `confirm` question was read.
enum class Reading {
  /// A clear yes to exactly this question.
  yes,
  no,
  /// Anything else, such as a question, a condition, a correction, or something unrelated.
  other,
};

/// A fact that the user leaves out, because they don't have it or don't want to say.
struct Omission {
  std::string fact;
  /// The words in which the user said so, in the same normalized form as `Turn.plain`.
  std::string quote = "";

  bool operator==(const Omission&) const = default;
};

/// A question and the reply to it. A separate model call reads them without the rest of the conversation, so
/// that nothing said earlier can influence the result.
struct Exchange {
  std::string question;
  std::string reply;
  /// Descriptions of the facts that the user had left out when the question was asked. If the reply now gives
  /// one of them, it isn't a yes to exactly this question.
  List<std::string> without = {};

  bool operator==(const Exchange&) const = default;
};

/// A lookup with other values than the ones that are known, for a question like "and what would it be for
/// fifty?"
struct Suppose {
  std::string fact;
  List<Note> given;

  bool operator==(const Suppose&) const = default;
};

/// Everything that a model can pass to the engine in one note, apart from the words to say.
struct Notes {
  List<Note> facts = {};
  /// What the user asks for. The first one is what they want most.
  List<std::string> want = {};
  List<std::string> drop = {};
  /// The facts that the model has just asked the user for.
  List<std::string> asked = {};
  /// What the user leaves out.
  List<Omission> without = {};
  List<Suppose> suppose = {};
  /// Whether the user asked for a moment.
  bool wait = false;
  /// Whether the user asked for a person, or needs one.
  bool human = false;
  /// The words with which the user says goodbye, or that they need nothing more.
  std::optional<std::string> bye = std::nullopt;
  /// What the host couldn't parse, such as a date that isn't one. The model is told about it.
  List<std::string> faults = {};

  bool operator==(const Notes&) const = default;
};

/// A model call in progress.
struct Thought {
  std::int64_t id;
  std::int64_t since;
  /// The user's words so far in their normalized form, if the call was started before it was certain that the
  /// user had finished. `draft` has the same words as they were written.
  std::optional<std::string> guess = std::nullopt;
  std::string draft = "";
  /// The question that the user may have just answered. A separate call reads whether the reply was a yes.
  std::optional<Question> question = std::nullopt;
  std::optional<Reading> reading = std::nullopt;
  /// Words of the model that are held back until `thought_held` is false and the check for `watch` facts is done.
  std::string words = "";
  /// Whether the rest of the model's words are dropped. This is the case when the user said yes and the
  /// engine goes ahead, when the answer was cut off and the rest would leave a gap, or when `mending` is set.
  bool muted = false;
  /// Whether the model has already asked the user something and is only called again to correct its note. Its
  /// words aren't said, because it would ask the same question again.
  bool mending = false;
  /// The facts that the model was told are missing, and in `asked` the ones that it says it asked for.
  List<std::string> shown = {};
  List<std::string> asked = {};
  /// The requests that the model was told about. If it notes one of them again, that isn't a new request.
  List<std::string> wants = {};
  /// The results of what-ifs that the model was told.
  List<std::string> asides = {};
  /// The runs that the model was told have failed.
  List<std::int64_t> failed = {};
  /// Whether the model was told something that the user has to hear before the engine may ask for a yes.
  bool due = false;
  /// Whether the model was asked if the user really wants to leave.
  bool parting = false;
  /// Whether the model still has to note something that the user said. Such a call goes on even after the
  /// user has left.
  bool vital = false;
  /// Whether the model has written its note. Any words that come after it are ignored.
  bool noted = false;
  /// The note, while it's held back together with the words.
  std::optional<Notes> notes = std::nullopt;
  bool finished = false;

  bool operator==(const Thought&) const = default;
};

/// Whether the words and the note have to be held back: it isn't certain yet that the user had finished, or
/// their reply to a question is still being read.
bool thought_held(const Thought& t);

/// A separate model call that checks the user's words for the `watch` facts.
struct Lookout {
  std::int64_t id;
  std::int64_t since;
  /// The user's words, if the call was started before it was certain that the user had finished.
  std::optional<std::string> guess = std::nullopt;
  /// Whether it took too long. The reply no longer waits for it, but the result still counts when it
  /// arrives.
  bool late = false;
  /// The result, while it isn't certain yet that the user has said these words.
  std::optional<List<Note>> found = std::nullopt;

  bool operator==(const Lookout&) const = default;
};

/// One message of the conversation, as the model sees it.
struct Message {
  Speaker who;
  std::string text;

  bool operator==(const Message&) const = default;
};

struct Prompt {
  /// The instructions. They stay the same for the whole conversation, so providers can cache them.
  std::string system;
  /// The conversation so far. It only grows, so providers can cache this too.
  List<Message> messages;
  /// The current situation. It comes last.
  std::string situation;

  bool operator==(const Prompt&) const = default;
};

/// Something that the host has to do.
struct Effect {
  /// Call the model, and stream back `spoke`, `noted` and `thought` with this id. If there is an `exchange`,
  /// also make a separate call at the same time that reads whether the reply is a yes, and report `read`.
  struct Think {
    std::int64_t id;
    Prompt prompt;
    std::optional<Exchange> exchange;

    bool operator==(const Think&) const = default;
  };

  /// Make a separate model call that checks this reply for the agent's `Effect::Watch` facts. Run it at the same time
  /// as everything else, and report `sensed`.
  struct Watch {
    std::int64_t id;
    Exchange exchange;

    bool operator==(const Watch&) const = default;
  };

  /// The check with this id takes too long, so the reply goes out without it. Its result still counts when it
  /// arrives.
  struct Missed {
    std::int64_t id;

    bool operator==(const Missed&) const = default;
  };

  /// Cancel this model call. Nothing more follows under its id.
  struct Forget {
    std::int64_t id;

    bool operator==(const Forget&) const = default;
  };

  /// Say this next. More text may follow under the same id.
  struct Say {
    std::int64_t id;
    std::string text;

    bool operator==(const Say&) const = default;
  };

  /// Nothing more follows under this id.
  struct Close {
    std::int64_t id;

    bool operator==(const Close&) const = default;
  };

  /// Stop talking at once, and report `cut` for what was playing.
  struct Hush {
    bool operator==(const Hush&) const = default;
  };

  /// Run the application code of this fact, and report `ran`.
  struct Run {
    std::int64_t id;
    std::string fact;
    List<Input> inputs;

    bool operator==(const Run&) const = default;
  };

  /// Send `tick` at this time. This replaces the previous alarm.
  struct Wake {
    std::int64_t time;

    bool operator==(const Wake&) const = default;
  };

  /// Hand the conversation over to a person.
  struct Handoff {
    std::string reason;

    bool operator==(const Handoff&) const = default;
  };

  /// End the conversation once everything has been played. If it isn't over yet, there's still something to
  /// check, so report `gone`.
  struct Leave {
    bool operator==(const Leave&) const = default;
  };

  std::variant<Think, Watch, Missed, Forget, Say, Close, Hush, Run, Wake, Handoff, Leave> value;

  bool operator==(const Effect&) const = default;
};

/// The result of a what-if.
struct Aside {
  std::string fact;
  List<Input> inputs;
  /// The result as the model is told.
  std::string text;
  /// The turn in which the model told the user about this. They may not have heard it yet.
  std::optional<std::int64_t> turn = std::nullopt;

  bool operator==(const Aside&) const = default;
};

/// A record that the user has been told about a failed run.
struct Admission {
  std::int64_t run;
  /// The turn in which the model told the user about this. They may not have heard it yet.
  std::int64_t turn;

  bool operator==(const Admission&) const = default;
};

/// The model noted a request for an act that was already done or running, and it couldn't know that when it was called. The
/// note may only have been about the act that the user was waiting for.
struct Repeat {
  std::string fact;
  /// The number of the first model call that can know it. That call decides whether the user wants it once more.
  std::int64_t since;

  bool operator==(const Repeat&) const = default;
};

struct State {
  /// The notebook. Use `look` to read it, because not every entry in it still counts.
  List<Known> known = {};
  /// What the user has asked for, latest first. When the latest request is done, the engine goes back to the
  /// one before.
  List<std::string> wants = {};
  /// The facts that the user has given or was asked for, latest first. This decides which way the engine
  /// continues with if there are several.
  List<std::string> leaning = {};
  List<Run> runs = {};
  List<Failure> failures = {};
  List<Admission> admitted = {};
  List<Deed> deeds = {};
  /// The results of what-ifs.
  List<Aside> asides = {};
  /// Everything that was said, oldest first.
  List<Turn> talk = {};
  /// The ids of the user's turns that the model has declined to answer. It isn't shown them again, because it
  /// would decline every time.
  List<std::int64_t> hidden = {};
  /// Lines about results that haven't been said yet: a `done` or `unsure` line, or the words that came with a
  /// "no".
  List<Turn> receipts = {};
  /// The question that the user has heard and that is waiting for a yes.
  std::optional<Question> question = std::nullopt;
  /// The questions that the user has heard so far. This is how the engine knows when to stop asking the same
  /// thing.
  List<Question> asked = {};
  /// The questions that the user said no to.
  List<Question> declined = {};
  std::optional<Thought> thought = std::nullopt;
  /// The running checks for `watch` facts.
  List<Lookout> lookouts = {};
  /// Whether something happened that the model should respond to.
  bool news = false;
  /// Whether the user has said something that no model call has noted yet. Until then, the engine doesn't ask
  /// for a yes, and it starts no acts except those that the user has just agreed to and those that are
  /// `urgent`.
  bool unread = false;
  /// Whether the user's last words have been noted without anything left to correct. A new request in a later
  /// note is then the model's own idea, until the user speaks again.
  bool settled = false;
  /// What the model has offered the user, and they haven't answered yet. It isn't done until they accept.
  List<std::string> offered = {};
  /// The first turn of what the user said last. Quotes from this turn on can change what is known.
  std::int64_t latest = 0;
  /// Whether there is something that the model hasn't been told yet, and that the user has to hear before the
  /// engine may ask for a yes.
  bool due = false;
  /// The mistakes in the model's last note, for the model to correct.
  List<std::string> refused = {};
  /// The number of extra model calls to correct something, since the user last spoke or the application
  /// supplied something that was missing.
  std::int64_t extra = 0;
  /// The number of all model calls since then. Each call can lead to more work and that to the next call, so
  /// there is a limit.
  std::int64_t calls = 0;
  /// The number of model calls that have failed in a row.
  std::int64_t lost = 0;
  /// Whether the user is talking right now.
  bool person = false;
  /// The time by which the user has to hear something, if they're waiting.
  std::optional<std::int64_t> owed = std::nullopt;
  /// Whether the user has said something or is waiting for a result, and hasn't had an answer since. A filler
  /// doesn't count as an answer.
  bool unanswered = false;
  /// Whether the model was called again because it had said nothing to the user.
  bool urged = false;
  /// The question that the user said yes to with their last words.
  std::optional<std::string> agreed = std::nullopt;
  /// Whether nothing has been done after that yes so far, and the user doesn't know it.
  bool vain = false;
  std::int64_t fillers = 0;
  /// The number of fillers said in the whole conversation. This is used to take turns between them.
  std::int64_t filled = 0;
  /// How many times in a row the agent was cut off although nobody interrupted it.
  std::int64_t missed = 0;
  /// The time to check in, if nobody is talking.
  std::optional<std::int64_t> quiet = std::nullopt;
  /// Whether the user asked for a moment. The engine then waits longer before it checks in.
  bool patient = false;
  /// The values that the model has asked the user back about. Until the user has answered or the value has
  /// changed, the engine doesn't ask for a yes, because their answer could be taken for one.
  List<Input> recheck = {};
  /// What the model has asked the user for since they last spoke. While that is missing, the engine doesn't
  /// ask a question of its own, and the model is told not to ask again.
  List<std::string> sought = {};
  /// What the model has asked the user for so far. A fact is in here once for each time the user said
  /// something after being asked for it.
  List<std::string> begged = {};
  /// The facts that the user leaves out, because they don't have them or don't want to say.
  List<std::string> waived = {};
  /// What the user has said for a choice before the list was there, as the model noted it. The model is
  /// reminded of it as soon as the list is there. This is cleared when the user says something else, because they
  /// may have changed their mind.
  List<Note> hints = {};
  /// Requests that only count if the model notes them again.
  List<Repeat> repeats = {};
  /// In how many of the user's turns in a row the model has asked back. This is limited, so that a model that
  /// always lists something can't keep the engine from asking for a yes.
  std::int64_t rechecks = 0;
  /// The facts that were missing when the application last supplied something that the model hasn't seen
  /// yet.
  List<std::string> lacked = {};
  std::int64_t nudged = 0;
  /// Whether the user has been silent for so long that the agent should check in.
  bool lull = false;
  /// Whether the conversation ends once the current work is done.
  bool leaving = false;
  /// Set once the user has left. Nothing is said any more, and the engine works on their last words until
  /// this time.
  std::optional<std::int64_t> gone = std::nullopt;
  bool over = false;
  std::int64_t next_id = 1;
  /// The effects of the current step, in order.
  List<Effect> out = {};

  bool operator==(const State&) const = default;
};

/// Whether the agent has to be silent, because the user is talking or has left.
bool state_hushed(const State& s);

/// Whether the user has said something since the question was asked. A model decides whether that was a
/// yes.
bool question_replied(const Question& q, const State& s);

/// Whether the turn that tells the user about this is still being played.
bool aside_telling(const Aside& x, const State& s);

/// Whether this is dealt with: the user has heard it, or the model chose not to mention it.
bool aside_told(const Aside& x, const State& s);

/// Whether the user has been told that `fact` failed for this `reason`. With `telling`, it's enough that it's
/// being said right now.
bool state_knows(const State& s, const std::string& fact, const std::string& reason, bool telling);

/// Whether the application code gave the exact words in which the user is told about this failure.
bool state_worded(const State& s, const std::string& fact, const std::string& reason);

/// The failure with which application code rejected the value of `fact`, unless a new value has been noted
/// since.
std::optional<Failure> state_turned_down(const State& s, const std::string& fact);

/// What is known about `fact` now. An entry stops counting when one of its inputs changes, and counts again
/// when the old value comes back.
std::optional<Known> look(const List<Known>& known, const std::string& fact);

/// All entries that count. If entries were made from each other in a circle, there is no order, and they're
/// checked as often as `alive` would do it.
List<Known> counting(const List<Known>& known);

/// What is known about `fact`, or `std::nullopt` if the user has left it out.
std::optional<Known> stated(const List<Known>& known, const std::string& fact);

/// That language as `rendering_pick` expects it.
std::optional<std::string> agent_spoken(const Agent& a, const List<Known>& known);

/// The agent in the language that the user speaks.
Agent agent_speaking(const Agent& a, const List<Known>& known);

/// Stores an entry and removes the old one for the same fact.
List<Known> learn(const List<Known>& known, const Known& k);

List<Known> forget(const List<Known>& known, const List<std::string>& facts);

/// Marks these facts as out of date. The entries stay in the notebook, so the engine still knows what they
/// were based on.
List<Known> retire(const List<Known>& known, const List<std::string>& facts);

/// Whether all inputs are still known with the same values.
bool current(const List<Input>& inputs, const List<Known>& known);

/// Whether none of the inputs has another value now. Inputs that are no longer known don't matter.
bool undisturbed(const List<Input>& inputs, const List<Known>& known);

/// The facts whose values a line mentions.
List<std::string> line_facts(const List<Piece>& line);

/// Whether a value that the question mentions has changed since, so that a yes to it no longer counts.
bool question_outdated(const Agent& a, const Question& q, const List<Known>& known);

/// Whether something that the known value depends on has changed, so that the user has to give an answer
/// again. The list of a `pick` doesn't matter here: if it's looked up again, what the user said may still fit an
/// item on it.
bool fact_lapsed(const Fact& f, const List<Known>& known);

/// Whether an act has already used this value, or the value is out of date because of an act. If the user
/// asked for two things at once, their words still count for the other one.
bool fact_used(const Fact& f, const Value& value, const State& s);

/// Whether anything the user has said so far can count for `fact`, and not only their last words. Older words
/// don't count if an act has been done with a value for it, because they may have been about that act. They also
/// don't count if the old value expires or no longer counts, because `keep_said` wouldn't accept them.
bool recalls(const Agent& a, const State& s, const std::string& fact);

bool need_holds(const Need& n, const List<Known>& known);

/// Whether everything `f` needs is known, trusted enough, and passes its tests.
bool fact_ready(const Fact& f, const List<Known>& known);

/// `need_holds`, if `live` has everything that is known now.
bool need_holds_in(const Need& n, const List<Known>& live);

/// The values that meet the needs of `f`. This is what the value of `f` will be made from. Ways that aren't
/// met as a whole are left out.
List<Input> fact_gather(const Fact& f, const List<Known>& known);

/// Whether `inputs` alone meet this need.
bool need_met_by(const Need& n, const List<Input>& inputs);

/// Whether `inputs` alone meet everything `f` needs.
bool fact_met_by(const Fact& f, const List<Input>& inputs);

/// If there is a yes among the inputs, this removes everything that the yes doesn't cover. Another way to
/// meet a need may have been met since the question was asked.
List<Input> agreed(const Agent& a, const List<Known>& known, const List<Input>& inputs);

/// Traces `inputs` back to what the user, the application or the model gave. `fuel` limits the depth.
List<Input> roots_of(const Agent& a, const List<Known>& known, std::int64_t fuel, const List<Input>& inputs);

/// The text of a line with its values filled in. `tongue` is the language of the line.
std::string fill(
  const std::optional<std::string>& tongue,
  const List<Piece>& line,
  const List<Input>& inputs
);

struct Split {
  List<Piece> seen = {};
  List<Piece> kept = {};

  bool operator==(const Split&) const = default;
};

/// The line up to and including its last value, or the whole line if it has none. People often start to
/// answer before the rest of the line is over.
List<Piece> gist(const List<Piece>& line);

/// Whether the user has said these words, in this order, since turn `first`. The words may be spread over
/// several of their turns. This is how the engine checks the quotes in the model's notes.
bool quoted(const List<Turn>& talk, std::int64_t first, const std::string& quote);

/// Whether the user said this for `fact` only before application code rejected the same value.
bool state_said_before(const State& s, const std::string& fact, const Value& value, const std::string& quote);

}  // namespace decorum::core
