// Generated from core/ by `lake exe render`. Don't edit it.

package com.decorumhq.decorum.internal.core;

import static com.decorumhq.decorum.internal.core.OrderCore.*;
import static com.decorumhq.decorum.internal.core.AgentCore.*;
import static com.decorumhq.decorum.internal.core.StateCore.*;

import com.decorumhq.decorum.internal.Pair;
import com.decorumhq.decorum.internal.Prelude;
import java.util.List;
import java.util.Objects;

/*
 * # Working backwards
 *
 * `todo` starts from a fact that is wanted and finds the steps that have to happen first. There is no other
 * planner: asking for a phone number, looking up a customer, reading out a legal notice and getting a yes are
 * all handled as the next thing that is missing.
 */
public final class PlanCore {
  private PlanCore() {}

  /** A step that has to happen next. */
  public sealed interface Todo {
    /** The model has to get this from the user or work it out. */
    record Ask(String fact) implements Todo {}
    /** This is left out, so continue without it. */
    record Skip(String fact) implements Todo {}
    /** Only the application can supply this, perhaps after the user has done something. */
    record Outside(String fact) implements Todo {}
    /** Everything this lookup or act needs is known, so it can start. */
    record Start(String fact) implements Todo {}
    /** This line can be said now. */
    record Tell(String fact) implements Todo {}
    /** This is already running or being said. */
    record Busy(String fact) implements Todo {}
    /** This didn't work with the current values, but it may work with others. */
    record Fix(String fact, String reason) implements Todo {}
    /**
     * This can't be done, at least for now. The model says why and doesn't ask for anything else that it
     * needs.
     */
    record Stuck(String fact, String reason) implements Todo {}
  }

  static boolean todoIsStuck(Todo todo2) {
    return todo2 instanceof Todo.Stuck;
  }

  /** Whether the engine can do this without the user. */
  static boolean todoIsReady(Todo todo2) {
    return todo2 instanceof Todo.Start || todo2 instanceof Todo.Skip;
  }

  /** Whether this is something that didn't work with the current values. */
  static boolean todoIsFix(Todo todo2) {
    return todo2 instanceof Todo.Fix;
  }

  /** Whether this can only continue if a known value changes or if the application supplies something. */
  private static boolean todoIsDetour(Todo todo2) {
    return todo2 instanceof Todo.Fix || todo2 instanceof Todo.Outside;
  }

  /** The fact that the model has to ask for, if this is a step for the model. */
  private static String todoAsks(Todo todo2) {
    switch (todo2) {
      case Todo.Ask it -> {
        String fact = it.fact();
        return fact;
      }
      case Todo.Outside it -> {
        String fact = it.fact();
        return fact;
      }
      case Todo.Fix it -> {
        String fact = it.fact();
        return fact;
      }
      default -> {
        return null;
      }
    }
  }

  /** The fact that is missing, if the engine can't get it by itself. */
  private static String todoLacks(Todo todo2) {
    switch (todo2) {
      case Todo.Ask it -> {
        String fact = it.fact();
        return fact;
      }
      case Todo.Outside it -> {
        String fact = it.fact();
        return fact;
      }
      case Todo.Fix it -> {
        String fact = it.fact();
        return fact;
      }
      case Todo.Stuck it -> {
        String fact = it.fact();
        return fact;
      }
      default -> {
        return null;
      }
    }
  }

  /** Whether the fact is known or, for reference text, may be used. */
  static boolean factHolds(Fact f, State s) {
    if (f.how() instanceof How.Know) {
      return factReady(f, s.known());
    }
    return look(s.known(), f.name()) != null;
  }

  /**
   * Removes values that can change without the user wanting something else. A change in one of those is no
   * reason to do something again, or to ask for it again.
   */
  static List<Input> lasting(Agent a, List<Input> roots) {
    return Prelude.filter(
      roots,
      i -> !Prelude.or(Prelude.mapSome(agentFind(a, i.fact()), f -> factDrifts(f)), false)
    );
  }

  /**
   * Whether this "no" still applies to the current values. A lookup can have another result as soon as any of
   * its inputs has changed. But an act isn't tried again because a lookup or the application now says something
   * else.
   */
  private static boolean failureStands(Failure x, Agent a, Work w, List<Known> known) {
    return !x.broke() && !x.again() && current(w.act() ? lasting(a, x.roots()) : x.inputs(), known);
  }

  /**
   * The step for a fact that is known but doesn't meet the need. {@code text} is its value in the language that the
   * user speaks.
   */
  private static Todo factUnfit(Fact f, Value v, String text) {
    if (factOpen(f)) {
      return new Todo.Fix(f.name(), f.secret() ? "that will not do" : "it cannot be " + text);
    }
    return new Todo.Stuck(
      f.name(),
      f.secret()
        ? "it is not what it has to be"
        : !factWatched(f)
          ? "it is " + text
          : v.data().equals("false")
            ? "nothing that they have said shows it"
            : "they have said so, and it has to wait as long as that is so"
    );
  }

  /**
   * Whether the user has said no to this question. If only a lookup or the application says something else
   * now, it's still the same question.
   */
  static boolean refusedLine(Agent a, Fact f, State s) {
    return Prelude.any(s.declined(), q -> q.fact().equals(f.name()) && current(lasting(a, q.roots()), s.known()));
  }

  /** Whether the user has already been asked this three times. */
  static boolean wornLine(Agent a, Fact f, State s) {
    return 3L <=
        Prelude.size(
          Prelude.filter(s.asked(), q -> q.fact().equals(f.name()) && current(lasting(a, q.roots()), s.known()))
        );
  }

  /** What still has to happen until the user has heard a line and, if it's a question, has said yes to it. */
  private static List<Todo> todoLine(Agent a, Fact f, State s) {
    if (Prelude.any(s.talk(), t -> Objects.equals(t.line(), f.name()) && t.hearing() == Hearing.SAYING)) {
      return List.<Todo>of(new Todo.Busy(f.name()));
    }
    if (s.question() != null && s.question().fact().equals(f.name()) &&
        !questionOutdated(a, s.question(), s.known())) {
      return List.<Todo>of(new Todo.Busy(f.name()));
    }
    if (factConfirms(f) && refusedLine(a, f, s)) {
      return List.<Todo>of(new Todo.Stuck(f.name(), "they said no"));
    }
    return factConfirms(f) && wornLine(a, f, s)
      ? List.<Todo>of(new Todo.Stuck(f.name(), "we asked three times and got no clear answer"))
      : List.<Todo>of(new Todo.Tell(f.name()));
  }

  /** Whether this is running. A lookup that was started with values that have changed since doesn't count. */
  static boolean running(Fact f, State s) {
    return Prelude.any(
      s.runs(),
      r -> r.fact().equals(f.name()) && !r.aside() && !r.late() && (factActs(f) || current(r.inputs(), s.known()))
    );
  }

  /**
   * The number of attempts that count against the limit. If the agent sets {@code tries}, a "no" counts too, and so
   * does a run that hasn't returned yet, because several at once could otherwise get around the limit. Without
   * {@code tries}, only errors and timeouts count, and those of a what-if only count against other what-ifs
   * ({@code aside}).
   */
  static long attempts(Fact f, Work w, boolean aside, State s) {
    List<Failure> failed = Prelude.filter(s.failures(), x -> x.fact().equals(f.name()) && !x.free());
    if (w.tries() != null) {
      return Prelude.size(failed) +
          Prelude.size(Prelude.filter(s.runs(), r -> r.fact().equals(f.name()) && !r.late()));
    }
    return Prelude.size(Prelude.filter(failed, x -> x.broke() && (aside || !x.aside())));
  }

  static long workLimitOfTries(Work w) {
    return Prelude.or(w.tries(), 3L);
  }

  /** Why a lookup or an act can't start because of earlier failures. Empty if it can. */
  private static List<Todo> blocked(Agent a, Fact f, Work w, State s) {
    List<Failure> failed = Prelude.filter(s.failures(), x -> x.fact().equals(f.name()));
    List<Failure> counted = Prelude.filter(failed, x -> !x.free());
    if (w.act() && Prelude.any(failed, x -> x.broke())) {
      return List.<Todo>of(
        new Todo.Stuck(
          f.name(),
          "something went wrong while it was being done, and nobody can tell whether it was done or not. " +
          (w.unsure().isEmpty() ? "Say exactly that. " : "They have been told. ") +
          "It must not be done again"
        )
      );
    }
    if (workLimitOfTries(w) <= attempts(f, w, false, s)) {
      if (Prelude.size(counted) < workLimitOfTries(w)) {
        return List.<Todo>of(new Todo.Busy(f.name()));
      }
      return List.<Todo>of(
        new Todo.Stuck(
          f.name(),
          Prelude.or(Prelude.mapSome(Prelude.last(counted), x -> x.reason() + ", and"), "it did not work out, and") +
          " it cannot be tried again in this conversation"
        )
      );
    }
    Failure x = Prelude.find(failed, x2 -> failureStands(x2, a, w, s.known()));
    if (x != null) {
      return List.<Todo>of(new Todo.Fix(f.name(), x.reason()));
    }
    return List.<Todo>of();
  }

  /**
   * Why there's nothing to plan for a lookup or an act: it's running, or it can't be done. Empty if there is
   * something to plan.
   */
  private static List<Todo> settledWork(Agent a, Fact f, State s) {
    if (f.how() instanceof How.Run) {
      Work w = ((How.Run) f.how()).work();
      return running(f, s) ? List.<Todo>of(new Todo.Busy(f.name())) : blocked(a, f, w, s);
    }
    return List.<Todo>of();
  }

  /**
   * Whether nothing more will come from the user, because they've left or are about to, and everything they
   * said has been noted.
   */
  private static boolean silenced(State s) {
    return (s.gone() != null || s.leaving()) && !s.unread() && s.thought() == null && s.refused().isEmpty() &&
        s.hints().isEmpty();
  }

  /**
   * Whether the engine continues without this fact. It has to be optional. Then it's skipped if the model
   * never asks for it, if the user has left it out, if nothing more will come from the user, or if they've been
   * asked for it twice.
   */
  private static boolean skipped(Fact f, State s) {
    return factBlank(f) != null &&
        (f.unasked() || factGuessed(f) || s.waived().contains(f.name()) || silenced(s) ||
        !s.unread() && !s.sought().contains(f.name()) &&
        2L <= Prelude.size(Prelude.filter(s.begged(), x -> x.equals(f.name()))));
  }

  /** The last step for {@code f}, once everything it needs is known. */
  private static List<Todo> finalStep(Agent a, Fact f, State s) {
    if (skipped(f, s)) {
      return List.<Todo>of(new Todo.Skip(f.name()));
    }
    switch (f.how()) {
      case How.Ask it -> {
        return List.<Todo>of(new Todo.Ask(f.name()));
      }
      case How.Infer it -> {
        return List.<Todo>of(new Todo.Ask(f.name()));
      }
      case How.Pick it -> {
        return List.<Todo>of(new Todo.Ask(f.name()));
      }
      case How.Run it -> {
        return List.<Todo>of(new Todo.Start(f.name()));
      }
      case How.Say it -> {
        return todoLine(a, f, s);
      }
      case How.Confirm it -> {
        return todoLine(a, f, s);
      }
      case How.Know it -> {
        return List.<Todo>of();
      }
      case How.Given it -> {
        return List.<Todo>of(new Todo.Outside(f.name()));
      }
      case How.Watch it -> {
        return List.<Todo>of(new Todo.Stuck(f.name(), "nothing that they have said shows it"));
      }
    }
  }

  /**
   * The steps of the first way that is open. If there is none, these are the steps of the first way that isn't
   * stuck, or else of the first one. This way, the user isn't asked to change what they've said while another way
   * works.
   */
  private static List<Todo> bestWay(String name, List<List<Todo>> ways) {
    List<Todo> way = Prelude.find(ways, way2 -> !Prelude.any(way2, t -> todoIsStuck(t) || todoIsDetour(t)));
    if (way != null) {
      return way;
    }
    List<Todo> way2 = Prelude.find(ways, way3 -> !Prelude.any(way3, PlanCore::todoIsStuck));
    if (way2 != null) {
      return way2;
    }
    return Prelude.orGet(Prelude.first(ways), () -> List.<Todo>of(new Todo.Stuck(name, "it can never be done")));
  }

  /** The steps from {@code todo}, each of them once. */
  public static List<Todo> plan(Agent a, State s, String name) {
    List<Known> live = counting(s.known());
    Order order = webOrder(agentOpenWeb(a, live, agentDepth(a), List.<Links>of(), List.of(name)));
    if (order.left().isEmpty() && Prelude.size(order.names()) <= agentDepth(a)) {
      List<Pair<String, List<String>>> reach = reachFor(a, s, order.names());
      return stepsIn(
        Prelude.fold(
          order.names(),
          (found, x) -> Prelude.append(
            List.of(new Pair<String, List<Todo>>(x, distinctSteps(stepsFor(a, s, live, reach, found, x)))),
            found
          ),
          List.<Pair<String, List<Todo>>>of()
        ),
        name
      );
    }
    List<String> names = unseen(
      List.<String>of(),
      Prelude.append(List.of(name), Prelude.flatMap(a.facts(), f -> Prelude.append(List.of(f.name()), factNeeded(f))))
    );
    List<Pair<String, List<String>>> reach = reachFor(a, s, names);
    List<Pair<String, List<Todo>>> start = Prelude.map(
      names,
      x -> new Pair<String, List<Todo>>(x, List.<Todo>of(new Todo.Stuck(x, "its needs go round in circles")))
    );
    return stepsIn(
      stepsForAll(
        a,
        s,
        live,
        reach,
        names,
        Prelude.fold(a.facts(), (found, x) -> stepsForAll(a, s, live, reach, names, found), start)
      ),
      name
    );
  }

  /** {@code factHolds}, if {@code live} has everything that is known now. */
  private static boolean factHoldsIn(Fact f, List<Known> live) {
    if (f.how() instanceof How.Know) {
      return Prelude.all(
        factAllNeeds(f),
        group -> Prelude.any(group, way -> Prelude.all(way, n -> needHoldsIn(n, live)))
      );
    }
    return Prelude.any(live, k -> k.fact().equals(f.name()));
  }

  /** The facts that {@code todo} looks at next after {@code name}, and perhaps some more. */
  private static List<String> agentOpenNeeds(Agent a, List<Known> live, String name) {
    Fact f = agentFind(a, name);
    if (f == null) {
      return List.<String>of();
    }
    return factHoldsIn(f, live)
      ? List.<String>of()
      : Prelude.filter(factNeeded(f), n -> !Prelude.any(live, k -> k.fact().equals(n)) || agentFind(a, n) == null);
  }

  /** Everything that has to be worked out for {@code names}. {@code web} has what was found on the levels above. */
  private static List<Links> agentOpenWeb(Agent a, List<Known> live, long n, List<Links> web, List<String> names) {
    while (true) {
      if (n == 0L) {
        return web;
      }
      long fuel = n - 1;
      if (names.isEmpty()) {
        return web;
      }
      List<Links> level = Prelude.map(names, name -> new Links(name, agentOpenNeeds(a, live, name)));
      List<Links> web2 = Prelude.append(level, web);
      n = fuel;
      web = web2;
      names = unseen(Prelude.map(web2, x2 -> x2.name()), Prelude.flatMap(level, x3 -> x3.needs()));
    }
  }

  /** {@code Agent.covers}, if {@code reach} says which facts each name leads to. */
  private static boolean coversBy(List<Pair<String, List<String>>> reach, String fact, List<Need> way) {
    return Prelude.any(way, n -> lists(reach, n.fact(), fact));
  }

  /** {@code sorted}, if {@code reach} says which of the facts in {@code leaning} each name leads to. */
  private static List<List<Need>> sortedBy(
    Agent a,
    Fact f,
    State s,
    List<Pair<String, List<String>>> reach,
    List<List<Need>> group
  ) {
    if (Prelude.size(group) < 2L) {
      return group;
    }
    List<List<Need>> ways = Prelude.filter(
      Prelude.flatMap(factAllNeeds(f), group2 -> group2),
      way -> !Prelude.any(way, n -> agentIsConfirm(a, n.fact()))
    );
    String fact = Prelude.find(
      s.leaning(),
      fact2 -> Prelude.any(group, way -> coversBy(reach, fact2, way)) &&
          Prelude.size(Prelude.filter(ways, way -> coversBy(reach, fact2, way))) == 1L
    );
    if (fact == null) {
      return group;
    }
    return Prelude.append(
      Prelude.filter(group, way -> coversBy(reach, fact, way)),
      Prelude.filter(group, way -> !coversBy(reach, fact, way))
    );
  }

  /** The steps that were found for {@code name}. */
  private static List<Todo> stepsIn(List<Pair<String, List<Todo>>> found, String name) {
    return Prelude.or(
      Prelude.mapSome(Prelude.find(found, x -> x.first().equals(name)), x -> x.second()),
      List.<Todo>of()
    );
  }

  /** {@code todo} for a single name, if {@code found} has the steps for everything it needs. */
  private static List<Todo> stepsFor(
    Agent a,
    State s,
    List<Known> live,
    List<Pair<String, List<String>>> reach,
    List<Pair<String, List<Todo>>> found,
    String name
  ) {
    Fact f = agentFind(a, name);
    if (f == null) {
      return List.<Todo>of(new Todo.Stuck(name, "there is no such fact"));
    }
    if (factHoldsIn(f, live)) {
      return List.<Todo>of();
    }
    List<Todo> stop = settledWork(a, f, s);
    if (!stop.isEmpty()) {
      return stop;
    }
    List<Todo> first = Prelude.flatMap(factAllNeeds(f), group -> Prelude.any(
      group,
      way -> Prelude.all(way, n -> needHoldsIn(n, live))
    )
      ? List.<Todo>of()
      : bestWay(name, Prelude.map(sortedBy(a, f, s, reach, group), way -> Prelude.flatMap(way, n -> {
        if (needHoldsIn(n, live)) {
          return List.<Todo>of();
        }
        Known k = Prelude.find(live, k2 -> k2.fact().equals(n.fact()));
        Fact g = agentFind(a, n.fact());
        if (k != null && g != null) {
          return List.<Todo>of(factUnfit(g, k.value(), valueTextIn(k.value(), agentSpoken(a, s.known()))));
        }
        return stepsIn(found, n.fact());
      }))));
    return !first.isEmpty() ? first : finalStep(a, f, s);
  }

  /** Each step once. */
  private static List<Todo> distinctSteps(List<Todo> steps) {
    return Prelude.fold(
      steps,
      (all, t) -> Prelude.any(all, x -> x.equals(t)) ? all : Prelude.append(all, List.<Todo>of(t)),
      List.<Todo>of()
    );
  }

  /** The steps for each of {@code names}, given the ones that were found before. */
  private static List<Pair<String, List<Todo>>> stepsForAll(
    Agent a,
    State s,
    List<Known> live,
    List<Pair<String, List<String>>> reach,
    List<String> names,
    List<Pair<String, List<Todo>>> found
  ) {
    return Prelude.map(
      names,
      name -> new Pair<String, List<Todo>>(name, distinctSteps(stepsFor(a, s, live, reach, found, name)))
    );
  }

  /**
   * Which of the facts in {@code leaning} everything leads to, if there's more than one way to any of {@code names}. Otherwise
   * nobody asks.
   */
  private static List<Pair<String, List<String>>> reachFor(Agent a, State s, List<String> names) {
    if (s.leaning().isEmpty()) {
      return List.<Pair<String, List<String>>>of();
    }
    return Prelude.any(
      names,
      name -> Prelude.any(
        Prelude.or(Prelude.mapSome(agentFind(a, name), f -> f.needs()), List.<List<List<Need>>>of()),
        group -> 1L < Prelude.size(group)
      )
    )
      ? agentReach(a, s.leaning())
      : List.<Pair<String, List<String>>>of();
  }

  /**
   * Everything that is missing for the user's requests, except for a yes. Only the user can give that,
   * whatever the application supplies.
   */
  static List<String> lacking(Agent a, State s) {
    return Prelude.filter(
      Prelude.flatMap(s.wants(), w -> Prelude.filterMap(plan(a, s, w), PlanCore::todoLacks)),
      x -> !agentIsConfirm(a, x)
    );
  }

  /** The facts that were missing before the application supplied something and are no longer missing. */
  static List<String> arrived(Agent a, State s) {
    List<String> left = lacking(a, s);
    return Prelude.filter(s.lacked(), x -> !left.contains(x));
  }

  /** The steps for the current request. This is the latest one that isn't stuck. */
  static List<Todo> focus(Agent a, State s) {
    return Prelude.or(
      Prelude.findSome(s.wants(), w -> {
        List<Todo> way = plan(a, s, w);
        return Prelude.any(way, PlanCore::todoIsStuck) ? null : way;
      }),
      List.<Todo>of()
    );
  }

  /** The facts that the model should get from the user. */
  public static List<String> missing(Agent a, State s) {
    return Prelude.filterMap(focus(a, s), PlanCore::todoAsks);
  }

  /** Whether one of the user's requests is waiting for this. */
  static boolean awaited(Agent a, State s, String fact) {
    return Prelude.any(s.wants(), w -> Prelude.any(plan(a, s, w), x -> x.equals(new Todo.Busy(fact))));
  }

  /**
   * The questions that keep this request from going ahead, because the user has said no or was asked three
   * times without a clear answer. This doesn't wait until everything else is known, because some of it may be out
   * of date by now.
   */
  static List<String> refused(Agent a, State s, String want) {
    List<Fact> own = Prelude.filterMap(
      Prelude.or(Prelude.mapSome(agentFind(a, want), f -> factNeeded(f)), List.<String>of()),
      name -> agentFind(a, name)
    );
    return Prelude.filterMap(
      Prelude.append(
        Prelude.flatMap(Prelude.filter(own, f -> factConfirms(f)), f -> todoLine(a, f, s)),
        plan(a, s, want)
      ),
      t -> {
        if (t instanceof Todo.Stuck) {
          String fact = ((Todo.Stuck) t).fact();
          return agentIsConfirm(a, fact) ? fact : null;
        }
        return null;
      }
    );
  }
}
