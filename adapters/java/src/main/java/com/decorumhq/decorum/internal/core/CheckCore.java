// Generated from core/ by `lake exe render`. Don't edit it.

package com.decorumhq.decorum.internal.core;

import static com.decorumhq.decorum.internal.core.OrderCore.*;
import static com.decorumhq.decorum.internal.core.AgentCore.*;
import static com.decorumhq.decorum.internal.core.StateCore.*;
import static com.decorumhq.decorum.internal.core.StepCore.*;

import com.decorumhq.decorum.internal.Pair;
import com.decorumhq.decorum.internal.Prelude;
import java.util.List;
import java.util.Objects;

/*
 * # Checking a configuration
 *
 * An agent is data, so mistakes in it can be found before anyone talks to it. `problems` lists all of them, in
 * words for the developer. An agent with problems isn't started.
 */
public final class CheckCore {
  private CheckCore() {}

  /** The facts that need themselves, directly or through others, and the ones that need such a fact. */
  private static List<String> agentCircles(Agent a) {
    List<Links> left = webOrder(agentWeb(a)).left();
    return Prelude.filter(
      Prelude.map(a.facts(), f -> f.name()),
      name -> Prelude.any(left, x -> x.name().equals(name))
    );
  }

  /**
   * How many facts in a row can need the one before. Some functions of the engine call themselves for each of
   * them, and in some languages a program crashes if that goes too deep. With 100, a stack of 256 KB is more than
   * enough.
   */
  private static final long MOST_IN_ROW = 100L;

  /**
   * For each fact, how many there are in the longest row that ends with it. Facts that need themselves are left
   * out.
   */
  private static List<Pair<String, Long>> agentRows(Agent a) {
    return Prelude.fold(
      webOrder(agentWeb(a)).names(),
      (found, name) -> Prelude.append(
        List.of(
          new Pair<String, Long>(
            name,
            1L +
            Prelude.fold(
              agentNeededBy(a, name),
              (most, n) -> Math.max(
                most,
                Prelude.or(Prelude.mapSome(Prelude.find(found, x -> x.first().equals(n)), x -> x.second()), 0L)
              ),
              0L
            )
          )
        ),
        found
      ),
      List.<Pair<String, Long>>of()
    );
  }

  /** The check can't call itself for each fact either, so this goes through them in order. */
  private static List<String> rowProblems(Agent a) {
    Pair<String, Long> value = Prelude.fold(
      agentRows(a),
      (most, x) -> most.second() < x.second() ? x : most,
      new Pair<String, Long>("", 0L)
    );
    String name = value.first();
    long row = value.second();
    return row <= MOST_IN_ROW
      ? List.<String>of()
      : List.of(
        name + " is the last of " + Long.toString(row) + " facts in a row that each need the one before. At most " +
        Long.toString(MOST_IN_ROW) +
        " in a row are possible"
      );
  }

  /** The highest trust level that this fact can ever have. */
  private static Trust factBest(Fact f) {
    switch (f.how()) {
      case How.Infer it -> {
        return Trust.ASSUMED;
      }
      case How.Watch it -> {
        return Trust.ASSUMED;
      }
      case How.Ask it -> {
        return Trust.HEARD;
      }
      case How.Pick it -> {
        return Trust.HEARD;
      }
      default -> {
        return Trust.VERIFIED;
      }
    }
  }

  private static List<String> needProblems(Agent a, Fact f) {
    return Prelude.flatMap(factAllNeeds(f), group -> group.isEmpty()
      ? List.of(f.name() + " has an either without alternatives")
      : Prelude.any(group, way -> way.isEmpty())
        ? List.of(f.name() + " has an either with an empty alternative")
        : Prelude.flatMap(group, way -> Prelude.filterMap(way, n -> {
          Fact g = agentFind(a, n.fact());
          if (g == null) {
            return f.name() + " needs " + n.fact() + ", which doesn't exist";
          }
          if (g.how() instanceof How.Know) {
            return f.name() + " needs " + n.fact() + ", but reference text can't be in needs";
          }
          return trustCovers(factBest(g), n.trust())
            ? null
            : f.name() + " needs " + n.fact() + " to have a higher trust level than it can ever have";
        })));
  }

  /**
   * A hint for a line that should mention {@code fact} but can't rely on it, because it's only in some of the
   * alternatives of an {@code either}.
   */
  private static String eitherHint(Agent a, Fact f, String fact) {
    List<List<List<Need>>> groups = Prelude.filter(
      factAllNeeds(f),
      group -> 1L < Prelude.size(group) && Prelude.any(group, way -> Prelude.any(way, n -> n.fact().equals(fact)))
    );
    return groups.isEmpty()
      ? ""
      : Prelude.any(groups, group -> Prelude.any(group, way -> Prelude.any(way, n -> agentIsSecret(a, n.fact()))))
        ? ". The either that it's in contains a secret, so its name can't be used in a line. Put the either behind a lookup that isn't secret, and use that lookup instead"
        : ". It's in an either, so use the name of the either instead";
  }

  /** Checks a line. It may only use values that are certain to be known when it's said, and no secrets. */
  private static List<String> lineProblems(Agent a, Fact f, String what, List<Piece> line, List<String> more) {
    return Prelude.flatMap(line, p -> {
      if (p instanceof Piece.Words) {
        return List.<String>of();
      }
      if (p instanceof Piece.Value) {
        List<String> facts = ((Piece.Value) p).facts();
        boolean sure = Prelude.any(facts, x -> more.contains(x)) ||
            Prelude.any(
              factAllNeeds(f),
              group -> !group.isEmpty() && Prelude.all(group, way -> Prelude.any(way, n -> facts.contains(n.fact())))
            );
        String label = "{" + String.join(" or ", facts) + "}";
        String why = Prelude.any(facts, x -> factNeeded(f).contains(x))
          ? ", which isn't always known" +
          Prelude.fold(facts, (hint, x) -> hint.isEmpty() ? eitherHint(a, f, x) : hint, "")
          : ", which isn't in its needs";
        return Prelude.append(
          sure ? List.<String>of() : List.of("the " + what + " of " + f.name() + " uses " + label + why),
          Prelude.filterMap(facts, fact -> {
            Fact g = agentFind(a, fact);
            if (g != null) {
              if (g.secret()) {
                return "the " + what + " of " + f.name() + " says {" + fact + "}, which is secret";
              }
              if (Objects.equals(g.optional(), "")) {
                return "the " + what + " of " + f.name() + " says {" + fact +
                    "}, which the user can leave out. Set the text to say in that case: optional: \"no " +
                    fact +
                    "\"";
              }
              return null;
            }
            return sure ? "the " + what + " of " + f.name() + " says {" + fact + "}, which doesn't exist" : null;
          })
        );
      }
      throw Prelude.unreachable();
    });
  }

  /**
   * Checks that a question mentions what the yes covers: every value that the user said or picked, or that the
   * model worked out, unless it's secret.
   */
  private static List<String> consentProblems(Agent a, Fact f, List<Piece> line) {
    return Prelude.filterMap(factNeeded(f), fact -> {
      Fact g = agentFind(a, fact);
      if (g == null) {
        return null;
      }
      if (!factOpen(g) || g.secret() || lineFacts(line).contains(fact)) {
        return null;
      }
      return f.name() + " asks for a yes without mentioning {" + fact + "}" + eitherHint(a, f, fact);
    });
  }

  /** Checks that the yes covers everything that the act uses. */
  private static List<String> coverProblems(Agent a, Fact f) {
    return Prelude.flatMap(
      Prelude.filterMap(factNeeded(f), name -> agentFind(a, name)),
      c -> !factConfirms(c)
        ? List.<String>of()
        : Prelude.filterMap(
          factNeeded(f),
          fact -> fact.equals(c.name()) || factNeeded(c).contains(fact)
            ? null
            : f.name() + " needs " + fact + ", but " + c.name() + " doesn't, so a yes wouldn't cover it"
        )
    );
  }

  private static List<String> workProblems(Agent a, Fact f, Work w) {
    return Prelude.append(
      lineProblems(a, f, "wait line", w.wait_(), List.<String>of()),
      lineProblems(a, f, "done line", w.done(), List.of(f.name())),
      lineProblems(a, f, "unsure line", w.unsure(), List.<String>of()),
      Objects.equals(w.tries(), Long.valueOf(0L))
        ? List.of("tries of " + f.name() + " must be at least 1")
        : List.<String>of(),
      Objects.equals(w.limit(), Long.valueOf(0L))
        ? List.of("limit of " + f.name() + " must be more than 0")
        : List.<String>of(),
      w.act() || w.done().isEmpty() && w.unsure().isEmpty()
        ? List.<String>of()
        : List.of(f.name() + " is a lookup, so it can't have a done or unsure line"),
      coverProblems(a, f),
      Prelude.filterMap(
        Prelude.or(w.changes(), List.<String>of()),
        x -> agentFind(a, x) != null ? null : f.name() + " changes " + x + ", which doesn't exist"
      )
    );
  }

  private static List<String> emptyLine(Fact f, List<Piece> line) {
    return line.isEmpty() ? List.of("the line of " + f.name() + " is empty") : List.<String>of();
  }

  private static List<String> howProblems(Agent a, Fact f) {
    switch (f.how()) {
      case How.Run it -> {
        Work w = it.work();
        return workProblems(a, f, w);
      }
      case How.Say it -> {
        List<Piece> line = it.line();
        return Prelude.append(lineProblems(a, f, "line", line, List.<String>of()), emptyLine(f, line));
      }
      case How.Confirm it -> {
        List<Piece> line = it.line();
        return Prelude.append(
          lineProblems(a, f, "confirm line", line, List.<String>of()),
          emptyLine(f, line),
          consentProblems(a, f, line)
        );
      }
      case How.Pick it2 -> {
        String list = it2.list();
        Fact g = agentFind(a, list);
        if (g == null) {
          return List.<String>of();
        }
        List<String> value2;
        switch (g.how()) {
          case How.Run it -> {
            value2 = List.<String>of();
          }
          case How.Given it -> {
            value2 = List.<String>of();
          }
          default -> {
            value2 = List.of(f.name() + " picks from " + list + ", which isn't a lookup or a given");
          }
        }
        return Prelude.append(
          g.secret() ? List.of(f.name() + " picks from " + list + ", which is secret") : List.<String>of(),
          value2
        );
      }
      case How.Given it -> {
        return f.needs().isEmpty() ? List.<String>of() : List.of(f.name() + " is a given, so it can't have needs");
      }
      case How.Watch it -> {
        return f.needs().isEmpty() ? List.<String>of() : List.of(f.name() + " is a watch, so it can't have needs");
      }
      default -> {
        return List.<String>of();
      }
    }
  }

  private static List<String> optionProblems(Fact f) {
    return Prelude.append(
      f.optional() != null && factBlank(f) == null
        ? List.of(f.name() + " can't be optional. Only an ask or an infer can")
        : List.<String>of(),
      f.unasked() && f.optional() == null
        ? List.of(f.name() + " is unasked, so it also has to be optional")
        : List.<String>of()
    );
  }

  private static List<String> twice(List<String> names) {
    return Prelude.filter(names, n -> 1L < Prelude.size(Prelude.filter(names, m -> m.equals(n))));
  }

  public static List<String> agentProblems(Agent a) {
    List<String> names = Prelude.map(a.facts(), f -> f.name());
    return Prelude.append(
      Prelude.map(twice(names), n -> n + " is defined more than once"),
      Prelude.filterMap(Prelude.append(a.can(), a.always()), n -> names.contains(n) ? null : n + " doesn't exist"),
      twice(names).isEmpty()
        ? Prelude.append(Prelude.map(agentCircles(a), n -> n + " needs itself"), rowProblems(a))
        : List.<String>of(),
      Prelude.flatMap(a.facts(), f -> needProblems(a, f)),
      Prelude.flatMap(a.facts(), f -> howProblems(a, f)),
      Prelude.flatMap(a.facts(), CheckCore::optionProblems),
      a.pace().limit() == 0L ? List.of("pace.limit must be more than 0") : List.<String>of()
    );
  }

  /** The problems in one of the agent's other languages that it doesn't have in its first language. */
  private static List<String> tongueProblems(Agent a, Tongue t) {
    return Prelude.append(
      Prelude.filterMap(t.lines(), w -> agentFind(a, w.fact()) != null ? null : w.fact() + " doesn't exist"),
      Prelude.filter(agentProblems(agentInTongue(a, t)), p -> !agentProblems(a).contains(p))
    );
  }

  private static List<String> languageProblems(Agent a) {
    if (a.language() == null) {
      return a.tongues().isEmpty()
        ? List.<String>of()
        : List.of("the agent has several languages, but no fact says which one the user speaks");
    }
    String l = a.language();
    Fact f = agentFind(a, l);
    if (f == null) {
      return List.of(l + " doesn't exist");
    }
    return f.secret()
      ? List.of(l + " says which language the user speaks, so it can't be secret")
      : List.<String>of();
  }

  /** All problems of the agent, in all of its languages. */
  public static List<String> agentAllProblems(Agent a) {
    return Prelude.append(
      agentProblems(a),
      languageProblems(a),
      Prelude.flatMap(a.tongues(), t -> Prelude.map(tongueProblems(a, t), p -> t.language() + ": " + p))
    );
  }
}
