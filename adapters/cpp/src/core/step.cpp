// Generated from core/ by `lake exe render`. Don't edit it.

#include "core/step.hpp"

#include "core/agent.hpp"
#include "core/state.hpp"
#include "core/plan.hpp"
#include "core/brief.hpp"

namespace decorum::core {

bool audible(const State& s) {
  return prelude::any(s.talk, [&](const Turn& t) { return t.hearing == Hearing::saying; });
}

/// Whether a question that needs a yes is open or is being said right now. If a value in it has changed, it no longer
/// counts, and the engine asks again without waiting for an answer.
static bool asking(const Agent& a, const State& s) {
  return (s.question.has_value() && !question_outdated(a, *s.question, s.known)) ||
      prelude::any(
        s.talk,
        [&](const Turn& t) {
          return t.hearing == Hearing::saying && t.line.has_value() && agent_is_confirm(a, *t.line);
        }
      );
}

/// Whether it's the user's turn to say yes or no. If they've said something else instead, for example because
/// the question needs a button, it's the agent's turn.
static bool awaiting(const Agent& a, const State& s) {
  return asking(a, s) && !(s.question.has_value() && question_replied(*s.question, s));
}

/// Says exact words. Does nothing while the user is talking or after they've left. An open question is
/// closed, because a "yes" could now be meant for these words.
DECORUM_APART static State utter(const Turn& t, const State& s) {
  if (state_hushed(s) || t.text.empty()) {
    return s;
  }
  Turn next = t;
  next.id = s.next_id;
  next.who = Speaker::agent;
  next.hearing = Hearing::saying;
  State next2 = s;
  next2.talk = prelude::append<Turn>(s.talk, List<Turn>{next});
  next2.question = std::optional<Question>();
  next2.owed = std::optional<std::int64_t>();
  next2.unanswered = false;
  next2.quiet = std::optional<std::int64_t>();
  next2.next_id = s.next_id + 1;
  next2.out = prelude::append<Effect>(
    s.out,
    List<Effect>{Effect{Effect::Say{.id = s.next_id, .text = t.text}}, Effect{Effect::Close{.id = s.next_id}}}
  );
  return next2;
}

/// Says the `fallback`, so that the user isn't left in silence when there is no answer.
DECORUM_APART static State apologize(const Agent& a, const State& s) {
  State src = utter(Turn{.text = agent_speaking(a, s.known).fallback}, s);
  State next = src;
  next.unanswered = false;
  next.vain = false;
  return next;
}

/// Passes on words of the model. Does nothing while the user is talking or after they've left. If the engine
/// has said something since the model's last words, such as a filler, the model's turn moves behind that, because
/// `talk` is in the order in which things are played.
DECORUM_APART static State voice(std::int64_t id, const std::string& text, const State& s) {
  if (state_hushed(s) || text.empty()) {
    return s;
  }
  std::string before = prelude::map_some(
    prelude::find(s.talk, [&](const Turn& t) { return turn_is_of(t, id); }),
    [&](const Turn& t) -> std::string { return t.text; }
  ).value_or("");
  State next = s;
  next.talk = prelude::append<Turn>(
    prelude::filter(s.talk, [&](const Turn& t) { return !turn_is_of(t, id); }),
    List<Turn>{Turn{.id = id, .text = prelude::cat(before, text), .hearing = Hearing::saying, .own = true}}
  );
  next.question = std::optional<Question>();
  next.owed = std::optional<std::int64_t>();
  next.unanswered = false;
  next.vain = false;
  next.quiet = std::optional<std::int64_t>();
  next.out = prelude::append<Effect>(s.out, List<Effect>{Effect{Effect::Say{.id = id, .text = text}}});
  return next;
}

/// Whether the user's words are still being checked for `watch` facts, and the check hasn't taken too long
/// yet. While this is true, no answer goes out.
static bool watching(const State& s) {
  return prelude::any(s.lookouts, [&](const Lookout& w) { return !w.late; });
}

/// Cancels the model call. `news` is set, so that the model is called again, if the call hadn't written its note
/// yet, if the note is still held back, or if the model was told something that the user has to hear.
DECORUM_APART static State abandon(const State& s) {
  if (!s.thought.has_value()) {
    return s;
  }
  const Thought& t = *s.thought;
  State next = s;
  next.thought = std::optional<Thought>();
  next.news = s.news || (!t.mending && (!t.noted || thought_held(t) || watching(s))) || t.due;
  next.due = s.due || t.due;
  next.out = prelude::append<Effect>(s.out, List<Effect>{Effect{Effect::Forget{.id = t.id}}});
  return next;
}

/// If the reply to a question is still being read, opens that question again, even if something else has been
/// said since.
DECORUM_APART static State reopen(const State& s) {
  std::optional<Question> value = prelude::and_then(
    s.thought,
    [&](const Thought& t) -> std::optional<Question> { return t.question; }
  );
  if (!value.has_value()) {
    return s;
  }
  const Question& q = *value;
  State next = s;
  next.question = std::optional<Question>(q);
  return next;
}

/// Cancels the model call and restores what it was meant to deal with: the user's words still need an answer,
/// and the question that they may have answered is open again. If the call asked whether the user really wants to
/// leave, the next one asks that again.
DECORUM_APART static State drop_thought(const State& s) {
  bool left = s.thought.has_value() && s.thought->parting &&
  (!s.thought->noted || thought_held(*s.thought) || watching(s));
  State s2 = abandon(reopen(s));
  if (left) {
    State next = s2;
    next.refused = prelude::append<std::string>(s2.refused, List<std::string>{too_early()});
    return next;
  }
  return s2;
}

/// Hands the conversation over to a person, unless the user has already left.
DECORUM_APART static State hand_off(const std::string& reason, const State& s) {
  if (s.gone.has_value()) {
    return s;
  }
  State s2 = abandon(s);
  State next = s2;
  next.over = true;
  next.out = prelude::append<Effect>(s2.out, List<Effect>{Effect{Effect::Handoff{.reason = reason}}});
  return next;
}

DECORUM_APART static State refuse(const std::string& why, const State& s) {
  State next = s;
  next.refused = prelude::append<std::string>(s.refused, List<std::string>{why});
  return next;
}

/// The user agreed to exactly the values in `q`. If one of them has another value now, the yes doesn't count
/// and the engine asks again. If one is only out of date, it's looked up again first, and the yes counts if the
/// result is the same.
DECORUM_APART static State grant(
  const Agent& a,
  std::int64_t now,
  Trust trust,
  const Question& q,
  const State& s
) {
  State s2 = s;
  s2.question = std::optional<Question>();
  s2.asked = prelude::filter(s.asked, [&](const Question& x) { return x.fact != q.fact; });
  s2.agreed = std::optional<std::string>(q.fact);
  s2.vain = true;
  std::optional<Fact> value = agent_find(a, q.fact);
  if (!value.has_value()) {
    return s2;
  }
  const Fact& f = *value;
  if (fact_confirms(f) && undisturbed(q.inputs, s2.known)) {
    State next = s2;
    next.known = learn(
      s2.known,
      Known{
        .fact = f.name,
        .value = Value{.data = "true", .text = "yes"},
        .trust = trust,
        .inputs = q.inputs,
        .since = now
      }
    );
    return next;
  }
  return s2;
}

/// Drops the requests that the user won't say yes to for now. They're taken up again when the user asks for
/// them.
DECORUM_APART static State shelve(const Agent& a, const State& s) {
  State next = s;
  next.wants = prelude::filter(s.wants, [&](const std::string& w) { return refused(a, s, w).empty(); });
  return next;
}

/// Calls `shelve` once the user's last words have been understood. Before that it's too early: the words may
/// contain the yes, or other values that make it a new question.
DECORUM_APART static State give_up(const Agent& a, const State& s) {
  return s.unread ? s : shelve(a, s);
}

DECORUM_APART static State decline(const Question& q, const State& s) {
  State next = s;
  next.question = std::optional<Question>();
  next.declined = prelude::append<Question>(s.declined, List<Question>{q});
  return next;
}

/// Acts on how the reply was read. If it was neither yes nor no, the question is closed for now and asked
/// again later.
DECORUM_APART static State judge(
  const Agent& a,
  std::int64_t now,
  const Question& q,
  Reading reading,
  const State& s
) {
  switch (reading) {
  case Reading::yes:
    return grant(a, now, Trust::heard, q, s);
  case Reading::no:
    return decline(q, s);
  case Reading::other: {
    State next = s;
    next.question = std::optional<Question>();
    return next;
  }
  default:
    prelude::unreachable();
  }
}

/// The user gave the same value again after something had failed with it, so it may be tried once more. It's
/// not enough if the model notes the same value again by itself, because that could go on forever.
DECORUM_APART static State insist(const std::string& fact, const State& s) {
  State next = s;
  next.failures = prelude::map(s.failures, [&](const Failure& x) -> Failure {
    if (x.id < s.latest && prelude::any(x.inputs, [&](const Input& i) { return i.fact == fact; })) {
      Failure next2 = x;
      next2.again = true;
      return next2;
    }
    return x;
  });
  return next;
}

/// Application code had rejected the value of `fact`, and the user has given one again. It's tried again even
/// if the value is the same, because only the application can tell whether it's enough now. This doesn't apply to
/// values that the model worked out by itself.
DECORUM_APART static State offer(const std::string& fact, Trust trust, const State& s) {
  State next = s;
  next.failures = prelude::map(s.failures, [&](const Failure& x) -> Failure {
    if (trust == Trust::heard && prelude::contains(x.stale, fact)) {
      Failure next2 = x;
      next2.again = true;
      return next2;
    }
    return x;
  });
  return next;
}

/// The user has given another value for `fact`, so the questions about the old one are forgotten, including a
/// no to them. If the user goes back to the old value, they're asked again.
DECORUM_APART static State reconsider(const std::string& fact, const State& s) {
  State next = s;
  next.asked = prelude::filter(s.asked, [&](const Question& q) { return !question_is_about(q, fact); });
  next.declined = prelude::filter(s.declined, [&](const Question& q) { return !question_is_about(q, fact); });
  return next;
}

/// The user has just named something else for `f`, but it's too early to note that. The old value is marked
/// as out of date, so that it doesn't count again later, even if everything it was based on comes back the
/// same.
DECORUM_APART static State supplant(const Fact& f, const std::string& text, const State& s) {
  if (prelude::any(
    s.known,
    [&](const Known& k) { return k.fact == f.name && !value_reads(k.value, text); }
  )) {
    State next = s;
    next.known = retire(s.known, List<std::string>{f.name});
    return next;
  }
  return s;
}

/// The user wants this tried once more with the same values.
DECORUM_APART static State retry(const Agent& a, const std::string& want, const State& s) {
  List<std::string> stopped = prelude::filter_map(
    plan(a, s, want),
    [&](const Todo& t) -> std::optional<std::string> {
      if (prelude::is<Todo::Fix>(t)) {
        const std::string& fact = prelude::as<Todo::Fix>(t).fact;
        return std::optional<std::string>(fact);
      }
      return std::optional<std::string>();
    }
  );
  State next = s;
  next.failures = prelude::map(s.failures, [&](const Failure& x2) -> Failure {
    if (x2.id < s.latest && prelude::contains(stopped, x2.fact)) {
      Failure next2 = x2;
      next2.again = true;
      return next2;
    }
    return x2;
  });
  return next;
}

/// Stores what the model noted. Only `fresh` words can change something that is already known.
DECORUM_APART static State keep(
  std::int64_t now,
  const Fact& f,
  const Value& value,
  Trust trust,
  bool fresh,
  const State& s
) {
  std::optional<Known> old = stated(s.known, f.name);
  if (old.has_value() && old->value.data == value.data) {
    return fresh ? insist(f.name, s) : s;
  }
  if (old.has_value() && !fresh) {
    return refuse(
      prelude::cat("That is too old to change ", f.name, ". Quote what they have said since, or ask them."),
      s
    );
  }
  if (fact_ready(f, s.known)) {
    State s2 = s;
    s2.known = learn(
      s.known,
      Known{
        .fact = f.name,
        .value = value,
        .trust = trust,
        .inputs = fact_gather(f, s.known),
        .since = now,
        .turn = s.next_id
      }
    );
    return fresh ? reconsider(f.name, offer(f.name, trust, s2)) : s2;
  }
  return refuse(prelude::cat("It is too early for ", f.name, "."), fresh ? supplant(f, value.text, s) : s);
}

/// The first turn whose words can count for `value`. This is normally the user's latest turn. If the value
/// replaces another one, it can be any turn after the old one was noted, because the model often asks back before
/// it notes a correction.
static std::int64_t fresh_from(const Fact& f, const Value& value, const State& s) {
  std::optional<Known> value2 = stated(s.known, f.name);
  if (value2.has_value()) {
    const Known& k = *value2;
    return k.value.data == value.data ? s.latest : prelude::min(s.latest, k.turn);
  }
  return s.latest;
}

/// Checks the quote for something the user said, and stores the value. The quote has to be in the turns from
/// `fresh_from` on, or in any turn if `old` words are accepted. If the value is already known, a wrong quote is
/// ignored.
DECORUM_APART static State keep_said(
  std::int64_t now,
  const Fact& f,
  const Value& value,
  const std::string& quote,
  bool old,
  const State& s
) {
  bool fresh = quoted(s.talk, fresh_from(f, value, s), quote);
  if (state_said_before(s, f.name, value, quote)) {
    return refuse(prelude::cat("\"", quote, "\" is too old for ", f.name, ". They have to say it again."), s);
  }
  if (fresh || (old && quoted(s.talk, 0, quote))) {
    return keep(now, f, value, Trust::heard, fresh, s);
  }
  if (prelude::map_some(
    look(s.known, f.name),
    [&](const Known& k) { return k.value.data == value.data; }
  ).value_or(false)) {
    return s;
  }
  if (quoted(s.talk, 0, quote)) {
    return refuse(prelude::cat("\"", quote, "\" is too old for ", f.name, ". They have to say it again."), s);
  }
  return quote.empty()
    ? refuse(prelude::cat("The quote for ", f.name, " is missing. Copy what they said for it."), s)
    : refuse(prelude::cat("They did not say \"", quote, "\" for ", f.name, "."), s);
}

/// Whether older words can count for `value`. They can't if the fact expires, if the value has been used
/// already, or if the last answer belonged to something that has changed: another problem needs another
/// solution.
static bool old_will_do(const Fact& f, const Value& value, const State& s) {
  return !f.lasts.has_value() && !fact_lapsed(f, s.known) && !fact_used(f, value, s);
}

DECORUM_APART static State take_note(std::int64_t now, const Fact& f, const Note& n, const State& s) {
  if (prelude::is<How::Infer>(f.how)) {
    const Value& src = n.value;
    Value next = src;
    next.items = List<Item>{};
    return keep(now, f, next, Trust::assumed, true, s);
  } else if (prelude::is<How::Ask>(f.how)) {
    const Value& src = n.value;
    Value next = src;
    next.items = List<Item>{};
    return keep_said(now, f, next, n.quote, old_will_do(f, n.value, s), s);
  } else if (const auto* it = prelude::get<How::Pick>(f.how)) {
    const std::string& list = it->list;
    std::optional<Known> value = look(s.known, list);
    if (!value.has_value()) {
      std::int64_t first = prelude::map_some(
        prelude::find(s.known, [&](const Known& k) { return k.fact == f.name; }),
        [&](const Known& k) -> std::int64_t { return prelude::min(s.latest, k.turn); }
      ).value_or(s.latest);
      return quoted(s.talk, first, n.quote) ? supplant(f, n.value.text, s) : s;
    }
    const Known& k = *value;
    std::optional<Item> found = prelude::find(
      k.value.items,
      [&](const Item& i) { return i.text == n.value.text; }
    );
    if (!found.has_value()) {
      return refuse(
        prelude::cat(
          n.value.text,
          " is not how a choice for ",
          f.name,
          " is written. If they mean one of the choices, note it as it is listed, and say nothing about this. If not, do not note it again, but tell them that there is no such choice, and which there are."
        ),
        s
      );
    }
    const Item& item = *found;
    return keep_said(now, f, item_value(item), n.quote, old_will_do(f, item_value(item), s), s);
  } else {
    return refuse(prelude::cat("You cannot note ", f.name, "."), s);
  }
}

/// Takes one of the notes. If it's rejected, but the model has `asked` the user for the same fact in this
/// answer, the mistake isn't reported. The user is about to say it, and another model call would only ask them a
/// second time.
DECORUM_APART static State take_one(
  std::int64_t now,
  const List<std::string>& asked,
  const Fact& f,
  const Note& n,
  const State& s
) {
  State next = take_note(now, f, n, s);
  if (prelude::contains(asked, f.name)) {
    State next2 = next;
    next2.refused = s.refused;
    return next2;
  }
  return next;
}

/// Takes all notes in the order of the configuration, so it doesn't matter in which order the model wrote
/// them.
DECORUM_APART static State take_all(
  const Agent& a,
  std::int64_t now,
  const List<Note>& notes,
  const List<std::string>& asked,
  const State& s
) {
  return prelude::fold<State>(
    a.facts,
    [&](const State& s2, const Fact& f) -> State {
      std::optional<Note> found = prelude::find(notes, [&](const Note& n) { return n.fact == f.name; });
      if (found.has_value()) {
        const Note& n = *found;
        return take_one(now, asked, f, n, s2);
      }
      return s2;
    },
    s
  );
}

/// Stores a blank value for something that the user leaves out. If they say it after all, the new value
/// replaces the blank, and whatever was made without it is out of date.
DECORUM_APART static State skip(const Agent& a, std::int64_t now, const Fact& f, const State& s) {
  std::optional<Value> value = agent_blank(a, f);
  if (!value.has_value()) {
    return s;
  }
  const Value& value2 = *value;
  if (!fact_ready(f, s.known)) {
    return s;
  }
  State next = s;
  next.known = learn(
    s.known,
    Known{
      .fact = f.name,
      .value = value2,
      .trust = Trust::heard,
      .inputs = fact_gather(f, s.known),
      .since = now
    }
  );
  return next;
}

/// Starts application code. This is the only place that does. The inputs have to meet every need by
/// themselves. Acts with `away` aren't started once the user has left.
DECORUM_APART static State launch(
  const Agent& a,
  std::int64_t now,
  const Fact& f,
  const List<Known>& known,
  bool aside,
  const State& s
) {
  List<Input> inputs = agreed(a, known, fact_gather(f, known));
  if (!fact_met_by(f, inputs) || (fact_away(f) && s.gone.has_value())) {
    return s;
  }
  State next = s;
  next.known = fact_acts(f)
    ? forget(
      s.known,
      prelude::map(
        prelude::filter(inputs, [&](const Input& i) { return agent_is_confirm(a, i.fact); }),
        [&](const Input& i) -> std::string { return i.fact; }
      )
    )
    : s.known;
  next.runs = prelude::append<Run>(
    s.runs,
    List<Run>{
      Run{
        .id = s.next_id,
        .fact = f.name,
        .inputs = inputs,
        .roots = roots_of(a, known, agent_depth(a), inputs),
        .since = now,
        .aside = aside
      }
    }
  );
  next.news = s.news && (!fact_acts(f) || prelude::contains(a.always, f.name));
  next.vain = s.vain &&
  !(fact_acts(f) && prelude::any(inputs, [&](const Input& i) { return agent_is_confirm(a, i.fact); }));
  next.next_id = s.next_id + 1;
  next.out = prelude::append<Effect>(
    s.out,
    List<Effect>{Effect{Effect::Run{.id = s.next_id, .fact = f.name, .inputs = inputs}}}
  );
  return next;
}

/// Says the `wait` line of this run.
DECORUM_APART static State tell_wait(const Agent& a, const Run& r, const State& s) {
  std::optional<Work> value = prelude::and_then(
    agent_find(agent_speaking(a, s.known), r.fact),
    [&](const Fact& f) -> std::optional<Work> { return fact_work(f); }
  );
  if (!value.has_value()) {
    return s;
  }
  const Work& w = *value;
  State s2 = utter(Turn{.text = fill(agent_spoken(a, s.known), w.wait, r.inputs)}, s);
  State next = s2;
  next.runs = prelude::map(s2.runs, [&](const Run& x) -> Run {
    if (x.id == r.id) {
      Run next2 = x;
      next2.told = true;
      return next2;
    }
    return x;
  });
  return next;
}

/// Whether nothing has been said since the user spoke.
static bool silent(const State& s) {
  std::optional<Turn> t = prelude::last(s.talk);
  return t.has_value() && t->who == Speaker::person;
}

/// Starts application code. For an act, the `wait` line is said right away if nothing else has been said
/// since the user spoke, because they have just told the agent to do it. An act with `away` is always announced,
/// so that nobody is taken out of the conversation without a word.
DECORUM_APART static State start(const Agent& a, std::int64_t now, const Fact& f, const State& s) {
  State s2 = launch(a, now, f, s.known, false, s);
  std::optional<Run> value = prelude::last(s2.runs);
  if (value.has_value()) {
    const Run& r = *value;
    return fact_acts(f) && (silent(s2) || fact_away(f)) && r.fact == f.name ? tell_wait(a, r, s2) : s2;
  }
  return s2;
}

/// Whether the same what-if has been tried since the user last spoke, or is running right now.
static bool tried(const Fact& f, const List<Input>& inputs, const State& s) {
  return prelude::any(s.asides, [&](const Aside& x) { return x.fact == f.name && x.inputs == inputs; }) ||
      prelude::any(
        s.runs,
        [&](const Run& r) { return r.aside && !r.late && r.fact == f.name && r.inputs == inputs; }
      );
}

/// Skips what the user leaves out for `name`, so that a what-if about it can do without it too.
DECORUM_APART static State skip_all(
  const Agent& a,
  std::int64_t now,
  const std::string& name,
  const State& s
) {
  return prelude::fold<State>(
    plan(a, s, name),
    [&](const State& s2, const Todo& t) -> State {
      if (prelude::is<Todo::Skip>(t)) {
        const std::string& fact = prelude::as<Todo::Skip>(t).fact;
        return prelude::map_some(
          agent_find(a, fact),
          [&](const Fact& f) -> State { return skip(a, now, f, s2); }
        ).value_or(s2);
      }
      return s2;
    },
    s
  );
}

/// Starts a lookup with other values. This doesn't change anything that is known, so the quotes can come from
/// anything the user has said. A secret lookup can't be tried out, because it would already give too much away if
/// the model knew whether it works.
DECORUM_APART static State suppose(const Agent& a, std::int64_t now, const State& s, const Suppose& x) {
  std::optional<Fact> value = agent_find(a, x.fact);
  if (!value.has_value()) {
    return refuse(prelude::cat("There is no ", x.fact, "."), s);
  }
  const Fact& f = *value;
  std::optional<Work> value2 = fact_work(f);
  if (!value2.has_value()) {
    return refuse(prelude::cat("Only a lookup can be tried out, not ", f.name, "."), s);
  }
  const Work& w = *value2;
  State s2 = skip_all(a, now, f.name, s);
  if (w.act || f.secret || !w.what_if) {
    return refuse(prelude::cat(f.name, " cannot be tried out."), s2);
  }
  if (work_limit_of_tries(w) <= attempts(f, w, true, s2)) {
    return refuse(prelude::cat(f.name, " has been tried too often."), s2);
  }
  State next = s2;
  next.latest = 0;
  next.refused = List<std::string>{};
  State supposed = take_all(a, now, x.given, List<std::string>{}, next);
  const List<Known>& other = supposed.known;
  if (!supposed.refused.empty()) {
    State next2 = s2;
    next2.refused = prelude::append<std::string>(s2.refused, supposed.refused);
    return next2;
  }
  if (tried(f, agreed(a, other, fact_gather(f, other)), s2)) {
    return s2;
  }
  return fact_ready(f, other)
    ? launch(a, now, f, other, true, s2)
    : refuse(prelude::cat("There is not enough to look up ", f.name, " yet."), s2);
}

bool settled(const State& s) {
  return !watching(s) &&
      (!s.thought.has_value() || (!thought_held(*s.thought) && (s.thought->noted || s.thought->muted)));
}

bool unheard(const State& s) {
  return 3 <= s.missed;
}

/// Whether the engine can say something or start an act now. Once the user has left, it only has to wait
/// until the model is done and their reply to a question has been read.
static bool free(const Agent& a, const State& s) {
  return !s.person && settled(s) &&
      (s.gone.has_value() ? !answered(a, s).has_value() : !asking(a, s) && !unheard(s));
}

/// Whether this is the wrong moment to ask for a yes. That's the case if the user is waiting for an answer,
/// wants a moment, is about to leave, or has just been asked about something else. Users who hear two questions
/// at once tend to answer only one.
static bool untimely(const State& s) {
  return s.due || (s.thought.has_value() && s.thought->due) || s.patient || s.leaving ||
      prelude::any(s.recheck, [&](const Input& i) { return current(List<Input>{i}, s.known); }) ||
      prelude::any(s.sought, [&](const std::string& x) { return !look(s.known, x).has_value(); }) ||
      prelude::any(s.runs, [&](const Run& r) { return r.aside && !r.late; });
}

/// Whether an act is running that will put out of date what this question is about. The question has to wait
/// for it. The engine doesn't wait for acts that have a longer `limit` than usual.
static bool unsettled(const Agent& a, const std::string& fact, const State& s) {
  return prelude::any(
    s.runs,
    [&](const Run& r) {
      return !r.late && !prelude::contains(a.always, r.fact) &&
          prelude::map_some(
            prelude::and_then(
              agent_find(a, r.fact),
              [&](const Fact& f) -> std::optional<Work> { return fact_work(f); }
            ),
            [&](const Work& w) {
              return w.act && w.limit.value_or(a.pace.limit) <= a.pace.limit &&
                  prelude::any(
                    work_outdates(w, a),
                    [&](const std::string& x) { return agent_leads(a, agent_depth(a), fact, x); }
                  );
            }
          ).value_or(false);
    }
  );
}

/// Whether the user has agreed to this act with their last words. A yes no longer counts once they say
/// something else.
static bool agreed_to(const Agent& a, const std::string& fact, const State& s) {
  std::optional<Fact> f = agent_find(a, fact);
  return f.has_value() &&
      prelude::any(fact_gather(*f, s.known), [&](const Input& i) { return agent_is_confirm(a, i.fact); });
}

bool urgent(const Agent& a, const std::string& fact) {
  return prelude::contains(agent_alerts(a), fact) && agent_takes(a, fact).empty();
}

/// Turns the next step into a move, if it can be done now. While the user's last words haven't been
/// understood, the engine doesn't ask for a yes, and it starts no acts except those that the user has just agreed
/// to and those that are `urgent`. Once the user has left, nothing is said to them, and no act with `away` is
/// started.
DECORUM_APART static std::optional<Move> todo_move(const Agent& a, const State& s, const Todo& t) {
  if (const auto* it = prelude::get<Todo::Start>(t)) {
    const std::string& fact = it->fact;
    if (agent_is_away(a, fact) && s.gone.has_value()) {
      return std::optional<Move>();
    }
    if (!agent_is_act(a, fact) || urgent(a, fact) || (free(a, s) && (!s.unread || agreed_to(a, fact, s)))) {
      return std::optional<Move>(Move{Move::Start{.fact = fact}});
    }
    return std::optional<Move>();
  } else if (const auto* it = prelude::get<Todo::Tell>(t)) {
    const std::string& fact = it->fact;
    if (!s.gone.has_value() && free(a, s) &&
        !(agent_is_confirm(a, fact) && (s.unread || untimely(s) || unsettled(a, fact, s)))) {
      return std::optional<Move>(Move{Move::Tell{.fact = fact}});
    }
    return std::optional<Move>();
  } else if (const auto* it = prelude::get<Todo::Skip>(t)) {
    const std::string& fact = it->fact;
    return std::optional<Move>(Move{Move::Skip{.fact = fact}});
  } else {
    return std::optional<Move>();
  }
}

/// Everything the engine should work on: first what's in `always`, then the request it's working on, then
/// whatever can already be done for the other requests.
DECORUM_APART static List<Todo> agenda(const Agent& a, const State& s) {
  List<List<Todo>> plans = prelude::map(
    s.wants,
    [&](const std::string& w) -> List<Todo> { return plan(a, s, w); }
  );
  return prelude::append<Todo>(
    prelude::flat_map(a.always, [&](const std::string& w) -> List<Todo> { return plan(a, s, w); }),
    prelude::find(plans, [&](const List<Todo>& way) { return !prelude::any(way, todo_is_stuck); }).value_or(
      List<Todo>{}
    ),
    prelude::filter(
      prelude::flat_map(plans, [&](const List<Todo>& way) -> List<Todo> { return way; }),
      todo_is_ready
    )
  );
}

/// The steps for everything in `always` that depends on a `watch` fact. They come before everything else,
/// even before results that the user hasn't been told yet.
DECORUM_APART static List<Todo> pressing(const Agent& a, const State& s) {
  return prelude::flat_map(
    agent_alerts(a),
    [&](const std::string& w) -> List<Todo> { return plan(a, s, w); }
  );
}

DECORUM_APART static std::optional<Move> next_move(const Agent& a, const State& s) {
  std::optional<Move> value = prelude::find_some(
    pressing(a, s),
    [&](const Todo& t) -> std::optional<Move> { return todo_move(a, s, t); }
  );
  if (value.has_value()) {
    const Move& move = *value;
    return std::optional<Move>(move);
  }
  std::optional<std::string> found = prelude::find(
    s.wants,
    [&](const std::string& w) {
      return prelude::map_some(agent_find(a, w), [&](const Fact& f) { return fact_holds(f, s); }).value_or(
        true
      );
    }
  );
  if (found.has_value()) {
    const std::string& w = *found;
    return std::optional<Move>(Move{Move::Close{.want = w}});
  }
  std::optional<Turn> value2 = free(a, s) && !s.gone.has_value()
    ? prelude::first(s.receipts)
    : std::optional<Turn>();
  if (value2.has_value()) {
    const Turn& news = *value2;
    return std::optional<Move>(Move{Move::Report{.news = news}});
  }
  return prelude::find_some(
    agenda(a, s),
    [&](const Todo& t) -> std::optional<Move> { return todo_move(a, s, t); }
  );
}

/// Says a line of the configuration.
DECORUM_APART static State tell(const Agent& a, const Fact& f, const List<Piece>& line, const State& s) {
  if (!fact_ready(f, s.known)) {
    return s;
  }
  List<Input> inputs = fact_gather(f, s.known);
  std::optional<std::string> tongue = agent_spoken(a, s.known);
  State s2 = utter(
    Turn{
      .text = fill(tongue, line, inputs),
      .line = std::optional<std::string>(f.name),
      .inputs = inputs,
      .roots = roots_of(a, s.known, agent_depth(a), inputs),
      .core = fill(tongue, gist(line), inputs)
    },
    s
  );
  if (fact_confirms(f)) {
    State next = s2;
    next.news = false;
    next.vain = false;
    return next;
  }
  return s2;
}

DECORUM_APART static State perform(const Agent& a, std::int64_t now, const Move& m, const State& s) {
  if (const auto* it = prelude::get<Move::Start>(m)) {
    const std::string& fact = it->fact;
    return prelude::map_some(
      agent_find(a, fact),
      [&](const Fact& f) -> State { return start(a, now, f, s); }
    ).value_or(s);
  } else if (const auto* it = prelude::get<Move::Skip>(m)) {
    const std::string& fact = it->fact;
    return prelude::map_some(
      agent_find(a, fact),
      [&](const Fact& f) -> State { return skip(a, now, f, s); }
    ).value_or(s);
  } else if (const auto* it = prelude::get<Move::Tell>(m)) {
    const std::string& fact = it->fact;
    std::optional<Fact> value = agent_find(agent_speaking(a, s.known), fact);
    if (!value.has_value()) {
      return s;
    }
    const Fact& f = *value;
    if (const auto* it = prelude::get<How::Say>(f.how)) {
      const List<Piece>& line = it->line;
      return tell(a, f, line, s);
    } else if (const auto* it = prelude::get<How::Confirm>(f.how)) {
      const List<Piece>& line = it->line;
      return tell(a, f, line, s);
    } else {
      return s;
    }
  } else if (const auto* it = prelude::get<Move::Report>(m)) {
    const Turn& news = it->news;
    Turn next = news;
    next.id = 0;
    next.who = Speaker::agent;
    next.plain = "";
    next.hearing = Hearing::heard;
    next.own = false;
    next.line = std::optional<std::string>();
    next.inputs = List<Input>{};
    next.roots = List<Input>{};
    next.receipt = true;
    next.seen = std::optional<std::int64_t>();
    State src = utter(next, s);
    State next2 = src;
    next2.receipts = prelude::drop(s.receipts, 1);
    return next2;
  } else if (const auto* it = prelude::get<Move::Close>(m)) {
    const std::string& want = it->want;
    State next = s;
    next.wants = prelude::filter(s.wants, [&](const std::string& w) { return w != want; });
    next.news = true;
    next.due = true;
    return next;
  } else {
    prelude::unreachable();
  }
}

/// Does everything that can be done without a model.
DECORUM_APART static State drive(const Agent& a, std::int64_t now, std::int64_t n, State s) {
  while (true) {
    if (n == 0) {
      return s;
    }
    std::int64_t fuel = n - 1;
    std::optional<Move> value = next_move(a, s);
    if (value.has_value()) {
      const Move& m = *value;
      std::tie(n, s) = std::tuple<std::int64_t, State>(fuel, perform(a, now, m, s));
      continue;
    }
    return s;
  }
}

/// The user asks again for something that is still in `wants`: they want it done first, tried again, or want
/// to be asked again. If it's running right now, they may want it once more, and the model is asked about that when
/// it's done. If it needs no yes, it isn't repeated, because there is only the model's word for it.
DECORUM_APART static State urge(const Agent& a, const Fact& f, const State& s) {
  if (fact_acts(f) && running(f, s)) {
    if (prelude::any(fact_needed(f), [&](const std::string& fact) { return agent_is_confirm(a, fact); })) {
      State next = s;
      next.runs = prelude::map(s.runs, [&](const Run& r) -> Run {
        if (r.fact == f.name) {
          Run next2 = r;
          next2.again = true;
          return next2;
        }
        return r;
      });
      return next;
    }
    return refuse(prelude::cat(f.name, " is being done already."), s);
  }
  List<std::string> left = refused(a, s, f.name);
  State next = s;
  next.wants = prelude::append<std::string>(
    List<std::string>{f.name},
    prelude::filter(s.wants, [&](const std::string& x) { return x != f.name; })
  );
  next.asked = prelude::filter(s.asked, [&](const Question& q) { return !prelude::contains(left, q.fact); });
  return retry(a, f.name, next);
}

/// Whether the last time this was done was with the values that are known now. Also true if it was never
/// done.
static bool fact_repeats(const Fact& f, const State& s) {
  std::optional<Deed> found = prelude::find(
    prelude::reverse(s.deeds),
    [&](const Deed& d) { return d.fact == f.name; }
  );
  if (found.has_value()) {
    const Deed& d = *found;
    return undisturbed(d.inputs, s.known);
  }
  return true;
}

/// Whether this is known or done with values that haven't changed. If an act has used up a choice, that alone
/// isn't a change. Otherwise the user would be asked for a second yes when the model notes the request once more
/// after the act. If the user has named another choice, that is a change, even if it's too early to note it.
static bool done_as_is(const std::string& w, const State& s) {
  std::optional<Known> value = look(s.known, w);
  if (!value.has_value()) {
    return false;
  }
  const Known& k = *value;
  return undisturbed(k.inputs, s.known) &&
      !prelude::any(
        s.hints,
        [&](const Note& h) {
          return prelude::any(
            k.inputs,
            [&](const Input& i) { return i.fact == h.fact && !value_reads(i.value, h.value.text); }
          );
        }
      );
}

/// The user may want it once more, or may only have asked about the one that has just been done. The next model call
/// sees that it's done, so it can tell.
DECORUM_APART static State doubt(const std::string& w, const State& s) {
  State next = s;
  next.repeats = prelude::append<Repeat>(
    List<Repeat>{Repeat{.fact = w, .since = s.next_id}},
    prelude::filter(s.repeats, [&](const Repeat& r) { return r.fact != w; })
  );
  return refuse(
    prelude::cat(
      w,
      " has been done by now. If they have asked for one more, or for a change that it can make, note want for it again. If they were only talking about this one, leave it."
    ),
    next
  );
}

/// The user asks for something. If the engine had given up on it, it's taken up again. If it's done, they
/// want it done once more. If the user has said nothing `new_`, there is only the model's word for it, and a
/// request that the model was already told about (`shown`) is ignored. If it was done while the model was writing,
/// the model is asked again. The same goes for an act that the user has already said yes to with the same values: "Am
/// I all set?" is often noted as a request, and the user would be asked for another yes. If the model notes it once
/// more after that, it is `sure`.
DECORUM_APART static State want(
  const Agent& a,
  const List<std::string>& shown,
  bool new_,
  bool sure,
  const std::string& w,
  const State& s
) {
  std::optional<Fact> value = prelude::contains(a.can, w) ? agent_find(a, w) : std::optional<Fact>();
  if (!value.has_value()) {
    return refuse(prelude::cat("They cannot ask for ", w, "."), s);
  }
  const Fact& f = *value;
  if (!new_ && (prelude::contains(shown, w) || (s.leaving && done_as_is(w, s)))) {
    return s;
  }
  if (prelude::contains(shown, w) && prelude::contains(s.wants, w)) {
    return urge(a, f, s);
  }
  if (fact_holds(f, s) && !fact_acts(f)) {
    return s;
  }
  if (!new_ && !refused(a, s, w).empty()) {
    return s;
  }
  if (done_as_is(w, s) &&
      (prelude::contains(shown, w) ||
      (new_ && !sure &&
      prelude::any(fact_needed(f), [&](const std::string& fact) { return agent_is_confirm(a, fact); })))) {
    return doubt(w, s);
  }
  if (!new_ && done_as_is(w, s)) {
    return refuse(
      prelude::cat(
        w,
        " is done already. Leave it, and do not offer to do it once more. Only if they have asked for another one as well, note want again, together with what is different about that one, with their words for it as the quote."
      ),
      s
    );
  }
  if (fact_holds(f, s) &&
      !prelude::any(fact_needed(f), [&](const std::string& fact) { return agent_is_confirm(a, fact); }) &&
      fact_repeats(f, s)) {
    return refuse(prelude::cat(w, " is done already, with the same values."), s);
  }
  State s2 = s;
  s2.known = forget(s.known, List<std::string>{w});
  s2.wants = prelude::append<std::string>(
    List<std::string>{w},
    prelude::filter(s.wants, [&](const std::string& x) { return x != w; })
  );
  List<std::string> left = prelude::append<std::string>(refused(a, s2, w), fact_needed(f));
  State next = s2;
  next.asked = prelude::filter(s2.asked, [&](const Question& q) { return !prelude::contains(left, q.fact); });
  next.declined = prelude::filter(
    s2.declined,
    [&](const Question& q) { return !prelude::contains(left, q.fact); }
  );
  return retry(a, w, next);
}

/// Whether this request is an act without a `confirm` line that is only the model's idea, because the user has
/// said nothing since their requests were noted. Nothing would ask the user for a yes before it's done, so they
/// have to ask for it themselves first.
static bool idea(const Agent& a, const List<std::string>& shown, const std::string& w, const State& s) {
  return s.settled && !prelude::contains(shown, w) && !prelude::contains(s.wants, w) && !done_as_is(w, s) &&
      prelude::map_some(
        agent_find(a, w),
        [&](const Fact& f) {
          return prelude::contains(a.can, w) && fact_acts(f) &&
              !prelude::any(
                fact_needed(f),
                [&](const std::string& fact) { return agent_is_confirm(a, fact); }
              );
        }
      ).value_or(false);
}

/// Takes one of the noted requests. If it's only the model's idea, it counts as an offer, but only if the
/// user hears what the model says with it.
DECORUM_APART static State wish(
  const Agent& a,
  const Thought& t,
  bool new_,
  const std::string& w,
  const State& s
) {
  if (!idea(a, t.wants, w, s)) {
    bool sure = prelude::any(s.repeats, [&](const Repeat& r) { return r.fact == w && r.since <= t.id; });
    return want(a, t.wants, new_ || sure, sure, w, s);
  }
  if (t.muted) {
    return s;
  }
  if (prelude::any(s.talk, [&](const Turn& x) { return x.id == t.id; })) {
    State next = s;
    next.offered = prelude::append<std::string>(
      List<std::string>{w},
      prelude::filter(s.offered, [&](const std::string& x) { return x != w; })
    );
    return next;
  }
  return refuse(
    prelude::cat(
      "They have not asked for ",
      w,
      ", so it is not done. Offer it to them, and note want when they accept."
    ),
    s
  );
}

/// Starts the act that the user has just agreed to, if there is one. This happens before the rest of the note
/// is taken, because the note can change values or hand the conversation over to a person.
DECORUM_APART static State honour(const Agent& a, std::int64_t now, const State& s) {
  return prelude::find_some(agenda(a, s), [&](const Todo& t) -> std::optional<State> {
    if (prelude::is<Todo::Start>(t)) {
      const std::string& fact = prelude::as<Todo::Start>(t).fact;
      return agreed_to(a, fact, s)
        ? std::optional<State>(perform(a, now, Move{Move::Start{.fact = fact}}, s))
        : std::optional<State>();
    }
    return std::optional<State>();
  }).value_or(s);
}

/// The values that the model asks back about, as they were before its note. This only counts if the model has
/// said something to the user. Facts that the application supplies are left out, because the user can't confirm
/// them with a yes or no.
DECORUM_APART static List<Input> asked_back(
  const Agent& a,
  const List<Known>& before,
  const List<std::string>& asked,
  const State& s
) {
  if (!spoke(s)) {
    return List<Input>{};
  }
  return prelude::filter_map(
    asked,
    [&](const std::string& fact) -> std::optional<Input> {
      return prelude::map_some(agent_find(a, fact), [&](const Fact& f) { return fact_supplied(f); }).value_or(
        true
      )
        ? std::optional<Input>()
        : prelude::map_some(
          look(before, fact),
          [&](const Known& k) -> Input { return Input{.fact = fact, .value = k.value, .trust = k.trust}; }
        );
    }
  );
}

/// Remembers what the model asks back about, which delays the engine's own question. This works three times
/// in a row. As long as the user says nothing `new_`, it counts as the same time.
DECORUM_APART static State hold(bool new_, const List<Input>& back, const State& s) {
  if (back.empty()) {
    State next = s;
    next.rechecks = new_ ? 0 : s.rechecks;
    return next;
  }
  if (!new_ && !s.recheck.empty()) {
    State next = s;
    next.recheck = back;
    return next;
  }
  if (s.rechecks < 3) {
    State next = s;
    next.recheck = back;
    next.rechecks = s.rechecks + 1;
    return next;
  }
  return s;
}

/// Remembers what the model has asked for that is still missing. This doesn't need a limit, because the
/// engine can't continue without it anyway.
DECORUM_APART static State seek(const Agent& a, const List<std::string>& asked, const State& s) {
  if (spoke(s)) {
    State next = s;
    next.sought = prelude::filter(
      missing(a, s),
      [&](const std::string& x) { return prelude::contains(asked, x) || prelude::contains(s.sought, x); }
    );
    return next;
  }
  return s;
}

/// Whether this is picked from a list that isn't there yet.
static bool early(const Agent& a, const State& s, const std::string& fact) {
  std::optional<Fact> value = agent_find(a, fact);
  if (!value.has_value()) {
    return false;
  }
  const Fact& f = *value;
  if (prelude::is<How::Pick>(f.how)) {
    const std::string& list = prelude::as<How::Pick>(f.how).list;
    return !look(s.known, list).has_value() && !f.secret;
  }
  return false;
}

/// Whether the text that was noted for a choice names this item, in full or in part.
static bool item_is_named(const Item& i, const std::string& text) {
  return prelude::any(
    prelude::append<std::string>(
      List<std::string>{i.text},
      prelude::map(i.also, [&](const Rendering& r) -> std::string { return r.text; })
    ),
    [&](const std::string& name) { return prelude::has(name, text) || prelude::has(text, name); }
  );
}

/// Whether this note is about the second of two things that the user asked for at once, when only the first
/// is done. Older words can count for the second one, but it has to be on the list that they chose from.
/// Otherwise the model might repeat something that was about the first one, like "as soon as possible".
static bool another(const Agent& a, const Note& n, const State& s) {
  List<Input> used = prelude::flat_map(
    s.deeds,
    [&](const Deed& d) -> List<Input> {
      return prelude::filter(d.inputs, [&](const Input& i) { return i.fact == n.fact; });
    }
  );
  std::optional<List<Item>> list = prelude::map_some(
    prelude::and_then(
      prelude::and_then(agent_find(a, n.fact), fact_list),
      [&](const std::string& l) -> std::optional<Known> {
        return prelude::find(s.known, [&](const Known& k) { return k.fact == l; });
      }
    ),
    [&](const Known& k) -> List<Item> { return k.value.items; }
  );
  List<Item> named = prelude::filter(
    list.value_or(List<Item>{}),
    [&](const Item& i) { return item_is_named(i, n.value.text); }
  );
  return !used.empty() && !named.empty() &&
      !prelude::any(
        named,
        [&](const Item& i) {
          return prelude::any(used, [&](const Input& u) { return u.value.data == i.data; });
        }
      ) &&
      quoted(s.talk, 0, n.quote);
}

/// The hints after this note. A hint is dropped once the choice is known.
DECORUM_APART static List<Note> hinted(const Agent& a, const List<Note>& notes, const State& s) {
  List<Note> new_ = prelude::filter(
    notes,
    [&](const Note& n) {
      return early(a, s, n.fact) && (quoted(s.talk, s.latest, n.quote) || another(a, n, s));
    }
  );
  return prelude::append<Note>(
    prelude::filter(
      s.hints,
      [&](const Note& h) {
        return !look(s.known, h.fact).has_value() &&
            !prelude::any(new_, [&](const Note& n) { return n.fact == h.fact; });
      }
    ),
    new_
  );
}

/// Whether the user has just said yes to a question about this request, and the model already knew about the
/// request. If something about it didn't work out, noting it again means more than that yes.
static bool consented(const Agent& a, const List<std::string>& shown, const State& s, const std::string& w) {
  return prelude::contains(shown, w) && s.agreed.has_value() &&
      agent_leads(a, agent_depth(a), w, *s.agreed) &&
      !prelude::any(plan(a, s, w), [&](const Todo& t) { return todo_is_fix(t); });
}

/// The user asks for something else while application code is running. New values are then taken to be for
/// the new request.
DECORUM_APART static State pass_on(const List<std::string>& wants, const State& s) {
  if (wants.empty()) {
    return s;
  }
  State next = s;
  next.runs = prelude::map(s.runs, [&](const Run& r) -> Run {
    if (prelude::contains(wants, r.fact)) {
      return r;
    }
    Run next2 = r;
    next2.past = true;
    return next2;
  });
  return next;
}

/// The facts in a note that show which way the user wants to go, clearest first. If the model asks for
/// something that it wasn't told is missing, that must be because of what the user has just said, so it comes
/// first. What it was told is missing comes last, because the model asks for that in any case.
DECORUM_APART static List<std::string> notes_named(const Notes& notes, const Thought& t) {
  return prelude::append<std::string>(
    prelude::filter(notes.asked, [&](const std::string& x) { return !prelude::contains(t.shown, x); }),
    prelude::map(notes.facts, [&](const Note& n) -> std::string { return n.fact; }),
    prelude::filter(notes.asked, [&](const std::string& x) { return prelude::contains(t.shown, x); })
  );
}

/// Whether the user has been asked this question with the values that are known now, even if they interrupted
/// it.
static bool was_put(const Agent& a, const State& s, const std::string& fact) {
  return prelude::any(
        s.asked,
        [&](const Question& q) { return q.fact == fact && current(lasting(a, q.roots), s.known); }
      ) ||
      prelude::any(
        s.talk,
        [&](const Turn& t) {
          return t.line == std::optional<std::string>(fact) && t.hearing == Hearing::cut &&
              current(lasting(a, t.roots), s.known);
        }
      );
}

/// Whether the current request only needs a yes that the user hasn't been asked for yet.
static bool ahead(const Agent& a, const State& s) {
  List<Todo> way = focus(a, s);
  std::optional<Fact> next = prelude::and_then(
    prelude::find(s.wants, [&](const std::string& w) { return !prelude::any(plan(a, s, w), todo_is_stuck); }),
    [&](const std::string& w) -> std::optional<Fact> { return agent_find(a, w); }
  );
  return next.has_value() &&
      prelude::any(fact_needed(*next), [&](const std::string& fact) { return agent_is_confirm(a, fact); }) &&
      !prelude::any(
        way,
        [&](const Todo& t) {
          return prelude::is<Todo::Ask>(t) || prelude::is<Todo::Outside>(t) || prelude::is<Todo::Fix>(t);
        }
      ) &&
      prelude::any(way, [&](const Todo& t) {
        if (const auto* it = prelude::get<Todo::Tell>(t)) {
          const std::string& fact = it->fact;
          return !was_put(a, s, fact);
        } else if (prelude::is<Todo::Skip>(t)) {
          return true;
        } else if (const auto* it = prelude::get<Todo::Start>(t)) {
          const std::string& fact = it->fact;
          return !agent_is_act(a, fact);
        } else if (const auto* it = prelude::get<Todo::Busy>(t)) {
          const std::string& fact = it->fact;
          return !agent_is_act(a, fact) && !agent_is_confirm(a, fact);
        } else {
          return false;
        }
      });
}

/// Whether this request is waiting for the user, or for something that they may have to do.
static bool waits(const Agent& a, const State& s, const std::string& w) {
  return prelude::any(plan(a, s, w), [&](const Todo& t) {
    if (prelude::is<Todo::Ask>(t) ||
        prelude::is<Todo::Outside>(t)) {
      return true;
    } else if (const auto* it = prelude::get<Todo::Fix>(t)) {
      const std::string& fact3 = it->fact;
      const std::string& reason = it->reason;
      return !state_knows(s, fact3, reason, false);
    } else if (const auto* it = prelude::get<Todo::Tell>(t)) {
      const std::string& fact4 = it->fact;
      return agent_is_confirm(a, fact4);
    } else if (const auto* it = prelude::get<Todo::Busy>(t)) {
      const std::string& fact5 = it->fact;
      return agent_is_confirm(a, fact5);
    } else {
      return false;
    }
  });
}

/// The model says that the user is leaving. This only counts if the user has said something `new_`, or if the
/// model was `asked` about it. The quote has to be in what they said last, because models like to say goodbye first
/// and then take their own words for the user's. The model may also think that something is done when it isn't. So the
/// engine doesn't hang up while it's about to ask a question that the user has never heard. If they've already heard
/// it, or if anything else is missing, the model is asked once whether the user really wants to go.
DECORUM_APART static State part(const Agent& a, const Notes& notes, bool new_, bool asked, const State& s) {
  if (!notes.bye.has_value()) {
    return s;
  }
  const std::string& words = *notes.bye;
  if (!(new_ || asked) || ahead(a, s)) {
    return s;
  }
  if (!asked && !quoted(s.talk, s.latest, words)) {
    return refuse(not_theirs(words), s);
  }
  if (new_ && prelude::any(s.wants, [&](const std::string& w) { return waits(a, s, w); })) {
    return refuse(too_early(), s);
  }
  State next = s;
  next.leaving = true;
  return next;
}

/// What the model is told when it leaves something out and the user hasn't said so.
static std::string not_left_out(const std::string& fact) {
  return prelude::cat(
    "They have not said that they leave out ",
    fact,
    ". Ask them for it, or quote the words in which they said so."
  );
}

/// What the model is told when it leaves out something that can't be left out.
static std::string not_without(const std::string& fact) {
  return prelude::cat("It does not go without ", fact, ". If they do not want to give it, tell them so.");
}

/// Whether the user can leave this out.
static bool agent_spares(const Agent& a, const std::string& fact) {
  return prelude::and_then(agent_find(a, fact), fact_blank).has_value();
}

DECORUM_APART static State waive_one(const State& s, const Omission& x) {
  State next = s;
  next.known = stated(s.known, x.fact).has_value() ? retire(s.known, List<std::string>{x.fact}) : s.known;
  next.waived = prelude::contains(s.waived, x.fact)
    ? s.waived
    : prelude::append<std::string>(s.waived, List<std::string>{x.fact});
  return next;
}

/// Stores what the user doesn't have or doesn't want to say. A value that they gave before no longer counts.
/// The quote has to be from what they said last. Otherwise the model could skip something that nobody has asked
/// the user for.
DECORUM_APART static State waive(const Agent& a, const List<Omission>& without, const State& s) {
  return prelude::fold<State>(
    prelude::filter(
      without,
      [&](const Omission& x) { return agent_spares(a, x.fact) && quoted(s.talk, s.latest, x.quote); }
    ),
    waive_one,
    s
  );
}

/// Tells the model that something doesn't count as left out, but only while it's missing. Models note the
/// same omission again and again with the old quote. If they were called again for that, they would ask for
/// something that is already settled. There's also nothing to correct if the model has `asked` the user for it in
/// the same answer. Once the user has left, they can't be asked or told anything.
DECORUM_APART static State dispute(
  const Agent& a,
  const List<Omission>& without,
  const List<std::string>& asked,
  const State& s
) {
  List<std::string> gaps = s.gone.has_value() ? List<std::string>{} : missing(a, s);
  State next = s;
  next.refused = prelude::append<std::string>(
    s.refused,
    prelude::map(
      prelude::filter(
        without,
        [&](const Omission& x) {
          return prelude::contains(gaps, x.fact) && !prelude::contains(asked, x.fact);
        }
      ),
      [&](const Omission& x) -> std::string {
        return agent_spares(a, x.fact) ? not_left_out(x.fact) : not_without(x.fact);
      }
    )
  );
  return next;
}

/// The part of a note that still counts once the user has left. They can't be asked, waited for or handed
/// over to a person any more, and nobody needs the answer to a what-if.
DECORUM_APART static Notes notes_last(const Notes& notes) {
  Notes next = notes;
  next.asked = List<std::string>{};
  next.suppose = List<Suppose>{};
  next.wait = false;
  next.human = false;
  next.bye = std::optional<std::string>();
  return next;
}

/// Clears the mistakes and outdated hints once the user has left. They won't say anything again, so the
/// engine continues with what it has.
DECORUM_APART static State contented(const Agent& a, const State& s) {
  State next = s;
  next.refused = List<std::string>{};
  next.hints = prelude::filter(s.hints, [&](const Note& h) { return early(a, s, h.fact); });
  return next;
}

/// If the model has said anything, the user counts as told about the failures that the model was shown.
DECORUM_APART static State admit(const Thought& t, const State& s) {
  State next = s;
  next.admitted = prelude::append<Admission>(
    s.admitted,
    t.muted || !prelude::any(s.talk, [&](const Turn& x) { return x.id == t.id; })
      ? List<Admission>{}
      : prelude::map(
        t.failed,
        [&](std::int64_t run) -> Admission { return Admission{.run = run, .turn = t.id}; }
      )
  );
  return next;
}

DECORUM_APART static State take_notes(
  const Agent& a,
  std::int64_t now,
  const Thought& t,
  const Notes& notes,
  const State& s
) {
  Notes notes2 = s.gone.has_value() ? notes_last(notes) : notes;
  const bool new_ = s.unread;
  const List<Known>& before = s.known;
  List<std::string> asked = t.muted ? List<std::string>{} : notes2.asked;
  List<std::string> named = notes_named(notes2, t);
  State s2 = s;
  s2.leaning = prelude::append<std::string>(
    named,
    prelude::filter(s.leaning, [&](const std::string& x) { return !prelude::contains(named, x); })
  );
  s2.unread = false;
  s2.offered = s.settled ? s.offered : List<std::string>{};
  s2.refused = prelude::append<std::string>(s.refused, notes2.faults);
  s2.hints = hinted(a, notes2.facts, s);
  s2.lacked = arrived(a, s);
  List<std::string> agreed = prelude::filter(
    notes2.want,
    [&](const std::string& w) { return consented(a, t.wants, s2, w); }
  );
  State s3 = !s2.agreed.has_value() ? s2 : honour(a, now, s2);
  State s4 = take_all(a, now, notes2.facts, asked, waive(a, notes2.without, s3));
  bool more = prelude::any(notes2.want, [&](const std::string& w) { return !prelude::contains(t.wants, w); });
  State s5 = prelude::fold<State>(
    prelude::reverse(
      prelude::filter(
        notes2.want,
        [&](const std::string& w) {
          return !(prelude::contains(agreed, w) || (more && prelude::contains(t.wants, w)));
        }
      )
    ),
    [&](const State& s6, const std::string& w) -> State { return wish(a, t, new_, w, s6); },
    s4
  );
  State s6 = pass_on(notes2.want, s5);
  State s7 = prelude::fold<State>(
    notes2.suppose,
    [&](const State& s8, const Suppose& x) -> State { return suppose(a, now, s8, x); },
    s6
  );
  State s8 = hold(new_, asked_back(a, before, asked, s7), s7);
  State s9 = dispute(a, notes2.without, asked, seek(a, asked, s8));
  State s10 = s9;
  s10.wants = prelude::filter(
    s9.wants,
    [&](const std::string& w) {
      return !(prelude::contains(notes2.drop, w) && !prelude::contains(notes2.want, w));
    }
  );
  s10.settled = s9.settled || s9.refused.empty();
  s10.patient = s9.patient || notes2.wait;
  s10.hints = hinted(a, notes2.facts, s9);
  State s11 = part(a, notes2, new_, t.parting, s10);
  if (notes2.human && a.human) {
    return hand_off("they need a person", s11);
  }
  if (!s11.refused.empty() && s11.extra < 2) {
    State next = s11;
    next.news = true;
    next.due = s11.due || !their_turn(a, admit(t, s11));
    next.extra = s11.extra + 1;
    return next;
  }
  return s11.gone.has_value() ? contented(a, s11) : s11;
}

/// The words of the model are complete, and what the user said has been dealt with. The user now counts as
/// told about the what-ifs that the model was shown, except for those that another turn is telling them right
/// now. If the model's words were cut off or dropped, nothing counts as told.
DECORUM_APART static State end_thought(const Thought& t, const State& s) {
  bool spoke = prelude::any(s.talk, [&](const Turn& x) { return x.id == t.id; });
  State src = admit(t, s);
  State next = src;
  next.asides = prelude::map(s.asides, [&](const Aside& x) -> Aside {
    if (!t.muted && prelude::contains(t.asides, x.text) && !aside_telling(x, s)) {
      Aside next2 = x;
      next2.turn = std::optional<std::int64_t>(t.id);
      return next2;
    }
    return x;
  });
  next.thought = std::optional<Thought>();
  next.news = s.news || (t.muted && t.due);
  next.unread = false;
  next.due = s.due || (t.muted && t.due);
  next.lost = 0;
  next.repeats = prelude::filter(s.repeats, [&](const Repeat& r) { return t.id < r.since; });
  next.out = spoke ? prelude::append<Effect>(s.out, List<Effect>{Effect{Effect::Close{.id = t.id}}}) : s.out;
  return next;
}

/// The model call is over. The model gets another turn if something is missing that it didn't ask for, either
/// because it couldn't know about it or because it answered without a note. It also gets one if the user has a
/// new request that can't be done, because it couldn't know that either. Once the user has left, only a missing
/// note counts.
DECORUM_APART static State wrap_up(const Agent& a, const Thought& t, const State& s) {
  bool forgetful = s.unread && !t.noted;
  State s2 = end_thought(t, s);
  List<std::string> gaps = missing(a, s2);
  bool hanging = !gaps.empty() && !s2.patient && !s2.leaving && !t.muted &&
  !prelude::any(gaps, [&](const std::string& x) { return prelude::contains(t.asked, x); }) &&
  (forgetful || !prelude::any(gaps, [&](const std::string& x) { return prelude::contains(t.shown, x); }));
  bool vain = prelude::any(
    s2.wants,
    [&](const std::string& w) {
      return !prelude::contains(t.wants, w) && prelude::any(plan(a, s2, w), todo_is_stuck);
    }
  );
  State s3{};
  if (s2.gone.has_value()) {
    if (t.noted) {
      s3 = s2;
    } else if (hanging && forgetful && s2.extra < 2) {
      State next = s2;
      next.news = true;
      next.unread = true;
      next.extra = s2.extra + 1;
      s3 = next;
    } else {
      s3 = contented(a, s2);
    }
  } else if ((hanging || vain) && !s2.news && s2.extra < 2) {
    State next = s2;
    next.news = true;
    next.extra = s2.extra + 1;
    s3 = next;
  } else {
    s3 = s2;
  }
  State next = s3;
  next.urged = s3.urged || (s3.news && s3.unanswered && !t.muted);
  return next;
}

/// These turns weren't heard, so the user doesn't know what was in them. A model call that is already running
/// was shown them as if they were being said. If it doesn't mention the results in them, that doesn't mean that
/// the user knows.
DECORUM_APART static State untold(const List<std::int64_t>& turns, const State& s) {
  List<Aside> lost = prelude::filter(
    s.asides,
    [&](const Aside& x) {
      return prelude::any(turns, [&](std::int64_t id) { return x.turn == std::optional<std::int64_t>(id); });
    }
  );
  State next = s;
  next.admitted = prelude::filter(
    s.admitted,
    [&](const Admission& x) { return !prelude::contains(turns, x.turn); }
  );
  next.asides = prelude::map(s.asides, [&](const Aside& x) -> Aside {
    if (prelude::any(turns, [&](std::int64_t id) { return x.turn == std::optional<std::int64_t>(id); })) {
      Aside next2 = x;
      next2.turn = std::optional<std::int64_t>();
      return next2;
    }
    return x;
  });
  next.thought = prelude::map_some(s.thought, [&](const Thought& r) -> Thought {
    Thought next2 = r;
    next2.asides = prelude::filter(
      r.asides,
      [&](const std::string& text) {
        return !prelude::any(lost, [&](const Aside& x) { return x.text == text; });
      }
    );
    return next2;
  });
  return next;
}

/// Takes back everything that is waiting to be said, and drops the rest of a model answer that is part of it.
/// The engine says it again later if it's still needed. It's recorded as not heard right away, without waiting
/// for the output to report it, because the model would otherwise think that the user has heard it.
DECORUM_APART static State withdraw(const State& s) {
  List<Turn> left = prelude::filter(s.talk, [&](const Turn& t) { return t.hearing == Hearing::saying; });
  State next = s;
  next.talk = prelude::filter(s.talk, [&](const Turn& t) { return t.hearing != Hearing::saying; });
  next.receipts = prelude::append<Turn>(
    s.receipts,
    prelude::filter(left, [&](const Turn& t) { return t.receipt; })
  );
  next.thought = prelude::map_some(s.thought, [&](const Thought& r) -> Thought {
    Thought next2 = r;
    next2.muted = r.muted || prelude::any(left, [&](const Turn& t) { return turn_is_of(t, r.id); });
    return next2;
  });
  next.out = prelude::append<Effect>(s.out, List<Effect>{Effect{Effect::Hush{}}});
  return untold(prelude::map(left, [&](const Turn& t) -> std::int64_t { return t.id; }), next);
}

/// Whether something in `always` that depends on this fact can start or be said now.
static bool calls(const Agent& a, const State& s, const std::string& fact) {
  return prelude::any(
    a.always,
    [&](const std::string& w) {
      return agent_leads(a, agent_depth(a), w, fact) &&
          prelude::any(
            plan(a, s, w),
            [&](const Todo& t) { return prelude::is<Todo::Start>(t) || prelude::is<Todo::Tell>(t); }
          );
    }
  );
}

/// Takes back the answer and everything that is still waiting to be said, because it was made without knowing
/// what the check has found. An open question would be in the way, so it's closed and asked again later.
DECORUM_APART static State alert(const State& s) {
  State s2 = drop_thought(s);
  State s3 = audible(s2) && !s2.person ? withdraw(s2) : s2;
  State next = s3;
  next.question = std::optional<Question>();
  next.news = true;
  next.due = true;
  return next;
}

/// Whether something in `always` that a `watch` fact calls for could happen now if there were no answer on its
/// way. That's the case if the check found it while the user was still talking.
static bool summoned(const Agent& a, const State& s) {
  State after = alert(s);
  return !s.person && !s.gone.has_value() &&
      prelude::any(a.facts, [&](const Fact& f) {
        return fact_watched(f) &&
            prelude::map_some(
              look(s.known, f.name),
              [&](const Known& k) { return k.value.data != "false"; }
            ).value_or(false) &&
            prelude::any(a.always, [&](const std::string& w) {
              return agent_leads(a, agent_depth(a), w, f.name) &&
                  prelude::any(plan(a, after, w), [&](const Todo& t) {
                    if (prelude::is<Todo::Start>(t) ||
                        prelude::is<Todo::Tell>(t)) {
                      return todo_move(a, after, t).has_value();
                    } else {
                      return false;
                    }
                  });
            });
      });
}

/// Continues with a model call once nothing holds it back any more: first with how the reply was read, then
/// with its words, then with its note. After a yes the engine goes ahead and the words aren't said, because "All
/// done!" would come too early. If a `watch` fact calls for something else first, and nothing of the answer has been said
/// yet, the answer is dropped.
DECORUM_APART static State proceed(const Agent& a, std::int64_t now, const State& s) {
  if (!s.thought.has_value()) {
    return s;
  }
  const Thought& t = *s.thought;
  if (!watching(s) && !prelude::any(s.talk, [&](const Turn& x) { return turn_is_of(x, t.id); }) &&
      summoned(a, s)) {
    return alert(s);
  }
  if (thought_held(t) || watching(s)) {
    return s;
  }
  State s2 = prelude::map_some(
    t.question,
    [&](const Question& q) -> State { return judge(a, now, q, t.reading.value_or(Reading::other), s); }
  ).value_or(s);
  Thought next = t;
  next.question = std::optional<Question>();
  next.words = "";
  next.muted = t.muted || t.reading == std::optional<Reading>(Reading::yes);
  State s3 = s2;
  s3.thought = std::optional<Thought>(next);
  State s4 = next.muted ? s3 : voice(next.id, t.words, s3);
  State s5 = prelude::map_some(
    t.notes,
    [&](const Notes& notes) -> State { return take_notes(a, now, next, notes, s4); }
  ).value_or(s4);
  State s6 = s5;
  s6.thought = prelude::map_some(s5.thought, [&](const Thought& t2) -> Thought {
    Thought next2 = t2;
    next2.notes = std::optional<Notes>();
    return next2;
  });
  return next.finished && s6.thought.has_value() ? wrap_up(a, next, s6) : s6;
}

DECORUM_APART static State on_spoke(std::int64_t call, const std::string& text, const State& s) {
  if (!s.thought.has_value()) {
    return s;
  }
  const Thought& t = *s.thought;
  if (t.id != call || t.noted || t.muted) {
    return s;
  }
  if (thought_held(t) || watching(s)) {
    Thought next = t;
    next.words = prelude::cat(t.words, text);
    State next2 = s;
    next2.thought = std::optional<Thought>(next);
    return next2;
  }
  return voice(t.id, text, s);
}

DECORUM_APART static State on_read(
  const Agent& a,
  std::int64_t now,
  std::int64_t call,
  Reading reading,
  const State& s
) {
  if (!s.thought.has_value()) {
    return s;
  }
  const Thought& t = *s.thought;
  if (t.id != call || !t.question.has_value() || t.reading.has_value()) {
    return s;
  }
  Thought next = t;
  next.reading = std::optional<Reading>(reading);
  State next2 = s;
  next2.thought = std::optional<Thought>(next);
  return proceed(a, now, next2);
}

DECORUM_APART static State on_noted(
  const Agent& a,
  std::int64_t now,
  std::int64_t call,
  const Notes& notes,
  const State& s
) {
  if (!s.thought.has_value()) {
    return s;
  }
  const Thought& t = *s.thought;
  if (t.id != call || t.noted) {
    return s;
  }
  Thought next = t;
  next.asked = notes.asked;
  next.noted = true;
  next.notes = std::optional<Notes>(notes);
  State next2 = s;
  next2.thought = std::optional<Thought>(next);
  return proceed(a, now, next2);
}

DECORUM_APART static State on_thought(const Agent& a, std::int64_t now, std::int64_t call, const State& s) {
  if (!s.thought.has_value()) {
    return s;
  }
  const Thought& t = *s.thought;
  if (t.id != call) {
    return s;
  }
  Thought next = t;
  next.finished = true;
  State next2 = s;
  next2.thought = std::optional<Thought>(next);
  return proceed(a, now, next2);
}

/// Whether the user has said something that no model call has noted yet, that was noted with a mistake, or
/// that couldn't be noted until now. Words that the model has declined to answer don't count, because it wouldn't
/// help to show them again.
static bool untaken(const Agent& a, const State& s) {
  return (s.unread &&
      prelude::any(
        s.talk,
        [&](const Turn& t) {
          return t.who == Speaker::person && s.latest <= t.id && !t.plain.empty() &&
              !prelude::contains(s.hidden, t.id);
        }
      )) ||
      prelude::any(s.refused, [&](const std::string& why) { return why != too_early(); }) ||
      prelude::any(
        s.hints,
        [&](const Note& h) { return !look(s.known, h.fact).has_value() && !early(a, s, h.fact); }
      );
}

/// The failed runs that the model is told about now and that the user doesn't know about yet.
DECORUM_APART static List<std::int64_t> untold_failures(const Agent& a, const State& s) {
  return prelude::map(
    prelude::filter(
      s.failures,
      [&](const Failure& x) {
        return !state_knows(s, x.fact, x.reason, false) &&
            prelude::any(
              s.wants,
              [&](const std::string& w) {
                return prelude::any(
                  plan(a, s, w),
                  [&](const Todo& t) { return t == Todo{Todo::Fix{.fact = x.fact, .reason = x.reason}}; }
                );
              }
            );
      }
    ),
    [&](const Failure& x) -> std::int64_t { return x.id; }
  );
}

/// Calls the model. If the user's words may be the reply to a question, a separate call reads that. Requests
/// that the user has said no to aren't shown as something they want, so that the model can note them if the user
/// wants them after all. If the application has supplied something that was missing, that may be what the user
/// asked for a moment for, or was asked back about. So this call has to say again whether that is still open.
DECORUM_APART static State think(
  const Agent& a,
  std::int64_t now,
  const std::optional<std::string>& guess,
  const std::string& draft,
  const State& s
) {
  std::optional<Question> question = answered(a, s);
  State shown = shelve(a, s);
  bool mending = mends(a, shown);
  List<std::string> come = arrived(a, s);
  State next = s;
  next.thought = std::optional<Thought>(
    Thought{
      .id = s.next_id,
      .since = now,
      .guess = guess,
      .draft = draft,
      .question = question,
      .muted = mending,
      .mending = mending,
      .shown = missing(a, shown),
      .wants = shown.wants,
      .asides = prelude::map(
        prelude::filter(s.asides, [&](const Aside& x) { return !aside_told(x, s); }),
        [&](const Aside& x) -> std::string { return x.text; }
      ),
      .failed = untold_failures(a, shown),
      .due = s.due,
      .parting = prelude::contains(s.refused, too_early()),
      .vital = untaken(a, s)
    }
  );
  next.news = false;
  next.due = false;
  next.refused = List<std::string>{};
  next.extra = come.empty() ? s.extra : 0;
  next.calls = come.empty() ? s.calls + 1 : 1;
  next.patient = s.patient && come.empty();
  next.recheck = prelude::filter(
    s.recheck,
    [&](const Input& i) {
      return !prelude::any(
        s.wants,
        [&](const std::string& w) {
          return agent_leads(a, agent_depth(a), w, i.fact) &&
              prelude::any(
                come,
                [&](const std::string& a2) { return agent_leads(a, agent_depth(a), w, a2); }
              );
        }
      );
    }
  );
  next.lacked = List<std::string>{};
  next.lull = false;
  next.next_id = s.next_id + 1;
  next.out = prelude::append<Effect>(
    s.out,
    List<Effect>{
      Effect{Effect::Think{
        .id = s.next_id,
        .prompt = brief(a, shown),
        .exchange = prelude::map_some(
          question,
          [&](const Question& q) -> Exchange { return question_exchange(q, a, s); }
        )
      }}
    }
  );
  return next;
}

/// Whether the agent has said nothing after this turn.
static bool is_last(std::int64_t turn, const State& s) {
  std::optional<Turn> x = prelude::last(
    prelude::filter(s.talk, [&](const Turn& x2) { return x2.who == Speaker::agent; })
  );
  return x.has_value() && x->id == turn;
}

/// Adds the user's words to the conversation. If they hadn't seen the question when they started, or have
/// heard something else since, their words aren't an answer to it.
DECORUM_APART static State hear(
  const std::string& text,
  const std::string& plain,
  std::optional<std::int64_t> seen,
  const State& s
) {
  State next = s;
  next.talk = prelude::append<Turn>(
    s.talk,
    List<Turn>{Turn{.id = s.next_id, .who = Speaker::person, .text = text, .plain = plain, .seen = seen}}
  );
  next.question = prelude::and_then(
    s.question,
    [&](const Question& q) -> std::optional<Question> {
      return q.turn <= seen.value_or(q.turn) && is_last(q.turn, s)
        ? std::optional<Question>(q)
        : std::optional<Question>();
    }
  );
  next.unread = true;
  next.settled = false;
  next.latest = s.unread ? s.latest : s.next_id;
  next.hints = List<Note>{};
  next.next_id = s.next_id + 1;
  return next;
}

/// Resets the counts when the user says something. A yes that hasn't been used by then no longer counts.
DECORUM_APART static State fresh(const Agent& a, std::int64_t now, const State& s) {
  State next = s;
  next.known = prelude::filter(s.known, [&](const Known& k) { return !agent_is_confirm(a, k.fact); });
  next.asides = prelude::filter(s.asides, [&](const Aside& x) { return !aside_told(x, s); });
  next.refused = List<std::string>{};
  next.extra = 0;
  next.calls = 0;
  next.person = false;
  next.owed = std::optional<std::int64_t>(now + a.pace.first);
  next.unanswered = true;
  next.urged = false;
  next.agreed = std::optional<std::string>();
  next.vain = false;
  next.fillers = 0;
  next.missed = 0;
  next.quiet = std::optional<std::int64_t>();
  next.patient = false;
  next.recheck = List<Input>{};
  next.sought = List<std::string>{};
  next.begged = prelude::append<std::string>(s.begged, s.sought);
  next.repeats = List<Repeat>{};
  next.lacked = List<std::string>{};
  next.nudged = 0;
  next.lull = false;
  next.leaving = false;
  return next;
}

/// What the agent said last, as context for the check for `watch` facts. The words of a `confirm` question
/// are left out. They only repeat what the user has already said, and a yes to "The furnace smelled of gas last
/// week. Shall I book it?" must not be taken for an alarm.
static std::string backdrop(const Agent& a, const State& s) {
  std::optional<Turn> value = prelude::last(
    prelude::filter(s.talk, [&](const Turn& t) { return t.who == Speaker::agent; })
  );
  if (!value.has_value()) {
    return "";
  }
  const Turn& t = *value;
  return t.line.has_value() && agent_is_confirm(a, *t.line)
    ? "(reads back what it is about to do, and asks whether that is right)"
    : t.text;
}

/// Starts a check for `watch` facts, on everything in `heard` that the user has said and that hasn't been
/// understood yet.
DECORUM_APART static State look_out(
  const Agent& a,
  std::int64_t now,
  const std::optional<std::string>& guess,
  const State& heard,
  const State& s
) {
  if (!prelude::any(a.facts, fact_watched)) {
    return s;
  }
  State next = s;
  next.lookouts = prelude::append<Lookout>(
    s.lookouts,
    List<Lookout>{Lookout{.id = s.next_id, .since = now, .guess = guess}}
  );
  next.next_id = s.next_id + 1;
  next.out = prelude::append<Effect>(
    s.out,
    List<Effect>{
      Effect{Effect::Watch{
        .id = s.next_id,
        .exchange = Exchange{
          .question = backdrop(a, heard),
          .reply = prelude::join(
            prelude::map(
              prelude::filter(
                heard.talk,
                [&](const Turn& t) {
                  return t.who == Speaker::person && heard.latest <= t.id && !t.plain.empty();
                }
              ),
              [&](const Turn& t) -> std::string { return t.text; }
            ),
            " "
          )
        }
      }}
    }
  );
  return next;
}

/// Sets every `watch` fact that isn't known yet to `false`.
DECORUM_APART static State calm(const Agent& a, std::int64_t now, const State& s) {
  return prelude::fold<State>(
    a.facts,
    [&](const State& s2, const Fact& f) -> State {
      if (!fact_watched(f) || look(s2.known, f.name).has_value()) {
        return s2;
      }
      State next = s2;
      next.known = learn(
        s2.known,
        Known{.fact = f.name, .value = value_unseen(), .trust = Trust::assumed, .since = now}
      );
      return next;
    },
    s
  );
}

/// Cancels the checks that were started on a guess, because the user didn't say that after all.
DECORUM_APART static State drop_guesses(const State& s) {
  State next = s;
  next.lookouts = prelude::filter(s.lookouts, [&](const Lookout& w) { return !w.guess.has_value(); });
  next.out = prelude::append<Effect>(
    s.out,
    prelude::map(
      prelude::filter(s.lookouts, [&](const Lookout& w) { return w.guess.has_value(); }),
      [&](const Lookout& w) -> Effect { return Effect{Effect::Forget{.id = w.id}}; }
    )
  );
  return next;
}

/// Stores one of the `watch` facts that a check has found.
DECORUM_APART static State sign(const Agent& a, std::int64_t now, const State& s, const Note& n) {
  std::optional<Fact> value = agent_find(a, n.fact);
  if (!value.has_value()) {
    return s;
  }
  const Fact& f = *value;
  if (!fact_watched(f) ||
      prelude::map_some(
        look(s.known, f.name),
        [&](const Known& k) { return k.value.data == n.value.data; }
      ).value_or(false)) {
    return s;
  }
  const Value& src = n.value;
  Value next = src;
  next.items = List<Item>{};
  State next2 = s;
  next2.known = learn(s.known, Known{.fact = f.name, .value = next, .trust = Trust::assumed, .since = now});
  return next2;
}

/// A `watch` fact no longer applies. An answer that was made before this was known would only confuse the
/// user, so the model makes a new one. If the user is already hearing the old one, the new one comes after it.
DECORUM_APART static State all_clear(const State& s) {
  const std::optional<Thought>& r = s.thought;
  bool heard = r.has_value() && prelude::any(s.talk, [&](const Turn& t) { return turn_is_of(t, r->id); });
  State src = heard ? s : drop_thought(s);
  State next = src;
  next.news = true;
  next.due = true;
  return next;
}

/// Stores the result of a check as soon as it's certain that the user has said those words. If something in
/// `always` can now be done, it comes before any answer. Once the user has left, there is no answer that could be
/// in its way.
DECORUM_APART static State heed(const Agent& a, std::int64_t now, const State& s) {
  std::optional<Lookout> found = prelude::find(
    s.lookouts,
    [&](const Lookout& w) { return !w.guess.has_value() && w.found.has_value(); }
  );
  if (!found.has_value()) {
    return s;
  }
  const Lookout& w = *found;
  List<Note> notes = w.found.value_or(List<Note>{});
  const List<Known>& before = s.known;
  State s2 = prelude::fold<State>(
    notes,
    [&](const State& s3, const Note& n) -> State { return sign(a, now, s3, n); },
    s
  );
  State s3 = s2;
  s3.lookouts = prelude::filter(s2.lookouts, [&](const Lookout& x) { return x.id != w.id; });
  List<Note> new_ = prelude::filter(
    notes,
    [&](const Note& n) {
      return prelude::map_some(
            look(before, n.fact),
            [&](const Known& k) -> std::string { return k.value.data; }
          ) !=
          prelude::map_some(
            look(s3.known, n.fact),
            [&](const Known& k) -> std::string { return k.value.data; }
          );
    }
  );
  if (s3.gone.has_value()) {
    return s3;
  }
  if (prelude::any(new_, [&](const Note& n) { return n.value.data != "false" && calls(a, s3, n.fact); })) {
    return alert(s3);
  }
  return prelude::any(new_, [&](const Note& n) { return n.value.data == "false"; }) ? all_clear(s3) : s3;
}

DECORUM_APART static State on_sensed(
  const Agent& a,
  std::int64_t now,
  std::int64_t id,
  const List<Note>& found,
  const State& s
) {
  State next = s;
  next.lookouts = prelude::map(s.lookouts, [&](const Lookout& w) -> Lookout {
    if (w.id == id && !w.found.has_value()) {
      Lookout next2 = w;
      next2.found = std::optional<List<Note>>(found);
      return next2;
    }
    return w;
  });
  return proceed(a, now, heed(a, now, next));
}

/// The agent was cut off in turn `t`, but the user didn't want to say anything, so the model continues from
/// there. If these were the model's own words, the engine doesn't ask for a yes before that, and takes back what
/// is still waiting to be said after them. The user may not have heard what the model asked for, so it has to ask
/// again.
DECORUM_APART static State resume(
  const Agent& a,
  std::int64_t now,
  const std::optional<Turn>& t,
  const State& s
) {
  bool own = t.has_value() && t->own;
  State s2{};
  if (own) {
    State next = s;
    next.sought = List<std::string>{};
    s2 = next;
  } else {
    s2 = s;
  }
  if (t.has_value() && (s2.news || s2.extra < 2)) {
    State s3 = own && audible(s2) ? withdraw(s2) : s2;
    State next = s3;
    next.news = true;
    next.due = s3.due || own;
    next.extra = s3.news ? s3.extra : s3.extra + 1;
    next.owed = std::optional<std::int64_t>(now + a.pace.first);
    return next;
  }
  if (s2.news) {
    State next = s2;
    next.owed = std::optional<std::int64_t>(now + a.pace.first);
    return next;
  }
  return s2;
}

/// What sounded like the user was only noise.
DECORUM_APART static State on_noise(const Agent& a, std::int64_t now, const State& s) {
  bool guessed = s.thought.has_value() && s.thought->guess.has_value();
  State s2 = drop_guesses(guessed ? drop_thought(s) : s);
  std::optional<Turn> last = prelude::and_then(
    prelude::last(s2.talk),
    [&](const Turn& t2) -> std::optional<Turn> {
      return t2.who == Speaker::agent && t2.hearing == Hearing::cut
        ? std::optional<Turn>(t2)
        : std::optional<Turn>();
    }
  );
  State next = s2;
  next.person = false;
  return resume(a, now, last, next);
}

/// Whether the answer that was prepared for a guess can be used for what the user said in the end. If the
/// words may be the reply to a question, they have to be exactly the same, including the punctuation.
static bool thought_fits(
  const Thought& t,
  const std::string& text,
  const std::string& plain,
  const std::optional<Question>& question
) {
  return t.guess == std::optional<std::string>(plain) &&
      prelude::map_some(t.question, [&](const Question& q) -> std::int64_t { return q.turn; }) ==
      prelude::map_some(question, [&](const Question& q) -> std::int64_t { return q.turn; }) &&
      (!t.question.has_value() || t.draft == text);
}

/// The user has finished. If they said what was guessed, the prepared answer is used. Otherwise it's thrown
/// away.
DECORUM_APART static State on_said(
  const Agent& a,
  std::int64_t now,
  const std::string& text,
  const std::string& plain,
  std::optional<std::int64_t> seen,
  const State& s
) {
  if (plain.empty()) {
    return on_noise(a, now, s);
  }
  State next = hear(text, plain, seen, fresh(a, now, s));
  State next2{};
  if (prelude::any(
    next.lookouts,
    [&](const Lookout& w) { return w.guess == std::optional<std::string>(plain); }
  )) {
    State next3 = next;
    next3.lookouts = prelude::map(next.lookouts, [&](const Lookout& w) -> Lookout {
      if (w.guess == std::optional<std::string>(plain)) {
        Lookout next4 = w;
        next4.guess = std::optional<std::string>();
        return next4;
      }
      return w;
    });
    next2 = next3;
  } else {
    next2 = look_out(a, now, std::optional<std::string>(), next, drop_guesses(next));
  }
  State next3{};
  if (s.thought.has_value()) {
    const Thought& t = *s.thought;
    if (thought_fits(t, text, plain, answered(a, next2)) && !s.news) {
      Thought next4 = t;
      next4.guess = std::optional<std::string>();
      State next5 = next2;
      next5.thought = std::optional<Thought>(next4);
      next3 = next5;
    } else {
      State src = abandon(next2);
      State next4 = src;
      next4.news = true;
      next3 = next4;
    }
  } else {
    State next4 = next2;
    next4.news = true;
    next3 = next4;
  }
  return proceed(a, now, heed(a, now, next3));
}

/// Prepares an answer before it's certain that the user has finished. Its words and its note are held back
/// until then.
DECORUM_APART static State on_maybe(
  const Agent& a,
  std::int64_t now,
  const std::string& text,
  const std::string& plain,
  const State& s
) {
  State s2 = s;
  s2.person = true;
  State heard = hear(text, plain, std::optional<std::int64_t>(), s2);
  if (plain.empty() ||
      (s2.thought.has_value() && thought_fits(*s2.thought, text, plain, answered(a, heard)))) {
    return s2;
  }
  State s3 = drop_guesses(drop_thought(s2));
  State s4 = look_out(
    a,
    now,
    std::optional<std::string>(plain),
    hear(text, plain, std::optional<std::int64_t>(), s3),
    s3
  );
  State next = think(
    a,
    now,
    std::optional<std::string>(plain),
    text,
    hear(text, plain, std::optional<std::int64_t>(), s4)
  );
  State next2 = next;
  next2.talk = s4.talk;
  next2.question = s4.question;
  next2.unread = s4.unread;
  next2.latest = s4.latest;
  next2.hints = s4.hints;
  return next2;
}

/// The user has pressed a button, so no model has to read the reply. But if they've also written something that
/// hasn't been read yet, such as "make it three o'clock", a yes to the old question could be wrong. Then the words
/// decide: they're read first, and if they weren't a yes, the question is asked again.
DECORUM_APART static State on_pressed(
  const Agent& a,
  std::int64_t now,
  bool yes,
  std::int64_t turn,
  const State& s
) {
  std::optional<Question> value = prelude::and_then(
    s.question,
    [&](const Question& q) -> std::optional<Question> {
      return q.turn == turn ? std::optional<Question>(q) : std::optional<Question>();
    }
  );
  if (!value.has_value()) {
    return s;
  }
  const Question& q = *value;
  bool written = s.unread && question_replied(q, s);
  State s2 = abandon(hear(yes ? "[yes]" : "[no]", "", std::optional<std::int64_t>(), fresh(a, now, s)));
  if (yes && written) {
    State next = s2;
    next.news = true;
    return next;
  }
  if (yes) {
    State src = grant(a, now, Trust::verified, q, s2);
    State next = src;
    next.news = s2.due;
    next.unread = false;
    return next;
  }
  State src = shelve(a, decline(q, s2));
  State next = src;
  next.news = true;
  return next;
}

/// The user has heard a question. If they've already answered while the agent was still talking, that answer
/// is read now.
DECORUM_APART static State ask(const Turn& t, const Fact& f, const State& s) {
  Question q = Question{.turn = t.id, .text = t.text, .fact = f.name, .inputs = t.inputs, .roots = t.roots};
  State s2 = s;
  s2.asked = prelude::append<Question>(s.asked, List<Question>{q});
  if (!is_last(t.id, s2)) {
    return s2;
  }
  if (question_replied(q, s2)) {
    State src = abandon(s2);
    State next = src;
    next.question = std::optional<Question>(q);
    next.news = true;
    next.unread = true;
    return next;
  }
  State next = s2;
  next.question = std::optional<Question>(q);
  return next;
}

/// The user has heard all of a line or, if `all` isn't set, the part up to its last value. The text of `t` is
/// what they heard.
DECORUM_APART static State reached(
  const Agent& a,
  std::int64_t now,
  const Turn& t,
  bool all,
  const State& s
) {
  std::optional<Fact> value = prelude::and_then(
    t.line,
    [&](const std::string& name) -> std::optional<Fact> { return agent_find(a, name); }
  );
  if (!value.has_value()) {
    return s;
  }
  const Fact& f = *value;
  if (prelude::is<How::Confirm>(f.how)) {
    return ask(t, f, s);
  } else if (prelude::is<How::Say>(f.how)) {
    if (all && current(t.inputs, s.known)) {
      State next = s;
      next.known = learn(
        s.known,
        Known{
          .fact = f.name,
          .value = Value{.data = "true", .text = "told"},
          .trust = Trust::verified,
          .inputs = t.inputs,
          .since = now
        }
      );
      return next;
    }
    return s;
  } else {
    return s;
  }
}

/// The user has heard this turn. Turns never overlap, so everything before it has been played as well.
DECORUM_APART static State on_heard(const Agent& a, std::int64_t now, std::int64_t id, const State& s) {
  std::optional<Turn> found = prelude::find(
    s.talk,
    [&](const Turn& t) { return t.id == id && t.hearing == Hearing::saying; }
  );
  if (!found.has_value()) {
    return s;
  }
  const Turn& t = *found;
  List<Turn> before = prelude::take_while(s.talk, [&](const Turn& x) { return x.id != id; });
  State next = s;
  next.talk = prelude::map(s.talk, [&](const Turn& x) -> Turn {
    if (x.hearing == Hearing::saying &&
        (x.id == id || prelude::any(before, [&](const Turn& y) { return y.id == x.id; }))) {
      Turn next2 = x;
      next2.hearing = Hearing::heard;
      return next2;
    }
    return x;
  });
  next.missed = 0;
  return reached(a, now, t, true, next);
}

/// If the user has heard none of the model's words, they haven't been asked anything either.
DECORUM_APART static State unasked(const Turn& t, const std::string& text, const State& s) {
  if (t.own && text.empty()) {
    State next = s;
    next.recheck = List<Input>{};
    next.sought = List<std::string>{};
    return next;
  }
  return s;
}

/// The agent was cut off, by the user or by something else. If the user said nothing, this is counted,
/// because the agent might otherwise repeat the same thing forever. The rest of a reply that was cut off isn't
/// said, because there would be a gap in it.
DECORUM_APART static State on_cut(
  const Agent& a,
  std::int64_t now,
  std::int64_t id,
  const std::string& text,
  const State& s
) {
  std::optional<Turn> found = prelude::find(
    s.talk,
    [&](const Turn& t) { return t.id == id && t.hearing == Hearing::saying; }
  );
  if (!found.has_value()) {
    return s;
  }
  const Turn& t = *found;
  bool through = prelude::has(text, t.core);
  bool theirs = prelude::any(
    prelude::take_while(prelude::reverse(s.talk), [&](const Turn& x) { return x.id != id; }),
    [&](const Turn& x) { return x.who == Speaker::person; }
  );
  State s2 = s;
  s2.talk = text.empty()
    ? prelude::filter(s.talk, [&](const Turn& x) { return !(x.id == id && x.hearing == Hearing::saying); })
    : prelude::map(s.talk, [&](const Turn& x) -> Turn {
      if (x.id == id && x.hearing == Hearing::saying) {
        Turn next = x;
        next.text = text;
        next.hearing = Hearing::cut;
        return next;
      }
      return x;
    });
  s2.receipts = t.receipt && !through ? prelude::append<Turn>(s.receipts, List<Turn>{t}) : s.receipts;
  s2.unanswered = s.unanswered || text.empty();
  State s3{};
  if (through) {
    Turn next = t;
    next.text = text;
    s3 = reached(a, now, next, false, s2);
  } else {
    s3 = s2;
  }
  State s4 = untold(List<std::int64_t>{id}, s3);
  State s5 = unasked(t, text, s4);
  if (s5.person) {
    if (t.own && text.empty()) {
      State next = s5;
      next.news = true;
      next.due = true;
      return next;
    }
    return s5;
  }
  bool broke = s5.thought.has_value() && turn_is_of(t, s5.thought->id);
  State s6 = s5;
  s6.thought = prelude::map_some(s5.thought, [&](const Thought& r2) -> Thought {
    if (broke) {
      Thought next = r2;
      next.muted = true;
      return next;
    }
    return r2;
  });
  s6.missed = s5.missed + 1;
  if (theirs) {
    return s6;
  }
  if (s6.unread && !broke) {
    if (t.own) {
      State src = drop_thought(s6);
      State next = src;
      next.news = true;
      next.due = true;
      return next;
    }
    return s6;
  }
  return resume(a, now, std::optional<Turn>(t), s6);
}

/// An act is done. It stays done until the user gives or chooses other values for it. If a lookup or the
/// application now says something else, it isn't done again, because the act itself may have caused that. The
/// request stays open only if the user gave other values that weren't for something else. If they seem to have asked
/// for it once more while it was running, the model is asked whether they did. The list that they chose from is out of
/// date, and so is their choice, unless they've chosen something else by now.
DECORUM_APART static State finish(
  const Agent& a,
  std::int64_t now,
  const Fact& f,
  const Work& w,
  const Run& r,
  const Value& value,
  const State& s
) {
  List<Input> theirs = prelude::filter(
    lasting(a, r.roots),
    [&](const Input& i) {
      return !prelude::map_some(
        agent_find(a, i.fact),
        [&](const Fact& g) { return fact_guessed(g); }
      ).value_or(false);
    }
  );
  bool same = undisturbed(theirs, s.known);
  bool over = same || (r.past && !r.again);
  List<Known> known = same
    ? learn(
      s.known,
      Known{
        .fact = f.name,
        .value = value,
        .trust = Trust::verified,
        .inputs = theirs,
        .since = now,
        .firm = true
      }
    )
    : s.known;
  List<Piece> done = prelude::map_some(
    prelude::and_then(
      agent_find(agent_speaking(a, s.known), f.name),
      [&](const Fact& g) -> std::optional<Work> { return fact_work(g); }
    ),
    [&](const Work& w2) -> List<Piece> { return w2.done; }
  ).value_or(w.done);
  std::optional<std::string> tongue = agent_spoken(a, s.known);
  List<std::string> old = work_outdates(w, a);
  List<std::string> chosen = prelude::map(
    prelude::filter(
      a.facts,
      [&](const Fact& g) {
        return prelude::any(old, [&](const std::string& fact) { return fact_picks_from(g, fact); }) &&
            prelude::any(
              r.inputs,
              [&](const Input& i) {
                return i.fact == g.name &&
                    prelude::any(
                      s.known,
                      [&](const Known& k) { return k.fact == g.name && k.value.data == i.value.data; }
                    );
              }
            );
      }
    ),
    [&](const Fact& g) -> std::string { return g.name; }
  );
  List<Input> all = prelude::append<Input>(
    r.inputs,
    List<Input>{Input{.fact = f.name, .value = value, .trust = Trust::verified}}
  );
  List<std::string> stale = prelude::filter(
    old,
    [&](const std::string& x) {
      return !prelude::map_some(agent_find(a, x), [&](const Fact& g) { return fact_supplied(g); }).value_or(
        false
      );
    }
  );
  State s2 = s;
  s2.known = retire(known, prelude::append<std::string>(stale, chosen));
  s2.wants = over ? prelude::filter(s.wants, [&](const std::string& w2) { return w2 != f.name; }) : s.wants;
  s2.runs = prelude::filter(
    s.runs,
    [&](const Run& x) { return x.aside || agent_is_act(a, x.fact) || !prelude::contains(old, x.fact); }
  );
  s2.deeds = prelude::append<Deed>(
    s.deeds,
    List<Deed>{Deed{.fact = f.name, .inputs = r.inputs, .value = value, .since = now}}
  );
  s2.receipts = done.empty()
    ? s.receipts
    : prelude::append<Turn>(
      s.receipts,
      List<Turn>{
        Turn{.text = fill(tongue, done, all), .core = fill(tongue, gist(done), all), .receipt = true}
      }
    );
  if (same && r.again) {
    State src = doubt(f.name, s2);
    State next = src;
    next.news = true;
    next.due = true;
    return next;
  }
  return s2;
}

/// The result of a what-if, as the model is told.
static std::string aside_line(
  const Agent& a,
  const std::optional<std::string>& tongue,
  const Run& r,
  const std::string& result
) {
  return prelude::cat(
    r.fact,
    " with ",
    prelude::join(
      prelude::map(
        prelude::filter(
          r.inputs,
          [&](const Input& i) { return !agent_is_secret(a, i.fact) && !agent_is_confirm(a, i.fact); }
        ),
        [&](const Input& i) -> std::string { return value_text_in(i.value, tongue); }
      ),
      ", "
    ),
    ": ",
    result
  );
}

/// Whether this is a lookup for something the user said, and isn't only there for an act in `always` that
/// runs in the background.
static bool run_about(const Run& r, const Agent& a) {
  return !agent_is_act(a, r.fact) && !agent_quiet(a, r.fact) &&
      prelude::any(r.inputs, [&](const Input& i) { return i.trust == Trust::heard; });
}

/// Whether the act has a `done` line in the language of the conversation.
static bool fact_closes(const Fact& f, const Agent& a, const State& s) {
  std::optional<Work> w = prelude::and_then(
    agent_find(agent_speaking(a, s.known), f.name),
    [&](const Fact& g) -> std::optional<Work> { return fact_work(g); }
  );
  return w.has_value() && !w->done.empty();
}

/// Whether the conversation was waiting for this, or the user should be told about it. The model isn't called
/// for work that runs in the background.
static bool matters(const Agent& a, const State& s, const Run& r) {
  return r.aside || awaited(a, s, r.fact) || run_about(r, a) ||
      (agent_is_act(a, r.fact) && !prelude::contains(a.always, r.fact));
}

/// Whether the user is waiting for this result. If it was already looked up since they last spoke, it's only
/// looked up again because something has changed in the application, and the user doesn't know about that.
static bool expected(const Agent& a, const State& s, const Run& r) {
  return r.aside || (agent_is_act(a, r.fact) && !prelude::contains(a.always, r.fact)) ||
      (awaited(a, s, r.fact) &&
      !prelude::any(s.known, [&](const Known& k) { return k.fact == r.fact && s.latest < k.turn; }) &&
      !prelude::any(s.failures, [&](const Failure& x) { return x.fact == r.fact && s.latest < x.id; }));
}

DECORUM_APART static Failure run_failed(const Run& r, const std::string& reason, bool broke) {
  return Failure{
    .id = r.id,
    .fact = r.fact,
    .inputs = r.inputs,
    .roots = r.roots,
    .reason = reason,
    .broke = broke,
    .aside = r.aside
  };
}

/// The failure to remember, if application code didn't return a result.
DECORUM_APART static List<Failure> run_failures(const Run& r, const Outcome& outcome) {
  if (prelude::is<Outcome::Ok>(outcome)) {
    return List<Failure>{};
  } else if (const auto* it = prelude::get<Outcome::No>(outcome)) {
    const std::string& reason = it->reason;
    const std::string& tell = it->tell;
    const List<std::string>& stale = it->stale;
    const bool free = it->free;
    Failure src = run_failed(r, reason, false);
    Failure next = src;
    next.free = free;
    next.worded = !tell.empty() && !r.aside;
    next.stale = r.aside ? List<std::string>{} : stale;
    return List<Failure>{next};
  } else if (const auto* it = prelude::get<Outcome::Broke>(outcome)) {
    const std::string& reason = it->reason;
    return List<Failure>{run_failed(r, reason, true)};
  } else {
    prelude::unreachable();
  }
}

/// Keeps the result of a what-if until the user has heard it.
DECORUM_APART static State set_aside(
  const Agent& a,
  const Run& r,
  const std::string& result,
  const State& s
) {
  State next = s;
  next.asides = prelude::append<Aside>(
    prelude::filter(s.asides, [&](const Aside& x) { return !(x.fact == r.fact && x.inputs == r.inputs); }),
    List<Aside>{
      Aside{.fact = r.fact, .inputs = r.inputs, .text = aside_line(a, agent_spoken(a, s.known), r, result)}
    }
  );
  next.due = true;
  return next;
}

/// The `unsure` line of an act, for when nobody can tell whether it was done.
DECORUM_APART static List<Turn> unsure(const Agent& a, const List<Known>& known, const Run& r) {
  std::optional<Work> value = prelude::and_then(
    agent_find(agent_speaking(a, known), r.fact),
    [&](const Fact& f) -> std::optional<Work> { return fact_work(f); }
  );
  if (!value.has_value()) {
    return List<Turn>{};
  }
  const Work& w = *value;
  if (r.aside || !w.act || w.unsure.empty()) {
    return List<Turn>{};
  }
  std::optional<std::string> tongue = agent_spoken(a, known);
  return List<Turn>{
    Turn{
      .text = fill(tongue, w.unsure, r.inputs),
      .core = fill(tongue, gist(w.unsure), r.inputs),
      .receipt = true
    }
  };
}

/// Application code has said no. The user hears the words in `tell`, and the facts in `stale` no longer
/// count, except for those that the application supplies, which are always up to date. If `tell` is empty, the
/// model is told the reason, so that it knows why something is gone that was known before.
DECORUM_APART static State turn_down(
  const Agent& a,
  const Run& r,
  const std::string& reason,
  const std::string& tell,
  const List<std::string>& stale,
  const State& s
) {
  List<std::string> old = prelude::filter(
    stale,
    [&](const std::string& x) {
      return !prelude::map_some(agent_find(a, x), [&](const Fact& g) { return fact_supplied(g); }).value_or(
        false
      );
    }
  );
  State s2 = tell.empty() && !old.empty() ? set_aside(a, r, reason, s) : s;
  State next = s2;
  next.known = retire(s2.known, old);
  next.runs = prelude::filter(
    s2.runs,
    [&](const Run& x) { return x.aside || agent_is_act(a, x.fact) || !prelude::contains(old, x.fact); }
  );
  next.receipts = tell.empty()
    ? s2.receipts
    : prelude::append<Turn>(s2.receipts, List<Turn>{Turn{.text = tell, .core = tell, .receipt = true}});
  return next;
}

/// Whether this result has something in it that the user hasn't heard. A list tells them nothing if they've
/// already chosen from it, and neither does a value that is secret or the same as before.
static bool fact_tells(
  const Fact& f,
  const Agent& a,
  const Value& value,
  const State& before,
  const State& after
) {
  List<Fact> picks = prelude::filter(a.facts, [&](const Fact& g) { return fact_picks_from(g, f.name); });
  return !f.secret &&
      !prelude::any(
        before.known,
        [&](const Known& k) { return k.fact == f.name && k.value.data == value.data; }
      ) &&
      (picks.empty() || value.items.empty() ||
      prelude::any(picks, [&](const Fact& g) { return prelude::contains(missing(a, after), g.name); }));
}

/// Stores the result of a lookup. The model isn't called for it if it would only ask the same thing again.
/// `was` is the state in which the lookup was still running.
DECORUM_APART static State found(
  const Agent& a,
  std::int64_t now,
  const Fact& f,
  const Run& r,
  const Value& value,
  const State& was,
  const State& s
) {
  std::optional<Known> same = prelude::find(
    s.known,
    [&](const Known& k) { return k.fact == f.name && k.value.data == value.data; }
  );
  State next{};
  if (current(r.inputs, s.known)) {
    State next2 = s;
    next2.known = learn(
      s.known,
      Known{
        .fact = f.name,
        .value = value,
        .trust = Trust::verified,
        .inputs = r.inputs,
        .since = now,
        .turn = prelude::map_some(same, [&](const Known& k) -> std::int64_t { return k.turn; }).value_or(
          s.next_id
        )
      }
    );
    next = next2;
  } else {
    next = s;
  }
  State next2 = next;
  next2.news = s.news || (matters(a, was, r) && (!their_turn(a, next) || fact_tells(f, a, value, s, next)));
  next2.unanswered = s.unanswered || (expected(a, was, r) && !same.has_value());
  next2.urged = s.urged && !(expected(a, was, r) && !same.has_value());
  return next2;
}

DECORUM_APART static State on_ran(
  const Agent& a,
  std::int64_t now,
  std::int64_t id,
  const Outcome& outcome,
  const State& s
) {
  std::optional<Run> found2 = prelude::find(s.runs, [&](const Run& r) { return r.id == id; });
  if (!found2.has_value()) {
    return s;
  }
  const Run& r = *found2;
  std::optional<Fact> value = agent_find(a, r.fact);
  bool looked{};
  if (value.has_value() && prelude::is<Outcome::Ok>(outcome)) {
    const Fact& f = *value;
    looked = !r.aside && (!fact_acts(f) || (s.leaving && !r.again && fact_closes(f, a, s)));
  } else {
    looked = false;
  }
  State s2 = s;
  s2.runs = prelude::filter(s.runs, [&](const Run& x3) { return x3.id != id; });
  s2.failures = prelude::append<Failure>(
    prelude::filter(s.failures, [&](const Failure& x4) { return x4.id != id; }),
    run_failures(r, outcome)
  );
  s2.news = s.news || (matters(a, s, r) && !looked);
  s2.unanswered = s.unanswered || (expected(a, s, r) && !looked);
  s2.urged = s.urged && !(expected(a, s, r) && !looked);
  std::optional<Fact> value2 = agent_find(a, r.fact);
  if (value2.has_value() && prelude::is<Outcome::Ok>(outcome)) {
    const Fact& f = *value2;
    const Value& value3 = prelude::as<Outcome::Ok>(outcome).value;
    if (r.aside) {
      return set_aside(a, r, f.secret ? "known" : value_text_in(value3, agent_spoken(a, s2.known)), s2);
    }
    std::optional<Work> value4 = fact_work(f);
    if (!value4.has_value()) {
      return s2;
    }
    const Work& w = *value4;
    return w.act ? finish(a, now, f, w, r, value3, s2) : found(a, now, f, r, value3, s, s2);
  }
  if (prelude::is<Outcome::No>(outcome)) {
    const std::string& reason = prelude::as<Outcome::No>(outcome).reason;
    const std::string& tell = prelude::as<Outcome::No>(outcome).tell;
    const List<std::string>& stale = prelude::as<Outcome::No>(outcome).stale;
    return r.aside ? set_aside(a, r, reason, s2) : turn_down(a, r, reason, tell, stale, s2);
  }
  if (r.aside) {
    return set_aside(a, r, "it could not be looked up", s2);
  }
  if (r.late) {
    return s2;
  }
  State next = s2;
  next.receipts = prelude::append<Turn>(s2.receipts, unsure(a, s2.known, r));
  return next;
}

/// How many of the user's last turns in a row the model has declined to answer.
static std::int64_t declines(const State& s) {
  return prelude::size(
    prelude::take_while(
      prelude::filter(prelude::reverse(s.talk), [&](const Turn& t) { return t.who == Speaker::person; }),
      [&](const Turn& t) { return prelude::contains(s.hidden, t.id); }
    )
  );
}

bool pending(const Agent& a, const State& s) {
  return prelude::any(
    s.runs,
    [&](const Run& r) {
      return !r.late && (r.aside || awaited(a, s, r.fact) || (s.leaving && agent_is_act(a, r.fact)));
    }
  );
}

/// Whether the user has no more requests, and the last thing they heard was a result.
static bool content(const State& s) {
  return !s.unread && !s.news && !s.due && s.wants.empty() &&
      prelude::map_some(prelude::last(s.talk), [&](const Turn& t) { return t.receipt; }).value_or(false);
}

/// There is no answer from the model. The agent says so, and nothing is changed until the user has been
/// understood. If the user had said yes, the engine has already gone ahead, and they don't have to say it again.
/// If the calls failed, what else the user said may still be missing. If the model declined, the user may not
/// have heard the result of the act. In these cases the model is called again.
DECORUM_APART static State excuse(const Agent& a, bool final, const State& s) {
  const bool first = s.unread;
  State s2 = s;
  s2.unread = s.unread && !s.agreed.has_value();
  if (final && first && s2.agreed.has_value()) {
    State next = s2;
    next.news = s2.news || s2.due;
    return next;
  }
  if (s2.agreed.has_value() && pending(a, s2)) {
    return s2;
  }
  if (s2.agreed.has_value() && s2.extra < 2 && final != content(s2)) {
    State next = s2;
    next.news = true;
    next.extra = s2.extra + 1;
    return next;
  }
  if (content(s2)) {
    return s2;
  }
  State src = apologize(a, s2);
  State s3 = src;
  s3.news = false;
  return a.human && (4 <= s3.lost || 4 <= declines(s3)) ? hand_off("the model does not answer", s3) : s3;
}

const std::int64_t& pause() {
  static const std::int64_t it = 5000;
  return it;
}

/// The model call failed. It's made once more, unless the model declined to answer. In that case the user's
/// last words aren't shown to it again. Once the user has left, they can't repeat what they said, so the model is
/// called again for as long as there is time.
DECORUM_APART static State on_lost(
  const Agent& a,
  std::int64_t now,
  std::int64_t call,
  bool declined,
  const State& s
) {
  if (!s.thought.has_value()) {
    return s;
  }
  const Thought& t = *s.thought;
  if (t.id != call) {
    return s;
  }
  bool final = declined && !t.guess.has_value();
  const bool news = s.news;
  if (t.mending && !s.gone.has_value()) {
    State src = drop_thought(s);
    State next = src;
    next.news = news;
    return next;
  }
  State s2 = drop_thought(s);
  State s3 = s2;
  s3.hidden = !final
    ? s2.hidden
    : prelude::append<std::int64_t>(
      s2.hidden,
      prelude::map(
        prelude::filter(
          s2.talk,
          [&](const Turn& x) { return x.who == Speaker::person && s2.latest <= x.id; }
        ),
        [&](const Turn& x) -> std::int64_t { return x.id; }
      )
    );
  s3.lost = declined ? s2.lost : s2.lost + 1;
  s3.hints = final ? List<Note>{} : s2.hints;
  if (s3.gone.has_value()) {
    State next = s3;
    next.news = true;
    next.unread = s3.unread || (t.vital && !final);
    next.quiet = s3.lost < 2 ? std::optional<std::int64_t>() : std::optional<std::int64_t>(now + pause());
    return next;
  }
  if ((!final && s3.lost < 2) || s3.person) {
    State next = s3;
    next.news = true;
    return next;
  }
  State next = s3;
  next.news = news;
  return excuse(a, final, next);
}

/// The application has supplied another value for `f`, or taken it back. If one of the user's requests
/// depends on it, the model is called.
DECORUM_APART static State on_moved(
  const Agent& a,
  const Fact& f,
  bool same,
  const State& s,
  const State& next
) {
  if (same ||
      !prelude::any(
        s.wants,
        [&](const std::string& w) { return agent_leads(a, agent_depth(a), w, f.name); }
      )) {
    return next;
  }
  State next2 = next;
  next2.news = true;
  next2.lacked = prelude::append<std::string>(
    s.lacked,
    prelude::filter(lacking(a, s), [&](const std::string& x) { return !prelude::contains(s.lacked, x); })
  );
  return next2;
}

/// The application supplies the value of a `given` fact, or takes it back.
DECORUM_APART static State on_told(
  const Agent& a,
  std::int64_t now,
  const std::string& fact,
  const std::optional<Value>& value,
  const State& s
) {
  std::optional<Fact> value2 = agent_find(a, fact);
  if (!value2.has_value()) {
    return s;
  }
  const Fact& f = *value2;
  if (prelude::is<How::Given>(f.how) && value.has_value()) {
    const Value& v = *value;
    std::optional<Known> same = prelude::and_then(
      look(s.known, f.name),
      [&](const Known& k) -> std::optional<Known> {
        return k.value.data == v.data ? std::optional<Known>(k) : std::optional<Known>();
      }
    );
    State next = s;
    next.known = learn(
      s.known,
      Known{
        .fact = f.name,
        .value = v,
        .trust = Trust::verified,
        .since = now,
        .turn = prelude::map_some(same, [&](const Known& k) -> std::int64_t { return k.turn; }).value_or(
          s.next_id
        )
      }
    );
    return on_moved(a, f, same.has_value(), s, next);
  }
  if (prelude::is<How::Given>(f.how) && !value.has_value()) {
    State next = s;
    next.known = forget(s.known, List<std::string>{f.name});
    return on_moved(a, f, !look(s.known, f.name).has_value(), s, next);
  }
  return s;
}

/// How long the engine works on the user's last words after they've left.
static const std::int64_t& last_words() {
  static const std::int64_t it = 30000;
  return it;
}

/// The user has left. Anything that was still on its way to them counts as not heard. If they were talking,
/// the host still reports what they had said so far.
DECORUM_APART static State depart(std::int64_t limit, const State& s) {
  State s2 = s;
  s2.gone = std::optional<std::int64_t>(limit);
  State s3 = audible(s2) ? withdraw(s2) : s2;
  State next = s3;
  next.news = s3.news || (s3.unread && !s3.thought.has_value());
  next.quiet = std::optional<std::int64_t>();
  return next;
}

/// Once the user has left, a model call is only useful for noting what they said, and there is a time limit
/// for that. The question whether they really want to leave is dropped.
DECORUM_APART static State wane(std::int64_t now, const State& s) {
  if (!s.gone.has_value()) {
    return s;
  }
  const std::int64_t limit = *s.gone;
  if (limit <= now) {
    State src = abandon(s);
    State next = src;
    next.over = true;
    return next;
  }
  State s2 = s;
  s2.refused = prelude::filter(s.refused, [&](const std::string& why) { return why != too_early(); });
  return !s2.thought.has_value() ||
  (s2.thought->vital && !(s2.thought->noted && !s2.thought->notes.has_value()))
    ? s2
    : abandon(s2);
}

DECORUM_APART static State absorb(const Agent& a, std::int64_t now, const Event& e, const State& s) {
  if (prelude::is<Event::Begin>(e)) {
    return utter(Turn{.text = agent_speaking(a, s.known).opening}, calm(a, now, s));
  } else if (prelude::is<Event::Speaking>(e)) {
    State s2{};
    if (s.gone.has_value()) {
      s2 = s;
    } else {
      State src = drop_guesses(drop_thought(s));
      State next = src;
      next.person = true;
      next.owed = std::optional<std::int64_t>();
      next.quiet = std::optional<std::int64_t>();
      s2 = next;
    }
    if (audible(s2)) {
      State next = s2;
      next.out = prelude::append<Effect>(s2.out, List<Effect>{Effect{Effect::Hush{}}});
      return next;
    }
    return s2;
  } else if (const auto* it = prelude::get<Event::Maybe>(e)) {
    const std::string& text = it->text;
    const std::string& plain = it->plain;
    return s.gone.has_value() ? s : on_maybe(a, now, text, plain, s);
  } else if (const auto* it = prelude::get<Event::Said>(e)) {
    const std::string& text = it->text;
    const std::string& plain = it->plain;
    const std::optional<std::int64_t> seen = it->seen;
    return on_said(a, now, text, plain, seen, s);
  } else if (const auto* it = prelude::get<Event::Pressed>(e)) {
    const bool yes = it->yes;
    const std::int64_t turn = it->turn;
    return on_pressed(a, now, yes, turn, s);
  } else if (const auto* it = prelude::get<Event::Heard>(e)) {
    const std::int64_t id = it->id;
    return on_heard(a, now, id, s);
  } else if (const auto* it = prelude::get<Event::Cut>(e)) {
    const std::int64_t id = it->id;
    const std::string& text = it->text;
    return on_cut(a, now, id, text, s);
  } else if (const auto* it = prelude::get<Event::Spoke>(e)) {
    const std::int64_t call = it->call;
    const std::string& text = it->text;
    return on_spoke(call, text, s);
  } else if (const auto* it = prelude::get<Event::Read>(e)) {
    const std::int64_t call = it->call;
    const Reading reading = it->reading;
    return on_read(a, now, call, reading, s);
  } else if (const auto* it = prelude::get<Event::Noted>(e)) {
    const std::int64_t call = it->call;
    const Notes& notes = it->notes;
    return on_noted(a, now, call, notes, s);
  } else if (const auto* it = prelude::get<Event::Sensed>(e)) {
    const std::int64_t id = it->lookout;
    const List<Note>& found = it->found;
    return on_sensed(a, now, id, found, s);
  } else if (const auto* it = prelude::get<Event::Thought>(e)) {
    const std::int64_t call = it->call;
    return on_thought(a, now, call, s);
  } else if (const auto* it = prelude::get<Event::Lost>(e)) {
    const std::int64_t call = it->call;
    const bool declined = it->declined;
    return on_lost(a, now, call, declined, s);
  } else if (const auto* it = prelude::get<Event::Ran>(e)) {
    const std::int64_t id = it->run;
    const Outcome& outcome = it->outcome;
    return on_ran(a, now, id, outcome, s);
  } else if (const auto* it = prelude::get<Event::Told>(e)) {
    const std::string& fact = it->fact;
    const std::optional<Value>& value = it->value;
    return on_told(a, now, fact, value, s);
  } else if (const auto* it = prelude::get<Event::Finish>(e)) {
    const std::string& text = it->text;
    State s2 = utter(Turn{.text = text}, abandon(s));
    State next = s2;
    next.over = true;
    next.out = prelude::append<Effect>(s2.out, List<Effect>{Effect{Effect::Leave{}}});
    return next;
  } else if (const auto* it = prelude::get<Event::Gone>(e)) {
    const bool at_once = it->at_once;
    return at_once ? depart(now, s) : !s.gone.has_value() ? depart(now + last_words(), s) : s;
  } else if (prelude::is<Event::Resumed>(e)) {
    State s2 = s;
    s2.gone = prelude::map_some(s.gone, [&](std::int64_t) -> std::int64_t { return now + last_words(); });
    State v = drop_thought(s2);
    State next = v;
    next.runs = prelude::map(v.runs, [&](const Run& r) -> Run {
      Run next2 = r;
      next2.since = now;
      return next2;
    });
    next.lookouts = prelude::map(v.lookouts, [&](const Lookout& w) -> Lookout {
      Lookout next2 = w;
      next2.since = now;
      return next2;
    });
    next.news = v.news || s2.thought.has_value();
    next.owed = std::optional<std::int64_t>();
    next.quiet = std::optional<std::int64_t>();
    return next;
  } else if (prelude::is<Event::Tick>(e)) {
    return s;
  } else {
    prelude::unreachable();
  }
}

/// Removes everything that has expired.
DECORUM_APART static State expire(const Agent& a, std::int64_t now, const State& s) {
  State next = s;
  next.known = prelude::filter(
    s.known,
    [&](const Known& k) {
      return prelude::map_some(
        prelude::and_then(
          agent_find(a, k.fact),
          [&](const Fact& f) -> std::optional<std::int64_t> { return f.lasts; }
        ),
        [&](std::int64_t d) { return now <= k.since + d; }
      ).value_or(true);
    }
  );
  return next;
}

std::int64_t run_due(const Run& r, const Agent& a) {
  return r.since +
      prelude::and_then(
        prelude::and_then(
          agent_find(a, r.fact),
          [&](const Fact& f) -> std::optional<Work> { return fact_work(f); }
        ),
        [&](const Work& w) -> std::optional<std::int64_t> { return w.limit; }
      ).value_or(a.pace.limit);
}

/// Stops waiting for anything that takes too long: application code, checks for `watch` facts, and the
/// model.
DECORUM_APART static State overdue(const Agent& a, std::int64_t now, const State& s) {
  List<Run> late = prelude::filter(s.runs, [&](const Run& r) { return !r.late && run_due(r, a) <= now; });
  State s2{};
  if (late.empty()) {
    s2 = s;
  } else {
    State next = s;
    next.runs = prelude::map(s.runs, [&](const Run& r) -> Run {
      if (run_due(r, a) <= now) {
        Run next2 = r;
        next2.late = true;
        return next2;
      }
      return r;
    });
    next.failures = prelude::append<Failure>(
      s.failures,
      prelude::map(late, [&](const Run& r) -> Failure { return run_failed(r, "it took too long", true); })
    );
    next.receipts = prelude::append<Turn>(
      s.receipts,
      prelude::flat_map(late, [&](const Run& r) -> List<Turn> { return unsure(a, s.known, r); })
    );
    next.news = s.news || prelude::any(late, [&](const Run& r) { return matters(a, s, r); });
    next.unanswered = s.unanswered || prelude::any(late, [&](const Run& r) { return expected(a, s, r); });
    next.urged = s.urged && !prelude::any(late, [&](const Run& r) { return expected(a, s, r); });
    s2 = next;
  }
  State s3 = prelude::fold<State>(
    prelude::filter(late, [&](const Run& r) { return r.aside; }),
    [&](const State& s4, const Run& r) -> State { return set_aside(a, r, "it took too long", s4); },
    s2
  );
  List<Lookout> slow = prelude::filter(
    s3.lookouts,
    [&](const Lookout& w) { return !w.late && w.since + a.pace.watch <= now; }
  );
  State s4{};
  if (slow.empty()) {
    s4 = s3;
  } else {
    State next = s3;
    next.lookouts = prelude::map(s3.lookouts, [&](const Lookout& w) -> Lookout {
      if (w.since + a.pace.watch <= now) {
        Lookout next2 = w;
        next2.late = true;
        return next2;
      }
      return w;
    });
    next.out = prelude::append<Effect>(
      s3.out,
      prelude::map(slow, [&](const Lookout& w) -> Effect { return Effect{Effect::Missed{.id = w.id}}; })
    );
    s4 = proceed(a, now, next);
  }
  if (s4.thought.has_value()) {
    const Thought& t = *s4.thought;
    return t.since + a.pace.limit <= now ? on_lost(a, now, t.id, false, s4) : s4;
  }
  return s4;
}

bool coming(const Agent& a, const State& s) {
  return pending(a, s) || prelude::any(s.runs, [&](const Run& r) { return !r.late && run_about(r, a); });
}

/// Breaks the silence with a `wait` line or a filler. That isn't an answer, so the user still gets one
/// later.
DECORUM_APART static State filler(const Agent& a, const State& s) {
  State s2 = s;
  s2.owed = std::optional<std::int64_t>();
  std::optional<Run> untold = prelude::find(
    s2.runs,
    [&](const Run& r) {
      return !r.told && !r.late && !r.aside && awaited(a, s2, r.fact) &&
          !fill(
            agent_spoken(a, s2.known),
            prelude::map_some(
              prelude::and_then(
                agent_find(agent_speaking(a, s2.known), r.fact),
                [&](const Fact& f) -> std::optional<Work> { return fact_work(f); }
              ),
              [&](const Work& w) -> List<Piece> { return w.wait; }
            ).value_or(List<Piece>{}),
            r.inputs
          ).empty();
    }
  );
  State next{};
  if (untold.has_value()) {
    const Run& r = *untold;
    next = tell_wait(a, r, s2);
  } else {
    List<std::string> fillers = agent_speaking(a, s2.known).fillers;
    std::string text = prelude::first(
      prelude::drop(fillers, prelude::mod(s2.filled, prelude::size(fillers)))
    ).value_or("");
    State src = utter(Turn{.text = text}, s2);
    State next2 = src;
    next2.fillers = s2.fillers + 1;
    next2.filled = s2.filled + 1;
    next = next2;
  }
  State next2 = next;
  next2.unanswered = s2.unanswered;
  return next2;
}

/// Nobody has said anything for a while, so the model checks in, or says goodbye.
DECORUM_APART static State nudge(const Agent& a, std::int64_t now, const State& s) {
  State next = s;
  next.quiet = std::optional<std::int64_t>();
  next.nudged = s.nudged + 1;
  next.lull = true;
  next.leaving = a.pace.nudges <= s.nudged;
  return think(a, now, std::optional<std::string>(), "", next);
}

bool owing(const Agent& a, const State& s) {
  return s.unanswered && !s.patient && !awaiting(a, s) && !their_turn(a, s);
}

/// Nobody is talking, and there's nothing to do. If the user is still waiting for an answer, the agent says
/// its `fallback` and doesn't hang up yet, because the user may want to continue. If it has no `fallback`,
/// there's no reason to wait.
///
/// When the agent hangs up, something that the user said may still not have been checked for `watch` facts, because
/// the checks have failed so far. Then the conversation isn't over yet. The host reports `gone`, and there's some
/// time left to check it.
DECORUM_APART static State idle(const Agent& a, std::int64_t now, const State& s) {
  if (owing(a, s) && !unheard(s) && !agent_speaking(a, s.known).fallback.empty()) {
    State src = apologize(a, s);
    State next = src;
    next.leaving = false;
    return next;
  }
  if (s.leaving) {
    State next = s;
    next.over = s.lookouts.empty();
    next.out = prelude::append<Effect>(s.out, List<Effect>{Effect{Effect::Leave{}}});
    return next;
  }
  if (a.pace.quiet == 0) {
    return s;
  }
  if (!s.quiet.has_value()) {
    bool slow = s.patient ||
    prelude::any(
      missing(a, s),
      [&](const std::string& x) {
        return prelude::map_some(agent_find(a, x), [&](const Fact& f) { return f.slow; }).value_or(false);
      }
    );
    State next = s;
    next.quiet = std::optional<std::int64_t>(now + (slow ? 4 * a.pace.quiet : a.pace.quiet));
    return next;
  }
  const std::int64_t due = *s.quiet;
  return due <= now ? nudge(a, now, s) : s;
}

/// Checks how long it has been silent. While it's the user's turn to say yes or no, the agent doesn't have to
/// say anything, even if the model call isn't over yet.
DECORUM_APART static State watch(const Agent& a, std::int64_t now, const State& s) {
  if (s.person || audible(s) || (s.thought.has_value() && asking(a, s) && settled(s)) ||
      (s.thought.has_value() && s.thought->mending)) {
    return s;
  }
  if (s.thought.has_value() || (!asking(a, s) && (pending(a, s) || (s.unanswered && coming(a, s))))) {
    if (!s.owed.has_value()) {
      State next = s;
      next.owed = std::optional<std::int64_t>(now + a.pace.again * prelude::max(1, s.fillers));
      return next;
    }
    const std::int64_t due = *s.owed;
    return due <= now ? filler(a, s) : s;
  }
  State next = s;
  next.owed = std::optional<std::int64_t>();
  return idle(a, now, next);
}

/// The next time at which something has to happen. Times that have already passed are left out: they've been
/// dealt with, or are waiting for something else.
static std::optional<std::int64_t> alarm(const Agent& a, std::int64_t now, const State& s) {
  return prelude::fold<std::optional<std::int64_t>>(
    prelude::filter(
      prelude::append<std::int64_t>(
        prelude::list_of(s.owed),
        prelude::list_of(s.quiet),
        prelude::list_of(s.gone),
        prelude::map(
          prelude::filter(s.runs, [&](const Run& r) { return !r.late; }),
          [&](const Run& r) -> std::int64_t { return run_due(r, a); }
        ),
        prelude::map(
          prelude::filter(s.lookouts, [&](const Lookout& w) { return !w.late; }),
          [&](const Lookout& w) -> std::int64_t { return w.since + a.pace.watch; }
        ),
        prelude::map(
          prelude::list_of(s.thought),
          [&](const Thought& t) -> std::int64_t { return t.since + a.pace.limit; }
        )
      ),
      [&](std::int64_t t) { return now < t; }
    ),
    [&](std::optional<std::int64_t> soonest, std::int64_t t) -> std::optional<std::int64_t> {
      return std::optional<std::int64_t>(prelude::min(t, soonest.value_or(t)));
    },
    std::optional<std::int64_t>()
  );
}

/// Whether it's time to call the model. It isn't called while lookups are still running, unless the user has
/// said something in the meantime. The number of calls is limited, because every note can lead to more news.
static bool curious(const Agent& a, const State& s) {
  return s.news && !s.thought.has_value() && !s.person && (s.calls < 8 || !arrived(a, s).empty()) &&
      (s.unread || (!awaiting(a, s) && !coming(a, s)));
}

/// Whether the user is waiting for an answer and none is coming: the model has said nothing, and the engine
/// has nothing to say or do either.
static bool forgotten(const Agent& a, const State& s) {
  return owing(a, s) && !s.urged && !s.news && !s.thought.has_value() && !s.person && !audible(s) &&
      !coming(a, s);
}

/// The user has left. The model is called for anything that it hasn't noted yet. The conversation is over as
/// soon as there's nothing left to do about what the user said.
DECORUM_APART static State wind_up(const Agent& a, std::int64_t now, const State& s) {
  State s2 = s;
  s2.owed = std::optional<std::int64_t>();
  bool running = prelude::any(
    s2.runs,
    [&](const Run& r) { return !r.aside && (!r.late || agent_is_act(a, r.fact)); }
  );
  bool asks = s2.news && !s2.thought.has_value() && s2.calls < 8 && untaken(a, s2);
  if (s2.person) {
    return s2;
  }
  if (asks && (s2.unread || !running) && (!s2.quiet.has_value() || *s2.quiet <= now)) {
    State next = s2;
    next.quiet = std::optional<std::int64_t>();
    return think(a, now, std::optional<std::string>(), "", next);
  }
  if (asks || running || s2.thought.has_value() || !s2.lookouts.empty()) {
    return s2;
  }
  State next = s2;
  next.over = true;
  return next;
}

/// What to do next while the user is still there.
DECORUM_APART static State attend(const Agent& a, std::int64_t now, const State& s) {
  State s2{};
  if (balked(a, s)) {
    State next = s;
    next.unanswered = true;
    s2 = next;
  } else {
    s2 = s;
  }
  State s3{};
  if (forgotten(a, s2)) {
    State next = s2;
    next.news = true;
    next.urged = true;
    s3 = next;
  } else {
    s3 = s2;
  }
  State s4 = curious(a, s3) ? think(a, now, std::optional<std::string>(), "", s3) : s3;
  return watch(a, now, s4);
}

DECORUM_APART static State rest(const Agent& a, std::int64_t now, const State& s) {
  State s2 = s.gone.has_value() ? wind_up(a, now, s) : attend(a, now, s);
  return s2.over
    ? s2
    : prelude::map_some(alarm(a, now, s2), [&](std::int64_t t) -> State {
      State next = s2;
      next.out = prelude::append<Effect>(s2.out, List<Effect>{Effect{Effect::Wake{.time = t}}});
      return next;
    }).value_or(s2);
}

DECORUM_APART State step(const Agent& a, std::int64_t now, const Event& e, const State& s) {
  State s2 = s;
  s2.out = List<Effect>{};
  if (s2.over) {
    if (prelude::is<Event::Ran>(e)) {
      const std::int64_t id = prelude::as<Event::Ran>(e).run;
      const Outcome& outcome = prelude::as<Event::Ran>(e).outcome;
      return on_ran(a, now, id, outcome, s2);
    }
    return s2;
  }
  State s3 = wane(now, overdue(a, now, absorb(a, now, e, expire(a, now, s2))));
  if (s3.over) {
    return s3;
  }
  State s4 = give_up(a, s3);
  return rest(
    a,
    now,
    drive(a, now, 3 * prelude::size(a.facts) + prelude::size(s4.receipts) + prelude::size(s4.wants) + 4, s4)
  );
}

}  // namespace decorum::core
