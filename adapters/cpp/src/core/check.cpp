// Generated from core/ by `lake exe render`. Don't edit it.

#include "core/check.hpp"

#include "core/order.hpp"
#include "core/agent.hpp"
#include "core/state.hpp"

namespace decorum::core {

/// The facts that need themselves, directly or through others, and the ones that need such a fact.
DECORUM_APART static List<std::string> agent_circles(const Agent& a) {
  List<Links> left = web_order(agent_web(a)).left;
  return prelude::filter(
    prelude::map(a.facts, [&](const Fact& f) -> std::string { return f.name; }),
    [&](const std::string& name) {
      return prelude::any(left, [&](const Links& x) { return x.name == name; });
    }
  );
}

/// How many facts in a row can need the one before. Some functions of the engine call themselves for each of
/// them, and in some languages a program crashes if that goes too deep. With 100, a stack of 256 KB is more than
/// enough.
static const std::int64_t& most_in_row() {
  static const std::int64_t it = 100;
  return it;
}

/// For each fact, how many there are in the longest row that ends with it. Facts that need themselves are left
/// out.
DECORUM_APART static List<std::pair<std::string, std::int64_t>> agent_rows(const Agent& a) {
  return prelude::fold<List<std::pair<std::string, std::int64_t>>>(
    web_order(agent_web(a)).names,
    [&](const List<std::pair<std::string, std::int64_t>>& found, const std::string& name) -> List<std::pair<std::string, std::int64_t>> {
      return prelude::append<std::pair<std::string, std::int64_t>>(
        List<std::pair<std::string, std::int64_t>>{
          std::pair<std::string, std::int64_t>{
            name,
            1 +
            prelude::fold<std::int64_t>(
              agent_needed_by(a, name),
              [&](std::int64_t most, const std::string& n) -> std::int64_t {
                return prelude::max(
                  most,
                  prelude::map_some(
                    prelude::find(
                      found,
                      [&](const std::pair<std::string, std::int64_t>& x) { return x.first == n; }
                    ),
                    [&](const std::pair<std::string, std::int64_t>& x) -> std::int64_t { return x.second; }
                  ).value_or(0)
                );
              },
              0
            )
          }
        },
        found
      );
    },
    List<std::pair<std::string, std::int64_t>>{}
  );
}

/// The check can't call itself for each fact either, so this goes through them in order.
DECORUM_APART static List<std::string> row_problems(const Agent& a) {
  std::pair<std::string, std::int64_t> value = prelude::fold<std::pair<std::string, std::int64_t>>(
    agent_rows(a),
    [&](const std::pair<std::string, std::int64_t>& most, const std::pair<std::string, std::int64_t>& x) -> std::pair<std::string, std::int64_t> {
      return most.second < x.second ? x : most;
    },
    std::pair<std::string, std::int64_t>{"", 0}
  );
  const std::string& name = value.first;
  const std::int64_t row = value.second;
  return row <= most_in_row()
    ? List<std::string>{}
    : List<std::string>{
      prelude::cat(
        name,
        " is the last of ",
        row,
        " facts in a row that each need the one before. At most ",
        most_in_row(),
        " in a row are possible"
      )
    };
}

/// The highest trust level that this fact can ever have.
static Trust fact_best(const Fact& f) {
  if (prelude::is<How::Infer>(f.how) ||
      prelude::is<How::Watch>(f.how)) {
    return Trust::assumed;
  } else if (prelude::is<How::Ask>(f.how) ||
      prelude::is<How::Pick>(f.how)) {
    return Trust::heard;
  } else {
    return Trust::verified;
  }
}

DECORUM_APART static List<std::string> need_problems(const Agent& a, const Fact& f) {
  return prelude::flat_map(
    fact_all_needs(f),
    [&](const List<List<Need>>& group) -> List<std::string> {
      return group.empty()
        ? List<std::string>{prelude::cat(f.name, " has an either without alternatives")}
        : prelude::any(group, [&](const List<Need>& way) { return way.empty(); })
          ? List<std::string>{prelude::cat(f.name, " has an either with an empty alternative")}
          : prelude::flat_map(group, [&](const List<Need>& way) -> List<std::string> {
            return prelude::filter_map(way, [&](const Need& n) -> std::optional<std::string> {
              std::optional<Fact> value = agent_find(a, n.fact);
              if (!value.has_value()) {
                return std::optional<std::string>(
                  prelude::cat(f.name, " needs ", n.fact, ", which doesn't exist")
                );
              }
              const Fact& g = *value;
              if (prelude::is<How::Know>(g.how)) {
                return std::optional<std::string>(
                  prelude::cat(f.name, " needs ", n.fact, ", but reference text can't be in needs")
                );
              }
              return trust_covers(fact_best(g), n.trust)
                ? std::optional<std::string>()
                : std::optional<std::string>(
                  prelude::cat(
                    f.name,
                    " needs ",
                    n.fact,
                    " to have a higher trust level than it can ever have"
                  )
                );
            });
          });
    }
  );
}

/// A hint for a line that should mention `fact` but can't rely on it, because it's only in some of the
/// alternatives of an `either`.
static std::string either_hint(const Agent& a, const Fact& f, const std::string& fact) {
  List<List<List<Need>>> groups = prelude::filter(
    fact_all_needs(f),
    [&](const List<List<Need>>& group) {
      return 1 < prelude::size(group) &&
          prelude::any(
            group,
            [&](const List<Need>& way) {
              return prelude::any(way, [&](const Need& n) { return n.fact == fact; });
            }
          );
    }
  );
  return groups.empty()
    ? ""
    : prelude::any(
      groups,
      [&](const List<List<Need>>& group) {
        return prelude::any(
          group,
          [&](const List<Need>& way) {
            return prelude::any(way, [&](const Need& n) { return agent_is_secret(a, n.fact); });
          }
        );
      }
    )
      ? ". The either that it's in contains a secret, so its name can't be used in a line. Put the either behind a lookup that isn't secret, and use that lookup instead"
      : ". It's in an either, so use the name of the either instead";
}

/// Checks a line. It may only use values that are certain to be known when it's said, and no secrets.
DECORUM_APART static List<std::string> line_problems(
  const Agent& a,
  const Fact& f,
  const std::string& what,
  const List<Piece>& line,
  const List<std::string>& more
) {
  return prelude::flat_map(line, [&](const Piece& p) -> List<std::string> {
    if (prelude::is<Piece::Words>(p)) {
      return List<std::string>{};
    }
    if (prelude::is<Piece::Value>(p)) {
      const List<std::string>& facts = prelude::as<Piece::Value>(p).facts;
      bool sure = prelude::any(facts, [&](const std::string& x) { return prelude::contains(more, x); }) ||
      prelude::any(
        fact_all_needs(f),
        [&](const List<List<Need>>& group) {
          return !group.empty() &&
              prelude::all(
                group,
                [&](const List<Need>& way) {
                  return prelude::any(way, [&](const Need& n) { return prelude::contains(facts, n.fact); });
                }
              );
        }
      );
      std::string label = prelude::cat("{", prelude::join(facts, " or "), "}");
      std::string why = prelude::any(
        facts,
        [&](const std::string& x) { return prelude::contains(fact_needed(f), x); }
      )
        ? prelude::cat(
          ", which isn't always known",
          prelude::fold<std::string>(
            facts,
            [&](const std::string& hint, const std::string& x) -> std::string {
              return hint.empty() ? either_hint(a, f, x) : hint;
            },
            ""
          )
        )
        : ", which isn't in its needs";
      return prelude::append<std::string>(
        sure
          ? List<std::string>{}
          : List<std::string>{prelude::cat("the ", what, " of ", f.name, " uses ", label, why)},
        prelude::filter_map(
          facts,
          [&](const std::string& fact) -> std::optional<std::string> {
            std::optional<Fact> value = agent_find(a, fact);
            if (value.has_value()) {
              const Fact& g = *value;
              if (g.secret) {
                return std::optional<std::string>(
                  prelude::cat("the ", what, " of ", f.name, " says {", fact, "}, which is secret")
                );
              }
              if (g.optional == std::optional<std::string>("")) {
                return std::optional<std::string>(
                  prelude::cat(
                    "the ",
                    what,
                    " of ",
                    f.name,
                    " says {",
                    fact,
                    "}, which the user can leave out. Set the text to say in that case: optional: \"no ",
                    fact,
                    "\""
                  )
                );
              }
              return std::optional<std::string>();
            }
            return sure
              ? std::optional<std::string>(
                prelude::cat("the ", what, " of ", f.name, " says {", fact, "}, which doesn't exist")
              )
              : std::optional<std::string>();
          }
        )
      );
    }
    prelude::unreachable();
  });
}

/// Checks that a question mentions what the yes covers: every value that the user said or picked, or that the
/// model worked out, unless it's secret.
DECORUM_APART static List<std::string> consent_problems(
  const Agent& a,
  const Fact& f,
  const List<Piece>& line
) {
  return prelude::filter_map(
    fact_needed(f),
    [&](const std::string& fact) -> std::optional<std::string> {
      std::optional<Fact> value = agent_find(a, fact);
      if (!value.has_value()) {
        return std::optional<std::string>();
      }
      const Fact& g = *value;
      if (!fact_open(g) || g.secret || prelude::contains(line_facts(line), fact)) {
        return std::optional<std::string>();
      }
      return std::optional<std::string>(
        prelude::cat(f.name, " asks for a yes without mentioning {", fact, "}", either_hint(a, f, fact))
      );
    }
  );
}

/// Checks that the yes covers everything that the act uses.
DECORUM_APART static List<std::string> cover_problems(const Agent& a, const Fact& f) {
  return prelude::flat_map(
    prelude::filter_map(
      fact_needed(f),
      [&](const std::string& name) -> std::optional<Fact> { return agent_find(a, name); }
    ),
    [&](const Fact& c) -> List<std::string> {
      return !fact_confirms(c)
        ? List<std::string>{}
        : prelude::filter_map(
          fact_needed(f),
          [&](const std::string& fact) -> std::optional<std::string> {
            return fact == c.name || prelude::contains(fact_needed(c), fact)
              ? std::optional<std::string>()
              : std::optional<std::string>(
                prelude::cat(
                  f.name,
                  " needs ",
                  fact,
                  ", but ",
                  c.name,
                  " doesn't, so a yes wouldn't cover it"
                )
              );
          }
        );
    }
  );
}

DECORUM_APART static List<std::string> work_problems(const Agent& a, const Fact& f, const Work& w) {
  return prelude::append<std::string>(
    line_problems(a, f, "wait line", w.wait, List<std::string>{}),
    line_problems(a, f, "done line", w.done, List<std::string>{f.name}),
    line_problems(a, f, "unsure line", w.unsure, List<std::string>{}),
    w.tries == std::optional<std::int64_t>(0)
      ? List<std::string>{prelude::cat("tries of ", f.name, " must be at least 1")}
      : List<std::string>{},
    w.limit == std::optional<std::int64_t>(0)
      ? List<std::string>{prelude::cat("limit of ", f.name, " must be more than 0")}
      : List<std::string>{},
    w.act || (w.done.empty() && w.unsure.empty())
      ? List<std::string>{}
      : List<std::string>{prelude::cat(f.name, " is a lookup, so it can't have a done or unsure line")},
    cover_problems(a, f),
    prelude::filter_map(
      w.changes.value_or(List<std::string>{}),
      [&](const std::string& x) -> std::optional<std::string> {
        return agent_find(a, x).has_value()
          ? std::optional<std::string>()
          : std::optional<std::string>(prelude::cat(f.name, " changes ", x, ", which doesn't exist"));
      }
    )
  );
}

DECORUM_APART static List<std::string> empty_line(const Fact& f, const List<Piece>& line) {
  return line.empty()
    ? List<std::string>{prelude::cat("the line of ", f.name, " is empty")}
    : List<std::string>{};
}

DECORUM_APART static List<std::string> how_problems(const Agent& a, const Fact& f) {
  if (const auto* it = prelude::get<How::Run>(f.how)) {
    const Work& w = it->work;
    return work_problems(a, f, w);
  } else if (const auto* it = prelude::get<How::Say>(f.how)) {
    const List<Piece>& line = it->line;
    return prelude::append<std::string>(
      line_problems(a, f, "line", line, List<std::string>{}),
      empty_line(f, line)
    );
  } else if (const auto* it = prelude::get<How::Confirm>(f.how)) {
    const List<Piece>& line = it->line;
    return prelude::append<std::string>(
      line_problems(a, f, "confirm line", line, List<std::string>{}),
      empty_line(f, line),
      consent_problems(a, f, line)
    );
  } else if (const auto* it = prelude::get<How::Pick>(f.how)) {
    const std::string& list = it->list;
    std::optional<Fact> value = agent_find(a, list);
    if (!value.has_value()) {
      return List<std::string>{};
    }
    const Fact& g = *value;
    List<std::string> value2{};
    if (prelude::is<How::Run>(g.how) ||
        prelude::is<How::Given>(g.how)) {
      value2 = List<std::string>{};
    } else {
      value2 = List<std::string>{
        prelude::cat(f.name, " picks from ", list, ", which isn't a lookup or a given")
      };
    }
    return prelude::append<std::string>(
      g.secret
        ? List<std::string>{prelude::cat(f.name, " picks from ", list, ", which is secret")}
        : List<std::string>{},
      value2
    );
  } else if (prelude::is<How::Given>(f.how)) {
    return f.needs.empty()
      ? List<std::string>{}
      : List<std::string>{prelude::cat(f.name, " is a given, so it can't have needs")};
  } else if (prelude::is<How::Watch>(f.how)) {
    return f.needs.empty()
      ? List<std::string>{}
      : List<std::string>{prelude::cat(f.name, " is a watch, so it can't have needs")};
  } else {
    return List<std::string>{};
  }
}

DECORUM_APART static List<std::string> option_problems(const Fact& f) {
  return prelude::append<std::string>(
    f.optional.has_value() && !fact_blank(f).has_value()
      ? List<std::string>{prelude::cat(f.name, " can't be optional. Only an ask or an infer can")}
      : List<std::string>{},
    f.unasked && !f.optional.has_value()
      ? List<std::string>{prelude::cat(f.name, " is unasked, so it also has to be optional")}
      : List<std::string>{}
  );
}

DECORUM_APART static List<std::string> twice(const List<std::string>& names) {
  return prelude::filter(
    names,
    [&](const std::string& n) {
      return 1 < prelude::size(prelude::filter(names, [&](const std::string& m) { return m == n; }));
    }
  );
}

DECORUM_APART List<std::string> agent_problems(const Agent& a) {
  List<std::string> names = prelude::map(a.facts, [&](const Fact& f) -> std::string { return f.name; });
  return prelude::append<std::string>(
    prelude::map(
      twice(names),
      [&](const std::string& n) -> std::string { return prelude::cat(n, " is defined more than once"); }
    ),
    prelude::filter_map(
      prelude::append<std::string>(a.can, a.always),
      [&](const std::string& n) -> std::optional<std::string> {
        return prelude::contains(names, n)
          ? std::optional<std::string>()
          : std::optional<std::string>(prelude::cat(n, " doesn't exist"));
      }
    ),
    twice(names).empty()
      ? prelude::append<std::string>(
        prelude::map(
          agent_circles(a),
          [&](const std::string& n) -> std::string { return prelude::cat(n, " needs itself"); }
        ),
        row_problems(a)
      )
      : List<std::string>{},
    prelude::flat_map(a.facts, [&](const Fact& f) -> List<std::string> { return need_problems(a, f); }),
    prelude::flat_map(a.facts, [&](const Fact& f) -> List<std::string> { return how_problems(a, f); }),
    prelude::flat_map(a.facts, option_problems),
    a.pace.limit == 0 ? List<std::string>{"pace.limit must be more than 0"} : List<std::string>{}
  );
}

/// The problems in one of the agent's other languages that it doesn't have in its first language.
DECORUM_APART static List<std::string> tongue_problems(const Agent& a, const Tongue& t) {
  return prelude::append<std::string>(
    prelude::filter_map(
      t.lines,
      [&](const Wording& w) -> std::optional<std::string> {
        return agent_find(a, w.fact).has_value()
          ? std::optional<std::string>()
          : std::optional<std::string>(prelude::cat(w.fact, " doesn't exist"));
      }
    ),
    prelude::filter(
      agent_problems(agent_in_tongue(a, t)),
      [&](const std::string& p) { return !prelude::contains(agent_problems(a), p); }
    )
  );
}

DECORUM_APART static List<std::string> language_problems(const Agent& a) {
  if (!a.language.has_value()) {
    return a.tongues.empty()
      ? List<std::string>{}
      : List<std::string>{"the agent has several languages, but no fact says which one the user speaks"};
  }
  const std::string& l = *a.language;
  std::optional<Fact> value = agent_find(a, l);
  if (!value.has_value()) {
    return List<std::string>{prelude::cat(l, " doesn't exist")};
  }
  const Fact& f = *value;
  return f.secret
    ? List<std::string>{prelude::cat(l, " says which language the user speaks, so it can't be secret")}
    : List<std::string>{};
}

DECORUM_APART List<std::string> agent_all_problems(const Agent& a) {
  return prelude::append<std::string>(
    agent_problems(a),
    language_problems(a),
    prelude::flat_map(
      a.tongues,
      [&](const Tongue& t) -> List<std::string> {
        return prelude::map(
          tongue_problems(a, t),
          [&](const std::string& p) -> std::string { return prelude::cat(t.language, ": ", p); }
        );
      }
    )
  );
}

}  // namespace decorum::core
