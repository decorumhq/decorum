// Generated from core/ by `lake exe render`. Don't edit it.

// # What an agent is
//
// An agent is a list of facts. Each fact says how the engine gets its value and what it `needs` first. There is
// nothing else to configure about the flow of a conversation: the engine starts from what the user wants and
// works backwards through the needs to find the next step, the way `make` works backwards from a target.
#pragma once

#include "core/order.hpp"
#include "prelude.hpp"

namespace decorum::core {

/// The text of a value in one of the agent's other languages.
struct Rendering {
  /// The `data` of the language, as in `Tongue`.
  std::string language;
  std::string text;

  bool operator==(const Rendering&) const = default;
};

/// An item of a list that the user can choose from. All items of a list have different texts.
struct Item {
  /// The value that application code receives, as JSON text. The core only compares it for equality and never
  /// parses it.
  std::string data;
  /// The text that is said to the user and shown to the model.
  std::string text;
  /// The number in ten-thousandths, if the value is one. This makes `atMost` and `atLeast` exact.
  std::optional<std::int64_t> number = std::nullopt;
  /// The text in the agent's other languages, where it differs.
  List<Rendering> also = {};

  bool operator==(const Item&) const = default;
};

struct Value {
  /// The value that application code receives, as JSON text. The core only compares it for equality and never
  /// parses it.
  std::string data;
  /// The text that is said to the user and shown to the model.
  std::string text;
  /// The number in ten-thousandths, if the value is one. This makes `atMost` and `atLeast` exact.
  std::optional<std::int64_t> number = std::nullopt;
  /// The items to choose from, if the value is a list for a `pick`.
  List<Item> items = {};
  /// A remark for the model, such as "there are more on other days". The engine never says it.
  std::string note = "";
  /// The text in the agent's other languages, where it differs.
  List<Rendering> also = {};

  bool operator==(const Value&) const = default;
};

std::string item_text_in(const Item& i, const std::optional<std::string>& tongue);

std::string value_text_in(const Value& v, const std::optional<std::string>& tongue);

/// Whether `text` is the text of this value in any of the languages.
bool value_reads(const Value& v, const std::string& text);

/// The value of a fact that the user has left out. Application code gets `null`, and lines contain `text`.
Value value_nothing(const std::string& text);

bool value_is_nothing(const Value& v);

/// The value of a `watch` fact as long as nothing has been found.
const Value& value_unseen();

Value item_value(const Item& i);

/// How far a value can be trusted. Nothing the model does can make a value `Trust::verified`.
enum class Trust {
  /// The model concluded it.
  assumed,
  /// The user said it, and the quote was found in their words. A yes in words also counts as `Trust::heard`, and so
  /// does an answer that the user leaves out.
  heard,
  /// It came from application code or from a button, or the user has heard the line.
  verified,
};

bool trust_covers(Trust got, Trust need);

struct Test {
  /// The fact is known and isn't `false`, so a check that returns `false` doesn't meet the need.
  struct Holds {
    bool operator==(const Holds&) const = default;
  };

  /// The fact is known, even if it's `false`.
  struct Known {
    bool operator==(const Known&) const = default;
  };

  struct Is {
    std::string data;

    bool operator==(const Is&) const = default;
  };

  struct IsNot {
    std::string data;

    bool operator==(const IsNot&) const = default;
  };

  struct AtMost {
    std::int64_t limit;

    bool operator==(const AtMost&) const = default;
  };

  struct AtLeast {
    std::int64_t limit;

    bool operator==(const AtLeast&) const = default;
  };

  std::variant<Holds, Known, Is, IsNot, AtMost, AtLeast> value;

  bool operator==(const Test&) const = default;
};

bool test_passes(const Test& t, const Value& v);

struct Need {
  std::string fact;
  Trust trust = Trust::heard;
  Test test = Test{Test::Holds{}};

  bool operator==(const Need&) const = default;
};

struct Piece {
  struct Words {
    std::string text;

    bool operator==(const Words&) const = default;
  };

  /// The texts of these facts, filled in when the line is said. There is more than one fact only if the
  /// placeholder stands for an `either`. In that case the facts that aren't known are skipped.
  struct Value {
    List<std::string> facts;

    bool operator==(const Value&) const = default;
  };

  std::variant<Words, Value> value;

  bool operator==(const Piece&) const = default;
};

/// A lookup or an act: how the application code for it is run, and what is said about it.
struct Work {
  /// Whether this is an act, which changes something, or a lookup, which only finds something out.
  bool act = false;
  /// Said when the user has to wait for it.
  List<Piece> wait = {};
  /// Said when it's done. Only acts have this line.
  List<Piece> done = {};
  /// Said when it failed with an error or a timeout, so it's unclear whether it was done. Only acts have this
  /// line.
  List<Piece> unsure = {};
  /// After this many failed attempts it isn't started again in this conversation. If this is `std::nullopt`, only
  /// errors and timeouts count, and the limit is three.
  std::optional<std::int64_t> tries = std::nullopt;
  /// The facts that are out of date once this is done. If this is `std::nullopt`, these are all lookups that aren't
  /// secret.
  std::optional<List<std::string>> changes = std::nullopt;
  /// How long it may take before the engine continues without it. If this is `std::nullopt`, `Pace.limit` applies.
  std::optional<std::int64_t> limit = std::nullopt;
  /// The user leaves the conversation when this runs, for example because a call is transferred.
  bool away = false;
  /// Whether the model may ask for this lookup with other values than the user's, to answer a what-if.
  bool what_if = true;

  bool operator==(const Work&) const = default;
};

struct How {
  /// The user says it, and the model can quote the words.
  struct Ask {
    bool operator==(const Ask&) const = default;
  };

  /// The model works it out, for example a search query.
  struct Infer {
    bool operator==(const Infer&) const = default;
  };

  /// The user picks one of the items in the value of the fact `list`.
  struct Pick {
    std::string list;

    bool operator==(const Pick&) const = default;
  };

  /// Application code looks it up or does it.
  struct Run {
    Work work;

    bool operator==(const Run&) const = default;
  };

  /// The agent says `line`. The fact is known once the user has heard all of it.
  struct Say {
    List<Piece> line;

    bool operator==(const Say&) const = default;
  };

  /// The agent asks `line`, and the fact is known once the user has said yes. A yes is used up by the act it
  /// starts, and it no longer counts once the user says something else. With `button`, a yes in words is not
  /// enough.
  struct Confirm {
    List<Piece> line;
    bool button;

    bool operator==(const Confirm&) const = default;
  };

  /// Reference text. The model only sees it while the needs are met.
  struct Know {
    std::string text;

    bool operator==(const Know&) const = default;
  };

  /// The application supplies it, for example the signed-in customer.
  struct Given {
    bool operator==(const Given&) const = default;
  };

  /// A separate model call looks for it in everything the user says, while the main model prepares the
  /// answer.
  struct Watch {
    bool operator==(const Watch&) const = default;
  };

  std::variant<Ask, Infer, Pick, Run, Say, Confirm, Know, Given, Watch> value;

  bool operator==(const How&) const = default;
};

struct Fact {
  std::string name;
  /// A short description of the fact, for the model.
  std::string about;
  How how;
  /// Every group has to be met. A group is met when all needs in at least one of its ways are met.
  List<List<List<Need>>> needs = {};
  /// How long the value counts after it was learned. If this is `std::nullopt`, it doesn't expire.
  std::optional<std::int64_t> lasts = std::nullopt;
  /// Never show the value to the model and never say it. The model is only told that the fact is known.
  bool secret = false;
  /// For a `given` fact: the user chooses the value in the application, like the bike they have open. A new
  /// value then means that they want something else, so an act that was done for the old value doesn't count as
  /// done for the new one.
  bool chosen = false;
  /// Set if the user can leave this out. Lines then contain this text in its place, and application code gets
  /// `null`.
  std::optional<std::string> optional = std::nullopt;
  /// The model doesn't ask for this fact and only notes it if the user mentions it.
  bool unasked = false;
  /// The user needs some time for this, for example to find a code in an email. While it's missing, the
  /// engine waits four times as long before it checks in.
  bool slow = false;

  bool operator==(const Fact&) const = default;
};

/// Time limits in milliseconds. The defaults are meant for a phone call. For a chat, where a pause means
/// nothing, the host sets a longer `first` and sets `quiet` to 0.
struct Pace {
  /// The longest silence before the first word of a reply.
  std::int64_t first = 800;
  /// The longest silence after that, while the user is still waiting. It gets longer with each filler.
  std::int64_t again = 6000;
  /// How long application code or the model may take before the engine continues without it.
  std::int64_t limit = 15000;
  /// How long the user can be silent before the agent checks in. With 0 it never does.
  std::int64_t quiet = 9000;
  /// How many times the agent checks in before it says goodbye. The model finds the words.
  std::int64_t nudges = 2;
  /// How long a reply waits for the check of the `watch` facts.
  std::int64_t watch = 1500;

  bool operator==(const Pace&) const = default;
};

/// The lines of one fact in another language. A line that is empty here is said in the first language.
struct Wording {
  std::string fact;
  /// The line of a `say` or a `confirm`.
  List<Piece> line = {};
  List<Piece> wait = {};
  List<Piece> done = {};
  List<Piece> unsure = {};
  /// The text to use when the user leaves the fact out, as in `Fact.optional`.
  std::optional<std::string> blank = std::nullopt;

  bool operator==(const Wording&) const = default;
};

/// Everything the engine says itself, in another language.
struct Tongue {
  /// The `data` that the fact `Agent.language` has when the user speaks this language.
  std::string language;
  std::string opening = "";
  List<std::string> fillers = {};
  std::string fallback = "";
  List<Wording> lines = {};

  bool operator==(const Tongue&) const = default;
};

struct Agent {
  /// Who the agent is, in the second person: "You are the AI receptionist at …".
  std::string role;
  /// The first thing the agent says.
  std::string opening = "";
  List<Fact> facts;
  /// The facts that the user can ask for.
  List<std::string> can = {};
  /// Facts that the engine takes care of without being asked, such as a legal notice, or a lookup that should
  /// run as soon as it can.
  List<std::string> always = {};
  /// Instructions for the model. It follows them most of the time. If something has to be enforced, make it a
  /// need.
  List<std::string> guidance = {};
  /// Whether the host can hand the conversation over to a person.
  bool human = false;
  /// Leave the built-in instructions on how to talk out of the prompt.
  bool bare = false;
  Pace pace = Pace{};
  /// Said when the silence gets too long and the model hasn't said anything yet. They take turns. They should
  /// be true no matter what comes next, like "One moment."
  List<std::string> fillers = {};
  /// Said when there is no answer from the model, like "Sorry, could you say that again?"
  std::string fallback = "";
  /// The fact that says which language the user speaks.
  std::optional<std::string> language = std::nullopt;
  /// The agent's other languages. Everything above is written in the first one.
  List<Tongue> tongues = {};

  bool operator==(const Agent&) const = default;
};

/// The same agent with its lines in another language. Everything else stays the same.
Agent agent_in_tongue(const Agent& a, const Tongue& t);

std::optional<Fact> agent_find(const Agent& a, const std::string& name);

/// Everything the fact needs, including the list that a `pick` chooses from.
List<List<List<Need>>> fact_all_needs(const Fact& f);

/// The names of all facts in its needs, including those in alternatives that aren't used.
List<std::string> fact_needed(const Fact& f);

/// The list that a `pick` chooses from.
std::optional<std::string> fact_list(const Fact& f);

bool fact_picks_from(const Fact& f, const std::string& fact);

/// The settings of a lookup or an act, or `std::nullopt` for any other kind of fact.
std::optional<Work> fact_work(const Fact& f);

/// Whether this is an act.
bool fact_acts(const Fact& f);

bool fact_away(const Fact& f);

/// Whether this is a question that needs a yes.
bool fact_confirms(const Fact& f);

/// Whether this is a question that only a button can answer.
bool fact_button(const Fact& f);

/// Whether the user or the model can give another value for this.
bool fact_open(const Fact& f);

/// The value that is stored when the user leaves this out, or `std::nullopt` if they can't. A `pick` can't be left
/// out. If the user should be able to skip it, put an item like "no preference" on the list.
std::optional<Value> fact_blank(const Fact& f);

/// `fact_blank` with its text in every language.
std::optional<Value> agent_blank(const Agent& a, const Fact& f);

/// Whether the model works this out. Its result can be different each time, even if the user hasn't changed
/// their mind.
bool fact_guessed(const Fact& f);

/// Whether only the application can supply this.
bool fact_supplied(const Fact& f);

/// Whether this is a `watch` fact.
bool fact_watched(const Fact& f);

/// Whether this can change without the user wanting something else, like a balance after a payment.
bool fact_drifts(const Fact& f);

bool agent_is_act(const Agent& a, const std::string& fact);

bool agent_is_away(const Agent& a, const std::string& fact);

bool agent_is_confirm(const Agent& a, const std::string& fact);

bool agent_is_open(const Agent& a, const std::string& fact);

bool agent_is_pick(const Agent& a, const std::string& fact);

/// The facts the user can change that the list for this `pick` depends on. If one of them changes, there will
/// be other choices.
List<std::string> agent_sways(const Agent& a, const std::string& pick);

bool agent_wants_button(const Agent& a, const std::string& fact);

/// Whether `name` is `fact`, or needs it directly or through other facts. `fuel` limits the depth.
bool agent_leads(const Agent& a, std::int64_t fuel, const std::string& name, const std::string& fact);

/// The names of the facts that this one needs directly.
List<std::string> agent_needed_by(const Agent& a, const std::string& name);

/// `names` and everything that they need, down to `fuel` levels. `seen` has the levels above.
List<std::string> agent_below(
  const Agent& a,
  std::int64_t n,
  List<std::string> seen,
  List<std::string> names
);

/// A depth that is enough to reach every fact, because `needs` has no cycles.
std::int64_t agent_depth(const Agent& a);

/// What each fact needs. Needs that don't exist are left out.
List<Links> agent_web(const Agent& a);

/// Whether `name` is `fact`, or `fact` is in the list that `found` has for `name`.
bool lists(
  const List<std::pair<std::string, List<std::string>>>& found,
  const std::string& name,
  const std::string& fact
);

/// Finds out for every name which of `facts` it leads to. That's faster than calling `agent_leads` for each of them.
List<std::pair<std::string, List<std::string>>> agent_reach(const Agent& a, const List<std::string>& facts);

/// Everything in `always` that depends on a `watch` fact.
List<std::string> agent_alerts(const Agent& a);

/// The facts that are out of date once this is done.
List<std::string> work_outdates(const Work& w, const Agent& a);

/// Whether `fact` is only used by acts in `always`, which run in the background.
bool agent_quiet(const Agent& a, const std::string& fact);

/// Whether the fact is secret. An unknown fact counts as secret, to be safe.
bool agent_is_secret(const Agent& a, const std::string& fact);

}  // namespace decorum::core
