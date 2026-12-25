// Generated from core/ by `lake exe render`. Don't edit it.

package com.decorumhq.decorum.internal.core;

import static com.decorumhq.decorum.internal.core.ValuesKindsCore.*;
import static com.decorumhq.decorum.internal.core.AgentCore.*;
import static com.decorumhq.decorum.internal.core.StateCore.*;
import static com.decorumhq.decorum.internal.core.PlanCore.*;
import static com.decorumhq.decorum.internal.core.BriefCore.*;

import com.decorumhq.decorum.internal.Prelude;
import java.util.List;
import java.util.Objects;

/*
 * # The engine
 *
 * `step` takes the agent, the time, an event and the state, and returns the next state. The `out` field of that
 * state lists what the host has to do. The host is the code around the core, such as
 * `adapters/typescript/src/conversation.ts`. It plays the words, calls the models, runs the application code, and reports
 * the results as more events. `step` itself is a pure function.
 *
 * Every step has three parts:
 *
 * 1. `absorb` writes down what has happened: what was said, heard, noted or returned.
 * 2. `drive` does everything that doesn't need a model.
 * 3. `rest` calls the model if there is still something to say, or waits.
 *
 * Application code is only started in `launch`, exact words are only said in `utter`, and the words of the model
 * are only passed on in `voice`. That makes it possible to prove something about them.
 */
public final class StepCore {
  private StepCore() {}

  /** What application code returned. */
  public sealed interface Outcome {
    record Ok(Value value) implements Outcome {}
    /**
     * A clear no: not found, not allowed, not available. The user is told {@code tell} in exactly these words,
     * unless it's empty. The facts in {@code stale} are out of date, like the list of free tables when one was just
     * taken. With {@code free}, this doesn't count as an attempt.
     */
    record No(String reason, String tell, List<String> stale, boolean free) implements Outcome {}
    /** It threw an error, or never returned. */
    record Broke(String reason) implements Outcome {}
  }

  public sealed interface Event {
    record Begin() implements Event {}
    /** The user started to talk. */
    record Speaking() implements Event {}
    /** The user has probably finished. This is what they've said so far. */
    record Maybe(String text, String plain) implements Event {}
    /**
     * The user has finished. {@code plain} is {@code text} in lower case and without punctuation. It's empty if there was
     * only noise. {@code seen} is the last turn that the user had seen when they started, if the host knows.
     *
     * @param seen can be {@code null}
     */
    record Said(String text, String plain, Long seen) implements Event {}
    /** The user pressed a button to answer the question in turn {@code turn}. */
    record Pressed(boolean yes, long turn) implements Event {}
    /** Everything that there is of this turn so far has been played or shown. */
    record Heard(long id) implements Event {}
    /** This turn was interrupted. {@code text} is what the user heard of it. */
    record Cut(long id, String text) implements Event {}
    /** The next words of the model. */
    record Spoke(long call, String text) implements Event {}
    /** How the reply to the question of this call was read. */
    record Read(long call, Reading reading) implements Event {}
    record Noted(long call, Notes notes) implements Event {}
    /** The check for {@code watch} facts is done, and this is what it found. */
    record Sensed(long lookout, List<Note> found) implements Event {}
    /** The model call is over. */
    record Thought(long call) implements Event {}
    /**
     * The model call failed. If the model {@code declined} to answer, there is no point in asking the same thing
     * again.
     */
    record Lost(long call, boolean declined) implements Event {}
    record Ran(long run, Outcome outcome) implements Event {}
    /**
     * The application supplies the value of a {@code given} fact, or takes it back.
     *
     * @param value can be {@code null}
     */
    record Told(String fact, Value value) implements Event {}
    /** The application ends the conversation with these words. */
    record Finish(String text) implements Event {}
    /**
     * The user has left. Nothing more is said, but the engine still works on what they said last, for up to 30
     * seconds. With {@code atOnce} it stops right away, and only application code that is already running may finish.
     */
    record Gone(boolean atOnce) implements Event {}
    /**
     * The conversation continues after the engine wasn't running for a while. The time limits of everything
     * that was running start again, and the model is called again.
     */
    record Resumed() implements Event {}
    record Tick() implements Event {}
  }

  /** Whether something the agent says is still being played. */
  public static boolean audible(State s) {
    return Prelude.any(s.talk(), t -> t.hearing() == Hearing.SAYING);
  }

  /**
   * Whether a question that needs a yes is open or is being said right now. If a value in it has changed, it no longer
   * counts, and the engine asks again without waiting for an answer.
   */
  private static boolean asking(Agent a, State s) {
    return s.question() != null && !questionOutdated(a, s.question(), s.known()) ||
        Prelude.any(s.talk(), t -> t.hearing() == Hearing.SAYING && t.line() != null && agentIsConfirm(a, t.line()));
  }

  /**
   * Whether it's the user's turn to say yes or no. If they've said something else instead, for example because
   * the question needs a button, it's the agent's turn.
   */
  private static boolean awaiting(Agent a, State s) {
    return asking(a, s) && !(s.question() != null && questionReplied(s.question(), s));
  }

  /**
   * Says exact words. Does nothing while the user is talking or after they've left. An open question is
   * closed, because a "yes" could now be meant for these words.
   */
  private static State utter(Turn t, State s) {
    if (stateHushed(s) || t.text().isEmpty()) {
      return s;
    }
    return s.toBuilder()
        .talk(
          Prelude.append(
            s.talk(),
            List.of(t.toBuilder().id(s.nextId()).who(Speaker.AGENT).hearing(Hearing.SAYING).build())
          )
        )
        .question(null)
        .owed(null)
        .unanswered(false)
        .quiet(null)
        .nextId(s.nextId() + 1L)
        .out(
          Prelude.append(s.out(), List.<Effect>of(new Effect.Say(s.nextId(), t.text()), new Effect.Close(s.nextId())))
        )
        .build();
  }

  /** Says the {@code fallback}, so that the user isn't left in silence when there is no answer. */
  private static State apologize(Agent a, State s) {
    State src = utter(Turn.builder(agentSpeaking(a, s.known()).fallback()).build(), s);
    return src.toBuilder().unanswered(false).vain(false).build();
  }

  /**
   * Passes on words of the model. Does nothing while the user is talking or after they've left. If the engine
   * has said something since the model's last words, such as a filler, the model's turn moves behind that, because
   * {@code talk} is in the order in which things are played.
   */
  private static State voice(long id, String text, State s) {
    if (stateHushed(s) || text.isEmpty()) {
      return s;
    }
    String before = Prelude.or(Prelude.mapSome(Prelude.find(s.talk(), t -> turnIsOf(t, id)), t -> t.text()), "");
    return s.toBuilder()
        .talk(
          Prelude.append(
            Prelude.filter(s.talk(), t -> !turnIsOf(t, id)),
            List.of(Turn.builder(before + text).id(id).hearing(Hearing.SAYING).own(true).build())
          )
        )
        .question(null)
        .owed(null)
        .unanswered(false)
        .vain(false)
        .quiet(null)
        .out(Prelude.append(s.out(), List.<Effect>of(new Effect.Say(id, text))))
        .build();
  }

  /**
   * Whether the user's words are still being checked for {@code watch} facts, and the check hasn't taken too long
   * yet. While this is true, no answer goes out.
   */
  private static boolean watching(State s) {
    return Prelude.any(s.lookouts(), w -> !w.late());
  }

  /**
   * Cancels the model call. {@code news} is set, so that the model is called again, if the call hadn't written its note
   * yet, if the note is still held back, or if the model was told something that the user has to hear.
   */
  private static State abandon(State s) {
    if (s.thought() == null) {
      return s;
    }
    Thought t = s.thought();
    return s.toBuilder()
        .thought(null)
        .news(s.news() || !t.mending() && (!t.noted() || thoughtHeld(t) || watching(s)) || t.due())
        .due(s.due() || t.due())
        .out(Prelude.append(s.out(), List.<Effect>of(new Effect.Forget(t.id()))))
        .build();
  }

  /**
   * If the reply to a question is still being read, opens that question again, even if something else has been
   * said since.
   */
  private static State reopen(State s) {
    Question q = Prelude.mapSome(s.thought(), t -> t.question());
    if (q == null) {
      return s;
    }
    return s.toBuilder().question(q).build();
  }

  /**
   * Cancels the model call and restores what it was meant to deal with: the user's words still need an answer,
   * and the question that they may have answered is open again. If the call asked whether the user really wants to
   * leave, the next one asks that again.
   */
  private static State dropThought(State s) {
    boolean left = s.thought() != null && s.thought().parting() &&
        (!s.thought().noted() || thoughtHeld(s.thought()) || watching(s));
    State s2 = abandon(reopen(s));
    return left ? s2.toBuilder().refused(Prelude.append(s2.refused(), List.of(TOO_EARLY))).build() : s2;
  }

  /** Hands the conversation over to a person, unless the user has already left. */
  private static State handOff(String reason, State s) {
    if (s.gone() != null) {
      return s;
    }
    State s2 = abandon(s);
    return s2.toBuilder()
        .over(true)
        .out(Prelude.append(s2.out(), List.<Effect>of(new Effect.Handoff(reason))))
        .build();
  }

  private static State refuse(String why, State s) {
    return s.toBuilder().refused(Prelude.append(s.refused(), List.of(why))).build();
  }

  /**
   * The user agreed to exactly the values in {@code q}. If one of them has another value now, the yes doesn't count
   * and the engine asks again. If one is only out of date, it's looked up again first, and the yes counts if the
   * result is the same.
   */
  private static State grant(Agent a, long now, Trust trust, Question q, State s) {
    State s2 = s.toBuilder()
        .question(null)
        .asked(Prelude.filter(s.asked(), x -> !x.fact().equals(q.fact())))
        .agreed(q.fact())
        .vain(true)
        .build();
    Fact f = agentFind(a, q.fact());
    if (f == null) {
      return s2;
    }
    if (factConfirms(f) && undisturbed(q.inputs(), s2.known())) {
      return s2.toBuilder()
          .known(
            learn(
              s2.known(),
              Known.builder(f.name(), Value.builder("true", "yes").build(), trust, now).inputs(q.inputs()).build()
            )
          )
          .build();
    }
    return s2;
  }

  /**
   * Drops the requests that the user won't say yes to for now. They're taken up again when the user asks for
   * them.
   */
  private static State shelve(Agent a, State s) {
    return s.toBuilder().wants(Prelude.filter(s.wants(), w -> refused(a, s, w).isEmpty())).build();
  }

  /**
   * Calls {@code shelve} once the user's last words have been understood. Before that it's too early: the words may
   * contain the yes, or other values that make it a new question.
   */
  private static State giveUp(Agent a, State s) {
    return s.unread() ? s : shelve(a, s);
  }

  private static State decline(Question q, State s) {
    return s.toBuilder().question(null).declined(Prelude.append(s.declined(), List.of(q))).build();
  }

  /**
   * Acts on how the reply was read. If it was neither yes nor no, the question is closed for now and asked
   * again later.
   */
  private static State judge(Agent a, long now, Question q, Reading reading, State s) {
    switch (reading) {
      case YES -> {
        return grant(a, now, Trust.HEARD, q, s);
      }
      case NO -> {
        return decline(q, s);
      }
      case OTHER -> {
        return s.toBuilder().question(null).build();
      }
      default -> throw Prelude.unreachable();
    }
  }

  /**
   * The user gave the same value again after something had failed with it, so it may be tried once more. It's
   * not enough if the model notes the same value again by itself, because that could go on forever.
   */
  private static State insist(String fact, State s) {
    return s.toBuilder()
        .failures(
          Prelude.map(
            s.failures(),
            x -> x.id() < s.latest() && Prelude.any(x.inputs(), i -> i.fact().equals(fact))
              ? x.toBuilder().again(true).build()
              : x
          )
        )
        .build();
  }

  /**
   * Application code had rejected the value of {@code fact}, and the user has given one again. It's tried again even
   * if the value is the same, because only the application can tell whether it's enough now. This doesn't apply to
   * values that the model worked out by itself.
   */
  private static State offer(String fact, Trust trust, State s) {
    return s.toBuilder()
        .failures(
          Prelude.map(
            s.failures(),
            x -> trust == Trust.HEARD && x.stale().contains(fact) ? x.toBuilder().again(true).build() : x
          )
        )
        .build();
  }

  /**
   * The user has given another value for {@code fact}, so the questions about the old one are forgotten, including a
   * no to them. If the user goes back to the old value, they're asked again.
   */
  private static State reconsider(String fact, State s) {
    return s.toBuilder()
        .asked(Prelude.filter(s.asked(), q -> !questionIsAbout(q, fact)))
        .declined(Prelude.filter(s.declined(), q -> !questionIsAbout(q, fact)))
        .build();
  }

  /**
   * The user has just named something else for {@code f}, but it's too early to note that. The old value is marked
   * as out of date, so that it doesn't count again later, even if everything it was based on comes back the
   * same.
   */
  private static State supplant(Fact f, String text, State s) {
    if (Prelude.any(s.known(), k -> k.fact().equals(f.name()) && !valueReads(k.value(), text))) {
      return s.toBuilder().known(retire(s.known(), List.of(f.name()))).build();
    }
    return s;
  }

  /** The user wants this tried once more with the same values. */
  private static State retry(Agent a, String want, State s) {
    List<String> stopped = Prelude.filterMap(plan(a, s, want), t -> {
      if (t instanceof Todo.Fix) {
        String fact = ((Todo.Fix) t).fact();
        return fact;
      }
      return null;
    });
    return s.toBuilder()
        .failures(
          Prelude.map(
            s.failures(),
            x2 -> x2.id() < s.latest() && stopped.contains(x2.fact()) ? x2.toBuilder().again(true).build() : x2
          )
        )
        .build();
  }

  /** Stores what the model noted. Only {@code fresh} words can change something that is already known. */
  private static State keep(long now, Fact f, Value value, Trust trust, boolean fresh, State s) {
    Known old = stated(s.known(), f.name());
    if (old != null && old.value().data().equals(value.data())) {
      return fresh ? insist(f.name(), s) : s;
    }
    if (old != null && !fresh) {
      return refuse("That is too old to change " + f.name() + ". Quote what they have said since, or ask them.", s);
    }
    if (factReady(f, s.known())) {
      State s2 = s.toBuilder()
          .known(
            learn(
              s.known(),
              Known.builder(f.name(), value, trust, now).inputs(factGather(f, s.known())).turn(s.nextId()).build()
            )
          )
          .build();
      return fresh ? reconsider(f.name(), offer(f.name(), trust, s2)) : s2;
    }
    return refuse("It is too early for " + f.name() + ".", fresh ? supplant(f, value.text(), s) : s);
  }

  /**
   * The first turn whose words can count for {@code value}. This is normally the user's latest turn. If the value
   * replaces another one, it can be any turn after the old one was noted, because the model often asks back before
   * it notes a correction.
   */
  private static long freshFrom(Fact f, Value value, State s) {
    Known k = stated(s.known(), f.name());
    if (k != null) {
      return k.value().data().equals(value.data()) ? s.latest() : Math.min(s.latest(), k.turn());
    }
    return s.latest();
  }

  /**
   * Checks the quote for something the user said, and stores the value. The quote has to be in the turns from
   * {@code freshFrom} on, or in any turn if {@code old} words are accepted. If the value is already known, a wrong quote is
   * ignored.
   */
  private static State keepSaid(long now, Fact f, Value value, String quote, boolean old, State s) {
    boolean fresh = quoted(s.talk(), freshFrom(f, value, s), quote);
    if (stateSaidBefore(s, f.name(), value, quote)) {
      return refuse("\"" + quote + "\" is too old for " + f.name() + ". They have to say it again.", s);
    }
    if (fresh || old && quoted(s.talk(), 0L, quote)) {
      return keep(now, f, value, Trust.HEARD, fresh, s);
    }
    if (Prelude.or(Prelude.mapSome(look(s.known(), f.name()), k -> k.value().data().equals(value.data())), false)) {
      return s;
    }
    if (quoted(s.talk(), 0L, quote)) {
      return refuse("\"" + quote + "\" is too old for " + f.name() + ". They have to say it again.", s);
    }
    return quote.isEmpty()
      ? refuse("The quote for " + f.name() + " is missing. Copy what they said for it.", s)
      : refuse("They did not say \"" + quote + "\" for " + f.name() + ".", s);
  }

  /**
   * Whether older words can count for {@code value}. They can't if the fact expires, if the value has been used
   * already, or if the last answer belonged to something that has changed: another problem needs another
   * solution.
   */
  private static boolean oldWillDo(Fact f, Value value, State s) {
    return f.lasts() == null && !factLapsed(f, s.known()) && !factUsed(f, value, s);
  }

  private static State takeNote(long now, Fact f, Note n, State s) {
    switch (f.how()) {
      case How.Infer it -> {
        Value src = n.value();
        Value value2 = src.toBuilder().items(List.<Item>of()).build();
        return keep(now, f, value2, Trust.ASSUMED, true, s);
      }
      case How.Ask it -> {
        Value src = n.value();
        Value value3 = src.toBuilder().items(List.<Item>of()).build();
        return keepSaid(now, f, value3, n.quote(), oldWillDo(f, n.value(), s), s);
      }
      case How.Pick it -> {
        String list = it.list();
        Known k = look(s.known(), list);
        if (k == null) {
          long first = Prelude.or(
            Prelude.mapSome(
              Prelude.find(s.known(), k2 -> k2.fact().equals(f.name())),
              k2 -> Math.min(s.latest(), k2.turn())
            ),
            s.latest()
          );
          return quoted(s.talk(), first, n.quote()) ? supplant(f, n.value().text(), s) : s;
        }
        Item item = Prelude.find(k.value().items(), i -> i.text().equals(n.value().text()));
        if (item == null) {
          return refuse(
            n.value().text() + " is not how a choice for " + f.name() +
            " is written. If they mean one of the choices, note it as it is listed, and say nothing about this. If not, do not note it again, but tell them that there is no such choice, and which there are.",
            s
          );
        }
        return keepSaid(now, f, itemValue(item), n.quote(), oldWillDo(f, itemValue(item), s), s);
      }
      default -> {
        return refuse("You cannot note " + f.name() + ".", s);
      }
    }
  }

  /**
   * Takes one of the notes. If it's rejected, but the model has {@code asked} the user for the same fact in this
   * answer, the mistake isn't reported. The user is about to say it, and another model call would only ask them a
   * second time.
   */
  private static State takeOne(long now, List<String> asked, Fact f, Note n, State s) {
    State next = takeNote(now, f, n, s);
    return asked.contains(f.name()) ? next.toBuilder().refused(s.refused()).build() : next;
  }

  /**
   * Takes all notes in the order of the configuration, so it doesn't matter in which order the model wrote
   * them.
   */
  private static State takeAll(Agent a, long now, List<Note> notes, List<String> asked, State s) {
    return Prelude.fold(
      a.facts(),
      (s2, f) -> {
        Note n = Prelude.find(notes, n2 -> n2.fact().equals(f.name()));
        if (n != null) {
          return takeOne(now, asked, f, n, s2);
        }
        return s2;
      },
      s
    );
  }

  /**
   * Stores a blank value for something that the user leaves out. If they say it after all, the new value
   * replaces the blank, and whatever was made without it is out of date.
   */
  private static State skip(Agent a, long now, Fact f, State s) {
    Value value2 = agentBlank(a, f);
    if (value2 == null) {
      return s;
    }
    if (!factReady(f, s.known())) {
      return s;
    }
    return s.toBuilder()
        .known(
          learn(s.known(), Known.builder(f.name(), value2, Trust.HEARD, now).inputs(factGather(f, s.known())).build())
        )
        .build();
  }

  /**
   * Starts application code. This is the only place that does. The inputs have to meet every need by
   * themselves. Acts with {@code away} aren't started once the user has left.
   */
  private static State launch(Agent a, long now, Fact f, List<Known> known, boolean aside, State s) {
    List<Input> inputs = agreed(a, known, factGather(f, known));
    if (!factMetBy(f, inputs) || factAway(f) && s.gone() != null) {
      return s;
    }
    return s.toBuilder()
        .known(
          factActs(f)
            ? forget(s.known(), Prelude.map(Prelude.filter(inputs, i -> agentIsConfirm(a, i.fact())), i -> i.fact()))
            : s.known()
        )
        .runs(
          Prelude.append(
            s.runs(),
            List.of(
              Run.builder(s.nextId(), f.name(), inputs, now)
                  .roots(rootsOf(a, known, agentDepth(a), inputs))
                  .aside(aside)
                  .build()
            )
          )
        )
        .news(s.news() && (!factActs(f) || a.always().contains(f.name())))
        .vain(s.vain() && !(factActs(f) && Prelude.any(inputs, i -> agentIsConfirm(a, i.fact()))))
        .nextId(s.nextId() + 1L)
        .out(Prelude.append(s.out(), List.<Effect>of(new Effect.Run(s.nextId(), f.name(), inputs))))
        .build();
  }

  /** Says the {@code wait_} line of this run. */
  private static State tellWait(Agent a, Run r, State s) {
    Work w = Prelude.mapSome(agentFind(agentSpeaking(a, s.known()), r.fact()), f -> factWork(f));
    if (w == null) {
      return s;
    }
    State s2 = utter(Turn.builder(fill(agentSpoken(a, s.known()), w.wait_(), r.inputs())).build(), s);
    return s2.toBuilder()
        .runs(Prelude.map(s2.runs(), x -> x.id() == r.id() ? x.toBuilder().told(true).build() : x))
        .build();
  }

  /** Whether nothing has been said since the user spoke. */
  private static boolean silent(State s) {
    Turn t = Prelude.last(s.talk());
    return t != null && t.who() == Speaker.PERSON;
  }

  /**
   * Starts application code. For an act, the {@code wait_} line is said right away if nothing else has been said
   * since the user spoke, because they have just told the agent to do it. An act with {@code away} is always announced,
   * so that nobody is taken out of the conversation without a word.
   */
  private static State start(Agent a, long now, Fact f, State s) {
    State s2 = launch(a, now, f, s.known(), false, s);
    Run r = Prelude.last(s2.runs());
    if (r != null) {
      return factActs(f) && (silent(s2) || factAway(f)) && r.fact().equals(f.name()) ? tellWait(a, r, s2) : s2;
    }
    return s2;
  }

  /** Whether the same what-if has been tried since the user last spoke, or is running right now. */
  private static boolean tried(Fact f, List<Input> inputs, State s) {
    return Prelude.any(s.asides(), x -> x.fact().equals(f.name()) && x.inputs().equals(inputs)) ||
        Prelude.any(s.runs(), r -> r.aside() && !r.late() && r.fact().equals(f.name()) && r.inputs().equals(inputs));
  }

  /** Skips what the user leaves out for {@code name}, so that a what-if about it can do without it too. */
  private static State skipAll(Agent a, long now, String name, State s) {
    return Prelude.fold(
      plan(a, s, name),
      (s2, t) -> {
        if (t instanceof Todo.Skip) {
          String fact = ((Todo.Skip) t).fact();
          return Prelude.or(Prelude.mapSome(agentFind(a, fact), f -> skip(a, now, f, s2)), s2);
        }
        return s2;
      },
      s
    );
  }

  /**
   * Starts a lookup with other values. This doesn't change anything that is known, so the quotes can come from
   * anything the user has said. A secret lookup can't be tried out, because it would already give too much away if
   * the model knew whether it works.
   */
  private static State suppose(Agent a, long now, State s, Suppose x) {
    Fact f = agentFind(a, x.fact());
    if (f == null) {
      return refuse("There is no " + x.fact() + ".", s);
    }
    Work w = factWork(f);
    if (w == null) {
      return refuse("Only a lookup can be tried out, not " + f.name() + ".", s);
    }
    State s2 = skipAll(a, now, f.name(), s);
    if (w.act() || f.secret() || !w.whatIf()) {
      return refuse(f.name() + " cannot be tried out.", s2);
    }
    if (workLimitOfTries(w) <= attempts(f, w, true, s2)) {
      return refuse(f.name() + " has been tried too often.", s2);
    }
    State supposed = takeAll(
      a,
      now,
      x.given(),
      List.<String>of(),
      s2.toBuilder().latest(0L).refused(List.<String>of()).build()
    );
    List<Known> other = supposed.known();
    if (!supposed.refused().isEmpty()) {
      return s2.toBuilder().refused(Prelude.append(s2.refused(), supposed.refused())).build();
    }
    if (tried(f, agreed(a, other, factGather(f, other)), s2)) {
      return s2;
    }
    return factReady(f, other)
      ? launch(a, now, f, other, true, s2)
      : refuse("There is not enough to look up " + f.name() + " yet.", s2);
  }

  public sealed interface Move {
    record Start(String fact) implements Move {}
    record Tell(String fact) implements Move {}
    /** Continue without this fact. */
    record Skip(String fact) implements Move {}
    /** Tell the user about a result. */
    record Report(Turn news) implements Move {}
    /** Remove this request, because it's done. */
    record Close(String want) implements Move {}
  }

  /** Whether the model isn't in the middle of an answer: no words are held back, and no more are coming. */
  public static boolean settled(State s) {
    return !watching(s) &&
        (s.thought() == null || !thoughtHeld(s.thought()) && (s.thought().noted() || s.thought().muted()));
  }

  /**
   * Whether the agent was cut off three times in a row although the user said nothing. Repeating it doesn't
   * help then, so the engine waits until the user says something.
   */
  public static boolean unheard(State s) {
    return 3L <= s.missed();
  }

  /**
   * Whether the engine can say something or start an act now. Once the user has left, it only has to wait
   * until the model is done and their reply to a question has been read.
   */
  private static boolean free(Agent a, State s) {
    return !s.person() && settled(s) && (s.gone() != null ? answered(a, s) == null : !asking(a, s) && !unheard(s));
  }

  /**
   * Whether this is the wrong moment to ask for a yes. That's the case if the user is waiting for an answer,
   * wants a moment, is about to leave, or has just been asked about something else. Users who hear two questions
   * at once tend to answer only one.
   */
  private static boolean untimely(State s) {
    return s.due() || s.thought() != null && s.thought().due() || s.patient() || s.leaving() ||
        Prelude.any(s.recheck(), i -> current(List.of(i), s.known())) ||
        Prelude.any(s.sought(), x -> look(s.known(), x) == null) ||
        Prelude.any(s.runs(), r -> r.aside() && !r.late());
  }

  /**
   * Whether an act is running that will put out of date what this question is about. The question has to wait
   * for it. The engine doesn't wait for acts that have a longer {@code limit} than usual.
   */
  private static boolean unsettled(Agent a, String fact, State s) {
    return Prelude.any(
      s.runs(),
      r -> !r.late() && !a.always().contains(r.fact()) &&
          Prelude.or(
            Prelude.mapSome(
              Prelude.mapSome(agentFind(a, r.fact()), f -> factWork(f)),
              w -> w.act() && Prelude.or(w.limit(), a.pace().limit()) <= a.pace().limit() &&
                  Prelude.any(workOutdates(w, a), x -> agentLeads(a, agentDepth(a), fact, x))
            ),
            false
          )
    );
  }

  /**
   * Whether the user has agreed to this act with their last words. A yes no longer counts once they say
   * something else.
   */
  private static boolean agreedTo(Agent a, String fact, State s) {
    Fact f = agentFind(a, fact);
    return f != null && Prelude.any(factGather(f, s.known()), i -> agentIsConfirm(a, i.fact()));
  }

  /**
   * Whether this is in {@code always}, depends on a {@code watch} fact and needs nothing from the user. It then doesn't
   * have to wait until the rest of what the user said has been understood.
   */
  public static boolean urgent(Agent a, String fact) {
    return agentAlerts(a).contains(fact) && agentTakes(a, fact).isEmpty();
  }

  /**
   * Turns the next step into a move, if it can be done now. While the user's last words haven't been
   * understood, the engine doesn't ask for a yes, and it starts no acts except those that the user has just agreed
   * to and those that are {@code urgent}. Once the user has left, nothing is said to them, and no act with {@code away} is
   * started.
   */
  private static Move todoMove(Agent a, State s, Todo t) {
    switch (t) {
      case Todo.Start it -> {
        String fact = it.fact();
        if (agentIsAway(a, fact) && s.gone() != null) {
          return null;
        }
        if (!agentIsAct(a, fact) || urgent(a, fact) || free(a, s) && (!s.unread() || agreedTo(a, fact, s))) {
          return new Move.Start(fact);
        }
        return null;
      }
      case Todo.Tell it -> {
        String fact = it.fact();
        if (s.gone() == null && free(a, s) &&
            !(agentIsConfirm(a, fact) && (s.unread() || untimely(s) || unsettled(a, fact, s)))) {
          return new Move.Tell(fact);
        }
        return null;
      }
      case Todo.Skip it -> {
        String fact = it.fact();
        return new Move.Skip(fact);
      }
      default -> {
        return null;
      }
    }
  }

  /**
   * Everything the engine should work on: first what's in {@code always}, then the request it's working on, then
   * whatever can already be done for the other requests.
   */
  private static List<Todo> agenda(Agent a, State s) {
    List<List<Todo>> plans = Prelude.map(s.wants(), w -> plan(a, s, w));
    return Prelude.append(
      Prelude.flatMap(a.always(), w -> plan(a, s, w)),
      Prelude.or(Prelude.find(plans, way -> !Prelude.any(way, PlanCore::todoIsStuck)), List.<Todo>of()),
      Prelude.filter(Prelude.flatMap(plans, way -> way), PlanCore::todoIsReady)
    );
  }

  /**
   * The steps for everything in {@code always} that depends on a {@code watch} fact. They come before everything else,
   * even before results that the user hasn't been told yet.
   */
  private static List<Todo> pressing(Agent a, State s) {
    return Prelude.flatMap(agentAlerts(a), w -> plan(a, s, w));
  }

  private static Move nextMove(Agent a, State s) {
    Move move = Prelude.findSome(pressing(a, s), t -> todoMove(a, s, t));
    if (move != null) {
      return move;
    }
    String w = Prelude.find(
      s.wants(),
      w2 -> Prelude.or(Prelude.mapSome(agentFind(a, w2), f -> factHolds(f, s)), true)
    );
    if (w != null) {
      return new Move.Close(w);
    }
    Turn news = free(a, s) && s.gone() == null ? Prelude.first(s.receipts()) : null;
    if (news != null) {
      return new Move.Report(news);
    }
    return Prelude.findSome(agenda(a, s), t -> todoMove(a, s, t));
  }

  /** Says a line of the configuration. */
  private static State tell(Agent a, Fact f, List<Piece> line, State s) {
    if (!factReady(f, s.known())) {
      return s;
    }
    List<Input> inputs = factGather(f, s.known());
    String tongue = agentSpoken(a, s.known());
    State s2 = utter(
      Turn.builder(fill(tongue, line, inputs))
          .line(f.name())
          .inputs(inputs)
          .roots(rootsOf(a, s.known(), agentDepth(a), inputs))
          .core(fill(tongue, gist(line), inputs))
          .build(),
      s
    );
    return factConfirms(f) ? s2.toBuilder().news(false).vain(false).build() : s2;
  }

  private static State perform(Agent a, long now, Move m, State s) {
    switch (m) {
      case Move.Start it -> {
        String fact = it.fact();
        return Prelude.or(Prelude.mapSome(agentFind(a, fact), f -> start(a, now, f, s)), s);
      }
      case Move.Skip it -> {
        String fact = it.fact();
        return Prelude.or(Prelude.mapSome(agentFind(a, fact), f -> skip(a, now, f, s)), s);
      }
      case Move.Tell it2 -> {
        String fact = it2.fact();
        Fact f = agentFind(agentSpeaking(a, s.known()), fact);
        if (f == null) {
          return s;
        }
        switch (f.how()) {
          case How.Say it -> {
            List<Piece> line = it.line();
            return tell(a, f, line, s);
          }
          case How.Confirm it -> {
            List<Piece> line = it.line();
            return tell(a, f, line, s);
          }
          default -> {
            return s;
          }
        }
      }
      case Move.Report it -> {
        Turn news = it.news();
        State src = utter(
          news.toBuilder()
              .id(0L)
              .who(Speaker.AGENT)
              .plain("")
              .hearing(Hearing.HEARD)
              .own(false)
              .line(null)
              .inputs(List.<Input>of())
              .roots(List.<Input>of())
              .receipt(true)
              .seen(null)
              .build(),
          s
        );
        return src.toBuilder().receipts(Prelude.drop(s.receipts(), 1L)).build();
      }
      case Move.Close it -> {
        String want = it.want();
        return s.toBuilder().wants(Prelude.filter(s.wants(), w -> !w.equals(want))).news(true).due(true).build();
      }
    }
  }

  /** Does everything that can be done without a model. */
  private static State drive(Agent a, long now, long n, State s) {
    while (true) {
      if (n == 0L) {
        return s;
      }
      long fuel = n - 1;
      Move m = nextMove(a, s);
      if (m != null) {
        n = fuel;
        s = perform(a, now, m, s);
        continue;
      }
      return s;
    }
  }

  /**
   * The user asks again for something that is still in {@code wants}: they want it done first, tried again, or want
   * to be asked again. If it's running right now, they may want it once more, and the model is asked about that when
   * it's done. If it needs no yes, it isn't repeated, because there is only the model's word for it.
   */
  private static State urge(Agent a, Fact f, State s) {
    if (factActs(f) && running(f, s)) {
      if (Prelude.any(factNeeded(f), fact -> agentIsConfirm(a, fact))) {
        return s.toBuilder()
            .runs(Prelude.map(s.runs(), r -> r.fact().equals(f.name()) ? r.toBuilder().again(true).build() : r))
            .build();
      }
      return refuse(f.name() + " is being done already.", s);
    }
    List<String> left = refused(a, s, f.name());
    return retry(
      a,
      f.name(),
      s.toBuilder()
          .wants(Prelude.append(List.of(f.name()), Prelude.filter(s.wants(), x -> !x.equals(f.name()))))
          .asked(Prelude.filter(s.asked(), q -> !left.contains(q.fact())))
          .build()
    );
  }

  /**
   * Whether the last time this was done was with the values that are known now. Also true if it was never
   * done.
   */
  private static boolean factRepeats(Fact f, State s) {
    Deed d = Prelude.find(Prelude.reverse(s.deeds()), d2 -> d2.fact().equals(f.name()));
    if (d != null) {
      return undisturbed(d.inputs(), s.known());
    }
    return true;
  }

  /**
   * Whether this is known or done with values that haven't changed. If an act has used up a choice, that alone
   * isn't a change. Otherwise the user would be asked for a second yes when the model notes the request once more
   * after the act. If the user has named another choice, that is a change, even if it's too early to note it.
   */
  private static boolean doneAsIs(String w, State s) {
    Known k = look(s.known(), w);
    if (k == null) {
      return false;
    }
    return undisturbed(k.inputs(), s.known()) &&
        !Prelude.any(
          s.hints(),
          h -> Prelude.any(k.inputs(), i -> i.fact().equals(h.fact()) && !valueReads(i.value(), h.value().text()))
        );
  }

  /**
   * The user may want it once more, or may only have asked about the one that has just been done. The next model call
   * sees that it's done, so it can tell.
   */
  private static State doubt(String w, State s) {
    return refuse(
      w +
      " has been done by now. If they have asked for one more, or for a change that it can make, note want for it again. If they were only talking about this one, leave it.",
      s.toBuilder()
          .repeats(
            Prelude.append(List.of(new Repeat(w, s.nextId())), Prelude.filter(s.repeats(), r -> !r.fact().equals(w)))
          )
          .build()
    );
  }

  /**
   * The user asks for something. If the engine had given up on it, it's taken up again. If it's done, they
   * want it done once more. If the user has said nothing {@code new_}, there is only the model's word for it, and a
   * request that the model was already told about ({@code shown}) is ignored. If it was done while the model was writing,
   * the model is asked again. The same goes for an act that the user has already said yes to with the same values: "Am
   * I all set?" is often noted as a request, and the user would be asked for another yes. If the model notes it once
   * more after that, it is {@code sure}.
   */
  private static State want(Agent a, List<String> shown, boolean new_, boolean sure, String w, State s) {
    Fact f = a.can().contains(w) ? agentFind(a, w) : null;
    if (f == null) {
      return refuse("They cannot ask for " + w + ".", s);
    }
    if (!new_ && (shown.contains(w) || s.leaving() && doneAsIs(w, s))) {
      return s;
    }
    if (shown.contains(w) && s.wants().contains(w)) {
      return urge(a, f, s);
    }
    if (factHolds(f, s) && !factActs(f)) {
      return s;
    }
    if (!new_ && !refused(a, s, w).isEmpty()) {
      return s;
    }
    if (doneAsIs(w, s) &&
        (shown.contains(w) || new_ && !sure && Prelude.any(factNeeded(f), fact -> agentIsConfirm(a, fact)))) {
      return doubt(w, s);
    }
    if (!new_ && doneAsIs(w, s)) {
      return refuse(
        w +
        " is done already. Leave it, and do not offer to do it once more. Only if they have asked for another one as well, note want again, together with what is different about that one, with their words for it as the quote.",
        s
      );
    }
    if (factHolds(f, s) && !Prelude.any(factNeeded(f), fact -> agentIsConfirm(a, fact)) && factRepeats(f, s)) {
      return refuse(w + " is done already, with the same values.", s);
    }
    State s2 = s.toBuilder()
        .known(forget(s.known(), List.of(w)))
        .wants(Prelude.append(List.of(w), Prelude.filter(s.wants(), x -> !x.equals(w))))
        .build();
    List<String> left = Prelude.append(refused(a, s2, w), factNeeded(f));
    return retry(
      a,
      w,
      s2.toBuilder()
          .asked(Prelude.filter(s2.asked(), q -> !left.contains(q.fact())))
          .declined(Prelude.filter(s2.declined(), q -> !left.contains(q.fact())))
          .build()
    );
  }

  /**
   * Whether this request is an act without a {@code confirm} line that is only the model's idea, because the user has
   * said nothing since their requests were noted. Nothing would ask the user for a yes before it's done, so they
   * have to ask for it themselves first.
   */
  private static boolean idea(Agent a, List<String> shown, String w, State s) {
    return s.settled() && !shown.contains(w) && !s.wants().contains(w) && !doneAsIs(w, s) &&
        Prelude.or(
          Prelude.mapSome(
            agentFind(a, w),
            f -> a.can().contains(w) && factActs(f) && !Prelude.any(factNeeded(f), fact -> agentIsConfirm(a, fact))
          ),
          false
        );
  }

  /**
   * Takes one of the noted requests. If it's only the model's idea, it counts as an offer, but only if the
   * user hears what the model says with it.
   */
  private static State wish(Agent a, Thought t, boolean new_, String w, State s) {
    if (!idea(a, t.wants(), w, s)) {
      boolean sure = Prelude.any(s.repeats(), r -> r.fact().equals(w) && r.since() <= t.id());
      return want(a, t.wants(), new_ || sure, sure, w, s);
    }
    if (t.muted()) {
      return s;
    }
    if (Prelude.any(s.talk(), x -> x.id() == t.id())) {
      return s.toBuilder()
          .offered(Prelude.append(List.of(w), Prelude.filter(s.offered(), x -> !x.equals(w))))
          .build();
    }
    return refuse(
      "They have not asked for " + w + ", so it is not done. Offer it to them, and note want when they accept.",
      s
    );
  }

  /**
   * Starts the act that the user has just agreed to, if there is one. This happens before the rest of the note
   * is taken, because the note can change values or hand the conversation over to a person.
   */
  private static State honour(Agent a, long now, State s) {
    return Prelude.or(
      Prelude.findSome(agenda(a, s), t -> {
        if (t instanceof Todo.Start) {
          String fact = ((Todo.Start) t).fact();
          return agreedTo(a, fact, s) ? perform(a, now, new Move.Start(fact), s) : null;
        }
        return null;
      }),
      s
    );
  }

  /**
   * The values that the model asks back about, as they were before its note. This only counts if the model has
   * said something to the user. Facts that the application supplies are left out, because the user can't confirm
   * them with a yes or no.
   */
  private static List<Input> askedBack(Agent a, List<Known> before, List<String> asked, State s) {
    if (!spoke(s)) {
      return List.<Input>of();
    }
    return Prelude.filterMap(
      asked,
      fact -> Prelude.or(Prelude.mapSome(agentFind(a, fact), f -> factSupplied(f)), true)
        ? null
        : Prelude.mapSome(look(before, fact), k -> new Input(fact, k.value(), k.trust()))
    );
  }

  /**
   * Remembers what the model asks back about, which delays the engine's own question. This works three times
   * in a row. As long as the user says nothing {@code new_}, it counts as the same time.
   */
  private static State hold(boolean new_, List<Input> back, State s) {
    if (back.isEmpty()) {
      return s.toBuilder().rechecks(new_ ? 0L : s.rechecks()).build();
    }
    return !new_ && !s.recheck().isEmpty()
      ? s.toBuilder().recheck(back).build()
      : s.rechecks() < 3L ? s.toBuilder().recheck(back).rechecks(s.rechecks() + 1L).build() : s;
  }

  /**
   * Remembers what the model has asked for that is still missing. This doesn't need a limit, because the
   * engine can't continue without it anyway.
   */
  private static State seek(Agent a, List<String> asked, State s) {
    return spoke(s)
      ? s.toBuilder().sought(Prelude.filter(missing(a, s), x -> asked.contains(x) || s.sought().contains(x))).build()
      : s;
  }

  /** Whether this is picked from a list that isn't there yet. */
  private static boolean early(Agent a, State s, String fact) {
    Fact f = agentFind(a, fact);
    if (f == null) {
      return false;
    }
    if (f.how() instanceof How.Pick) {
      String list = ((How.Pick) f.how()).list();
      return look(s.known(), list) == null && !f.secret();
    }
    return false;
  }

  /** Whether the text that was noted for a choice names this item, in full or in part. */
  private static boolean itemIsNamed(Item i, String text) {
    return Prelude.any(
      Prelude.append(List.of(i.text()), Prelude.map(i.also(), r -> r.text())),
      name -> Prelude.has(name, text) || Prelude.has(text, name)
    );
  }

  /**
   * Whether this note is about the second of two things that the user asked for at once, when only the first
   * is done. Older words can count for the second one, but it has to be on the list that they chose from.
   * Otherwise the model might repeat something that was about the first one, like "as soon as possible".
   */
  private static boolean another(Agent a, Note n, State s) {
    List<Input> used = Prelude.flatMap(s.deeds(), d -> Prelude.filter(d.inputs(), i -> i.fact().equals(n.fact())));
    List<Item> list = Prelude.mapSome(
      Prelude.mapSome(
        Prelude.mapSome(agentFind(a, n.fact()), AgentCore::factList),
        l -> Prelude.find(s.known(), k -> k.fact().equals(l))
      ),
      k -> k.value().items()
    );
    List<Item> named = Prelude.filter(Prelude.or(list, List.<Item>of()), i -> itemIsNamed(i, n.value().text()));
    return !used.isEmpty() && !named.isEmpty() &&
        !Prelude.any(named, i -> Prelude.any(used, u -> u.value().data().equals(i.data()))) &&
        quoted(s.talk(), 0L, n.quote());
  }

  /** The hints after this note. A hint is dropped once the choice is known. */
  private static List<Note> hinted(Agent a, List<Note> notes, State s) {
    List<Note> new_ = Prelude.filter(
      notes,
      n -> early(a, s, n.fact()) && (quoted(s.talk(), s.latest(), n.quote()) || another(a, n, s))
    );
    return Prelude.append(
      Prelude.filter(
        s.hints(),
        h -> look(s.known(), h.fact()) == null && !Prelude.any(new_, n -> n.fact().equals(h.fact()))
      ),
      new_
    );
  }

  /**
   * Whether the user has just said yes to a question about this request, and the model already knew about the
   * request. If something about it didn't work out, noting it again means more than that yes.
   */
  private static boolean consented(Agent a, List<String> shown, State s, String w) {
    return shown.contains(w) && s.agreed() != null && agentLeads(a, agentDepth(a), w, s.agreed()) &&
        !Prelude.any(plan(a, s, w), t -> todoIsFix(t));
  }

  /**
   * The user asks for something else while application code is running. New values are then taken to be for
   * the new request.
   */
  private static State passOn(List<String> wants, State s) {
    return wants.isEmpty()
      ? s
      : s.toBuilder()
          .runs(Prelude.map(s.runs(), r -> wants.contains(r.fact()) ? r : r.toBuilder().past(true).build()))
          .build();
  }

  /**
   * The facts in a note that show which way the user wants to go, clearest first. If the model asks for
   * something that it wasn't told is missing, that must be because of what the user has just said, so it comes
   * first. What it was told is missing comes last, because the model asks for that in any case.
   */
  private static List<String> notesNamed(Notes notes, Thought t) {
    return Prelude.append(
      Prelude.filter(notes.asked(), x -> !t.shown().contains(x)),
      Prelude.map(notes.facts(), n -> n.fact()),
      Prelude.filter(notes.asked(), x -> t.shown().contains(x))
    );
  }

  /**
   * Whether the user has been asked this question with the values that are known now, even if they interrupted
   * it.
   */
  private static boolean wasPut(Agent a, State s, String fact) {
    return Prelude.any(s.asked(), q -> q.fact().equals(fact) && current(lasting(a, q.roots()), s.known())) ||
        Prelude.any(
          s.talk(),
          t -> Objects.equals(t.line(), fact) && t.hearing() == Hearing.CUT &&
              current(lasting(a, t.roots()), s.known())
        );
  }

  /** Whether the current request only needs a yes that the user hasn't been asked for yet. */
  private static boolean ahead(Agent a, State s) {
    List<Todo> way = focus(a, s);
    Fact next = Prelude.mapSome(
      Prelude.find(s.wants(), w -> !Prelude.any(plan(a, s, w), PlanCore::todoIsStuck)),
      w -> agentFind(a, w)
    );
    return next != null && Prelude.any(factNeeded(next), fact -> agentIsConfirm(a, fact)) &&
        !Prelude.any(way, t -> t instanceof Todo.Ask || t instanceof Todo.Outside || t instanceof Todo.Fix) &&
        Prelude.any(way, t -> {
          switch (t) {
            case Todo.Tell it -> {
              String fact = it.fact();
              return !wasPut(a, s, fact);
            }
            case Todo.Skip it -> {
              return true;
            }
            case Todo.Start it -> {
              String fact = it.fact();
              return !agentIsAct(a, fact);
            }
            case Todo.Busy it -> {
              String fact = it.fact();
              return !agentIsAct(a, fact) && !agentIsConfirm(a, fact);
            }
            default -> {
              return false;
            }
          }
        });
  }

  /** Whether this request is waiting for the user, or for something that they may have to do. */
  private static boolean waits(Agent a, State s, String w) {
    return Prelude.any(plan(a, s, w), t -> {
      switch (t) {
        case Todo.Ask it -> {
          return true;
        }
        case Todo.Outside it -> {
          return true;
        }
        case Todo.Fix it -> {
          String fact3 = it.fact();
          String reason = it.reason();
          return !stateKnows(s, fact3, reason, false);
        }
        case Todo.Tell it -> {
          String fact4 = it.fact();
          return agentIsConfirm(a, fact4);
        }
        case Todo.Busy it -> {
          String fact5 = it.fact();
          return agentIsConfirm(a, fact5);
        }
        default -> {
          return false;
        }
      }
    });
  }

  /**
   * The model says that the user is leaving. This only counts if the user has said something {@code new_}, or if the
   * model was {@code asked} about it. The quote has to be in what they said last, because models like to say goodbye first
   * and then take their own words for the user's. The model may also think that something is done when it isn't. So the
   * engine doesn't hang up while it's about to ask a question that the user has never heard. If they've already heard
   * it, or if anything else is missing, the model is asked once whether the user really wants to go.
   */
  private static State part(Agent a, Notes notes, boolean new_, boolean asked, State s) {
    if (notes.bye() == null) {
      return s;
    }
    String words = notes.bye();
    if (!(new_ || asked) || ahead(a, s)) {
      return s;
    }
    if (!asked && !quoted(s.talk(), s.latest(), words)) {
      return refuse(notTheirs(words), s);
    }
    return new_ && Prelude.any(s.wants(), w -> waits(a, s, w))
      ? refuse(TOO_EARLY, s)
      : s.toBuilder().leaving(true).build();
  }

  /** What the model is told when it leaves something out and the user hasn't said so. */
  private static String notLeftOut(String fact) {
    return "They have not said that they leave out " + fact +
        ". Ask them for it, or quote the words in which they said so.";
  }

  /** What the model is told when it leaves out something that can't be left out. */
  private static String notWithout(String fact) {
    return "It does not go without " + fact + ". If they do not want to give it, tell them so.";
  }

  /** Whether the user can leave this out. */
  private static boolean agentSpares(Agent a, String fact) {
    return Prelude.mapSome(agentFind(a, fact), AgentCore::factBlank) != null;
  }

  private static State waiveOne(State s, Omission x) {
    return s.toBuilder()
        .known(stated(s.known(), x.fact()) != null ? retire(s.known(), List.of(x.fact())) : s.known())
        .waived(s.waived().contains(x.fact()) ? s.waived() : Prelude.append(s.waived(), List.of(x.fact())))
        .build();
  }

  /**
   * Stores what the user doesn't have or doesn't want to say. A value that they gave before no longer counts.
   * The quote has to be from what they said last. Otherwise the model could skip something that nobody has asked
   * the user for.
   */
  private static State waive(Agent a, List<Omission> without, State s) {
    return Prelude.fold(
      Prelude.filter(without, x -> agentSpares(a, x.fact()) && quoted(s.talk(), s.latest(), x.quote())),
      StepCore::waiveOne,
      s
    );
  }

  /**
   * Tells the model that something doesn't count as left out, but only while it's missing. Models note the
   * same omission again and again with the old quote. If they were called again for that, they would ask for
   * something that is already settled. There's also nothing to correct if the model has {@code asked} the user for it in
   * the same answer. Once the user has left, they can't be asked or told anything.
   */
  private static State dispute(Agent a, List<Omission> without, List<String> asked, State s) {
    List<String> gaps = s.gone() != null ? List.<String>of() : missing(a, s);
    return s.toBuilder()
        .refused(
          Prelude.append(
            s.refused(),
            Prelude.map(
              Prelude.filter(without, x -> gaps.contains(x.fact()) && !asked.contains(x.fact())),
              x -> agentSpares(a, x.fact()) ? notLeftOut(x.fact()) : notWithout(x.fact())
            )
          )
        )
        .build();
  }

  /**
   * The part of a note that still counts once the user has left. They can't be asked, waited for or handed
   * over to a person any more, and nobody needs the answer to a what-if.
   */
  private static Notes notesLast(Notes notes) {
    return notes.toBuilder()
        .asked(List.<String>of())
        .suppose(List.<Suppose>of())
        .wait_(false)
        .human(false)
        .bye(null)
        .build();
  }

  /**
   * Clears the mistakes and outdated hints once the user has left. They won't say anything again, so the
   * engine continues with what it has.
   */
  private static State contented(Agent a, State s) {
    return s.toBuilder()
        .refused(List.<String>of())
        .hints(Prelude.filter(s.hints(), h -> early(a, s, h.fact())))
        .build();
  }

  /** If the model has said anything, the user counts as told about the failures that the model was shown. */
  private static State admit(Thought t, State s) {
    return s.toBuilder()
        .admitted(
          Prelude.append(
            s.admitted(),
            t.muted() || !Prelude.any(s.talk(), x -> x.id() == t.id())
              ? List.<Admission>of()
              : Prelude.map(t.failed(), run -> new Admission(run, t.id()))
          )
        )
        .build();
  }

  private static State takeNotes(Agent a, long now, Thought t, Notes notes, State s) {
    Notes notes2 = s.gone() != null ? notesLast(notes) : notes;
    boolean new_ = s.unread();
    List<Known> before = s.known();
    List<String> asked = t.muted() ? List.<String>of() : notes2.asked();
    List<String> named = notesNamed(notes2, t);
    State s2 = s.toBuilder()
        .leaning(Prelude.append(named, Prelude.filter(s.leaning(), x -> !named.contains(x))))
        .unread(false)
        .offered(s.settled() ? s.offered() : List.<String>of())
        .refused(Prelude.append(s.refused(), notes2.faults()))
        .hints(hinted(a, notes2.facts(), s))
        .lacked(arrived(a, s))
        .build();
    List<String> agreed = Prelude.filter(notes2.want(), w -> consented(a, t.wants(), s2, w));
    State s3 = s2.agreed() == null ? s2 : honour(a, now, s2);
    State s4 = takeAll(a, now, notes2.facts(), asked, waive(a, notes2.without(), s3));
    boolean more = Prelude.any(notes2.want(), w -> !t.wants().contains(w));
    State s5 = Prelude.fold(
      Prelude.reverse(Prelude.filter(notes2.want(), w -> !(agreed.contains(w) || more && t.wants().contains(w)))),
      (s6, w) -> wish(a, t, new_, w, s6),
      s4
    );
    State s6 = passOn(notes2.want(), s5);
    State s7 = Prelude.fold(notes2.suppose(), (s8, x) -> suppose(a, now, s8, x), s6);
    State s8 = hold(new_, askedBack(a, before, asked, s7), s7);
    State s9 = dispute(a, notes2.without(), asked, seek(a, asked, s8));
    State s10 = s9.toBuilder()
        .wants(Prelude.filter(s9.wants(), w -> !(notes2.drop().contains(w) && !notes2.want().contains(w))))
        .settled(s9.settled() || s9.refused().isEmpty())
        .patient(s9.patient() || notes2.wait_())
        .hints(hinted(a, notes2.facts(), s9))
        .build();
    State s11 = part(a, notes2, new_, t.parting(), s10);
    if (notes2.human() && a.human()) {
      return handOff("they need a person", s11);
    }
    if (!s11.refused().isEmpty() && s11.extra() < 2L) {
      return s11.toBuilder()
          .news(true)
          .due(s11.due() || !theirTurn(a, admit(t, s11)))
          .extra(s11.extra() + 1L)
          .build();
    }
    return s11.gone() != null ? contented(a, s11) : s11;
  }

  /**
   * The words of the model are complete, and what the user said has been dealt with. The user now counts as
   * told about the what-ifs that the model was shown, except for those that another turn is telling them right
   * now. If the model's words were cut off or dropped, nothing counts as told.
   */
  private static State endThought(Thought t, State s) {
    boolean spoke = Prelude.any(s.talk(), x -> x.id() == t.id());
    State src = admit(t, s);
    return src.toBuilder()
        .asides(
          Prelude.map(
            s.asides(),
            x -> !t.muted() && t.asides().contains(x.text()) && !asideTelling(x, s)
              ? x.toBuilder().turn(Long.valueOf(t.id())).build()
              : x
          )
        )
        .thought(null)
        .news(s.news() || t.muted() && t.due())
        .unread(false)
        .due(s.due() || t.muted() && t.due())
        .lost(0L)
        .repeats(Prelude.filter(s.repeats(), r -> t.id() < r.since()))
        .out(spoke ? Prelude.append(s.out(), List.<Effect>of(new Effect.Close(t.id()))) : s.out())
        .build();
  }

  /**
   * The model call is over. The model gets another turn if something is missing that it didn't ask for, either
   * because it couldn't know about it or because it answered without a note. It also gets one if the user has a
   * new request that can't be done, because it couldn't know that either. Once the user has left, only a missing
   * note counts.
   */
  private static State wrapUp(Agent a, Thought t, State s) {
    boolean forgetful = s.unread() && !t.noted();
    State s2 = endThought(t, s);
    List<String> gaps = missing(a, s2);
    boolean hanging = !gaps.isEmpty() && !s2.patient() && !s2.leaving() && !t.muted() &&
        !Prelude.any(gaps, x -> t.asked().contains(x)) &&
        (forgetful || !Prelude.any(gaps, x -> t.shown().contains(x)));
    boolean vain = Prelude.any(
      s2.wants(),
      w -> !t.wants().contains(w) && Prelude.any(plan(a, s2, w), PlanCore::todoIsStuck)
    );
    State s3 = s2.gone() != null
      ? t.noted()
        ? s2
        : hanging && forgetful && s2.extra() < 2L
          ? s2.toBuilder().news(true).unread(true).extra(s2.extra() + 1L).build()
          : contented(a, s2)
      : (hanging || vain) && !s2.news() && s2.extra() < 2L
        ? s2.toBuilder().news(true).extra(s2.extra() + 1L).build()
        : s2;
    return s3.toBuilder().urged(s3.urged() || s3.news() && s3.unanswered() && !t.muted()).build();
  }

  /**
   * These turns weren't heard, so the user doesn't know what was in them. A model call that is already running
   * was shown them as if they were being said. If it doesn't mention the results in them, that doesn't mean that
   * the user knows.
   */
  private static State untold(List<Long> turns, State s) {
    List<Aside> lost = Prelude.filter(
      s.asides(),
      x -> Prelude.any(turns, id -> Objects.equals(x.turn(), Long.valueOf(id)))
    );
    return s.toBuilder()
        .admitted(Prelude.filter(s.admitted(), x -> !turns.contains(x.turn())))
        .asides(
          Prelude.map(
            s.asides(),
            x -> Prelude.any(turns, id -> Objects.equals(x.turn(), Long.valueOf(id)))
              ? x.toBuilder().turn(null).build()
              : x
          )
        )
        .thought(
          Prelude.mapSome(
            s.thought(),
            r -> r.toBuilder()
                .asides(Prelude.filter(r.asides(), text -> !Prelude.any(lost, x -> x.text().equals(text))))
                .build()
          )
        )
        .build();
  }

  /**
   * Takes back everything that is waiting to be said, and drops the rest of a model answer that is part of it.
   * The engine says it again later if it's still needed. It's recorded as not heard right away, without waiting
   * for the output to report it, because the model would otherwise think that the user has heard it.
   */
  private static State withdraw(State s) {
    List<Turn> left = Prelude.filter(s.talk(), t -> t.hearing() == Hearing.SAYING);
    return untold(Prelude.map(left, t -> t.id()), s.toBuilder()
        .talk(Prelude.filter(s.talk(), t -> t.hearing() != Hearing.SAYING))
        .receipts(Prelude.append(s.receipts(), Prelude.filter(left, t -> t.receipt())))
        .thought(
          Prelude.mapSome(
            s.thought(),
            r -> r.toBuilder().muted(r.muted() || Prelude.any(left, t -> turnIsOf(t, r.id()))).build()
          )
        )
        .out(Prelude.append(s.out(), List.<Effect>of(new Effect.Hush())))
        .build());
  }

  /** Whether something in {@code always} that depends on this fact can start or be said now. */
  private static boolean calls(Agent a, State s, String fact) {
    return Prelude.any(
      a.always(),
      w -> agentLeads(a, agentDepth(a), w, fact) &&
          Prelude.any(plan(a, s, w), t -> t instanceof Todo.Start || t instanceof Todo.Tell)
    );
  }

  /**
   * Takes back the answer and everything that is still waiting to be said, because it was made without knowing
   * what the check has found. An open question would be in the way, so it's closed and asked again later.
   */
  private static State alert(State s) {
    State s2 = dropThought(s);
    State s3 = audible(s2) && !s2.person() ? withdraw(s2) : s2;
    return s3.toBuilder().question(null).news(true).due(true).build();
  }

  /**
   * Whether something in {@code always} that a {@code watch} fact calls for could happen now if there were no answer on its
   * way. That's the case if the check found it while the user was still talking.
   */
  private static boolean summoned(Agent a, State s) {
    State after = alert(s);
    return !s.person() && s.gone() == null &&
        Prelude.any(a.facts(), f -> factWatched(f) &&
            Prelude.or(Prelude.mapSome(look(s.known(), f.name()), k -> !k.value().data().equals("false")), false) &&
            Prelude.any(a.always(), w -> agentLeads(a, agentDepth(a), w, f.name()) &&
                Prelude.any(plan(a, after, w), t -> {
                  switch (t) {
                    case Todo.Start it -> {
                      return todoMove(a, after, t) != null;
                    }
                    case Todo.Tell it -> {
                      return todoMove(a, after, t) != null;
                    }
                    default -> {
                      return false;
                    }
                  }
                })));
  }

  /**
   * Continues with a model call once nothing holds it back any more: first with how the reply was read, then
   * with its words, then with its note. After a yes the engine goes ahead and the words aren't said, because "All
   * done!" would come too early. If a {@code watch} fact calls for something else first, and nothing of the answer has been said
   * yet, the answer is dropped.
   */
  private static State proceed(Agent a, long now, State s) {
    if (s.thought() == null) {
      return s;
    }
    Thought t = s.thought();
    if (!watching(s) && !Prelude.any(s.talk(), x -> turnIsOf(x, t.id())) && summoned(a, s)) {
      return alert(s);
    }
    if (thoughtHeld(t) || watching(s)) {
      return s;
    }
    State s2 = Prelude.or(
      Prelude.mapSome(t.question(), q -> judge(a, now, q, Prelude.or(t.reading(), Reading.OTHER), s)),
      s
    );
    Thought next = t.toBuilder()
        .question(null)
        .words("")
        .muted(t.muted() || Objects.equals(t.reading(), Reading.YES))
        .build();
    State s3 = s2.toBuilder().thought(next).build();
    State s4 = next.muted() ? s3 : voice(next.id(), t.words(), s3);
    State s5 = Prelude.or(Prelude.mapSome(t.notes(), notes -> takeNotes(a, now, next, notes, s4)), s4);
    State s6 = s5.toBuilder()
        .thought(Prelude.mapSome(s5.thought(), t2 -> t2.toBuilder().notes(null).build()))
        .build();
    return next.finished() && s6.thought() != null ? wrapUp(a, next, s6) : s6;
  }

  private static State onSpoke(long call, String text, State s) {
    if (s.thought() == null) {
      return s;
    }
    Thought t = s.thought();
    if (t.id() != call || t.noted() || t.muted()) {
      return s;
    }
    return thoughtHeld(t) || watching(s)
      ? s.toBuilder().thought(t.toBuilder().words(t.words() + text).build()).build()
      : voice(t.id(), text, s);
  }

  private static State onRead(Agent a, long now, long call, Reading reading, State s) {
    if (s.thought() == null) {
      return s;
    }
    Thought t = s.thought();
    return t.id() != call || t.question() == null || t.reading() != null
      ? s
      : proceed(a, now, s.toBuilder().thought(t.toBuilder().reading(reading).build()).build());
  }

  private static State onNoted(Agent a, long now, long call, Notes notes, State s) {
    if (s.thought() == null) {
      return s;
    }
    Thought t = s.thought();
    return t.id() != call || t.noted()
      ? s
      : proceed(
        a,
        now,
        s.toBuilder().thought(t.toBuilder().asked(notes.asked()).noted(true).notes(notes).build()).build()
      );
  }

  private static State onThought(Agent a, long now, long call, State s) {
    if (s.thought() == null) {
      return s;
    }
    Thought t = s.thought();
    return t.id() != call ? s : proceed(a, now, s.toBuilder().thought(t.toBuilder().finished(true).build()).build());
  }

  /**
   * Whether the user has said something that no model call has noted yet, that was noted with a mistake, or
   * that couldn't be noted until now. Words that the model has declined to answer don't count, because it wouldn't
   * help to show them again.
   */
  private static boolean untaken(Agent a, State s) {
    return s.unread() &&
        Prelude.any(
          s.talk(),
          t -> t.who() == Speaker.PERSON && s.latest() <= t.id() && !t.plain().isEmpty() &&
              !s.hidden().contains(t.id())
        ) ||
        Prelude.any(s.refused(), why -> !why.equals(TOO_EARLY)) ||
        Prelude.any(s.hints(), h -> look(s.known(), h.fact()) == null && !early(a, s, h.fact()));
  }

  /** The failed runs that the model is told about now and that the user doesn't know about yet. */
  private static List<Long> untoldFailures(Agent a, State s) {
    return Prelude.map(
      Prelude.filter(
        s.failures(),
        x -> !stateKnows(s, x.fact(), x.reason(), false) &&
            Prelude.any(s.wants(), w -> Prelude.any(plan(a, s, w), t -> t.equals(new Todo.Fix(x.fact(), x.reason()))))
      ),
      x -> x.id()
    );
  }

  /**
   * Calls the model. If the user's words may be the reply to a question, a separate call reads that. Requests
   * that the user has said no to aren't shown as something they want, so that the model can note them if the user
   * wants them after all. If the application has supplied something that was missing, that may be what the user
   * asked for a moment for, or was asked back about. So this call has to say again whether that is still open.
   */
  private static State think(Agent a, long now, String guess, String draft, State s) {
    Question question = answered(a, s);
    State shown = shelve(a, s);
    boolean mending = mends(a, shown);
    List<String> come = arrived(a, s);
    return s.toBuilder()
        .thought(Thought.builder(s.nextId(), now)
            .guess(guess)
            .draft(draft)
            .question(question)
            .muted(mending)
            .mending(mending)
            .shown(missing(a, shown))
            .wants(shown.wants())
            .asides(Prelude.map(Prelude.filter(s.asides(), x -> !asideTold(x, s)), x -> x.text()))
            .failed(untoldFailures(a, shown))
            .due(s.due())
            .parting(s.refused().contains(TOO_EARLY))
            .vital(untaken(a, s))
            .build())
        .news(false)
        .due(false)
        .refused(List.<String>of())
        .extra(come.isEmpty() ? s.extra() : 0L)
        .calls(come.isEmpty() ? s.calls() + 1L : 1L)
        .patient(s.patient() && come.isEmpty())
        .recheck(
          Prelude.filter(
            s.recheck(),
            i -> !Prelude.any(
              s.wants(),
              w -> agentLeads(a, agentDepth(a), w, i.fact()) &&
                  Prelude.any(come, a2 -> agentLeads(a, agentDepth(a), w, a2))
            )
          )
        )
        .lacked(List.<String>of())
        .lull(false)
        .nextId(s.nextId() + 1L)
        .out(
          Prelude.append(
            s.out(),
            List.<Effect>of(
              new Effect.Think(s.nextId(), brief(a, shown), Prelude.mapSome(question, q -> questionExchange(q, a, s)))
            )
          )
        )
        .build();
  }

  /** Whether the agent has said nothing after this turn. */
  private static boolean isLast(long turn, State s) {
    Turn x = Prelude.last(Prelude.filter(s.talk(), x2 -> x2.who() == Speaker.AGENT));
    return x != null && x.id() == turn;
  }

  /**
   * Adds the user's words to the conversation. If they hadn't seen the question when they started, or have
   * heard something else since, their words aren't an answer to it.
   */
  private static State hear(String text, String plain, Long seen, State s) {
    return s.toBuilder()
        .talk(Prelude.append(s.talk(), List.of(Turn.builder(text)
            .id(s.nextId())
            .who(Speaker.PERSON)
            .plain(plain)
            .seen(seen)
            .build())))
        .question(
          Prelude.mapSome(s.question(), q -> q.turn() <= Prelude.or(seen, q.turn()) && isLast(q.turn(), s) ? q : null)
        )
        .unread(true)
        .settled(false)
        .latest(s.unread() ? s.latest() : s.nextId())
        .hints(List.<Note>of())
        .nextId(s.nextId() + 1L)
        .build();
  }

  /** Resets the counts when the user says something. A yes that hasn't been used by then no longer counts. */
  private static State fresh(Agent a, long now, State s) {
    return s.toBuilder()
        .known(Prelude.filter(s.known(), k -> !agentIsConfirm(a, k.fact())))
        .asides(Prelude.filter(s.asides(), x -> !asideTold(x, s)))
        .refused(List.<String>of())
        .extra(0L)
        .calls(0L)
        .person(false)
        .owed(Long.valueOf(now + a.pace().first()))
        .unanswered(true)
        .urged(false)
        .agreed(null)
        .vain(false)
        .fillers(0L)
        .missed(0L)
        .quiet(null)
        .patient(false)
        .recheck(List.<Input>of())
        .sought(List.<String>of())
        .begged(Prelude.append(s.begged(), s.sought()))
        .repeats(List.<Repeat>of())
        .lacked(List.<String>of())
        .nudged(0L)
        .lull(false)
        .leaving(false)
        .build();
  }

  /**
   * What the agent said last, as context for the check for {@code watch} facts. The words of a {@code confirm} question
   * are left out. They only repeat what the user has already said, and a yes to "The furnace smelled of gas last
   * week. Shall I book it?" must not be taken for an alarm.
   */
  private static String backdrop(Agent a, State s) {
    Turn t = Prelude.last(Prelude.filter(s.talk(), t2 -> t2.who() == Speaker.AGENT));
    if (t == null) {
      return "";
    }
    return t.line() != null && agentIsConfirm(a, t.line())
      ? "(reads back what it is about to do, and asks whether that is right)"
      : t.text();
  }

  /**
   * Starts a check for {@code watch} facts, on everything in {@code heard} that the user has said and that hasn't been
   * understood yet.
   */
  private static State lookOut(Agent a, long now, String guess, State heard, State s) {
    if (!Prelude.any(a.facts(), AgentCore::factWatched)) {
      return s;
    }
    return s.toBuilder()
        .lookouts(Prelude.append(s.lookouts(), List.of(Lookout.builder(s.nextId(), now).guess(guess).build())))
        .nextId(s.nextId() + 1L)
        .out(
          Prelude.append(
            s.out(),
            List.<Effect>of(
              new Effect.Watch(
                s.nextId(),
                Exchange.builder(
                  backdrop(a, heard),
                  String.join(
                    " ",
                    Prelude.map(
                      Prelude.filter(
                        heard.talk(),
                        t -> t.who() == Speaker.PERSON && heard.latest() <= t.id() && !t.plain().isEmpty()
                      ),
                      t -> t.text()
                    )
                  )
                )
                    .build()
              )
            )
          )
        )
        .build();
  }

  /** Sets every {@code watch} fact that isn't known yet to {@code false}. */
  private static State calm(Agent a, long now, State s) {
    return Prelude.fold(
      a.facts(),
      (s2, f) -> !factWatched(f) || look(s2.known(), f.name()) != null
        ? s2
        : s2.toBuilder()
            .known(learn(s2.known(), Known.builder(f.name(), VALUE_UNSEEN, Trust.ASSUMED, now).build()))
            .build(),
      s
    );
  }

  /** Cancels the checks that were started on a guess, because the user didn't say that after all. */
  private static State dropGuesses(State s) {
    return s.toBuilder()
        .lookouts(Prelude.filter(s.lookouts(), w -> w.guess() == null))
        .out(
          Prelude.append(
            s.out(),
            Prelude.map(Prelude.filter(s.lookouts(), w -> w.guess() != null), w -> new Effect.Forget(w.id()))
          )
        )
        .build();
  }

  /** Stores one of the {@code watch} facts that a check has found. */
  private static State sign(Agent a, long now, State s, Note n) {
    Fact f = agentFind(a, n.fact());
    if (f == null) {
      return s;
    }
    if (!factWatched(f) ||
        Prelude.or(
          Prelude.mapSome(look(s.known(), f.name()), k -> k.value().data().equals(n.value().data())),
          false
        )) {
      return s;
    }
    Value src = n.value();
    Value value2 = src.toBuilder().items(List.<Item>of()).build();
    return s.toBuilder().known(learn(s.known(), Known.builder(f.name(), value2, Trust.ASSUMED, now).build())).build();
  }

  /**
   * A {@code watch} fact no longer applies. An answer that was made before this was known would only confuse the
   * user, so the model makes a new one. If the user is already hearing the old one, the new one comes after it.
   */
  private static State allClear(State s) {
    Thought r = s.thought();
    boolean heard = r != null && Prelude.any(s.talk(), t -> turnIsOf(t, r.id()));
    State src = heard ? s : dropThought(s);
    return src.toBuilder().news(true).due(true).build();
  }

  /**
   * Stores the result of a check as soon as it's certain that the user has said those words. If something in
   * {@code always} can now be done, it comes before any answer. Once the user has left, there is no answer that could be
   * in its way.
   */
  private static State heed(Agent a, long now, State s) {
    Lookout w = Prelude.find(s.lookouts(), w2 -> w2.guess() == null && w2.found() != null);
    if (w == null) {
      return s;
    }
    List<Note> notes = Prelude.or(w.found(), List.<Note>of());
    List<Known> before = s.known();
    State s2 = Prelude.fold(notes, (s3, n) -> sign(a, now, s3, n), s);
    State s3 = s2.toBuilder().lookouts(Prelude.filter(s2.lookouts(), x -> x.id() != w.id())).build();
    List<Note> new_ = Prelude.filter(
      notes,
      n -> !Objects.equals(
        Prelude.mapSome(look(before, n.fact()), k -> k.value().data()),
        Prelude.mapSome(look(s3.known(), n.fact()), k -> k.value().data())
      )
    );
    if (s3.gone() != null) {
      return s3;
    }
    if (Prelude.any(new_, n -> !n.value().data().equals("false") && calls(a, s3, n.fact()))) {
      return alert(s3);
    }
    return Prelude.any(new_, n -> n.value().data().equals("false")) ? allClear(s3) : s3;
  }

  private static State onSensed(Agent a, long now, long id, List<Note> found, State s) {
    return proceed(
      a,
      now,
      heed(
        a,
        now,
        s.toBuilder()
            .lookouts(
              Prelude.map(
                s.lookouts(),
                w -> w.id() == id && w.found() == null ? w.toBuilder().found(found).build() : w
              )
            )
            .build()
      )
    );
  }

  /**
   * The agent was cut off in turn {@code t}, but the user didn't want to say anything, so the model continues from
   * there. If these were the model's own words, the engine doesn't ask for a yes before that, and takes back what
   * is still waiting to be said after them. The user may not have heard what the model asked for, so it has to ask
   * again.
   */
  private static State resume(Agent a, long now, Turn t, State s) {
    boolean own = t != null && t.own();
    State s2 = own ? s.toBuilder().sought(List.<String>of()).build() : s;
    if (t != null && (s2.news() || s2.extra() < 2L)) {
      State s3 = own && audible(s2) ? withdraw(s2) : s2;
      return s3.toBuilder()
          .news(true)
          .due(s3.due() || own)
          .extra(s3.news() ? s3.extra() : s3.extra() + 1L)
          .owed(Long.valueOf(now + a.pace().first()))
          .build();
    }
    return s2.news() ? s2.toBuilder().owed(Long.valueOf(now + a.pace().first())).build() : s2;
  }

  /** What sounded like the user was only noise. */
  private static State onNoise(Agent a, long now, State s) {
    boolean guessed = s.thought() != null && s.thought().guess() != null;
    State s2 = dropGuesses(guessed ? dropThought(s) : s);
    Turn last = Prelude.mapSome(
      Prelude.last(s2.talk()),
      t2 -> t2.who() == Speaker.AGENT && t2.hearing() == Hearing.CUT ? t2 : null
    );
    return resume(a, now, last, s2.toBuilder().person(false).build());
  }

  /**
   * Whether the answer that was prepared for a guess can be used for what the user said in the end. If the
   * words may be the reply to a question, they have to be exactly the same, including the punctuation.
   */
  private static boolean thoughtFits(Thought t, String text, String plain, Question question) {
    return Objects.equals(t.guess(), plain) &&
        Objects.equals(Prelude.mapSome(t.question(), q -> q.turn()), Prelude.mapSome(question, q -> q.turn())) &&
        (t.question() == null || t.draft().equals(text));
  }

  /**
   * The user has finished. If they said what was guessed, the prepared answer is used. Otherwise it's thrown
   * away.
   */
  private static State onSaid(Agent a, long now, String text, String plain, Long seen, State s) {
    if (plain.isEmpty()) {
      return onNoise(a, now, s);
    }
    State next = hear(text, plain, seen, fresh(a, now, s));
    State next2 = Prelude.any(next.lookouts(), w -> Objects.equals(w.guess(), plain))
      ? next.toBuilder()
          .lookouts(
            Prelude.map(
              next.lookouts(),
              w -> Objects.equals(w.guess(), plain) ? w.toBuilder().guess(null).build() : w
            )
          )
          .build()
      : lookOut(a, now, null, next, dropGuesses(next));
    State next3;
    if (s.thought() != null) {
      Thought t = s.thought();
      if (thoughtFits(t, text, plain, answered(a, next2)) && !s.news()) {
        next3 = next2.toBuilder().thought(t.toBuilder().guess(null).build()).build();
      } else {
        State src = abandon(next2);
        next3 = src.toBuilder().news(true).build();
      }
    } else {
      next3 = next2.toBuilder().news(true).build();
    }
    return proceed(a, now, heed(a, now, next3));
  }

  /**
   * Prepares an answer before it's certain that the user has finished. Its words and its note are held back
   * until then.
   */
  private static State onMaybe(Agent a, long now, String text, String plain, State s) {
    State s2 = s.toBuilder().person(true).build();
    State heard = hear(text, plain, null, s2);
    if (plain.isEmpty() || s2.thought() != null && thoughtFits(s2.thought(), text, plain, answered(a, heard))) {
      return s2;
    }
    State s3 = dropGuesses(dropThought(s2));
    State s4 = lookOut(a, now, plain, hear(text, plain, null, s3), s3);
    State next = think(a, now, plain, text, hear(text, plain, null, s4));
    return next.toBuilder()
        .talk(s4.talk())
        .question(s4.question())
        .unread(s4.unread())
        .latest(s4.latest())
        .hints(s4.hints())
        .build();
  }

  /**
   * The user has pressed a button, so no model has to read the reply. But if they've also written something that
   * hasn't been read yet, such as "make it three o'clock", a yes to the old question could be wrong. Then the words
   * decide: they're read first, and if they weren't a yes, the question is asked again.
   */
  private static State onPressed(Agent a, long now, boolean yes, long turn, State s) {
    Question q = Prelude.mapSome(s.question(), q2 -> q2.turn() == turn ? q2 : null);
    if (q == null) {
      return s;
    }
    boolean written = s.unread() && questionReplied(q, s);
    State s2 = abandon(hear(yes ? "[yes]" : "[no]", "", null, fresh(a, now, s)));
    if (yes && written) {
      return s2.toBuilder().news(true).build();
    }
    if (yes) {
      State src = grant(a, now, Trust.VERIFIED, q, s2);
      return src.toBuilder().news(s2.due()).unread(false).build();
    }
    State src = shelve(a, decline(q, s2));
    return src.toBuilder().news(true).build();
  }

  /**
   * The user has heard a question. If they've already answered while the agent was still talking, that answer
   * is read now.
   */
  private static State ask(Turn t, Fact f, State s) {
    Question q = new Question(t.id(), t.text(), f.name(), t.inputs(), t.roots());
    State s2 = s.toBuilder().asked(Prelude.append(s.asked(), List.of(q))).build();
    if (!isLast(t.id(), s2)) {
      return s2;
    }
    if (questionReplied(q, s2)) {
      State src = abandon(s2);
      return src.toBuilder().question(q).news(true).unread(true).build();
    }
    return s2.toBuilder().question(q).build();
  }

  /**
   * The user has heard all of a line or, if {@code all} isn't set, the part up to its last value. The text of {@code t} is
   * what they heard.
   */
  private static State reached(Agent a, long now, Turn t, boolean all, State s) {
    Fact f = Prelude.mapSome(t.line(), name -> agentFind(a, name));
    if (f == null) {
      return s;
    }
    switch (f.how()) {
      case How.Confirm it -> {
        return ask(t, f, s);
      }
      case How.Say it -> {
        if (all && current(t.inputs(), s.known())) {
          return s.toBuilder()
              .known(
                learn(
                  s.known(),
                  Known.builder(f.name(), Value.builder("true", "told").build(), Trust.VERIFIED, now)
                      .inputs(t.inputs())
                      .build()
                )
              )
              .build();
        }
        return s;
      }
      default -> {
        return s;
      }
    }
  }

  /** The user has heard this turn. Turns never overlap, so everything before it has been played as well. */
  private static State onHeard(Agent a, long now, long id, State s) {
    Turn t = Prelude.find(s.talk(), t2 -> t2.id() == id && t2.hearing() == Hearing.SAYING);
    if (t == null) {
      return s;
    }
    List<Turn> before = Prelude.takeWhile(s.talk(), x -> x.id() != id);
    return reached(
      a,
      now,
      t,
      true,
      s.toBuilder()
          .talk(
            Prelude.map(
              s.talk(),
              x -> x.hearing() == Hearing.SAYING && (x.id() == id || Prelude.any(before, y -> y.id() == x.id()))
                ? x.toBuilder().hearing(Hearing.HEARD).build()
                : x
            )
          )
          .missed(0L)
          .build()
    );
  }

  /** If the user has heard none of the model's words, they haven't been asked anything either. */
  private static State unasked(Turn t, String text, State s) {
    return t.own() && text.isEmpty() ? s.toBuilder().recheck(List.<Input>of()).sought(List.<String>of()).build() : s;
  }

  /**
   * The agent was cut off, by the user or by something else. If the user said nothing, this is counted,
   * because the agent might otherwise repeat the same thing forever. The rest of a reply that was cut off isn't
   * said, because there would be a gap in it.
   */
  private static State onCut(Agent a, long now, long id, String text, State s) {
    Turn t = Prelude.find(s.talk(), t2 -> t2.id() == id && t2.hearing() == Hearing.SAYING);
    if (t == null) {
      return s;
    }
    boolean through = Prelude.has(text, t.core());
    boolean theirs = Prelude.any(
      Prelude.takeWhile(Prelude.reverse(s.talk()), x -> x.id() != id),
      x -> x.who() == Speaker.PERSON
    );
    State s2 = s.toBuilder()
        .talk(
          text.isEmpty()
            ? Prelude.filter(s.talk(), x -> !(x.id() == id && x.hearing() == Hearing.SAYING))
            : Prelude.map(
              s.talk(),
              x -> x.id() == id && x.hearing() == Hearing.SAYING
                ? x.toBuilder().text(text).hearing(Hearing.CUT).build()
                : x
            )
        )
        .receipts(t.receipt() && !through ? Prelude.append(s.receipts(), List.of(t)) : s.receipts())
        .unanswered(s.unanswered() || text.isEmpty())
        .build();
    State s3 = untold(List.of(id), through ? reached(a, now, t.toBuilder().text(text).build(), false, s2) : s2);
    State s4 = unasked(t, text, s3);
    if (s4.person()) {
      return t.own() && text.isEmpty() ? s4.toBuilder().news(true).due(true).build() : s4;
    }
    boolean broke = s4.thought() != null && turnIsOf(t, s4.thought().id());
    State s5 = s4.toBuilder()
        .thought(Prelude.mapSome(s4.thought(), r2 -> broke ? r2.toBuilder().muted(true).build() : r2))
        .missed(s4.missed() + 1L)
        .build();
    if (theirs) {
      return s5;
    }
    if (s5.unread() && !broke) {
      if (t.own()) {
        State src = dropThought(s5);
        return src.toBuilder().news(true).due(true).build();
      }
      return s5;
    }
    return resume(a, now, t, s5);
  }

  /**
   * An act is done. It stays done until the user gives or chooses other values for it. If a lookup or the
   * application now says something else, it isn't done again, because the act itself may have caused that. The
   * request stays open only if the user gave other values that weren't for something else. If they seem to have asked
   * for it once more while it was running, the model is asked whether they did. The list that they chose from is out of
   * date, and so is their choice, unless they've chosen something else by now.
   */
  private static State finish(Agent a, long now, Fact f, Work w, Run r, Value value, State s) {
    List<Input> theirs = Prelude.filter(
      lasting(a, r.roots()),
      i -> !Prelude.or(Prelude.mapSome(agentFind(a, i.fact()), g -> factGuessed(g)), false)
    );
    boolean same = undisturbed(theirs, s.known());
    boolean over = same || r.past() && !r.again();
    List<Known> known = same
      ? learn(s.known(), Known.builder(f.name(), value, Trust.VERIFIED, now).inputs(theirs).firm(true).build())
      : s.known();
    List<Piece> done = Prelude.or(
      Prelude.mapSome(
        Prelude.mapSome(agentFind(agentSpeaking(a, s.known()), f.name()), g -> factWork(g)),
        w2 -> w2.done()
      ),
      w.done()
    );
    String tongue = agentSpoken(a, s.known());
    List<String> old = workOutdates(w, a);
    List<String> chosen = Prelude.map(
      Prelude.filter(
        a.facts(),
        g -> Prelude.any(old, fact -> factPicksFrom(g, fact)) &&
            Prelude.any(
              r.inputs(),
              i -> i.fact().equals(g.name()) &&
                  Prelude.any(s.known(), k -> k.fact().equals(g.name()) && k.value().data().equals(i.value().data()))
            )
      ),
      g -> g.name()
    );
    List<Input> all = Prelude.append(r.inputs(), List.of(new Input(f.name(), value, Trust.VERIFIED)));
    List<String> stale = Prelude.filter(
      old,
      x -> !Prelude.or(Prelude.mapSome(agentFind(a, x), g -> factSupplied(g)), false)
    );
    State s2 = s.toBuilder()
        .known(retire(known, Prelude.append(stale, chosen)))
        .wants(over ? Prelude.filter(s.wants(), w2 -> !w2.equals(f.name())) : s.wants())
        .runs(Prelude.filter(s.runs(), x -> x.aside() || agentIsAct(a, x.fact()) || !old.contains(x.fact())))
        .deeds(Prelude.append(s.deeds(), List.of(new Deed(f.name(), r.inputs(), value, now))))
        .receipts(
          done.isEmpty()
            ? s.receipts()
            : Prelude.append(
              s.receipts(),
              List.of(Turn.builder(fill(tongue, done, all)).core(fill(tongue, gist(done), all)).receipt(true).build())
            )
        )
        .build();
    if (same && r.again()) {
      State src = doubt(f.name(), s2);
      return src.toBuilder().news(true).due(true).build();
    }
    return s2;
  }

  /** The result of a what-if, as the model is told. */
  private static String asideLine(Agent a, String tongue, Run r, String result) {
    return r.fact() + " with " +
        String.join(
          ", ",
          Prelude.map(
            Prelude.filter(r.inputs(), i -> !agentIsSecret(a, i.fact()) && !agentIsConfirm(a, i.fact())),
            i -> valueTextIn(i.value(), tongue)
          )
        ) +
        ": " +
        result;
  }

  /**
   * Whether this is a lookup for something the user said, and isn't only there for an act in {@code always} that
   * runs in the background.
   */
  private static boolean runAbout(Run r, Agent a) {
    return !agentIsAct(a, r.fact()) && !agentQuiet(a, r.fact()) &&
        Prelude.any(r.inputs(), i -> i.trust() == Trust.HEARD);
  }

  /** Whether the act has a {@code done} line in the language of the conversation. */
  private static boolean factCloses(Fact f, Agent a, State s) {
    Work w = Prelude.mapSome(agentFind(agentSpeaking(a, s.known()), f.name()), g -> factWork(g));
    return w != null && !w.done().isEmpty();
  }

  /**
   * Whether the conversation was waiting for this, or the user should be told about it. The model isn't called
   * for work that runs in the background.
   */
  private static boolean matters(Agent a, State s, Run r) {
    return r.aside() || awaited(a, s, r.fact()) || runAbout(r, a) ||
        agentIsAct(a, r.fact()) && !a.always().contains(r.fact());
  }

  /**
   * Whether the user is waiting for this result. If it was already looked up since they last spoke, it's only
   * looked up again because something has changed in the application, and the user doesn't know about that.
   */
  private static boolean expected(Agent a, State s, Run r) {
    return r.aside() || agentIsAct(a, r.fact()) && !a.always().contains(r.fact()) ||
        awaited(a, s, r.fact()) && !Prelude.any(s.known(), k -> k.fact().equals(r.fact()) && s.latest() < k.turn()) &&
        !Prelude.any(s.failures(), x -> x.fact().equals(r.fact()) && s.latest() < x.id());
  }

  private static Failure runFailed(Run r, String reason, boolean broke) {
    return Failure.builder(r.id(), r.fact(), r.inputs(), reason)
        .roots(r.roots())
        .broke(broke)
        .aside(r.aside())
        .build();
  }

  /** The failure to remember, if application code didn't return a result. */
  private static List<Failure> runFailures(Run r, Outcome outcome) {
    switch (outcome) {
      case Outcome.Ok it -> {
        return List.<Failure>of();
      }
      case Outcome.No it -> {
        String reason = it.reason();
        String tell = it.tell();
        List<String> stale = it.stale();
        boolean free = it.free();
        Failure src = runFailed(r, reason, false);
        Failure value = src.toBuilder()
            .free(free)
            .worded(!tell.isEmpty() && !r.aside())
            .stale(r.aside() ? List.<String>of() : stale)
            .build();
        return List.of(value);
      }
      case Outcome.Broke it -> {
        String reason = it.reason();
        return List.of(runFailed(r, reason, true));
      }
    }
  }

  /** Keeps the result of a what-if until the user has heard it. */
  private static State setAside(Agent a, Run r, String result, State s) {
    return s.toBuilder()
        .asides(
          Prelude.append(
            Prelude.filter(s.asides(), x -> !(x.fact().equals(r.fact()) && x.inputs().equals(r.inputs()))),
            List.of(Aside.builder(r.fact(), r.inputs(), asideLine(a, agentSpoken(a, s.known()), r, result)).build())
          )
        )
        .due(true)
        .build();
  }

  /** The {@code unsure} line of an act, for when nobody can tell whether it was done. */
  private static List<Turn> unsure(Agent a, List<Known> known, Run r) {
    Work w = Prelude.mapSome(agentFind(agentSpeaking(a, known), r.fact()), f -> factWork(f));
    if (w == null) {
      return List.<Turn>of();
    }
    if (r.aside() || !w.act() || w.unsure().isEmpty()) {
      return List.<Turn>of();
    }
    String tongue = agentSpoken(a, known);
    return List.of(
      Turn.builder(fill(tongue, w.unsure(), r.inputs()))
          .core(fill(tongue, gist(w.unsure()), r.inputs()))
          .receipt(true)
          .build()
    );
  }

  /**
   * Application code has said no. The user hears the words in {@code tell}, and the facts in {@code stale} no longer
   * count, except for those that the application supplies, which are always up to date. If {@code tell} is empty, the
   * model is told the reason, so that it knows why something is gone that was known before.
   */
  private static State turnDown(Agent a, Run r, String reason, String tell, List<String> stale, State s) {
    List<String> old = Prelude.filter(
      stale,
      x -> !Prelude.or(Prelude.mapSome(agentFind(a, x), g -> factSupplied(g)), false)
    );
    State s2 = tell.isEmpty() && !old.isEmpty() ? setAside(a, r, reason, s) : s;
    return s2.toBuilder()
        .known(retire(s2.known(), old))
        .runs(Prelude.filter(s2.runs(), x -> x.aside() || agentIsAct(a, x.fact()) || !old.contains(x.fact())))
        .receipts(
          tell.isEmpty()
            ? s2.receipts()
            : Prelude.append(s2.receipts(), List.of(Turn.builder(tell).core(tell).receipt(true).build()))
        )
        .build();
  }

  /**
   * Whether this result has something in it that the user hasn't heard. A list tells them nothing if they've
   * already chosen from it, and neither does a value that is secret or the same as before.
   */
  private static boolean factTells(Fact f, Agent a, Value value, State before, State after) {
    List<Fact> picks = Prelude.filter(a.facts(), g -> factPicksFrom(g, f.name()));
    return !f.secret() &&
        !Prelude.any(before.known(), k -> k.fact().equals(f.name()) && k.value().data().equals(value.data())) &&
        (picks.isEmpty() || value.items().isEmpty() || Prelude.any(picks, g -> missing(a, after).contains(g.name())));
  }

  /**
   * Stores the result of a lookup. The model isn't called for it if it would only ask the same thing again.
   * {@code was} is the state in which the lookup was still running.
   */
  private static State found(Agent a, long now, Fact f, Run r, Value value, State was, State s) {
    Known same = Prelude.find(s.known(), k -> k.fact().equals(f.name()) && k.value().data().equals(value.data()));
    State next = current(r.inputs(), s.known())
      ? s.toBuilder()
          .known(
            learn(
              s.known(),
              Known.builder(f.name(), value, Trust.VERIFIED, now)
                  .inputs(r.inputs())
                  .turn(Prelude.or(Prelude.mapSome(same, k -> k.turn()), s.nextId()))
                  .build()
            )
          )
          .build()
      : s;
    return next.toBuilder()
        .news(s.news() || matters(a, was, r) && (!theirTurn(a, next) || factTells(f, a, value, s, next)))
        .unanswered(s.unanswered() || expected(a, was, r) && same == null)
        .urged(s.urged() && !(expected(a, was, r) && same == null))
        .build();
  }

  private static State onRan(Agent a, long now, long id, Outcome outcome, State s) {
    Run r = Prelude.find(s.runs(), r2 -> r2.id() == id);
    if (r == null) {
      return s;
    }
    Fact value = agentFind(a, r.fact());
    boolean looked;
    if (value != null && outcome instanceof Outcome.Ok) {
      Fact f = value;
      looked = !r.aside() && (!factActs(f) || s.leaving() && !r.again() && factCloses(f, a, s));
    } else {
      looked = false;
    }
    State s2 = s.toBuilder()
        .runs(Prelude.filter(s.runs(), x3 -> x3.id() != id))
        .failures(Prelude.append(Prelude.filter(s.failures(), x4 -> x4.id() != id), runFailures(r, outcome)))
        .news(s.news() || matters(a, s, r) && !looked)
        .unanswered(s.unanswered() || expected(a, s, r) && !looked)
        .urged(s.urged() && !(expected(a, s, r) && !looked))
        .build();
    Fact f = agentFind(a, r.fact());
    if (f != null && outcome instanceof Outcome.Ok) {
      Value value2 = ((Outcome.Ok) outcome).value();
      if (r.aside()) {
        return setAside(a, r, f.secret() ? "known" : valueTextIn(value2, agentSpoken(a, s2.known())), s2);
      }
      Work w = factWork(f);
      if (w == null) {
        return s2;
      }
      if (w.act()) {
        return finish(a, now, f, w, r, value2, s2);
      }
      return found(a, now, f, r, value2, s, s2);
    }
    if (outcome instanceof Outcome.No) {
      String reason = ((Outcome.No) outcome).reason();
      String tell = ((Outcome.No) outcome).tell();
      List<String> stale = ((Outcome.No) outcome).stale();
      return r.aside() ? setAside(a, r, reason, s2) : turnDown(a, r, reason, tell, stale, s2);
    }
    if (r.aside()) {
      return setAside(a, r, "it could not be looked up", s2);
    }
    return r.late() ? s2 : s2.toBuilder().receipts(Prelude.append(s2.receipts(), unsure(a, s2.known(), r))).build();
  }

  /** How many of the user's last turns in a row the model has declined to answer. */
  private static long declines(State s) {
    return Prelude.size(
      Prelude.takeWhile(
        Prelude.filter(Prelude.reverse(s.talk()), t -> t.who() == Speaker.PERSON),
        t -> s.hidden().contains(t.id())
      )
    );
  }

  /** Whether the conversation is waiting for application code. */
  public static boolean pending(Agent a, State s) {
    return Prelude.any(
      s.runs(),
      r -> !r.late() && (r.aside() || awaited(a, s, r.fact()) || s.leaving() && agentIsAct(a, r.fact()))
    );
  }

  /** Whether the user has no more requests, and the last thing they heard was a result. */
  private static boolean content(State s) {
    return !s.unread() && !s.news() && !s.due() && s.wants().isEmpty() &&
        Prelude.or(Prelude.mapSome(Prelude.last(s.talk()), t -> t.receipt()), false);
  }

  /**
   * There is no answer from the model. The agent says so, and nothing is changed until the user has been
   * understood. If the user had said yes, the engine has already gone ahead, and they don't have to say it again.
   * If the calls failed, what else the user said may still be missing. If the model declined, the user may not
   * have heard the result of the act. In these cases the model is called again.
   */
  private static State excuse(Agent a, boolean final_, State s) {
    boolean first = s.unread();
    State s2 = s.toBuilder().unread(s.unread() && s.agreed() == null).build();
    if (final_ && first && s2.agreed() != null) {
      return s2.toBuilder().news(s2.news() || s2.due()).build();
    }
    if (s2.agreed() != null && pending(a, s2)) {
      return s2;
    }
    if (s2.agreed() != null && s2.extra() < 2L && final_ != content(s2)) {
      return s2.toBuilder().news(true).extra(s2.extra() + 1L).build();
    }
    if (content(s2)) {
      return s2;
    }
    State src = apologize(a, s2);
    State s3 = src.toBuilder().news(false).build();
    return a.human() && (4L <= s3.lost() || 4L <= declines(s3)) ? handOff("the model does not answer", s3) : s3;
  }

  /**
   * How long the engine waits before it calls the model again after two failed calls, once the user has
   * left.
   */
  public static final long PAUSE = 5000L;

  /**
   * The model call failed. It's made once more, unless the model declined to answer. In that case the user's
   * last words aren't shown to it again. Once the user has left, they can't repeat what they said, so the model is
   * called again for as long as there is time.
   */
  private static State onLost(Agent a, long now, long call, boolean declined, State s) {
    if (s.thought() == null) {
      return s;
    }
    Thought t = s.thought();
    if (t.id() != call) {
      return s;
    }
    boolean final_ = declined && t.guess() == null;
    boolean news = s.news();
    if (t.mending() && s.gone() == null) {
      State src = dropThought(s);
      return src.toBuilder().news(news).build();
    }
    State s2 = dropThought(s);
    State s3 = s2.toBuilder()
        .hidden(
          !final_
            ? s2.hidden()
            : Prelude.append(
              s2.hidden(),
              Prelude.map(
                Prelude.filter(s2.talk(), x -> x.who() == Speaker.PERSON && s2.latest() <= x.id()),
                x -> x.id()
              )
            )
        )
        .lost(declined ? s2.lost() : s2.lost() + 1L)
        .hints(final_ ? List.<Note>of() : s2.hints())
        .build();
    if (s3.gone() != null) {
      return s3.toBuilder()
          .news(true)
          .unread(s3.unread() || t.vital() && !final_)
          .quiet(s3.lost() < 2L ? null : Long.valueOf(now + PAUSE))
          .build();
    }
    return !final_ && s3.lost() < 2L || s3.person()
      ? s3.toBuilder().news(true).build()
      : excuse(a, final_, s3.toBuilder().news(news).build());
  }

  /**
   * The application has supplied another value for {@code f}, or taken it back. If one of the user's requests
   * depends on it, the model is called.
   */
  private static State onMoved(Agent a, Fact f, boolean same, State s, State next) {
    if (same || !Prelude.any(s.wants(), w -> agentLeads(a, agentDepth(a), w, f.name()))) {
      return next;
    }
    return next.toBuilder()
        .news(true)
        .lacked(Prelude.append(s.lacked(), Prelude.filter(lacking(a, s), x -> !s.lacked().contains(x))))
        .build();
  }

  /** The application supplies the value of a {@code given} fact, or takes it back. */
  private static State onTold(Agent a, long now, String fact, Value value, State s) {
    Fact f = agentFind(a, fact);
    if (f == null) {
      return s;
    }
    if (f.how() instanceof How.Given && value != null) {
      Value v = value;
      Known same = Prelude.mapSome(look(s.known(), f.name()), k -> k.value().data().equals(v.data()) ? k : null);
      return onMoved(
        a,
        f,
        same != null,
        s,
        s.toBuilder()
            .known(
              learn(
                s.known(),
                Known.builder(f.name(), v, Trust.VERIFIED, now)
                    .turn(Prelude.or(Prelude.mapSome(same, k -> k.turn()), s.nextId()))
                    .build()
              )
            )
            .build()
      );
    }
    if (f.how() instanceof How.Given && value == null) {
      return onMoved(
        a,
        f,
        look(s.known(), f.name()) == null,
        s,
        s.toBuilder().known(forget(s.known(), List.of(f.name()))).build()
      );
    }
    return s;
  }

  /** How long the engine works on the user's last words after they've left. */
  private static final long LAST_WORDS = 30000L;

  /**
   * The user has left. Anything that was still on its way to them counts as not heard. If they were talking,
   * the host still reports what they had said so far.
   */
  private static State depart(long limit, State s) {
    State s2 = s.toBuilder().gone(Long.valueOf(limit)).build();
    State s3 = audible(s2) ? withdraw(s2) : s2;
    return s3.toBuilder().news(s3.news() || s3.unread() && s3.thought() == null).quiet(null).build();
  }

  /**
   * Once the user has left, a model call is only useful for noting what they said, and there is a time limit
   * for that. The question whether they really want to leave is dropped.
   */
  private static State wane(long now, State s) {
    if (s.gone() == null) {
      return s;
    }
    long limit = s.gone();
    if (limit <= now) {
      State src = abandon(s);
      return src.toBuilder().over(true).build();
    }
    State s2 = s.toBuilder().refused(Prelude.filter(s.refused(), why -> !why.equals(TOO_EARLY))).build();
    return s2.thought() == null || s2.thought().vital() && !(s2.thought().noted() && s2.thought().notes() == null)
      ? s2
      : abandon(s2);
  }

  private static State absorb(Agent a, long now, Event e, State s) {
    switch (e) {
      case Event.Begin it -> {
        return utter(Turn.builder(agentSpeaking(a, s.known()).opening()).build(), calm(a, now, s));
      }
      case Event.Speaking it -> {
        State s2;
        if (s.gone() != null) {
          s2 = s;
        } else {
          State src = dropGuesses(dropThought(s));
          s2 = src.toBuilder().person(true).owed(null).quiet(null).build();
        }
        return audible(s2)
          ? s2.toBuilder().out(Prelude.append(s2.out(), List.<Effect>of(new Effect.Hush()))).build()
          : s2;
      }
      case Event.Maybe it -> {
        String text = it.text();
        String plain = it.plain();
        return s.gone() != null ? s : onMaybe(a, now, text, plain, s);
      }
      case Event.Said it -> {
        String text = it.text();
        String plain = it.plain();
        Long seen = it.seen();
        return onSaid(a, now, text, plain, seen, s);
      }
      case Event.Pressed it -> {
        boolean yes = it.yes();
        long turn = it.turn();
        return onPressed(a, now, yes, turn, s);
      }
      case Event.Heard it -> {
        long id = it.id();
        return onHeard(a, now, id, s);
      }
      case Event.Cut it -> {
        long id = it.id();
        String text = it.text();
        return onCut(a, now, id, text, s);
      }
      case Event.Spoke it -> {
        long call = it.call();
        String text = it.text();
        return onSpoke(call, text, s);
      }
      case Event.Read it -> {
        long call = it.call();
        Reading reading = it.reading();
        return onRead(a, now, call, reading, s);
      }
      case Event.Noted it -> {
        long call = it.call();
        Notes notes = it.notes();
        return onNoted(a, now, call, notes, s);
      }
      case Event.Sensed it -> {
        long id = it.lookout();
        List<Note> found = it.found();
        return onSensed(a, now, id, found, s);
      }
      case Event.Thought it -> {
        long call = it.call();
        return onThought(a, now, call, s);
      }
      case Event.Lost it -> {
        long call = it.call();
        boolean declined = it.declined();
        return onLost(a, now, call, declined, s);
      }
      case Event.Ran it -> {
        long id = it.run();
        Outcome outcome = it.outcome();
        return onRan(a, now, id, outcome, s);
      }
      case Event.Told it -> {
        String fact = it.fact();
        Value value = it.value();
        return onTold(a, now, fact, value, s);
      }
      case Event.Finish it -> {
        String text = it.text();
        State s2 = utter(Turn.builder(text).build(), abandon(s));
        return s2.toBuilder().over(true).out(Prelude.append(s2.out(), List.<Effect>of(new Effect.Leave()))).build();
      }
      case Event.Gone it -> {
        boolean atOnce = it.atOnce();
        return atOnce ? depart(now, s) : s.gone() == null ? depart(now + LAST_WORDS, s) : s;
      }
      case Event.Resumed it -> {
        State s2 = s.toBuilder().gone(Prelude.mapSome(s.gone(), x -> now + LAST_WORDS)).build();
        State v = dropThought(s2);
        return v.toBuilder()
            .runs(Prelude.map(v.runs(), r -> r.toBuilder().since(now).build()))
            .lookouts(Prelude.map(v.lookouts(), w -> w.toBuilder().since(now).build()))
            .news(v.news() || s2.thought() != null)
            .owed(null)
            .quiet(null)
            .build();
      }
      case Event.Tick it -> {
        return s;
      }
    }
  }

  /** Removes everything that has expired. */
  private static State expire(Agent a, long now, State s) {
    return s.toBuilder()
        .known(
          Prelude.filter(
            s.known(),
            k -> Prelude.or(
              Prelude.mapSome(Prelude.mapSome(agentFind(a, k.fact()), f -> f.lasts()), d -> now <= k.since() + d),
              true
            )
          )
        )
        .build();
  }

  /** The time at which the engine stops waiting for this run. */
  public static long runDue(Run r, Agent a) {
    return r.since() +
        Prelude.or(
          Prelude.mapSome(Prelude.mapSome(agentFind(a, r.fact()), f -> factWork(f)), w -> w.limit()),
          a.pace().limit()
        );
  }

  /**
   * Stops waiting for anything that takes too long: application code, checks for {@code watch} facts, and the
   * model.
   */
  private static State overdue(Agent a, long now, State s) {
    List<Run> late = Prelude.filter(s.runs(), r -> !r.late() && runDue(r, a) <= now);
    State s2 = late.isEmpty()
      ? s
      : s.toBuilder()
          .runs(Prelude.map(s.runs(), r -> runDue(r, a) <= now ? r.toBuilder().late(true).build() : r))
          .failures(Prelude.append(s.failures(), Prelude.map(late, r -> runFailed(r, "it took too long", true))))
          .receipts(Prelude.append(s.receipts(), Prelude.flatMap(late, r -> unsure(a, s.known(), r))))
          .news(s.news() || Prelude.any(late, r -> matters(a, s, r)))
          .unanswered(s.unanswered() || Prelude.any(late, r -> expected(a, s, r)))
          .urged(s.urged() && !Prelude.any(late, r -> expected(a, s, r)))
          .build();
    State s3 = Prelude.fold(
      Prelude.filter(late, r -> r.aside()),
      (s4, r) -> setAside(a, r, "it took too long", s4),
      s2
    );
    List<Lookout> slow = Prelude.filter(s3.lookouts(), w -> !w.late() && w.since() + a.pace().watch() <= now);
    State s4 = slow.isEmpty()
      ? s3
      : proceed(
        a,
        now,
        s3.toBuilder()
            .lookouts(
              Prelude.map(
                s3.lookouts(),
                w -> w.since() + a.pace().watch() <= now ? w.toBuilder().late(true).build() : w
              )
            )
            .out(Prelude.append(s3.out(), Prelude.map(slow, w -> new Effect.Missed(w.id()))))
            .build()
      );
    if (s4.thought() != null) {
      Thought t = s4.thought();
      return t.since() + a.pace().limit() <= now ? onLost(a, now, t.id(), false, s4) : s4;
    }
    return s4;
  }

  /** Whether there are still results to come about what the user said, so that it's too early to answer. */
  public static boolean coming(Agent a, State s) {
    return pending(a, s) || Prelude.any(s.runs(), r -> !r.late() && runAbout(r, a));
  }

  /**
   * Breaks the silence with a {@code wait_} line or a filler. That isn't an answer, so the user still gets one
   * later.
   */
  private static State filler(Agent a, State s) {
    State s2 = s.toBuilder().owed(null).build();
    Run untold = Prelude.find(
      s2.runs(),
      r -> !r.told() && !r.late() && !r.aside() && awaited(a, s2, r.fact()) &&
          !fill(
            agentSpoken(a, s2.known()),
            Prelude.or(
              Prelude.mapSome(
                Prelude.mapSome(agentFind(agentSpeaking(a, s2.known()), r.fact()), f -> factWork(f)),
                w -> w.wait_()
              ),
              List.<Piece>of()
            ),
            r.inputs()
          ).isEmpty()
    );
    State next;
    if (untold != null) {
      Run r = untold;
      next = tellWait(a, r, s2);
    } else {
      List<String> fillers = agentSpeaking(a, s2.known()).fillers();
      String text = Prelude.or(
        Prelude.first(Prelude.drop(fillers, Prelude.mod(s2.filled(), Prelude.size(fillers)))),
        ""
      );
      State src = utter(Turn.builder(text).build(), s2);
      next = src.toBuilder().fillers(s2.fillers() + 1L).filled(s2.filled() + 1L).build();
    }
    return next.toBuilder().unanswered(s2.unanswered()).build();
  }

  /** Nobody has said anything for a while, so the model checks in, or says goodbye. */
  private static State nudge(Agent a, long now, State s) {
    return think(a, now, null, "", s.toBuilder()
        .quiet(null)
        .nudged(s.nudged() + 1L)
        .lull(true)
        .leaving(a.pace().nudges() <= s.nudged())
        .build());
  }

  /**
   * Whether the user is waiting for an answer. They aren't if they asked for a moment or if it's their turn to
   * answer.
   */
  public static boolean owing(Agent a, State s) {
    return s.unanswered() && !s.patient() && !awaiting(a, s) && !theirTurn(a, s);
  }

  /**
   * Nobody is talking, and there's nothing to do. If the user is still waiting for an answer, the agent says
   * its {@code fallback} and doesn't hang up yet, because the user may want to continue. If it has no {@code fallback},
   * there's no reason to wait.
   *
   * When the agent hangs up, something that the user said may still not have been checked for {@code watch} facts, because
   * the checks have failed so far. Then the conversation isn't over yet. The host reports {@code gone}, and there's some
   * time left to check it.
   */
  private static State idle(Agent a, long now, State s) {
    if (owing(a, s) && !unheard(s) && !agentSpeaking(a, s.known()).fallback().isEmpty()) {
      State src = apologize(a, s);
      return src.toBuilder().leaving(false).build();
    }
    if (s.leaving()) {
      return s.toBuilder()
          .over(s.lookouts().isEmpty())
          .out(Prelude.append(s.out(), List.<Effect>of(new Effect.Leave())))
          .build();
    }
    if (a.pace().quiet() == 0L) {
      return s;
    }
    if (s.quiet() == null) {
      boolean slow = s.patient() ||
          Prelude.any(missing(a, s), x -> Prelude.or(Prelude.mapSome(agentFind(a, x), f -> f.slow()), false));
      return s.toBuilder().quiet(Long.valueOf(now + (slow ? 4L * a.pace().quiet() : a.pace().quiet()))).build();
    }
    long due = s.quiet();
    return due <= now ? nudge(a, now, s) : s;
  }

  /**
   * Checks how long it has been silent. While it's the user's turn to say yes or no, the agent doesn't have to
   * say anything, even if the model call isn't over yet.
   */
  private static State watch(Agent a, long now, State s) {
    if (s.person() || audible(s) || s.thought() != null && asking(a, s) && settled(s) ||
        s.thought() != null && s.thought().mending()) {
      return s;
    }
    if (s.thought() != null || !asking(a, s) && (pending(a, s) || s.unanswered() && coming(a, s))) {
      if (s.owed() == null) {
        return s.toBuilder().owed(Long.valueOf(now + a.pace().again() * Math.max(1L, s.fillers()))).build();
      }
      long due = s.owed();
      return due <= now ? filler(a, s) : s;
    }
    return idle(a, now, s.toBuilder().owed(null).build());
  }

  /**
   * The next time at which something has to happen. Times that have already passed are left out: they've been
   * dealt with, or are waiting for something else.
   */
  private static Long alarm(Agent a, long now, State s) {
    return Prelude.<Long, Long>fold(
      Prelude.filter(
        Prelude.append(
          Prelude.listOf(s.owed()),
          Prelude.listOf(s.quiet()),
          Prelude.listOf(s.gone()),
          Prelude.map(Prelude.filter(s.runs(), r -> !r.late()), r -> runDue(r, a)),
          Prelude.map(Prelude.filter(s.lookouts(), w -> !w.late()), w -> w.since() + a.pace().watch()),
          Prelude.map(Prelude.listOf(s.thought()), t -> t.since() + a.pace().limit())
        ),
        t -> now < t
      ),
      (soonest, t) -> Long.valueOf(Math.min(t, Prelude.or(soonest, t))),
      null
    );
  }

  /**
   * Whether it's time to call the model. It isn't called while lookups are still running, unless the user has
   * said something in the meantime. The number of calls is limited, because every note can lead to more news.
   */
  private static boolean curious(Agent a, State s) {
    return s.news() && s.thought() == null && !s.person() && (s.calls() < 8L || !arrived(a, s).isEmpty()) &&
        (s.unread() || !awaiting(a, s) && !coming(a, s));
  }

  /**
   * Whether the user is waiting for an answer and none is coming: the model has said nothing, and the engine
   * has nothing to say or do either.
   */
  private static boolean forgotten(Agent a, State s) {
    return owing(a, s) && !s.urged() && !s.news() && s.thought() == null && !s.person() && !audible(s) &&
        !coming(a, s);
  }

  /**
   * The user has left. The model is called for anything that it hasn't noted yet. The conversation is over as
   * soon as there's nothing left to do about what the user said.
   */
  private static State windUp(Agent a, long now, State s) {
    State s2 = s.toBuilder().owed(null).build();
    boolean running = Prelude.any(s2.runs(), r -> !r.aside() && (!r.late() || agentIsAct(a, r.fact())));
    boolean asks = s2.news() && s2.thought() == null && s2.calls() < 8L && untaken(a, s2);
    if (s2.person()) {
      return s2;
    }
    if (asks && (s2.unread() || !running) && (s2.quiet() == null || s2.quiet() <= now)) {
      return think(a, now, null, "", s2.toBuilder().quiet(null).build());
    }
    return asks || running || s2.thought() != null || !s2.lookouts().isEmpty()
      ? s2
      : s2.toBuilder().over(true).build();
  }

  /** What to do next while the user is still there. */
  private static State attend(Agent a, long now, State s) {
    State s2 = balked(a, s) ? s.toBuilder().unanswered(true).build() : s;
    State s3 = forgotten(a, s2) ? s2.toBuilder().news(true).urged(true).build() : s2;
    State s4 = curious(a, s3) ? think(a, now, null, "", s3) : s3;
    return watch(a, now, s4);
  }

  private static State rest(Agent a, long now, State s) {
    State s2 = s.gone() != null ? windUp(a, now, s) : attend(a, now, s);
    return s2.over()
      ? s2
      : Prelude.or(
        Prelude.mapSome(
          alarm(a, now, s2),
          t -> s2.toBuilder().out(Prelude.append(s2.out(), List.<Effect>of(new Effect.Wake(t)))).build()
        ),
        s2
      );
  }

  public static State step(Agent a, long now, Event e, State s) {
    State s2 = s.toBuilder().out(List.<Effect>of()).build();
    if (s2.over()) {
      if (e instanceof Event.Ran) {
        long id = ((Event.Ran) e).run();
        Outcome outcome = ((Event.Ran) e).outcome();
        return onRan(a, now, id, outcome, s2);
      }
      return s2;
    }
    State s3 = wane(now, overdue(a, now, absorb(a, now, e, expire(a, now, s2))));
    if (s3.over()) {
      return s3;
    }
    State s4 = giveUp(a, s3);
    return rest(
      a,
      now,
      drive(a, now, 3L * Prelude.size(a.facts()) + Prelude.size(s4.receipts()) + Prelude.size(s4.wants()) + 4L, s4)
    );
  }
}
