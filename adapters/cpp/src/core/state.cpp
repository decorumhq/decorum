// Generated from core/ by `lake exe render`. Don't edit it.

#include "core/state.hpp"

#include "core/order.hpp"
#include "core/agent.hpp"

namespace decorum::core {

static List<Input> roots_among(
  const Agent& a,
  const List<std::pair<std::string, List<Input>>>& found,
  const List<Input>& inputs
);
static List<std::pair<std::string, List<Input>>> add_roots(
  const Agent& a,
  const List<Known>& live,
  const List<std::pair<std::string, List<Input>>>& found,
  const std::string& fact
);
static List<std::pair<std::string, List<Input>>> roots_within(
  const Agent& a,
  const List<Known>& live,
  std::int64_t n
);

bool turn_answers(const Turn& t, std::int64_t turn) {
  return t.who == Speaker::person && !t.plain.empty() && turn < t.id && turn <= t.seen.value_or(turn);
}

bool turn_is_of(const Turn& t, std::int64_t call) {
  return t.id == call && t.own;
}

bool question_is_about(const Question& q, const std::string& fact) {
  return prelude::any(
    prelude::append<Input>(q.inputs, q.roots),
    [&](const Input& i) { return i.fact == fact; }
  );
}

bool thought_held(const Thought& t) {
  return t.guess.has_value() || (t.question.has_value() && !t.reading.has_value());
}

bool state_hushed(const State& s) {
  return s.person || s.gone.has_value();
}

bool question_replied(const Question& q, const State& s) {
  return prelude::any(s.talk, [&](const Turn& t) { return turn_answers(t, q.turn); });
}

bool aside_telling(const Aside& x, const State& s) {
  const std::optional<std::int64_t> id = x.turn;
  return id.has_value() &&
      prelude::any(s.talk, [&](const Turn& t) { return t.id == *id && t.hearing == Hearing::saying; });
}

bool aside_told(const Aside& x, const State& s) {
  return x.turn.has_value() && !aside_telling(x, s);
}

bool state_knows(const State& s, const std::string& fact, const std::string& reason, bool telling) {
  std::optional<Failure> x = prelude::find(
    prelude::reverse(s.failures),
    [&](const Failure& x2) { return x2.fact == fact && x2.reason == reason; }
  );
  return x.has_value() &&
      prelude::any(
        s.admitted,
        [&](const Admission& y) {
          return y.run == x->id &&
              (telling ||
              !prelude::any(
                s.talk,
                [&](const Turn& t) { return t.id == y.turn && t.hearing == Hearing::saying; }
              ));
        }
      );
}

bool state_worded(const State& s, const std::string& fact, const std::string& reason) {
  std::optional<Failure> x = prelude::find(
    prelude::reverse(s.failures),
    [&](const Failure& x2) { return x2.fact == fact && x2.reason == reason; }
  );
  return x.has_value() && x->worded;
}

DECORUM_APART std::optional<Failure> state_turned_down(const State& s, const std::string& fact) {
  std::optional<Known> found = prelude::find(s.known, [&](const Known& k) { return k.fact == fact; });
  if (!found.has_value()) {
    return std::optional<Failure>();
  }
  const Known& k = *found;
  return !k.spent
    ? std::optional<Failure>()
    : prelude::find(
      prelude::reverse(s.failures),
      [&](const Failure& x) { return prelude::contains(x.stale, fact) && k.turn <= x.id; }
    );
}

DECORUM_APART std::optional<Known> look(const List<Known>& known, const std::string& fact) {
  std::optional<Known> found = prelude::find(known, [&](const Known& k) { return k.fact == fact; });
  if (!found.has_value()) {
    return std::optional<Known>();
  }
  const Known& k = *found;
  return k.inputs.empty()
    ? k.spent ? std::optional<Known>() : std::optional<Known>(k)
    : prelude::find(counting(known), [&](const Known& x) { return x.fact == fact; });
}

/// Whether an entry counts, if `live` has everything that counts among its inputs.
static bool known_counts(const Known& k, const List<Known>& live) {
  return !k.spent &&
      prelude::all(k.inputs, [&](const Input& i) {
        std::optional<Known> found = prelude::find(live, [&](const Known& x) { return x.fact == i.fact; });
        if (found.has_value()) {
          const Known& x = *found;
          return x.value.data == i.value.data;
        }
        return k.firm;
      });
}

/// The facts in the notebook, and which others in it each of them was made from. The oldest come first.
DECORUM_APART static List<Links> origins(const List<Known>& known) {
  return prelude::map(prelude::reverse(known), [&](const Known& k) -> Links {
    List<Input> inputs = prelude::map_some(
      prelude::find(known, [&](const Known& x) { return x.fact == k.fact; }),
      [&](const Known& x) -> List<Input> { return x.inputs; }
    ).value_or(List<Input>{});
    return Links{
      .name = k.fact,
      .needs = prelude::filter(
        prelude::map(inputs, [&](const Input& i) -> std::string { return i.fact; }),
        [&](const std::string& fact) {
          return prelude::any(known, [&](const Known& x) { return x.fact == fact; });
        }
      )
    };
  });
}

/// Adds the entry for `fact` to `live` if it counts.
DECORUM_APART static List<Known> add_live(
  const List<Known>& known,
  const List<Known>& live,
  const std::string& fact
) {
  std::optional<Known> found = prelude::find(known, [&](const Known& k) { return k.fact == fact; });
  if (found.has_value()) {
    const Known& k = *found;
    return known_counts(k, live) ? prelude::append<Known>(List<Known>{k}, live) : live;
  }
  return live;
}

/// Checks all entries, given the ones that counted so far.
DECORUM_APART static List<Known> recount(const List<Known>& known, const List<Known>& live) {
  return prelude::filter(
    prelude::filter_map(
      known,
      [&](const Known& k) -> std::optional<Known> {
        return prelude::find(known, [&](const Known& x) { return x.fact == k.fact; });
      }
    ),
    [&](const Known& k) { return known_counts(k, live); }
  );
}

DECORUM_APART List<Known> counting(const List<Known>& known) {
  Order order = web_order(origins(known));
  return order.left.empty()
    ? prelude::fold<List<Known>>(
      order.names,
      [&](const List<Known>& live, const std::string& fact) -> List<Known> {
        return add_live(known, live, fact);
      },
      List<Known>{}
    )
    : recount(
      known,
      prelude::fold<List<Known>>(
        known,
        [&](const List<Known>& live, const Known&) -> List<Known> { return recount(known, live); },
        List<Known>{}
      )
    );
}

DECORUM_APART std::optional<Known> stated(const List<Known>& known, const std::string& fact) {
  std::optional<Known> value = look(known, fact);
  if (value.has_value()) {
    const Known& k = *value;
    return value_is_nothing(k.value) ? std::optional<Known>() : std::optional<Known>(k);
  }
  return std::optional<Known>();
}

/// The language that the user speaks, or `std::nullopt` if that's the agent's first language.
DECORUM_APART static std::optional<Tongue> agent_tongue(const Agent& a, const List<Known>& known) {
  return prelude::and_then(
    prelude::and_then(
      a.language,
      [&](const std::string& l) -> std::optional<Known> { return look(known, l); }
    ),
    [&](const Known& k) -> std::optional<Tongue> {
      return prelude::find(a.tongues, [&](const Tongue& t) { return t.language == k.value.data; });
    }
  );
}

DECORUM_APART std::optional<std::string> agent_spoken(const Agent& a, const List<Known>& known) {
  return prelude::map_some(
    agent_tongue(a, known),
    [&](const Tongue& t) -> std::string { return t.language; }
  );
}

DECORUM_APART Agent agent_speaking(const Agent& a, const List<Known>& known) {
  std::optional<Tongue> value = agent_tongue(a, known);
  if (value.has_value()) {
    const Tongue& t = *value;
    return agent_in_tongue(a, t);
  }
  return a;
}

DECORUM_APART List<Known> learn(const List<Known>& known, const Known& k) {
  return prelude::append<Known>(
    List<Known>{k},
    prelude::filter(known, [&](const Known& other) { return other.fact != k.fact; })
  );
}

DECORUM_APART List<Known> forget(const List<Known>& known, const List<std::string>& facts) {
  return prelude::filter(known, [&](const Known& k) { return !prelude::contains(facts, k.fact); });
}

DECORUM_APART List<Known> retire(const List<Known>& known, const List<std::string>& facts) {
  return prelude::map(known, [&](const Known& k) -> Known {
    if (prelude::contains(facts, k.fact)) {
      Known next = k;
      next.spent = true;
      return next;
    }
    return k;
  });
}

bool current(const List<Input>& inputs, const List<Known>& known) {
  if (inputs.empty()) {
    return true;
  }
  List<Known> live = counting(known);
  return prelude::all(inputs, [&](const Input& i) {
    std::optional<Known> found = prelude::find(live, [&](const Known& k) { return k.fact == i.fact; });
    if (found.has_value()) {
      const Known& k = *found;
      return k.value.data == i.value.data;
    }
    return false;
  });
}

bool undisturbed(const List<Input>& inputs, const List<Known>& known) {
  return prelude::all(inputs, [&](const Input& i) {
    std::optional<Known> value = look(known, i.fact);
    if (value.has_value()) {
      const Known& k = *value;
      return k.value.data == i.value.data;
    }
    return true;
  });
}

DECORUM_APART List<std::string> line_facts(const List<Piece>& line) {
  return prelude::flat_map(line, [&](const Piece& p) -> List<std::string> {
    if (prelude::is<Piece::Value>(p)) {
      const List<std::string>& facts = prelude::as<Piece::Value>(p).facts;
      return facts;
    }
    if (prelude::is<Piece::Words>(p)) {
      return List<std::string>{};
    }
    prelude::unreachable();
  });
}

/// The facts whose values are mentioned in the question of a `confirm` fact.
DECORUM_APART static List<std::string> fact_named(const Fact& f) {
  if (prelude::is<How::Confirm>(f.how)) {
    const List<Piece>& line = prelude::as<How::Confirm>(f.how).line;
    return line_facts(line);
  }
  return List<std::string>{};
}

bool question_outdated(const Agent& a, const Question& q, const List<Known>& known) {
  List<std::string> named = prelude::map_some(
    agent_find(a, q.fact),
    [&](const Fact& f) -> List<std::string> { return fact_named(f); }
  ).value_or(List<std::string>{});
  return !undisturbed(
    prelude::filter(q.inputs, [&](const Input& i) { return prelude::contains(named, i.fact); }),
    known
  );
}

bool fact_lapsed(const Fact& f, const List<Known>& known) {
  std::optional<Known> found = prelude::find(known, [&](const Known& k) { return k.fact == f.name; });
  if (!found.has_value()) {
    return false;
  }
  const Known& k = *found;
  return !current(
    prelude::filter(k.inputs, [&](const Input& i) { return !fact_picks_from(f, i.fact); }),
    known
  );
}

bool fact_used(const Fact& f, const Value& value, const State& s) {
  return prelude::any(
        s.deeds,
        [&](const Deed& d) {
          return prelude::any(
            d.inputs,
            [&](const Input& i) { return i.fact == f.name && i.value.data == value.data; }
          );
        }
      ) ||
      prelude::any(
        s.known,
        [&](const Known& k) { return k.fact == f.name && k.spent && k.value.data == value.data; }
      );
}

bool recalls(const Agent& a, const State& s, const std::string& fact) {
  return prelude::map_some(
        agent_find(a, fact),
        [&](const Fact& f) { return !f.lasts.has_value() && !fact_lapsed(f, s.known); }
      ).value_or(false) &&
      !prelude::any(s.deeds, [&](const Deed& d) { return agent_leads(a, agent_depth(a), d.fact, fact); }) &&
      !prelude::any(s.known, [&](const Known& k) { return k.fact == fact && k.spent; });
}

bool need_holds(const Need& n, const List<Known>& known) {
  std::optional<Known> value = look(known, n.fact);
  if (value.has_value()) {
    const Known& k = *value;
    return trust_covers(k.trust, n.trust) && test_passes(n.test, k.value);
  }
  return false;
}

bool fact_ready(const Fact& f, const List<Known>& known) {
  if (fact_all_needs(f).empty()) {
    return true;
  }
  List<Known> live = counting(known);
  return prelude::all(
    fact_all_needs(f),
    [&](const List<List<Need>>& group) {
      return prelude::any(
        group,
        [&](const List<Need>& way) {
          return prelude::all(way, [&](const Need& n) { return need_holds_in(n, live); });
        }
      );
    }
  );
}

bool need_holds_in(const Need& n, const List<Known>& live) {
  std::optional<Known> found = prelude::find(live, [&](const Known& k) { return k.fact == n.fact; });
  if (found.has_value()) {
    const Known& k = *found;
    return trust_covers(k.trust, n.trust) && test_passes(n.test, k.value);
  }
  return false;
}

/// Removes repeated facts and keeps the first of each.
DECORUM_APART static List<Input> distinct(const List<Input>& inputs) {
  return prelude::fold<List<Input>>(
    inputs,
    [&](const List<Input>& all, const Input& i) -> List<Input> {
      return prelude::any(all, [&](const Input& x) { return x.fact == i.fact; })
        ? all
        : prelude::append<Input>(all, List<Input>{i});
    },
    List<Input>{}
  );
}

DECORUM_APART List<Input> fact_gather(const Fact& f, const List<Known>& known) {
  if (fact_all_needs(f).empty()) {
    return List<Input>{};
  }
  List<Known> live = counting(known);
  return distinct(
    prelude::flat_map(
      fact_all_needs(f),
      [&](const List<List<Need>>& group) -> List<Input> {
        return prelude::flat_map(
          prelude::filter(
            group,
            [&](const List<Need>& way) {
              return prelude::all(way, [&](const Need& n) { return need_holds_in(n, live); });
            }
          ),
          [&](const List<Need>& way) -> List<Input> {
            return prelude::filter_map(
              way,
              [&](const Need& n) -> std::optional<Input> {
                return prelude::map_some(
                  prelude::find(live, [&](const Known& k) { return k.fact == n.fact; }),
                  [&](const Known& k) -> Input {
                    return Input{.fact = k.fact, .value = k.value, .trust = k.trust};
                  }
                );
              }
            );
          }
        );
      }
    )
  );
}

bool need_met_by(const Need& n, const List<Input>& inputs) {
  return prelude::any(
    inputs,
    [&](const Input& i) {
      return i.fact == n.fact && trust_covers(i.trust, n.trust) && test_passes(n.test, i.value);
    }
  );
}

bool fact_met_by(const Fact& f, const List<Input>& inputs) {
  return prelude::all(
    fact_all_needs(f),
    [&](const List<List<Need>>& group) {
      return prelude::any(
        group,
        [&](const List<Need>& way) {
          return prelude::all(way, [&](const Need& n) { return need_met_by(n, inputs); });
        }
      );
    }
  );
}

DECORUM_APART List<Input> agreed(const Agent& a, const List<Known>& known, const List<Input>& inputs) {
  List<Input> yeses = prelude::filter(inputs, [&](const Input& i) { return agent_is_confirm(a, i.fact); });
  return prelude::filter(
    inputs,
    [&](const Input& i) {
      return prelude::all(
        yeses,
        [&](const Input& yes) {
          return yes.fact == i.fact ||
              prelude::any(
                prelude::map_some(
                  look(known, yes.fact),
                  [&](const Known& k) -> List<Input> { return k.inputs; }
                ).value_or(List<Input>{}),
                [&](const Input& x) { return x.fact == i.fact; }
              );
        }
      );
    }
  );
}

DECORUM_APART List<Input> roots_of(
  const Agent& a,
  const List<Known>& known,
  std::int64_t fuel,
  const List<Input>& inputs
) {
  if (fuel == 0) {
    return List<Input>{};
  }
  Order order = web_order(origins(known));
  List<Known> live = counting(known);
  if (order.left.empty() && prelude::size(order.names) < fuel) {
    return roots_among(
      a,
      prelude::fold<List<std::pair<std::string, List<Input>>>>(
        order.names,
        [&](const List<std::pair<std::string, List<Input>>>& found, const std::string& fact) -> List<std::pair<std::string, List<Input>>> {
          return add_roots(a, live, found, fact);
        },
        List<std::pair<std::string, List<Input>>>{}
      ),
      inputs
    );
  }
  return roots_among(a, roots_within(a, live, prelude::minus(fuel, 1)), inputs);
}

/// What `roots_of` gives for these inputs if `found` has what it gives for the inputs of each of them.
DECORUM_APART static List<Input> roots_among(
  const Agent& a,
  const List<std::pair<std::string, List<Input>>>& found,
  const List<Input>& inputs
) {
  return distinct(
    prelude::flat_map(
      inputs,
      [&](const Input& i) -> List<Input> {
        return prelude::append<Input>(
          prelude::map_some(
            agent_find(a, i.fact),
            [&](const Fact& f) { return fact_open(f) || fact_supplied(f); }
          ).value_or(false)
            ? List<Input>{i}
            : List<Input>{},
          prelude::map_some(
            prelude::find(
              found,
              [&](const std::pair<std::string, List<Input>>& x) { return x.first == i.fact; }
            ),
            [&](const std::pair<std::string, List<Input>>& x) -> List<Input> { return x.second; }
          ).value_or(List<Input>{})
        );
      }
    )
  );
}

DECORUM_APART static List<std::pair<std::string, List<Input>>> add_roots(
  const Agent& a,
  const List<Known>& live,
  const List<std::pair<std::string, List<Input>>>& found,
  const std::string& fact
) {
  return prelude::append<std::pair<std::string, List<Input>>>(
    List<std::pair<std::string, List<Input>>>{
      std::pair<std::string, List<Input>>{
        fact,
        roots_among(
          a,
          found,
          prelude::map_some(
            prelude::find(live, [&](const Known& k) { return k.fact == fact; }),
            [&](const Known& k) -> List<Input> { return k.inputs; }
          ).value_or(List<Input>{})
        )
      }
    },
    found
  );
}

/// The roots of everything in `live`, if entries were made from each other in a circle.
DECORUM_APART static List<std::pair<std::string, List<Input>>> roots_within(
  const Agent& a,
  const List<Known>& live,
  std::int64_t n
) {
  if (n == 0) {
    return List<std::pair<std::string, List<Input>>>{};
  }
  std::int64_t fuel = n - 1;
  List<std::pair<std::string, List<Input>>> found = roots_within(a, live, fuel);
  return prelude::map(
    live,
    [&](const Known& k) -> std::pair<std::string, List<Input>> {
      return std::pair<std::string, List<Input>>{k.fact, roots_among(a, found, k.inputs)};
    }
  );
}

static std::string piece_fill(
  const Piece& p,
  const std::optional<std::string>& tongue,
  const List<Input>& inputs
) {
  if (prelude::is<Piece::Words>(p)) {
    const std::string& text = prelude::as<Piece::Words>(p).text;
    return text;
  }
  if (prelude::is<Piece::Value>(p)) {
    const List<std::string>& facts = prelude::as<Piece::Value>(p).facts;
    List<std::string> texts = prelude::filter_map(
      facts,
      [&](const std::string& fact) -> std::optional<std::string> {
        return prelude::map_some(
          prelude::find(inputs, [&](const Input& i) { return i.fact == fact; }),
          [&](const Input& i) -> std::string { return value_text_in(i.value, tongue); }
        );
      }
    );
    return texts.empty() ? "…" : prelude::join(texts, ", ");
  }
  prelude::unreachable();
}

std::string fill(
  const std::optional<std::string>& tongue,
  const List<Piece>& line,
  const List<Input>& inputs
) {
  return prelude::fold<std::string>(
    line,
    [&](const std::string& text, const Piece& piece) -> std::string {
      return prelude::cat(text, piece_fill(piece, tongue, inputs));
    },
    ""
  );
}

DECORUM_APART List<Piece> gist(const List<Piece>& line) {
  Split split = prelude::fold<Split>(
    line,
    [&](const Split& s, const Piece& piece) -> Split {
      List<Piece> seen = prelude::append<Piece>(s.seen, List<Piece>{piece});
      if (prelude::is<Piece::Words>(piece)) {
        Split next = s;
        next.seen = seen;
        return next;
      }
      if (prelude::is<Piece::Value>(piece)) {
        return Split{.seen = seen, .kept = seen};
      }
      prelude::unreachable();
    },
    Split{}
  );
  return split.kept.empty() ? line : split.kept;
}

bool quoted(const List<Turn>& talk, std::int64_t first, const std::string& quote) {
  List<Turn> theirs = prelude::filter(
    talk,
    [&](const Turn& t) { return t.who == Speaker::person && first <= t.id && !t.plain.empty(); }
  );
  return !quote.empty() &&
      prelude::has(
        prelude::cat(
          " ",
          prelude::join(prelude::map(theirs, [&](const Turn& t) -> std::string { return t.plain; }), " "),
          " "
        ),
        prelude::cat(" ", quote, " ")
      );
}

bool state_said_before(
  const State& s,
  const std::string& fact,
  const Value& value,
  const std::string& quote
) {
  std::optional<Failure> value2 = state_turned_down(s, fact);
  if (value2.has_value()) {
    const Failure& x = *value2;
    return prelude::any(
          s.known,
          [&](const Known& k) { return k.fact == fact && k.value.data == value.data; }
        ) &&
        quoted(s.talk, 0, quote) &&
        !quoted(s.talk, x.id, quote);
  }
  return false;
}

}  // namespace decorum::core
