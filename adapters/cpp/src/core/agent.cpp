// Generated from core/ by `lake exe render`. Don't edit it.

#include "core/agent.hpp"

#include "core/order.hpp"

namespace decorum::core {

/// The text for the language `tongue`. `std::nullopt` stands for the agent's first language. If there is no text for
/// `tongue`, this returns the one in the first language.
static std::string rendering_pick(
  const std::optional<std::string>& tongue,
  const std::string& text,
  const List<Rendering>& also
) {
  return prelude::map_some(
    prelude::and_then(
      tongue,
      [&](const std::string& l) -> std::optional<Rendering> {
        return prelude::find(also, [&](const Rendering& r) { return r.language == l; });
      }
    ),
    [&](const Rendering& r) -> std::string { return r.text; }
  ).value_or(text);
}

std::string item_text_in(const Item& i, const std::optional<std::string>& tongue) {
  return rendering_pick(tongue, i.text, i.also);
}

std::string value_text_in(const Value& v, const std::optional<std::string>& tongue) {
  return rendering_pick(tongue, v.text, v.also);
}

bool value_reads(const Value& v, const std::string& text) {
  return v.text == text || prelude::any(v.also, [&](const Rendering& r) { return r.text == text; });
}

DECORUM_APART Value value_nothing(const std::string& text) {
  return Value{.data = "null", .text = text};
}

bool value_is_nothing(const Value& v) {
  return v.data == "null";
}

const Value& value_unseen() {
  static const Value it = Value{.data = "false", .text = "no"};
  return it;
}

DECORUM_APART Value item_value(const Item& i) {
  return Value{.data = i.data, .text = i.text, .number = i.number, .also = i.also};
}

bool trust_covers(Trust got, Trust need) {
  if (got == Trust::verified) {
    return true;
  }
  if (got == Trust::heard && need == Trust::verified) {
    return false;
  }
  if (got == Trust::heard) {
    return true;
  }
  if (got == Trust::assumed && need == Trust::assumed) {
    return true;
  }
  if (got == Trust::assumed) {
    return false;
  }
  prelude::unreachable();
}

bool test_passes(const Test& t, const Value& v) {
  if (prelude::is<Test::Holds>(t)) {
    return v.data != "false";
  } else if (prelude::is<Test::Known>(t)) {
    return true;
  } else if (const auto* it = prelude::get<Test::Is>(t)) {
    const std::string& data = it->data;
    return v.data == data;
  } else if (const auto* it = prelude::get<Test::IsNot>(t)) {
    const std::string& data = it->data;
    return v.data != data;
  } else if (const auto* it = prelude::get<Test::AtMost>(t)) {
    const std::int64_t limit = it->limit;
    return v.number.has_value() && *v.number <= limit;
  } else if (const auto* it = prelude::get<Test::AtLeast>(t)) {
    const std::int64_t limit = it->limit;
    return v.number.has_value() && limit <= *v.number;
  } else {
    prelude::unreachable();
  }
}

DECORUM_APART static List<Piece> line_or(const List<Piece>& line, const List<Piece>& other) {
  return line.empty() ? other : line;
}

DECORUM_APART static How how_reworded(const How& how, const Wording& w) {
  if (const auto* it = prelude::get<How::Run>(how)) {
    const Work& work = it->work;
    Work next = work;
    next.wait = line_or(w.wait, work.wait);
    next.done = line_or(w.done, work.done);
    next.unsure = line_or(w.unsure, work.unsure);
    return How{How::Run{.work = next}};
  } else if (const auto* it = prelude::get<How::Say>(how)) {
    const List<Piece>& line = it->line;
    return How{How::Say{.line = line_or(w.line, line)}};
  } else if (const auto* it = prelude::get<How::Confirm>(how)) {
    const List<Piece>& line = it->line;
    const bool button = it->button;
    return How{How::Confirm{.line = line_or(w.line, line), .button = button}};
  } else {
    return how;
  }
}

DECORUM_APART static Fact fact_reworded(const Fact& f, const Wording& w) {
  Fact next = f;
  next.how = how_reworded(f.how, w);
  next.optional = prelude::map_some(
    f.optional,
    [&](const std::string& text) -> std::string { return w.blank.value_or(text); }
  );
  return next;
}

DECORUM_APART Agent agent_in_tongue(const Agent& a, const Tongue& t) {
  Agent next = a;
  next.opening = t.opening.empty() ? a.opening : t.opening;
  next.facts = prelude::map(
    a.facts,
    [&](const Fact& f) -> Fact {
      return prelude::map_some(
        prelude::find(t.lines, [&](const Wording& w) { return w.fact == f.name; }),
        [&](const Wording& w) -> Fact { return fact_reworded(f, w); }
      ).value_or(f);
    }
  );
  next.fillers = t.fillers.empty() ? a.fillers : t.fillers;
  next.fallback = t.fallback.empty() ? a.fallback : t.fallback;
  return next;
}

DECORUM_APART std::optional<Fact> agent_find(const Agent& a, const std::string& name) {
  return prelude::find(a.facts, [&](const Fact& f) { return f.name == name; });
}

DECORUM_APART List<List<List<Need>>> fact_all_needs(const Fact& f) {
  if (prelude::is<How::Pick>(f.how)) {
    const std::string& list = prelude::as<How::Pick>(f.how).list;
    return prelude::append<List<List<Need>>>(
      List<List<List<Need>>>{List<List<Need>>{List<Need>{Need{.fact = list}}}},
      f.needs
    );
  }
  return f.needs;
}

DECORUM_APART List<std::string> fact_needed(const Fact& f) {
  return prelude::flat_map(
    fact_all_needs(f),
    [&](const List<List<Need>>& group) -> List<std::string> {
      return prelude::flat_map(
        group,
        [&](const List<Need>& way) -> List<std::string> {
          return prelude::map(way, [&](const Need& n) -> std::string { return n.fact; });
        }
      );
    }
  );
}

DECORUM_APART std::optional<std::string> fact_list(const Fact& f) {
  if (prelude::is<How::Pick>(f.how)) {
    const std::string& list = prelude::as<How::Pick>(f.how).list;
    return std::optional<std::string>(list);
  }
  return std::optional<std::string>();
}

bool fact_picks_from(const Fact& f, const std::string& fact) {
  if (prelude::is<How::Pick>(f.how)) {
    const std::string& list = prelude::as<How::Pick>(f.how).list;
    return list == fact;
  }
  return false;
}

DECORUM_APART std::optional<Work> fact_work(const Fact& f) {
  if (prelude::is<How::Run>(f.how)) {
    const Work& work = prelude::as<How::Run>(f.how).work;
    return std::optional<Work>(work);
  }
  return std::optional<Work>();
}

bool fact_acts(const Fact& f) {
  if (prelude::is<How::Run>(f.how)) {
    const Work& work = prelude::as<How::Run>(f.how).work;
    return work.act;
  }
  return false;
}

bool fact_away(const Fact& f) {
  if (prelude::is<How::Run>(f.how)) {
    const Work& w = prelude::as<How::Run>(f.how).work;
    return w.away;
  }
  return false;
}

bool fact_confirms(const Fact& f) {
  return prelude::is<How::Confirm>(f.how);
}

bool fact_button(const Fact& f) {
  if (prelude::is<How::Confirm>(f.how)) {
    const bool button = prelude::as<How::Confirm>(f.how).button;
    return button;
  }
  return false;
}

bool fact_open(const Fact& f) {
  return prelude::is<How::Ask>(f.how) || prelude::is<How::Infer>(f.how) || prelude::is<How::Pick>(f.how);
}

DECORUM_APART std::optional<Value> fact_blank(const Fact& f) {
  if (prelude::is<How::Ask>(f.how) ||
      prelude::is<How::Infer>(f.how)) {
    return prelude::map_some(f.optional, value_nothing);
  } else {
    return std::optional<Value>();
  }
}

DECORUM_APART std::optional<Value> agent_blank(const Agent& a, const Fact& f) {
  return prelude::map_some(fact_blank(f), [&](const Value& v) -> Value {
    Value next = v;
    next.also = prelude::filter_map(
      a.tongues,
      [&](const Tongue& t) -> std::optional<Rendering> {
        return prelude::map_some(
          prelude::and_then(
            prelude::find(t.lines, [&](const Wording& w) { return w.fact == f.name; }),
            [&](const Wording& w) -> std::optional<std::string> { return w.blank; }
          ),
          [&](const std::string& text) -> Rendering {
            return Rendering{.language = t.language, .text = text};
          }
        );
      }
    );
    return next;
  });
}

bool fact_guessed(const Fact& f) {
  return prelude::is<How::Infer>(f.how);
}

bool fact_supplied(const Fact& f) {
  return prelude::is<How::Given>(f.how);
}

bool fact_watched(const Fact& f) {
  return prelude::is<How::Watch>(f.how);
}

bool fact_drifts(const Fact& f) {
  return fact_supplied(f) && !f.chosen;
}

bool agent_is_act(const Agent& a, const std::string& fact) {
  std::optional<Fact> f = agent_find(a, fact);
  return f.has_value() && fact_acts(*f);
}

bool agent_is_away(const Agent& a, const std::string& fact) {
  std::optional<Fact> f = agent_find(a, fact);
  return f.has_value() && fact_away(*f);
}

bool agent_is_confirm(const Agent& a, const std::string& fact) {
  std::optional<Fact> f = agent_find(a, fact);
  return f.has_value() && fact_confirms(*f);
}

bool agent_is_open(const Agent& a, const std::string& fact) {
  std::optional<Fact> f = agent_find(a, fact);
  return f.has_value() && fact_open(*f);
}

/// Whether the user picks this from a list.
static bool fact_is_pick(const Fact& f) {
  return prelude::is<How::Pick>(f.how);
}

bool agent_is_pick(const Agent& a, const std::string& fact) {
  std::optional<Fact> f = agent_find(a, fact);
  return f.has_value() && fact_is_pick(*f);
}

DECORUM_APART List<std::string> agent_sways(const Agent& a, const std::string& pick) {
  std::optional<Fact> list = prelude::and_then(
    prelude::and_then(agent_find(a, pick), fact_list),
    [&](const std::string& name) -> std::optional<Fact> { return agent_find(a, name); }
  );
  return prelude::fold<List<std::string>>(
    prelude::map_some(list, fact_needed).value_or(List<std::string>{}),
    [&](const List<std::string>& all, const std::string& fact) -> List<std::string> {
      return agent_is_open(a, fact) && !prelude::contains(all, fact)
        ? prelude::append<std::string>(all, List<std::string>{fact})
        : all;
    },
    List<std::string>{}
  );
}

bool agent_wants_button(const Agent& a, const std::string& fact) {
  std::optional<Fact> f = agent_find(a, fact);
  return f.has_value() && fact_button(*f);
}

bool agent_leads(const Agent& a, std::int64_t fuel, const std::string& name, const std::string& fact) {
  return prelude::contains(agent_below(a, fuel, List<std::string>{}, List<std::string>{name}), fact);
}

DECORUM_APART List<std::string> agent_needed_by(const Agent& a, const std::string& name) {
  return prelude::map_some(
    agent_find(a, name),
    [&](const Fact& f) -> List<std::string> { return fact_needed(f); }
  ).value_or(List<std::string>{});
}

DECORUM_APART List<std::string> agent_below(
  const Agent& a,
  std::int64_t n,
  List<std::string> seen,
  List<std::string> names
) {
  while (true) {
    if (n == 0) {
      return seen;
    }
    std::int64_t fuel = n - 1;
    if (names.empty()) {
      return seen;
    }
    List<std::string> seen2 = prelude::append<std::string>(seen, names);
    std::tie(n, seen, names) = std::tuple<std::int64_t, List<std::string>, List<std::string>>(
      fuel,
      seen2,
      unseen(
        seen2,
        prelude::flat_map(
          names,
          [&](const std::string& n2) -> List<std::string> { return agent_needed_by(a, n2); }
        )
      )
    );
  }
}

std::int64_t agent_depth(const Agent& a) {
  return prelude::size(a.facts) + 1;
}

DECORUM_APART List<Links> agent_web(const Agent& a) {
  return prelude::map(
    a.facts,
    [&](const Fact& f) -> Links {
      return Links{
        .name = f.name,
        .needs = prelude::filter(
          agent_needed_by(a, f.name),
          [&](const std::string& n) { return agent_find(a, n).has_value(); }
        )
      };
    }
  );
}

bool lists(
  const List<std::pair<std::string, List<std::string>>>& found,
  const std::string& name,
  const std::string& fact
) {
  return name == fact ||
      prelude::contains(
        prelude::map_some(
          prelude::find(
            found,
            [&](const std::pair<std::string, List<std::string>>& x) { return x.first == name; }
          ),
          [&](const std::pair<std::string, List<std::string>>& x) -> List<std::string> { return x.second; }
        ).value_or(List<std::string>{}),
        fact
      );
}

DECORUM_APART List<std::pair<std::string, List<std::string>>> agent_reach(
  const Agent& a,
  const List<std::string>& facts
) {
  Order order = web_order(agent_web(a));
  if (order.left.empty()) {
    return prelude::fold<List<std::pair<std::string, List<std::string>>>>(
      order.names,
      [&](const List<std::pair<std::string, List<std::string>>>& found, const std::string& name) -> List<std::pair<std::string, List<std::string>>> {
        List<std::string> needs = agent_needed_by(a, name);
        return prelude::append<std::pair<std::string, List<std::string>>>(
          List<std::pair<std::string, List<std::string>>>{
            std::pair<std::string, List<std::string>>{
              name,
              prelude::filter(
                facts,
                [&](const std::string& fact) {
                  return prelude::any(needs, [&](const std::string& n) { return lists(found, n, fact); });
                }
              )
            }
          },
          found
        );
      },
      List<std::pair<std::string, List<std::string>>>{}
    );
  }
  return prelude::map(
    a.facts,
    [&](const Fact& f) -> std::pair<std::string, List<std::string>> {
      return std::pair<std::string, List<std::string>>{
        f.name,
        prelude::filter(
          facts,
          [&](const std::string& fact) { return agent_leads(a, agent_depth(a), f.name, fact); }
        )
      };
    }
  );
}

DECORUM_APART List<std::string> agent_alerts(const Agent& a) {
  return prelude::filter(
    a.always,
    [&](const std::string& w) {
      return prelude::any(
        a.facts,
        [&](const Fact& f) { return fact_watched(f) && agent_leads(a, agent_depth(a), w, f.name); }
      );
    }
  );
}

/// The names of all lookups that aren't secret. These are out of date after an act, unless it lists its own
/// `changes`.
DECORUM_APART static List<std::string> agent_visible(const Agent& a) {
  return prelude::map(
    prelude::filter(
      a.facts,
      [&](const Fact& f) { return fact_work(f).has_value() && !fact_acts(f) && !f.secret; }
    ),
    [&](const Fact& f) -> std::string { return f.name; }
  );
}

DECORUM_APART List<std::string> work_outdates(const Work& w, const Agent& a) {
  return prelude::value_or(w.changes, [&] { return agent_visible(a); });
}

/// Whether this matters to the user: they can ask for it, it's in `always` and isn't an act, or it's
/// reference text that needs something.
static bool fact_shows(const Fact& f, const Agent& a) {
  if (prelude::is<How::Know>(f.how)) {
    return !f.needs.empty();
  }
  return prelude::contains(a.can, f.name) || (prelude::contains(a.always, f.name) && !fact_acts(f));
}

bool agent_quiet(const Agent& a, const std::string& fact) {
  return prelude::any(
        a.always,
        [&](const std::string& w) { return agent_is_act(a, w) && agent_leads(a, agent_depth(a), w, fact); }
      ) &&
      !prelude::any(
        a.facts,
        [&](const Fact& f) { return fact_shows(f, a) && agent_leads(a, agent_depth(a), f.name, fact); }
      );
}

bool agent_is_secret(const Agent& a, const std::string& fact) {
  std::optional<Fact> f = agent_find(a, fact);
  return !f.has_value() || f->secret;
}

}  // namespace decorum::core
