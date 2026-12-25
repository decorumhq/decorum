// Generated from core/ by `lake exe render`. Don't edit it.

#include "core/plan.hpp"

#include "core/order.hpp"
#include "core/agent.hpp"
#include "core/state.hpp"

namespace decorum::core {

static List<Links> agent_open_web(
  const Agent& a,
  const List<Known>& live,
  std::int64_t n,
  List<Links> web,
  List<std::string> names
);
static List<Todo> steps_in(const List<std::pair<std::string, List<Todo>>>& found, const std::string& name);
static List<Todo> steps_for(
  const Agent& a,
  const State& s,
  const List<Known>& live,
  const List<std::pair<std::string, List<std::string>>>& reach,
  const List<std::pair<std::string, List<Todo>>>& found,
  const std::string& name
);
static List<Todo> distinct_steps(const List<Todo>& steps);
static List<std::pair<std::string, List<Todo>>> steps_for_all(
  const Agent& a,
  const State& s,
  const List<Known>& live,
  const List<std::pair<std::string, List<std::string>>>& reach,
  const List<std::string>& names,
  const List<std::pair<std::string, List<Todo>>>& found
);
static List<std::pair<std::string, List<std::string>>> reach_for(
  const Agent& a,
  const State& s,
  const List<std::string>& names
);

bool todo_is_stuck(const Todo& todo2) {
  return prelude::is<Todo::Stuck>(todo2);
}

bool todo_is_ready(const Todo& todo2) {
  return prelude::is<Todo::Start>(todo2) || prelude::is<Todo::Skip>(todo2);
}

bool todo_is_fix(const Todo& todo2) {
  return prelude::is<Todo::Fix>(todo2);
}

/// Whether this can only continue if a known value changes or if the application supplies something.
static bool todo_is_detour(const Todo& todo2) {
  return prelude::is<Todo::Fix>(todo2) || prelude::is<Todo::Outside>(todo2);
}

/// The fact that the model has to ask for, if this is a step for the model.
DECORUM_APART static std::optional<std::string> todo_asks(const Todo& todo2) {
  if (const auto* it = prelude::get<Todo::Ask>(todo2)) {
    const std::string& fact = it->fact;
    return std::optional<std::string>(fact);
  } else if (const auto* it = prelude::get<Todo::Outside>(todo2)) {
    const std::string& fact = it->fact;
    return std::optional<std::string>(fact);
  } else if (const auto* it = prelude::get<Todo::Fix>(todo2)) {
    const std::string& fact = it->fact;
    return std::optional<std::string>(fact);
  } else {
    return std::optional<std::string>();
  }
}

/// The fact that is missing, if the engine can't get it by itself.
DECORUM_APART static std::optional<std::string> todo_lacks(const Todo& todo2) {
  if (const auto* it = prelude::get<Todo::Ask>(todo2)) {
    const std::string& fact = it->fact;
    return std::optional<std::string>(fact);
  } else if (const auto* it = prelude::get<Todo::Outside>(todo2)) {
    const std::string& fact = it->fact;
    return std::optional<std::string>(fact);
  } else if (const auto* it = prelude::get<Todo::Fix>(todo2)) {
    const std::string& fact = it->fact;
    return std::optional<std::string>(fact);
  } else if (const auto* it = prelude::get<Todo::Stuck>(todo2)) {
    const std::string& fact = it->fact;
    return std::optional<std::string>(fact);
  } else {
    return std::optional<std::string>();
  }
}

bool fact_holds(const Fact& f, const State& s) {
  if (prelude::is<How::Know>(f.how)) {
    return fact_ready(f, s.known);
  }
  return look(s.known, f.name).has_value();
}

DECORUM_APART List<Input> lasting(const Agent& a, const List<Input>& roots) {
  return prelude::filter(
    roots,
    [&](const Input& i) {
      return !prelude::map_some(
        agent_find(a, i.fact),
        [&](const Fact& f) { return fact_drifts(f); }
      ).value_or(false);
    }
  );
}

/// Whether this "no" still applies to the current values. A lookup can have another result as soon as any of
/// its inputs has changed. But an act isn't tried again because a lookup or the application now says something
/// else.
static bool failure_stands(const Failure& x, const Agent& a, const Work& w, const List<Known>& known) {
  return !x.broke && !x.again && current(w.act ? lasting(a, x.roots) : x.inputs, known);
}

/// The step for a fact that is known but doesn't meet the need. `text` is its value in the language that the
/// user speaks.
DECORUM_APART static Todo fact_unfit(const Fact& f, const Value& v, const std::string& text) {
  if (fact_open(f)) {
    return Todo{Todo::Fix{
      .fact = f.name,
      .reason = f.secret ? "that will not do" : prelude::cat("it cannot be ", text)
    }};
  }
  return Todo{Todo::Stuck{
    .fact = f.name,
    .reason = f.secret
      ? "it is not what it has to be"
      : !fact_watched(f)
        ? prelude::cat("it is ", text)
        : v.data == "false"
          ? "nothing that they have said shows it"
          : "they have said so, and it has to wait as long as that is so"
  }};
}

bool refused_line(const Agent& a, const Fact& f, const State& s) {
  return prelude::any(
    s.declined,
    [&](const Question& q) { return q.fact == f.name && current(lasting(a, q.roots), s.known); }
  );
}

bool worn_line(const Agent& a, const Fact& f, const State& s) {
  return 3 <=
      prelude::size(
        prelude::filter(
          s.asked,
          [&](const Question& q) { return q.fact == f.name && current(lasting(a, q.roots), s.known); }
        )
      );
}

/// What still has to happen until the user has heard a line and, if it's a question, has said yes to it.
DECORUM_APART static List<Todo> todo_line(const Agent& a, const Fact& f, const State& s) {
  if (prelude::any(
    s.talk,
    [&](const Turn& t) {
      return t.line == std::optional<std::string>(f.name) && t.hearing == Hearing::saying;
    }
  )) {
    return List<Todo>{Todo{Todo::Busy{.fact = f.name}}};
  }
  if (s.question.has_value() && s.question->fact == f.name && !question_outdated(a, *s.question, s.known)) {
    return List<Todo>{Todo{Todo::Busy{.fact = f.name}}};
  }
  if (fact_confirms(f) && refused_line(a, f, s)) {
    return List<Todo>{Todo{Todo::Stuck{.fact = f.name, .reason = "they said no"}}};
  }
  return fact_confirms(f) && worn_line(a, f, s)
    ? List<Todo>{Todo{Todo::Stuck{.fact = f.name, .reason = "we asked three times and got no clear answer"}}}
    : List<Todo>{Todo{Todo::Tell{.fact = f.name}}};
}

bool running(const Fact& f, const State& s) {
  return prelude::any(
    s.runs,
    [&](const Run& r) {
      return r.fact == f.name && !r.aside && !r.late && (fact_acts(f) || current(r.inputs, s.known));
    }
  );
}

std::int64_t attempts(const Fact& f, const Work& w, bool aside, const State& s) {
  List<Failure> failed = prelude::filter(
    s.failures,
    [&](const Failure& x) { return x.fact == f.name && !x.free; }
  );
  if (w.tries.has_value()) {
    return prelude::size(failed) +
        prelude::size(prelude::filter(s.runs, [&](const Run& r) { return r.fact == f.name && !r.late; }));
  }
  return prelude::size(
    prelude::filter(failed, [&](const Failure& x) { return x.broke && (aside || !x.aside); })
  );
}

std::int64_t work_limit_of_tries(const Work& w) {
  return w.tries.value_or(3);
}

/// Why a lookup or an act can't start because of earlier failures. Empty if it can.
DECORUM_APART static List<Todo> blocked(const Agent& a, const Fact& f, const Work& w, const State& s) {
  List<Failure> failed = prelude::filter(s.failures, [&](const Failure& x) { return x.fact == f.name; });
  List<Failure> counted = prelude::filter(failed, [&](const Failure& x) { return !x.free; });
  if (w.act && prelude::any(failed, [&](const Failure& x) { return x.broke; })) {
    return List<Todo>{
      Todo{Todo::Stuck{
        .fact = f.name,
        .reason = prelude::cat(
          "something went wrong while it was being done, and nobody can tell whether it was done or not. ",
          w.unsure.empty() ? "Say exactly that. " : "They have been told. ",
          "It must not be done again"
        )
      }}
    };
  }
  if (work_limit_of_tries(w) <= attempts(f, w, false, s)) {
    if (prelude::size(counted) < work_limit_of_tries(w)) {
      return List<Todo>{Todo{Todo::Busy{.fact = f.name}}};
    }
    return List<Todo>{
      Todo{Todo::Stuck{
        .fact = f.name,
        .reason = prelude::cat(
          prelude::map_some(
            prelude::last(counted),
            [&](const Failure& x) -> std::string { return prelude::cat(x.reason, ", and"); }
          ).value_or("it did not work out, and"),
          " it cannot be tried again in this conversation"
        )
      }}
    };
  }
  std::optional<Failure> found = prelude::find(
    failed,
    [&](const Failure& x) { return failure_stands(x, a, w, s.known); }
  );
  if (found.has_value()) {
    const Failure& x = *found;
    return List<Todo>{Todo{Todo::Fix{.fact = f.name, .reason = x.reason}}};
  }
  return List<Todo>{};
}

/// Why there's nothing to plan for a lookup or an act: it's running, or it can't be done. Empty if there is
/// something to plan.
DECORUM_APART static List<Todo> settled_work(const Agent& a, const Fact& f, const State& s) {
  if (prelude::is<How::Run>(f.how)) {
    const Work& w = prelude::as<How::Run>(f.how).work;
    return running(f, s) ? List<Todo>{Todo{Todo::Busy{.fact = f.name}}} : blocked(a, f, w, s);
  }
  return List<Todo>{};
}

/// Whether nothing more will come from the user, because they've left or are about to, and everything they
/// said has been noted.
static bool silenced(const State& s) {
  return (s.gone.has_value() || s.leaving) && !s.unread && !s.thought.has_value() && s.refused.empty() &&
      s.hints.empty();
}

/// Whether the engine continues without this fact. It has to be optional. Then it's skipped if the model
/// never asks for it, if the user has left it out, if nothing more will come from the user, or if they've been
/// asked for it twice.
static bool skipped(const Fact& f, const State& s) {
  return fact_blank(f).has_value() &&
      (f.unasked || fact_guessed(f) || prelude::contains(s.waived, f.name) || silenced(s) ||
      (!s.unread && !prelude::contains(s.sought, f.name) &&
      2 <= prelude::size(prelude::filter(s.begged, [&](const std::string& x) { return x == f.name; }))));
}

/// The last step for `f`, once everything it needs is known.
DECORUM_APART static List<Todo> final_step(const Agent& a, const Fact& f, const State& s) {
  if (skipped(f, s)) {
    return List<Todo>{Todo{Todo::Skip{.fact = f.name}}};
  }
  if (prelude::is<How::Ask>(f.how) ||
      prelude::is<How::Infer>(f.how) ||
      prelude::is<How::Pick>(f.how)) {
    return List<Todo>{Todo{Todo::Ask{.fact = f.name}}};
  } else if (prelude::is<How::Run>(f.how)) {
    return List<Todo>{Todo{Todo::Start{.fact = f.name}}};
  } else if (prelude::is<How::Say>(f.how) ||
      prelude::is<How::Confirm>(f.how)) {
    return todo_line(a, f, s);
  } else if (prelude::is<How::Know>(f.how)) {
    return List<Todo>{};
  } else if (prelude::is<How::Given>(f.how)) {
    return List<Todo>{Todo{Todo::Outside{.fact = f.name}}};
  } else if (prelude::is<How::Watch>(f.how)) {
    return List<Todo>{Todo{Todo::Stuck{.fact = f.name, .reason = "nothing that they have said shows it"}}};
  } else {
    prelude::unreachable();
  }
}

/// The steps of the first way that is open. If there is none, these are the steps of the first way that isn't
/// stuck, or else of the first one. This way, the user isn't asked to change what they've said while another way
/// works.
DECORUM_APART static List<Todo> best_way(const std::string& name, const List<List<Todo>>& ways) {
  std::optional<List<Todo>> found = prelude::find(
    ways,
    [&](const List<Todo>& way) {
      return !prelude::any(way, [&](const Todo& t) { return todo_is_stuck(t) || todo_is_detour(t); });
    }
  );
  if (found.has_value()) {
    const List<Todo>& way = *found;
    return way;
  }
  std::optional<List<Todo>> found2 = prelude::find(
    ways,
    [&](const List<Todo>& way) { return !prelude::any(way, todo_is_stuck); }
  );
  if (found2.has_value()) {
    const List<Todo>& way = *found2;
    return way;
  }
  return prelude::value_or(
    prelude::first(ways),
    [&] { return List<Todo>{Todo{Todo::Stuck{.fact = name, .reason = "it can never be done"}}}; }
  );
}

DECORUM_APART List<Todo> plan(const Agent& a, const State& s, const std::string& name) {
  List<Known> live = counting(s.known);
  Order order = web_order(agent_open_web(a, live, agent_depth(a), List<Links>{}, List<std::string>{name}));
  if (order.left.empty() && prelude::size(order.names) <= agent_depth(a)) {
    List<std::pair<std::string, List<std::string>>> reach = reach_for(a, s, order.names);
    return steps_in(
      prelude::fold<List<std::pair<std::string, List<Todo>>>>(
        order.names,
        [&](const List<std::pair<std::string, List<Todo>>>& found, const std::string& x) -> List<std::pair<std::string, List<Todo>>> {
          return prelude::append<std::pair<std::string, List<Todo>>>(
            List<std::pair<std::string, List<Todo>>>{
              std::pair<std::string, List<Todo>>{x, distinct_steps(steps_for(a, s, live, reach, found, x))}
            },
            found
          );
        },
        List<std::pair<std::string, List<Todo>>>{}
      ),
      name
    );
  }
  List<std::string> names = unseen(
    List<std::string>{},
    prelude::append<std::string>(
      List<std::string>{name},
      prelude::flat_map(
        a.facts,
        [&](const Fact& f) -> List<std::string> {
          return prelude::append<std::string>(List<std::string>{f.name}, fact_needed(f));
        }
      )
    )
  );
  List<std::pair<std::string, List<std::string>>> reach = reach_for(a, s, names);
  List<std::pair<std::string, List<Todo>>> start = prelude::map(
    names,
    [&](const std::string& x) -> std::pair<std::string, List<Todo>> {
      return std::pair<std::string, List<Todo>>{
        x,
        List<Todo>{Todo{Todo::Stuck{.fact = x, .reason = "its needs go round in circles"}}}
      };
    }
  );
  return steps_in(
    steps_for_all(
      a,
      s,
      live,
      reach,
      names,
      prelude::fold<List<std::pair<std::string, List<Todo>>>>(
        a.facts,
        [&](const List<std::pair<std::string, List<Todo>>>& found, const Fact&) -> List<std::pair<std::string, List<Todo>>> {
          return steps_for_all(a, s, live, reach, names, found);
        },
        start
      )
    ),
    name
  );
}

/// `fact_holds`, if `live` has everything that is known now.
static bool fact_holds_in(const Fact& f, const List<Known>& live) {
  if (prelude::is<How::Know>(f.how)) {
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
  return prelude::any(live, [&](const Known& k) { return k.fact == f.name; });
}

/// The facts that `todo` looks at next after `name`, and perhaps some more.
DECORUM_APART static List<std::string> agent_open_needs(
  const Agent& a,
  const List<Known>& live,
  const std::string& name
) {
  std::optional<Fact> value = agent_find(a, name);
  if (!value.has_value()) {
    return List<std::string>{};
  }
  const Fact& f = *value;
  return fact_holds_in(f, live)
    ? List<std::string>{}
    : prelude::filter(
      fact_needed(f),
      [&](const std::string& n) {
        return !prelude::any(live, [&](const Known& k) { return k.fact == n; }) ||
            !agent_find(a, n).has_value();
      }
    );
}

/// Everything that has to be worked out for `names`. `web` has what was found on the levels above.
DECORUM_APART static List<Links> agent_open_web(
  const Agent& a,
  const List<Known>& live,
  std::int64_t n,
  List<Links> web,
  List<std::string> names
) {
  while (true) {
    if (n == 0) {
      return web;
    }
    std::int64_t fuel = n - 1;
    if (names.empty()) {
      return web;
    }
    List<Links> level = prelude::map(
      names,
      [&](const std::string& name) -> Links {
        return Links{.name = name, .needs = agent_open_needs(a, live, name)};
      }
    );
    List<Links> web2 = prelude::append<Links>(level, web);
    std::tie(n, web, names) = std::tuple<std::int64_t, List<Links>, List<std::string>>(
      fuel,
      web2,
      unseen(
        prelude::map(web2, [&](const Links& x2) -> std::string { return x2.name; }),
        prelude::flat_map(level, [&](const Links& x3) -> List<std::string> { return x3.needs; })
      )
    );
  }
}

/// `Agent.covers`, if `reach` says which facts each name leads to.
static bool covers_by(
  const List<std::pair<std::string, List<std::string>>>& reach,
  const std::string& fact,
  const List<Need>& way
) {
  return prelude::any(way, [&](const Need& n) { return lists(reach, n.fact, fact); });
}

/// `sorted`, if `reach` says which of the facts in `leaning` each name leads to.
DECORUM_APART static List<List<Need>> sorted_by(
  const Agent& a,
  const Fact& f,
  const State& s,
  const List<std::pair<std::string, List<std::string>>>& reach,
  const List<List<Need>>& group
) {
  if (prelude::size(group) < 2) {
    return group;
  }
  List<List<Need>> ways = prelude::filter(
    prelude::flat_map(
      fact_all_needs(f),
      [&](const List<List<Need>>& group2) -> List<List<Need>> { return group2; }
    ),
    [&](const List<Need>& way) {
      return !prelude::any(way, [&](const Need& n) { return agent_is_confirm(a, n.fact); });
    }
  );
  std::optional<std::string> found = prelude::find(
    s.leaning,
    [&](const std::string& fact) {
      return prelude::any(group, [&](const List<Need>& way) { return covers_by(reach, fact, way); }) &&
          prelude::size(
            prelude::filter(ways, [&](const List<Need>& way) { return covers_by(reach, fact, way); })
          ) ==
          1;
    }
  );
  if (!found.has_value()) {
    return group;
  }
  const std::string& fact = *found;
  return prelude::append<List<Need>>(
    prelude::filter(group, [&](const List<Need>& way) { return covers_by(reach, fact, way); }),
    prelude::filter(group, [&](const List<Need>& way) { return !covers_by(reach, fact, way); })
  );
}

/// The steps that were found for `name`.
DECORUM_APART static List<Todo> steps_in(
  const List<std::pair<std::string, List<Todo>>>& found,
  const std::string& name
) {
  return prelude::map_some(
    prelude::find(found, [&](const std::pair<std::string, List<Todo>>& x) { return x.first == name; }),
    [&](const std::pair<std::string, List<Todo>>& x) -> List<Todo> { return x.second; }
  ).value_or(List<Todo>{});
}

/// `todo` for a single name, if `found` has the steps for everything it needs.
DECORUM_APART static List<Todo> steps_for(
  const Agent& a,
  const State& s,
  const List<Known>& live,
  const List<std::pair<std::string, List<std::string>>>& reach,
  const List<std::pair<std::string, List<Todo>>>& found,
  const std::string& name
) {
  std::optional<Fact> value = agent_find(a, name);
  if (!value.has_value()) {
    return List<Todo>{Todo{Todo::Stuck{.fact = name, .reason = "there is no such fact"}}};
  }
  const Fact& f = *value;
  if (fact_holds_in(f, live)) {
    return List<Todo>{};
  }
  List<Todo> stop = settled_work(a, f, s);
  if (!stop.empty()) {
    return stop;
  }
  List<Todo> first = prelude::flat_map(
    fact_all_needs(f),
    [&](const List<List<Need>>& group) -> List<Todo> {
      return prelude::any(
        group,
        [&](const List<Need>& way) {
          return prelude::all(way, [&](const Need& n) { return need_holds_in(n, live); });
        }
      )
        ? List<Todo>{}
        : best_way(name, prelude::map(
          sorted_by(a, f, s, reach, group),
          [&](const List<Need>& way) -> List<Todo> {
            return prelude::flat_map(way, [&](const Need& n) -> List<Todo> {
              if (need_holds_in(n, live)) {
                return List<Todo>{};
              }
              std::optional<Known> found2 = prelude::find(
                live,
                [&](const Known& k) { return k.fact == n.fact; }
              );
              std::optional<Fact> value2 = agent_find(a, n.fact);
              if (found2.has_value() && value2.has_value()) {
                const Known& k = *found2;
                const Fact& g = *value2;
                return List<Todo>{fact_unfit(g, k.value, value_text_in(k.value, agent_spoken(a, s.known)))};
              }
              return steps_in(found, n.fact);
            });
          }
        ));
    }
  );
  return !first.empty() ? first : final_step(a, f, s);
}

/// Each step once.
DECORUM_APART static List<Todo> distinct_steps(const List<Todo>& steps) {
  return prelude::fold<List<Todo>>(
    steps,
    [&](const List<Todo>& all, const Todo& t) -> List<Todo> {
      return prelude::any(all, [&](const Todo& x) { return x == t; })
        ? all
        : prelude::append<Todo>(all, List<Todo>{t});
    },
    List<Todo>{}
  );
}

/// The steps for each of `names`, given the ones that were found before.
DECORUM_APART static List<std::pair<std::string, List<Todo>>> steps_for_all(
  const Agent& a,
  const State& s,
  const List<Known>& live,
  const List<std::pair<std::string, List<std::string>>>& reach,
  const List<std::string>& names,
  const List<std::pair<std::string, List<Todo>>>& found
) {
  return prelude::map(
    names,
    [&](const std::string& name) -> std::pair<std::string, List<Todo>> {
      return std::pair<std::string, List<Todo>>{
        name,
        distinct_steps(steps_for(a, s, live, reach, found, name))
      };
    }
  );
}

/// Which of the facts in `leaning` everything leads to, if there's more than one way to any of `names`. Otherwise
/// nobody asks.
DECORUM_APART static List<std::pair<std::string, List<std::string>>> reach_for(
  const Agent& a,
  const State& s,
  const List<std::string>& names
) {
  if (s.leaning.empty()) {
    return List<std::pair<std::string, List<std::string>>>{};
  }
  return prelude::any(
    names,
    [&](const std::string& name) {
      return prelude::any(
        prelude::map_some(
          agent_find(a, name),
          [&](const Fact& f) -> List<List<List<Need>>> { return f.needs; }
        ).value_or(List<List<List<Need>>>{}),
        [&](const List<List<Need>>& group) { return 1 < prelude::size(group); }
      );
    }
  )
    ? agent_reach(a, s.leaning)
    : List<std::pair<std::string, List<std::string>>>{};
}

DECORUM_APART List<std::string> lacking(const Agent& a, const State& s) {
  return prelude::filter(
    prelude::flat_map(
      s.wants,
      [&](const std::string& w) -> List<std::string> {
        return prelude::filter_map(plan(a, s, w), todo_lacks);
      }
    ),
    [&](const std::string& x) { return !agent_is_confirm(a, x); }
  );
}

DECORUM_APART List<std::string> arrived(const Agent& a, const State& s) {
  List<std::string> left = lacking(a, s);
  return prelude::filter(s.lacked, [&](const std::string& x) { return !prelude::contains(left, x); });
}

DECORUM_APART List<Todo> focus(const Agent& a, const State& s) {
  return prelude::find_some(
    s.wants,
    [&](const std::string& w) -> std::optional<List<Todo>> {
      List<Todo> way = plan(a, s, w);
      return prelude::any(way, todo_is_stuck) ? std::optional<List<Todo>>() : std::optional<List<Todo>>(way);
    }
  ).value_or(List<Todo>{});
}

DECORUM_APART List<std::string> missing(const Agent& a, const State& s) {
  return prelude::filter_map(focus(a, s), todo_asks);
}

bool awaited(const Agent& a, const State& s, const std::string& fact) {
  return prelude::any(
    s.wants,
    [&](const std::string& w) {
      return prelude::any(plan(a, s, w), [&](const Todo& x) { return x == Todo{Todo::Busy{.fact = fact}}; });
    }
  );
}

DECORUM_APART List<std::string> refused(const Agent& a, const State& s, const std::string& want) {
  List<Fact> own = prelude::filter_map(
    prelude::map_some(
      agent_find(a, want),
      [&](const Fact& f) -> List<std::string> { return fact_needed(f); }
    ).value_or(List<std::string>{}),
    [&](const std::string& name) -> std::optional<Fact> { return agent_find(a, name); }
  );
  return prelude::filter_map(
    prelude::append<Todo>(
      prelude::flat_map(
        prelude::filter(own, [&](const Fact& f) { return fact_confirms(f); }),
        [&](const Fact& f) -> List<Todo> { return todo_line(a, f, s); }
      ),
      plan(a, s, want)
    ),
    [&](const Todo& t) -> std::optional<std::string> {
      if (prelude::is<Todo::Stuck>(t)) {
        const std::string& fact = prelude::as<Todo::Stuck>(t).fact;
        return agent_is_confirm(a, fact) ? std::optional<std::string>(fact) : std::optional<std::string>();
      }
      return std::optional<std::string>();
    }
  );
}

}  // namespace decorum::core
