// Generated from core/ by `lake exe render`. Don't edit it.

package com.decorumhq.decorum.internal.core;

import static com.decorumhq.decorum.internal.core.OrderCore.*;
import static com.decorumhq.decorum.internal.core.AgentCore.*;

import com.decorumhq.decorum.internal.Pair;
import com.decorumhq.decorum.internal.Prelude;
import java.util.List;

/*
 * # What the engine remembers
 *
 * The state is a plain value. Together with the agent it determines everything the engine does next, so a
 * conversation can be stored, resumed, replayed and tested without a model or a microphone.
 */
public final class StateCore {
  private StateCore() {}

  /** A value that something else was made from. */
  public record Input(String fact, Value value, Trust trust) {}

  /**
   * An entry in the notebook: the value of a fact and everything it was made from. It only counts while all of
   * its inputs still count and have the same values; see {@code look}.
   *
   * @param firm Whether this is a finished act. Its {@code inputs} are what the user gave for it. It stays done when one of
   *     them is forgotten, but it no longer counts when one of them gets another value.
   * @param spent Whether this no longer counts: an act or a "no" has made it out of date, or the user has left it out
   *     since, or has named another value that couldn't be noted yet.
   * @param turn What the user says from this turn on was said after this was noted, so it can correct this value. For
   *     something that was looked up or supplied, {@code turn} tells whether the value is new since the model last
   *     spoke.
   */
  public record Known(
    String fact,
    Value value,
    Trust trust,
    List<Input> inputs,
    long since,
    boolean firm,
    boolean spent,
    long turn
  ) {
    /** Starts with the defaults of the core for all other fields. */
    public static Builder builder(String fact, Value value, Trust trust, long since) {
      return new Builder(fact, value, trust, since);
    }

    /** Starts with the values of this one. */
    public Builder toBuilder() {
      return new Builder(this);
    }

    public static final class Builder {
      private String fact;
      private Value value;
      private Trust trust;
      private List<Input> inputs;
      private long since;
      private boolean firm;
      private boolean spent;
      private long turn;

      private Builder(String fact, Value value, Trust trust, long since) {
        this.fact = fact;
        this.value = value;
        this.trust = trust;
        inputs = List.<Input>of();
        this.since = since;
        firm = false;
        spent = false;
        turn = 0L;
      }

      private Builder(Known from) {
        fact = from.fact;
        value = from.value;
        trust = from.trust;
        inputs = from.inputs;
        since = from.since;
        firm = from.firm;
        spent = from.spent;
        turn = from.turn;
      }

      public Builder fact(String fact) {
        this.fact = fact;
        return this;
      }

      public Builder value(Value value) {
        this.value = value;
        return this;
      }

      public Builder trust(Trust trust) {
        this.trust = trust;
        return this;
      }

      public Builder inputs(List<Input> inputs) {
        this.inputs = inputs;
        return this;
      }

      public Builder since(long since) {
        this.since = since;
        return this;
      }

      public Builder firm(boolean firm) {
        this.firm = firm;
        return this;
      }

      public Builder spent(boolean spent) {
        this.spent = spent;
        return this;
      }

      public Builder turn(long turn) {
        this.turn = turn;
        return this;
      }

      public Known build() {
        return new Known(fact, value, trust, inputs, since, firm, spent, turn);
      }
    }
  }

  /**
   * Application code that has been started and hasn't returned yet.
   *
   * @param roots What the user, the application and the model gave for it, traced back through any lookups in between.
   * @param told Whether the user has been told to wait for this.
   * @param late Whether it took too long. The engine no longer waits for it, but a late result still counts.
   * @param aside Whether this is a what-if. Its result is told to the model and doesn't change anything that is known.
   * @param again Whether the user asked for it once more while it was running.
   * @param past Whether the user asked for something else while it was running. New values are then taken to be for that
   *     other request.
   */
  public record Run(
    long id,
    String fact,
    List<Input> inputs,
    List<Input> roots,
    long since,
    boolean told,
    boolean late,
    boolean aside,
    boolean again,
    boolean past
  ) {
    /** Starts with the defaults of the core for all other fields. */
    public static Builder builder(long id, String fact, List<Input> inputs, long since) {
      return new Builder(id, fact, inputs, since);
    }

    /** Starts with the values of this one. */
    public Builder toBuilder() {
      return new Builder(this);
    }

    public static final class Builder {
      private long id;
      private String fact;
      private List<Input> inputs;
      private List<Input> roots;
      private long since;
      private boolean told;
      private boolean late;
      private boolean aside;
      private boolean again;
      private boolean past;

      private Builder(long id, String fact, List<Input> inputs, long since) {
        this.id = id;
        this.fact = fact;
        this.inputs = inputs;
        roots = List.<Input>of();
        this.since = since;
        told = false;
        late = false;
        aside = false;
        again = false;
        past = false;
      }

      private Builder(Run from) {
        id = from.id;
        fact = from.fact;
        inputs = from.inputs;
        roots = from.roots;
        since = from.since;
        told = from.told;
        late = from.late;
        aside = from.aside;
        again = from.again;
        past = from.past;
      }

      public Builder id(long id) {
        this.id = id;
        return this;
      }

      public Builder fact(String fact) {
        this.fact = fact;
        return this;
      }

      public Builder inputs(List<Input> inputs) {
        this.inputs = inputs;
        return this;
      }

      public Builder roots(List<Input> roots) {
        this.roots = roots;
        return this;
      }

      public Builder since(long since) {
        this.since = since;
        return this;
      }

      public Builder told(boolean told) {
        this.told = told;
        return this;
      }

      public Builder late(boolean late) {
        this.late = late;
        return this;
      }

      public Builder aside(boolean aside) {
        this.aside = aside;
        return this;
      }

      public Builder again(boolean again) {
        this.again = again;
        return this;
      }

      public Builder past(boolean past) {
        this.past = past;
        return this;
      }

      public Run build() {
        return new Run(id, fact, inputs, roots, since, told, late, aside, again, past);
      }
    }
  }

  /**
   * @param id The id of the run that failed.
   * @param broke Whether this was an error or a timeout, as opposed to a "no". For an act this means that it's unclear
   *     whether it was done.
   * @param again Whether the user wants it tried again with the same values. It still counts as an attempt.
   * @param aside Whether this was a what-if.
   * @param free Whether this doesn't count as an attempt.
   * @param worded Whether the application code gave the exact words in which the user is told about this.
   * @param stale The facts that application code declared out of date with this "no".
   */
  public record Failure(
    long id,
    String fact,
    List<Input> inputs,
    List<Input> roots,
    String reason,
    boolean broke,
    boolean again,
    boolean aside,
    boolean free,
    boolean worded,
    List<String> stale
  ) {
    /** Starts with the defaults of the core for all other fields. */
    public static Builder builder(long id, String fact, List<Input> inputs, String reason) {
      return new Builder(id, fact, inputs, reason);
    }

    /** Starts with the values of this one. */
    public Builder toBuilder() {
      return new Builder(this);
    }

    public static final class Builder {
      private long id;
      private String fact;
      private List<Input> inputs;
      private List<Input> roots;
      private String reason;
      private boolean broke;
      private boolean again;
      private boolean aside;
      private boolean free;
      private boolean worded;
      private List<String> stale;

      private Builder(long id, String fact, List<Input> inputs, String reason) {
        this.id = id;
        this.fact = fact;
        this.inputs = inputs;
        roots = List.<Input>of();
        this.reason = reason;
        broke = false;
        again = false;
        aside = false;
        free = false;
        worded = false;
        stale = List.<String>of();
      }

      private Builder(Failure from) {
        id = from.id;
        fact = from.fact;
        inputs = from.inputs;
        roots = from.roots;
        reason = from.reason;
        broke = from.broke;
        again = from.again;
        aside = from.aside;
        free = from.free;
        worded = from.worded;
        stale = from.stale;
      }

      public Builder id(long id) {
        this.id = id;
        return this;
      }

      public Builder fact(String fact) {
        this.fact = fact;
        return this;
      }

      public Builder inputs(List<Input> inputs) {
        this.inputs = inputs;
        return this;
      }

      public Builder roots(List<Input> roots) {
        this.roots = roots;
        return this;
      }

      public Builder reason(String reason) {
        this.reason = reason;
        return this;
      }

      public Builder broke(boolean broke) {
        this.broke = broke;
        return this;
      }

      public Builder again(boolean again) {
        this.again = again;
        return this;
      }

      public Builder aside(boolean aside) {
        this.aside = aside;
        return this;
      }

      public Builder free(boolean free) {
        this.free = free;
        return this;
      }

      public Builder worded(boolean worded) {
        this.worded = worded;
        return this;
      }

      public Builder stale(List<String> stale) {
        this.stale = stale;
        return this;
      }

      public Failure build() {
        return new Failure(id, fact, inputs, roots, reason, broke, again, aside, free, worded, stale);
      }
    }
  }

  /** An act that is done. */
  public record Deed(String fact, List<Input> inputs, Value value, long since) {}

  public enum Speaker {
    PERSON,
    AGENT,
  }

  public enum Hearing {
    /** It's being played or shown. */
    SAYING,
    HEARD,
    /** It was interrupted. {@code text} is only the part that the user heard. */
    CUT,
  }

  /**
   * One turn of the conversation: something that the user or the agent said.
   *
   * @param plain The user's words in lower case and without punctuation. Quotes are looked up in this.
   * @param own Whether these are the model's own words.
   * @param line The fact that this line belongs to, if it's a line of the configuration. It can be {@code null}.
   * @param roots What the user, the application and the model gave for the values in this line.
   * @param core The part that the user has to hear even if they interrupt the rest: everything up to the last value.
   * @param receipt Whether this tells the user the result of an act or a lookup. If the user doesn't hear it, it's said
   *     again.
   * @param seen The last turn of the agent that the user had seen when they started to say this, if the host knows.
   *     It can be {@code null}.
   */
  public record Turn(
    long id,
    Speaker who,
    String text,
    String plain,
    Hearing hearing,
    boolean own,
    String line,
    List<Input> inputs,
    List<Input> roots,
    String core,
    boolean receipt,
    Long seen
  ) {
    /** Starts with the defaults of the core for all other fields. */
    public static Builder builder(String text) {
      return new Builder(text);
    }

    /** Starts with the values of this one. */
    public Builder toBuilder() {
      return new Builder(this);
    }

    public static final class Builder {
      private long id;
      private Speaker who;
      private String text;
      private String plain;
      private Hearing hearing;
      private boolean own;
      private String line;
      private List<Input> inputs;
      private List<Input> roots;
      private String core;
      private boolean receipt;
      private Long seen;

      private Builder(String text) {
        id = 0L;
        who = Speaker.AGENT;
        this.text = text;
        plain = "";
        hearing = Hearing.HEARD;
        own = false;
        line = null;
        inputs = List.<Input>of();
        roots = List.<Input>of();
        core = "";
        receipt = false;
        seen = null;
      }

      private Builder(Turn from) {
        id = from.id;
        who = from.who;
        text = from.text;
        plain = from.plain;
        hearing = from.hearing;
        own = from.own;
        line = from.line;
        inputs = from.inputs;
        roots = from.roots;
        core = from.core;
        receipt = from.receipt;
        seen = from.seen;
      }

      public Builder id(long id) {
        this.id = id;
        return this;
      }

      public Builder who(Speaker who) {
        this.who = who;
        return this;
      }

      public Builder text(String text) {
        this.text = text;
        return this;
      }

      public Builder plain(String plain) {
        this.plain = plain;
        return this;
      }

      public Builder hearing(Hearing hearing) {
        this.hearing = hearing;
        return this;
      }

      public Builder own(boolean own) {
        this.own = own;
        return this;
      }

      public Builder line(String line) {
        this.line = line;
        return this;
      }

      public Builder inputs(List<Input> inputs) {
        this.inputs = inputs;
        return this;
      }

      public Builder roots(List<Input> roots) {
        this.roots = roots;
        return this;
      }

      public Builder core(String core) {
        this.core = core;
        return this;
      }

      public Builder receipt(boolean receipt) {
        this.receipt = receipt;
        return this;
      }

      public Builder seen(Long seen) {
        this.seen = seen;
        return this;
      }

      public Turn build() {
        return new Turn(id, who, text, plain, hearing, own, line, inputs, roots, core, receipt, seen);
      }
    }
  }

  /**
   * Whether this can be an answer to turn {@code turn}: the user said it after that turn, and they had already seen
   * that turn when they started. Pressing a button doesn't count as words.
   */
  public static boolean turnAnswers(Turn t, long turn) {
    return t.who() == Speaker.PERSON && !t.plain().isEmpty() && turn < t.id() && turn <= Prelude.or(t.seen(), turn);
  }

  /** Whether these are the model's own words from this call. */
  static boolean turnIsOf(Turn t, long call) {
    return t.id() == call && t.own();
  }

  /**
   * A {@code confirm} line that the user has heard, with the values in it. New words only count as an answer while
   * this is the last thing the agent said, because a later "yes" may be meant for something else.
   *
   * @param turn The turn in which it was asked.
   * @param text The part that the user heard.
   * @param roots What the user, the application and the model gave for the values in the question.
   */
  public record Question(long turn, String text, String fact, List<Input> inputs, List<Input> roots) {
    /** Starts with the defaults of the core for all other fields. */
    public static Builder builder(long turn, String text, String fact, List<Input> inputs) {
      return new Builder(turn, text, fact, inputs);
    }

    /** Starts with the values of this one. */
    public Builder toBuilder() {
      return new Builder(this);
    }

    public static final class Builder {
      private long turn;
      private String text;
      private String fact;
      private List<Input> inputs;
      private List<Input> roots;

      private Builder(long turn, String text, String fact, List<Input> inputs) {
        this.turn = turn;
        this.text = text;
        this.fact = fact;
        this.inputs = inputs;
        roots = List.<Input>of();
      }

      private Builder(Question from) {
        turn = from.turn;
        text = from.text;
        fact = from.fact;
        inputs = from.inputs;
        roots = from.roots;
      }

      public Builder turn(long turn) {
        this.turn = turn;
        return this;
      }

      public Builder text(String text) {
        this.text = text;
        return this;
      }

      public Builder fact(String fact) {
        this.fact = fact;
        return this;
      }

      public Builder inputs(List<Input> inputs) {
        this.inputs = inputs;
        return this;
      }

      public Builder roots(List<Input> roots) {
        this.roots = roots;
        return this;
      }

      public Question build() {
        return new Question(turn, text, fact, inputs, roots);
      }
    }
  }

  /** Whether the question contains a value of {@code fact}, or one that was made from it. */
  static boolean questionIsAbout(Question q, String fact) {
    return Prelude.any(Prelude.append(q.inputs(), q.roots()), i -> i.fact().equals(fact));
  }

  /**
   * A value that the model noted for a fact.
   *
   * @param quote The user's own words for it, in the same normalized form as {@code Turn.plain}.
   */
  public record Note(String fact, Value value, String quote) {
    /** Starts with the defaults of the core for all other fields. */
    public static Builder builder(String fact, Value value) {
      return new Builder(fact, value);
    }

    /** Starts with the values of this one. */
    public Builder toBuilder() {
      return new Builder(this);
    }

    public static final class Builder {
      private String fact;
      private Value value;
      private String quote;

      private Builder(String fact, Value value) {
        this.fact = fact;
        this.value = value;
        quote = "";
      }

      private Builder(Note from) {
        fact = from.fact;
        value = from.value;
        quote = from.quote;
      }

      public Builder fact(String fact) {
        this.fact = fact;
        return this;
      }

      public Builder value(Value value) {
        this.value = value;
        return this;
      }

      public Builder quote(String quote) {
        this.quote = quote;
        return this;
      }

      public Note build() {
        return new Note(fact, value, quote);
      }
    }
  }

  /** How the reply to a {@code confirm} question was read. */
  public enum Reading {
    /** A clear yes to exactly this question. */
    YES,
    NO,
    /** Anything else, such as a question, a condition, a correction, or something unrelated. */
    OTHER,
  }

  /**
   * A fact that the user leaves out, because they don't have it or don't want to say.
   *
   * @param quote The words in which the user said so, in the same normalized form as {@code Turn.plain}.
   */
  public record Omission(String fact, String quote) {
    /** Starts with the defaults of the core for all other fields. */
    public static Builder builder(String fact) {
      return new Builder(fact);
    }

    /** Starts with the values of this one. */
    public Builder toBuilder() {
      return new Builder(this);
    }

    public static final class Builder {
      private String fact;
      private String quote;

      private Builder(String fact) {
        this.fact = fact;
        quote = "";
      }

      private Builder(Omission from) {
        fact = from.fact;
        quote = from.quote;
      }

      public Builder fact(String fact) {
        this.fact = fact;
        return this;
      }

      public Builder quote(String quote) {
        this.quote = quote;
        return this;
      }

      public Omission build() {
        return new Omission(fact, quote);
      }
    }
  }

  /**
   * A question and the reply to it. A separate model call reads them without the rest of the conversation, so
   * that nothing said earlier can influence the result.
   *
   * @param without Descriptions of the facts that the user had left out when the question was asked. If the reply now gives
   *     one of them, it isn't a yes to exactly this question.
   */
  public record Exchange(String question, String reply, List<String> without) {
    /** Starts with the defaults of the core for all other fields. */
    public static Builder builder(String question, String reply) {
      return new Builder(question, reply);
    }

    /** Starts with the values of this one. */
    public Builder toBuilder() {
      return new Builder(this);
    }

    public static final class Builder {
      private String question;
      private String reply;
      private List<String> without;

      private Builder(String question, String reply) {
        this.question = question;
        this.reply = reply;
        without = List.<String>of();
      }

      private Builder(Exchange from) {
        question = from.question;
        reply = from.reply;
        without = from.without;
      }

      public Builder question(String question) {
        this.question = question;
        return this;
      }

      public Builder reply(String reply) {
        this.reply = reply;
        return this;
      }

      public Builder without(List<String> without) {
        this.without = without;
        return this;
      }

      public Exchange build() {
        return new Exchange(question, reply, without);
      }
    }
  }

  /**
   * A lookup with other values than the ones that are known, for a question like "and what would it be for
   * fifty?"
   */
  public record Suppose(String fact, List<Note> given) {}

  /**
   * Everything that a model can pass to the engine in one note, apart from the words to say.
   *
   * @param want What the user asks for. The first one is what they want most.
   * @param asked The facts that the model has just asked the user for.
   * @param without What the user leaves out.
   * @param wait_ Whether the user asked for a moment.
   * @param human Whether the user asked for a person, or needs one.
   * @param bye The words with which the user says goodbye, or that they need nothing more. It can be {@code null}.
   * @param faults What the host couldn't parse, such as a date that isn't one. The model is told about it.
   */
  public record Notes(
    List<Note> facts,
    List<String> want,
    List<String> drop,
    List<String> asked,
    List<Omission> without,
    List<Suppose> suppose,
    boolean wait_,
    boolean human,
    String bye,
    List<String> faults
  ) {
    /** Starts with the defaults of the core for all other fields. */
    public static Builder builder() {
      return new Builder();
    }

    /** Starts with the values of this one. */
    public Builder toBuilder() {
      return new Builder(this);
    }

    public static final class Builder {
      private List<Note> facts;
      private List<String> want;
      private List<String> drop;
      private List<String> asked;
      private List<Omission> without;
      private List<Suppose> suppose;
      private boolean wait_;
      private boolean human;
      private String bye;
      private List<String> faults;

      private Builder() {
        facts = List.<Note>of();
        want = List.<String>of();
        drop = List.<String>of();
        asked = List.<String>of();
        without = List.<Omission>of();
        suppose = List.<Suppose>of();
        wait_ = false;
        human = false;
        bye = null;
        faults = List.<String>of();
      }

      private Builder(Notes from) {
        facts = from.facts;
        want = from.want;
        drop = from.drop;
        asked = from.asked;
        without = from.without;
        suppose = from.suppose;
        wait_ = from.wait_;
        human = from.human;
        bye = from.bye;
        faults = from.faults;
      }

      public Builder facts(List<Note> facts) {
        this.facts = facts;
        return this;
      }

      public Builder want(List<String> want) {
        this.want = want;
        return this;
      }

      public Builder drop(List<String> drop) {
        this.drop = drop;
        return this;
      }

      public Builder asked(List<String> asked) {
        this.asked = asked;
        return this;
      }

      public Builder without(List<Omission> without) {
        this.without = without;
        return this;
      }

      public Builder suppose(List<Suppose> suppose) {
        this.suppose = suppose;
        return this;
      }

      public Builder wait_(boolean wait_) {
        this.wait_ = wait_;
        return this;
      }

      public Builder human(boolean human) {
        this.human = human;
        return this;
      }

      public Builder bye(String bye) {
        this.bye = bye;
        return this;
      }

      public Builder faults(List<String> faults) {
        this.faults = faults;
        return this;
      }

      public Notes build() {
        return new Notes(facts, want, drop, asked, without, suppose, wait_, human, bye, faults);
      }
    }
  }

  /**
   * A model call in progress.
   *
   * @param guess The user's words so far in their normalized form, if the call was started before it was certain that the
   *     user had finished. {@code draft} has the same words as they were written. It can be {@code null}.
   * @param question The question that the user may have just answered. A separate call reads whether the reply was a yes.
   *     It can be {@code null}.
   * @param reading can be {@code null}
   * @param words Words of the model that are held back until {@code thoughtHeld} is false and the check for {@code watch} facts is done.
   * @param muted Whether the rest of the model's words are dropped. This is the case when the user said yes and the
   *     engine goes ahead, when the answer was cut off and the rest would leave a gap, or when {@code mending} is set.
   * @param mending Whether the model has already asked the user something and is only called again to correct its note. Its
   *     words aren't said, because it would ask the same question again.
   * @param shown The facts that the model was told are missing, and in {@code asked} the ones that it says it asked for.
   * @param wants The requests that the model was told about. If it notes one of them again, that isn't a new request.
   * @param asides The results of what-ifs that the model was told.
   * @param failed The runs that the model was told have failed.
   * @param due Whether the model was told something that the user has to hear before the engine may ask for a yes.
   * @param parting Whether the model was asked if the user really wants to leave.
   * @param vital Whether the model still has to note something that the user said. Such a call goes on even after the
   *     user has left.
   * @param noted Whether the model has written its note. Any words that come after it are ignored.
   * @param notes The note, while it's held back together with the words. It can be {@code null}.
   */
  public record Thought(
    long id,
    long since,
    String guess,
    String draft,
    Question question,
    Reading reading,
    String words,
    boolean muted,
    boolean mending,
    List<String> shown,
    List<String> asked,
    List<String> wants,
    List<String> asides,
    List<Long> failed,
    boolean due,
    boolean parting,
    boolean vital,
    boolean noted,
    Notes notes,
    boolean finished
  ) {
    /** Starts with the defaults of the core for all other fields. */
    public static Builder builder(long id, long since) {
      return new Builder(id, since);
    }

    /** Starts with the values of this one. */
    public Builder toBuilder() {
      return new Builder(this);
    }

    public static final class Builder {
      private long id;
      private long since;
      private String guess;
      private String draft;
      private Question question;
      private Reading reading;
      private String words;
      private boolean muted;
      private boolean mending;
      private List<String> shown;
      private List<String> asked;
      private List<String> wants;
      private List<String> asides;
      private List<Long> failed;
      private boolean due;
      private boolean parting;
      private boolean vital;
      private boolean noted;
      private Notes notes;
      private boolean finished;

      private Builder(long id, long since) {
        this.id = id;
        this.since = since;
        guess = null;
        draft = "";
        question = null;
        reading = null;
        words = "";
        muted = false;
        mending = false;
        shown = List.<String>of();
        asked = List.<String>of();
        wants = List.<String>of();
        asides = List.<String>of();
        failed = List.<Long>of();
        due = false;
        parting = false;
        vital = false;
        noted = false;
        notes = null;
        finished = false;
      }

      private Builder(Thought from) {
        id = from.id;
        since = from.since;
        guess = from.guess;
        draft = from.draft;
        question = from.question;
        reading = from.reading;
        words = from.words;
        muted = from.muted;
        mending = from.mending;
        shown = from.shown;
        asked = from.asked;
        wants = from.wants;
        asides = from.asides;
        failed = from.failed;
        due = from.due;
        parting = from.parting;
        vital = from.vital;
        noted = from.noted;
        notes = from.notes;
        finished = from.finished;
      }

      public Builder id(long id) {
        this.id = id;
        return this;
      }

      public Builder since(long since) {
        this.since = since;
        return this;
      }

      public Builder guess(String guess) {
        this.guess = guess;
        return this;
      }

      public Builder draft(String draft) {
        this.draft = draft;
        return this;
      }

      public Builder question(Question question) {
        this.question = question;
        return this;
      }

      public Builder reading(Reading reading) {
        this.reading = reading;
        return this;
      }

      public Builder words(String words) {
        this.words = words;
        return this;
      }

      public Builder muted(boolean muted) {
        this.muted = muted;
        return this;
      }

      public Builder mending(boolean mending) {
        this.mending = mending;
        return this;
      }

      public Builder shown(List<String> shown) {
        this.shown = shown;
        return this;
      }

      public Builder asked(List<String> asked) {
        this.asked = asked;
        return this;
      }

      public Builder wants(List<String> wants) {
        this.wants = wants;
        return this;
      }

      public Builder asides(List<String> asides) {
        this.asides = asides;
        return this;
      }

      public Builder failed(List<Long> failed) {
        this.failed = failed;
        return this;
      }

      public Builder due(boolean due) {
        this.due = due;
        return this;
      }

      public Builder parting(boolean parting) {
        this.parting = parting;
        return this;
      }

      public Builder vital(boolean vital) {
        this.vital = vital;
        return this;
      }

      public Builder noted(boolean noted) {
        this.noted = noted;
        return this;
      }

      public Builder notes(Notes notes) {
        this.notes = notes;
        return this;
      }

      public Builder finished(boolean finished) {
        this.finished = finished;
        return this;
      }

      public Thought build() {
        return new Thought(
          id,
          since,
          guess,
          draft,
          question,
          reading,
          words,
          muted,
          mending,
          shown,
          asked,
          wants,
          asides,
          failed,
          due,
          parting,
          vital,
          noted,
          notes,
          finished
        );
      }
    }
  }

  /**
   * Whether the words and the note have to be held back: it isn't certain yet that the user had finished, or
   * their reply to a question is still being read.
   */
  static boolean thoughtHeld(Thought t) {
    return t.guess() != null || t.question() != null && t.reading() == null;
  }

  /**
   * A separate model call that checks the user's words for the {@code watch} facts.
   *
   * @param guess The user's words, if the call was started before it was certain that the user had finished.
   *     It can be {@code null}.
   * @param late Whether it took too long. The reply no longer waits for it, but the result still counts when it
   *     arrives.
   * @param found The result, while it isn't certain yet that the user has said these words. It can be {@code null}.
   */
  public record Lookout(long id, long since, String guess, boolean late, List<Note> found) {
    /** Starts with the defaults of the core for all other fields. */
    public static Builder builder(long id, long since) {
      return new Builder(id, since);
    }

    /** Starts with the values of this one. */
    public Builder toBuilder() {
      return new Builder(this);
    }

    public static final class Builder {
      private long id;
      private long since;
      private String guess;
      private boolean late;
      private List<Note> found;

      private Builder(long id, long since) {
        this.id = id;
        this.since = since;
        guess = null;
        late = false;
        found = null;
      }

      private Builder(Lookout from) {
        id = from.id;
        since = from.since;
        guess = from.guess;
        late = from.late;
        found = from.found;
      }

      public Builder id(long id) {
        this.id = id;
        return this;
      }

      public Builder since(long since) {
        this.since = since;
        return this;
      }

      public Builder guess(String guess) {
        this.guess = guess;
        return this;
      }

      public Builder late(boolean late) {
        this.late = late;
        return this;
      }

      public Builder found(List<Note> found) {
        this.found = found;
        return this;
      }

      public Lookout build() {
        return new Lookout(id, since, guess, late, found);
      }
    }
  }

  /** One message of the conversation, as the model sees it. */
  public record Message(Speaker who, String text) {}

  /**
   * @param system The instructions. They stay the same for the whole conversation, so providers can cache them.
   * @param messages The conversation so far. It only grows, so providers can cache this too.
   * @param situation The current situation. It comes last.
   */
  public record Prompt(String system, List<Message> messages, String situation) {}

  /** Something that the host has to do. */
  public sealed interface Effect {
    /**
     * Call the model, and stream back {@code spoke}, {@code noted} and {@code thought} with this id. If there is an {@code exchange},
     * also make a separate call at the same time that reads whether the reply is a yes, and report {@code read}.
     *
     * @param exchange can be {@code null}
     */
    record Think(long id, Prompt prompt, Exchange exchange) implements Effect {}
    /**
     * Make a separate model call that checks this reply for the agent's {@code Effect.Watch} facts. Run it at the same time
     * as everything else, and report {@code sensed}.
     */
    record Watch(long id, Exchange exchange) implements Effect {}
    /**
     * The check with this id takes too long, so the reply goes out without it. Its result still counts when it
     * arrives.
     */
    record Missed(long id) implements Effect {}
    /** Cancel this model call. Nothing more follows under its id. */
    record Forget(long id) implements Effect {}
    /** Say this next. More text may follow under the same id. */
    record Say(long id, String text) implements Effect {}
    /** Nothing more follows under this id. */
    record Close(long id) implements Effect {}
    /** Stop talking at once, and report {@code cut} for what was playing. */
    record Hush() implements Effect {}
    /** Run the application code of this fact, and report {@code ran}. */
    record Run(long id, String fact, List<Input> inputs) implements Effect {}
    /** Send {@code tick} at this time. This replaces the previous alarm. */
    record Wake(long time) implements Effect {}
    /** Hand the conversation over to a person. */
    record Handoff(String reason) implements Effect {}
    /**
     * End the conversation once everything has been played. If it isn't over yet, there's still something to
     * check, so report {@code gone}.
     */
    record Leave() implements Effect {}
  }

  /**
   * The result of a what-if.
   *
   * @param text The result as the model is told.
   * @param turn The turn in which the model told the user about this. They may not have heard it yet.
   *     It can be {@code null}.
   */
  public record Aside(String fact, List<Input> inputs, String text, Long turn) {
    /** Starts with the defaults of the core for all other fields. */
    public static Builder builder(String fact, List<Input> inputs, String text) {
      return new Builder(fact, inputs, text);
    }

    /** Starts with the values of this one. */
    public Builder toBuilder() {
      return new Builder(this);
    }

    public static final class Builder {
      private String fact;
      private List<Input> inputs;
      private String text;
      private Long turn;

      private Builder(String fact, List<Input> inputs, String text) {
        this.fact = fact;
        this.inputs = inputs;
        this.text = text;
        turn = null;
      }

      private Builder(Aside from) {
        fact = from.fact;
        inputs = from.inputs;
        text = from.text;
        turn = from.turn;
      }

      public Builder fact(String fact) {
        this.fact = fact;
        return this;
      }

      public Builder inputs(List<Input> inputs) {
        this.inputs = inputs;
        return this;
      }

      public Builder text(String text) {
        this.text = text;
        return this;
      }

      public Builder turn(Long turn) {
        this.turn = turn;
        return this;
      }

      public Aside build() {
        return new Aside(fact, inputs, text, turn);
      }
    }
  }

  /**
   * A record that the user has been told about a failed run.
   *
   * @param turn The turn in which the model told the user about this. They may not have heard it yet.
   */
  public record Admission(long run, long turn) {}

  /**
   * The model noted a request for an act that was already done or running, and it couldn't know that when it was called. The
   * note may only have been about the act that the user was waiting for.
   *
   * @param since The number of the first model call that can know it. That call decides whether the user wants it once more.
   */
  public record Repeat(String fact, long since) {}

  /**
   * @param known The notebook. Use {@code look} to read it, because not every entry in it still counts.
   * @param wants What the user has asked for, latest first. When the latest request is done, the engine goes back to the
   *     one before.
   * @param leaning The facts that the user has given or was asked for, latest first. This decides which way the engine
   *     continues with if there are several.
   * @param asides The results of what-ifs.
   * @param talk Everything that was said, oldest first.
   * @param hidden The ids of the user's turns that the model has declined to answer. It isn't shown them again, because it
   *     would decline every time.
   * @param receipts Lines about results that haven't been said yet: a {@code done} or {@code unsure} line, or the words that came with a
   *     "no".
   * @param question The question that the user has heard and that is waiting for a yes. It can be {@code null}.
   * @param asked The questions that the user has heard so far. This is how the engine knows when to stop asking the same
   *     thing.
   * @param declined The questions that the user said no to.
   * @param thought can be {@code null}
   * @param lookouts The running checks for {@code watch} facts.
   * @param news Whether something happened that the model should respond to.
   * @param unread Whether the user has said something that no model call has noted yet. Until then, the engine doesn't ask
   *     for a yes, and it starts no acts except those that the user has just agreed to and those that are
   *     {@code urgent}.
   * @param settled Whether the user's last words have been noted without anything left to correct. A new request in a later
   *     note is then the model's own idea, until the user speaks again.
   * @param offered What the model has offered the user, and they haven't answered yet. It isn't done until they accept.
   * @param latest The first turn of what the user said last. Quotes from this turn on can change what is known.
   * @param due Whether there is something that the model hasn't been told yet, and that the user has to hear before the
   *     engine may ask for a yes.
   * @param refused The mistakes in the model's last note, for the model to correct.
   * @param extra The number of extra model calls to correct something, since the user last spoke or the application
   *     supplied something that was missing.
   * @param calls The number of all model calls since then. Each call can lead to more work and that to the next call, so
   *     there is a limit.
   * @param lost The number of model calls that have failed in a row.
   * @param person Whether the user is talking right now.
   * @param owed The time by which the user has to hear something, if they're waiting. It can be {@code null}.
   * @param unanswered Whether the user has said something or is waiting for a result, and hasn't had an answer since. A filler
   *     doesn't count as an answer.
   * @param urged Whether the model was called again because it had said nothing to the user.
   * @param agreed The question that the user said yes to with their last words. It can be {@code null}.
   * @param vain Whether nothing has been done after that yes so far, and the user doesn't know it.
   * @param filled The number of fillers said in the whole conversation. This is used to take turns between them.
   * @param missed How many times in a row the agent was cut off although nobody interrupted it.
   * @param quiet The time to check in, if nobody is talking. It can be {@code null}.
   * @param patient Whether the user asked for a moment. The engine then waits longer before it checks in.
   * @param recheck The values that the model has asked the user back about. Until the user has answered or the value has
   *     changed, the engine doesn't ask for a yes, because their answer could be taken for one.
   * @param sought What the model has asked the user for since they last spoke. While that is missing, the engine doesn't
   *     ask a question of its own, and the model is told not to ask again.
   * @param begged What the model has asked the user for so far. A fact is in here once for each time the user said
   *     something after being asked for it.
   * @param waived The facts that the user leaves out, because they don't have them or don't want to say.
   * @param hints What the user has said for a choice before the list was there, as the model noted it. The model is
   *     reminded of it as soon as the list is there. This is cleared when the user says something else, because they
   *     may have changed their mind.
   * @param repeats Requests that only count if the model notes them again.
   * @param rechecks In how many of the user's turns in a row the model has asked back. This is limited, so that a model that
   *     always lists something can't keep the engine from asking for a yes.
   * @param lacked The facts that were missing when the application last supplied something that the model hasn't seen
   *     yet.
   * @param lull Whether the user has been silent for so long that the agent should check in.
   * @param leaving Whether the conversation ends once the current work is done.
   * @param gone Set once the user has left. Nothing is said any more, and the engine works on their last words until
   *     this time. It can be {@code null}.
   * @param out The effects of the current step, in order.
   */
  public record State(
    List<Known> known,
    List<String> wants,
    List<String> leaning,
    List<Run> runs,
    List<Failure> failures,
    List<Admission> admitted,
    List<Deed> deeds,
    List<Aside> asides,
    List<Turn> talk,
    List<Long> hidden,
    List<Turn> receipts,
    Question question,
    List<Question> asked,
    List<Question> declined,
    Thought thought,
    List<Lookout> lookouts,
    boolean news,
    boolean unread,
    boolean settled,
    List<String> offered,
    long latest,
    boolean due,
    List<String> refused,
    long extra,
    long calls,
    long lost,
    boolean person,
    Long owed,
    boolean unanswered,
    boolean urged,
    String agreed,
    boolean vain,
    long fillers,
    long filled,
    long missed,
    Long quiet,
    boolean patient,
    List<Input> recheck,
    List<String> sought,
    List<String> begged,
    List<String> waived,
    List<Note> hints,
    List<Repeat> repeats,
    long rechecks,
    List<String> lacked,
    long nudged,
    boolean lull,
    boolean leaving,
    Long gone,
    boolean over,
    long nextId,
    List<Effect> out
  ) {
    /** Starts with the defaults of the core for all other fields. */
    public static Builder builder() {
      return new Builder();
    }

    /** Starts with the values of this one. */
    public Builder toBuilder() {
      return new Builder(this);
    }

    public static final class Builder {
      private List<Known> known;
      private List<String> wants;
      private List<String> leaning;
      private List<Run> runs;
      private List<Failure> failures;
      private List<Admission> admitted;
      private List<Deed> deeds;
      private List<Aside> asides;
      private List<Turn> talk;
      private List<Long> hidden;
      private List<Turn> receipts;
      private Question question;
      private List<Question> asked;
      private List<Question> declined;
      private Thought thought;
      private List<Lookout> lookouts;
      private boolean news;
      private boolean unread;
      private boolean settled;
      private List<String> offered;
      private long latest;
      private boolean due;
      private List<String> refused;
      private long extra;
      private long calls;
      private long lost;
      private boolean person;
      private Long owed;
      private boolean unanswered;
      private boolean urged;
      private String agreed;
      private boolean vain;
      private long fillers;
      private long filled;
      private long missed;
      private Long quiet;
      private boolean patient;
      private List<Input> recheck;
      private List<String> sought;
      private List<String> begged;
      private List<String> waived;
      private List<Note> hints;
      private List<Repeat> repeats;
      private long rechecks;
      private List<String> lacked;
      private long nudged;
      private boolean lull;
      private boolean leaving;
      private Long gone;
      private boolean over;
      private long nextId;
      private List<Effect> out;

      private Builder() {
        known = List.<Known>of();
        wants = List.<String>of();
        leaning = List.<String>of();
        runs = List.<Run>of();
        failures = List.<Failure>of();
        admitted = List.<Admission>of();
        deeds = List.<Deed>of();
        asides = List.<Aside>of();
        talk = List.<Turn>of();
        hidden = List.<Long>of();
        receipts = List.<Turn>of();
        question = null;
        asked = List.<Question>of();
        declined = List.<Question>of();
        thought = null;
        lookouts = List.<Lookout>of();
        news = false;
        unread = false;
        settled = false;
        offered = List.<String>of();
        latest = 0L;
        due = false;
        refused = List.<String>of();
        extra = 0L;
        calls = 0L;
        lost = 0L;
        person = false;
        owed = null;
        unanswered = false;
        urged = false;
        agreed = null;
        vain = false;
        fillers = 0L;
        filled = 0L;
        missed = 0L;
        quiet = null;
        patient = false;
        recheck = List.<Input>of();
        sought = List.<String>of();
        begged = List.<String>of();
        waived = List.<String>of();
        hints = List.<Note>of();
        repeats = List.<Repeat>of();
        rechecks = 0L;
        lacked = List.<String>of();
        nudged = 0L;
        lull = false;
        leaving = false;
        gone = null;
        over = false;
        nextId = 1L;
        out = List.<Effect>of();
      }

      private Builder(State from) {
        known = from.known;
        wants = from.wants;
        leaning = from.leaning;
        runs = from.runs;
        failures = from.failures;
        admitted = from.admitted;
        deeds = from.deeds;
        asides = from.asides;
        talk = from.talk;
        hidden = from.hidden;
        receipts = from.receipts;
        question = from.question;
        asked = from.asked;
        declined = from.declined;
        thought = from.thought;
        lookouts = from.lookouts;
        news = from.news;
        unread = from.unread;
        settled = from.settled;
        offered = from.offered;
        latest = from.latest;
        due = from.due;
        refused = from.refused;
        extra = from.extra;
        calls = from.calls;
        lost = from.lost;
        person = from.person;
        owed = from.owed;
        unanswered = from.unanswered;
        urged = from.urged;
        agreed = from.agreed;
        vain = from.vain;
        fillers = from.fillers;
        filled = from.filled;
        missed = from.missed;
        quiet = from.quiet;
        patient = from.patient;
        recheck = from.recheck;
        sought = from.sought;
        begged = from.begged;
        waived = from.waived;
        hints = from.hints;
        repeats = from.repeats;
        rechecks = from.rechecks;
        lacked = from.lacked;
        nudged = from.nudged;
        lull = from.lull;
        leaving = from.leaving;
        gone = from.gone;
        over = from.over;
        nextId = from.nextId;
        out = from.out;
      }

      public Builder known(List<Known> known) {
        this.known = known;
        return this;
      }

      public Builder wants(List<String> wants) {
        this.wants = wants;
        return this;
      }

      public Builder leaning(List<String> leaning) {
        this.leaning = leaning;
        return this;
      }

      public Builder runs(List<Run> runs) {
        this.runs = runs;
        return this;
      }

      public Builder failures(List<Failure> failures) {
        this.failures = failures;
        return this;
      }

      public Builder admitted(List<Admission> admitted) {
        this.admitted = admitted;
        return this;
      }

      public Builder deeds(List<Deed> deeds) {
        this.deeds = deeds;
        return this;
      }

      public Builder asides(List<Aside> asides) {
        this.asides = asides;
        return this;
      }

      public Builder talk(List<Turn> talk) {
        this.talk = talk;
        return this;
      }

      public Builder hidden(List<Long> hidden) {
        this.hidden = hidden;
        return this;
      }

      public Builder receipts(List<Turn> receipts) {
        this.receipts = receipts;
        return this;
      }

      public Builder question(Question question) {
        this.question = question;
        return this;
      }

      public Builder asked(List<Question> asked) {
        this.asked = asked;
        return this;
      }

      public Builder declined(List<Question> declined) {
        this.declined = declined;
        return this;
      }

      public Builder thought(Thought thought) {
        this.thought = thought;
        return this;
      }

      public Builder lookouts(List<Lookout> lookouts) {
        this.lookouts = lookouts;
        return this;
      }

      public Builder news(boolean news) {
        this.news = news;
        return this;
      }

      public Builder unread(boolean unread) {
        this.unread = unread;
        return this;
      }

      public Builder settled(boolean settled) {
        this.settled = settled;
        return this;
      }

      public Builder offered(List<String> offered) {
        this.offered = offered;
        return this;
      }

      public Builder latest(long latest) {
        this.latest = latest;
        return this;
      }

      public Builder due(boolean due) {
        this.due = due;
        return this;
      }

      public Builder refused(List<String> refused) {
        this.refused = refused;
        return this;
      }

      public Builder extra(long extra) {
        this.extra = extra;
        return this;
      }

      public Builder calls(long calls) {
        this.calls = calls;
        return this;
      }

      public Builder lost(long lost) {
        this.lost = lost;
        return this;
      }

      public Builder person(boolean person) {
        this.person = person;
        return this;
      }

      public Builder owed(Long owed) {
        this.owed = owed;
        return this;
      }

      public Builder unanswered(boolean unanswered) {
        this.unanswered = unanswered;
        return this;
      }

      public Builder urged(boolean urged) {
        this.urged = urged;
        return this;
      }

      public Builder agreed(String agreed) {
        this.agreed = agreed;
        return this;
      }

      public Builder vain(boolean vain) {
        this.vain = vain;
        return this;
      }

      public Builder fillers(long fillers) {
        this.fillers = fillers;
        return this;
      }

      public Builder filled(long filled) {
        this.filled = filled;
        return this;
      }

      public Builder missed(long missed) {
        this.missed = missed;
        return this;
      }

      public Builder quiet(Long quiet) {
        this.quiet = quiet;
        return this;
      }

      public Builder patient(boolean patient) {
        this.patient = patient;
        return this;
      }

      public Builder recheck(List<Input> recheck) {
        this.recheck = recheck;
        return this;
      }

      public Builder sought(List<String> sought) {
        this.sought = sought;
        return this;
      }

      public Builder begged(List<String> begged) {
        this.begged = begged;
        return this;
      }

      public Builder waived(List<String> waived) {
        this.waived = waived;
        return this;
      }

      public Builder hints(List<Note> hints) {
        this.hints = hints;
        return this;
      }

      public Builder repeats(List<Repeat> repeats) {
        this.repeats = repeats;
        return this;
      }

      public Builder rechecks(long rechecks) {
        this.rechecks = rechecks;
        return this;
      }

      public Builder lacked(List<String> lacked) {
        this.lacked = lacked;
        return this;
      }

      public Builder nudged(long nudged) {
        this.nudged = nudged;
        return this;
      }

      public Builder lull(boolean lull) {
        this.lull = lull;
        return this;
      }

      public Builder leaving(boolean leaving) {
        this.leaving = leaving;
        return this;
      }

      public Builder gone(Long gone) {
        this.gone = gone;
        return this;
      }

      public Builder over(boolean over) {
        this.over = over;
        return this;
      }

      public Builder nextId(long nextId) {
        this.nextId = nextId;
        return this;
      }

      public Builder out(List<Effect> out) {
        this.out = out;
        return this;
      }

      public State build() {
        return new State(
          known,
          wants,
          leaning,
          runs,
          failures,
          admitted,
          deeds,
          asides,
          talk,
          hidden,
          receipts,
          question,
          asked,
          declined,
          thought,
          lookouts,
          news,
          unread,
          settled,
          offered,
          latest,
          due,
          refused,
          extra,
          calls,
          lost,
          person,
          owed,
          unanswered,
          urged,
          agreed,
          vain,
          fillers,
          filled,
          missed,
          quiet,
          patient,
          recheck,
          sought,
          begged,
          waived,
          hints,
          repeats,
          rechecks,
          lacked,
          nudged,
          lull,
          leaving,
          gone,
          over,
          nextId,
          out
        );
      }
    }
  }

  /** Whether the agent has to be silent, because the user is talking or has left. */
  static boolean stateHushed(State s) {
    return s.person() || s.gone() != null;
  }

  /**
   * Whether the user has said something since the question was asked. A model decides whether that was a
   * yes.
   */
  static boolean questionReplied(Question q, State s) {
    return Prelude.any(s.talk(), t -> turnAnswers(t, q.turn()));
  }

  /** Whether the turn that tells the user about this is still being played. */
  static boolean asideTelling(Aside x, State s) {
    Long id = x.turn();
    return id != null && Prelude.any(s.talk(), t -> t.id() == id && t.hearing() == Hearing.SAYING);
  }

  /** Whether this is dealt with: the user has heard it, or the model chose not to mention it. */
  static boolean asideTold(Aside x, State s) {
    return x.turn() != null && !asideTelling(x, s);
  }

  /**
   * Whether the user has been told that {@code fact} failed for this {@code reason}. With {@code telling}, it's enough that it's
   * being said right now.
   */
  static boolean stateKnows(State s, String fact, String reason, boolean telling) {
    Failure x = Prelude.find(
      Prelude.reverse(s.failures()),
      x2 -> x2.fact().equals(fact) && x2.reason().equals(reason)
    );
    return x != null &&
        Prelude.any(
          s.admitted(),
          y -> y.run() == x.id() &&
              (telling || !Prelude.any(s.talk(), t -> t.id() == y.turn() && t.hearing() == Hearing.SAYING))
        );
  }

  /** Whether the application code gave the exact words in which the user is told about this failure. */
  static boolean stateWorded(State s, String fact, String reason) {
    Failure x = Prelude.find(
      Prelude.reverse(s.failures()),
      x2 -> x2.fact().equals(fact) && x2.reason().equals(reason)
    );
    return x != null && x.worded();
  }

  /**
   * The failure with which application code rejected the value of {@code fact}, unless a new value has been noted
   * since.
   */
  static Failure stateTurnedDown(State s, String fact) {
    Known k = Prelude.find(s.known(), k2 -> k2.fact().equals(fact));
    if (k == null) {
      return null;
    }
    return !k.spent()
      ? null
      : Prelude.find(Prelude.reverse(s.failures()), x -> x.stale().contains(fact) && k.turn() <= x.id());
  }

  /**
   * What is known about {@code fact} now. An entry stops counting when one of its inputs changes, and counts again
   * when the old value comes back.
   */
  public static Known look(List<Known> known, String fact) {
    Known k = Prelude.find(known, k2 -> k2.fact().equals(fact));
    if (k == null) {
      return null;
    }
    return k.inputs().isEmpty() ? k.spent() ? null : k : Prelude.find(counting(known), x -> x.fact().equals(fact));
  }

  /** Whether an entry counts, if {@code live} has everything that counts among its inputs. */
  private static boolean knownCounts(Known k, List<Known> live) {
    return !k.spent() &&
        Prelude.all(k.inputs(), i -> {
          Known x = Prelude.find(live, x2 -> x2.fact().equals(i.fact()));
          if (x != null) {
            return x.value().data().equals(i.value().data());
          }
          return k.firm();
        });
  }

  /** The facts in the notebook, and which others in it each of them was made from. The oldest come first. */
  private static List<Links> origins(List<Known> known) {
    return Prelude.map(Prelude.reverse(known), k -> {
      List<Input> inputs = Prelude.or(
        Prelude.mapSome(Prelude.find(known, x -> x.fact().equals(k.fact())), x -> x.inputs()),
        List.<Input>of()
      );
      return new Links(
        k.fact(),
        Prelude.filter(Prelude.map(inputs, i -> i.fact()), fact -> Prelude.any(known, x -> x.fact().equals(fact)))
      );
    });
  }

  /** Adds the entry for {@code fact} to {@code live} if it counts. */
  private static List<Known> addLive(List<Known> known, List<Known> live, String fact) {
    Known k = Prelude.find(known, k2 -> k2.fact().equals(fact));
    if (k != null) {
      return knownCounts(k, live) ? Prelude.append(List.of(k), live) : live;
    }
    return live;
  }

  /** Checks all entries, given the ones that counted so far. */
  private static List<Known> recount(List<Known> known, List<Known> live) {
    return Prelude.filter(
      Prelude.filterMap(known, k -> Prelude.find(known, x -> x.fact().equals(k.fact()))),
      k -> knownCounts(k, live)
    );
  }

  /**
   * All entries that count. If entries were made from each other in a circle, there is no order, and they're
   * checked as often as {@code alive} would do it.
   */
  static List<Known> counting(List<Known> known) {
    Order order = webOrder(origins(known));
    return order.left().isEmpty()
      ? Prelude.fold(order.names(), (live, fact) -> addLive(known, live, fact), List.<Known>of())
      : recount(known, Prelude.fold(known, (live, x) -> recount(known, live), List.<Known>of()));
  }

  /** What is known about {@code fact}, or {@code null} if the user has left it out. */
  static Known stated(List<Known> known, String fact) {
    Known k = look(known, fact);
    if (k != null) {
      return valueIsNothing(k.value()) ? null : k;
    }
    return null;
  }

  /** The language that the user speaks, or {@code null} if that's the agent's first language. */
  private static Tongue agentTongue(Agent a, List<Known> known) {
    return Prelude.mapSome(
      Prelude.mapSome(a.language(), l -> look(known, l)),
      k -> Prelude.find(a.tongues(), t -> t.language().equals(k.value().data()))
    );
  }

  /** That language as {@code renderingPick} expects it. */
  public static String agentSpoken(Agent a, List<Known> known) {
    return Prelude.mapSome(agentTongue(a, known), t -> t.language());
  }

  /** The agent in the language that the user speaks. */
  static Agent agentSpeaking(Agent a, List<Known> known) {
    Tongue t = agentTongue(a, known);
    if (t != null) {
      return agentInTongue(a, t);
    }
    return a;
  }

  /** Stores an entry and removes the old one for the same fact. */
  static List<Known> learn(List<Known> known, Known k) {
    return Prelude.append(List.of(k), Prelude.filter(known, other -> !other.fact().equals(k.fact())));
  }

  static List<Known> forget(List<Known> known, List<String> facts) {
    return Prelude.filter(known, k -> !facts.contains(k.fact()));
  }

  /**
   * Marks these facts as out of date. The entries stay in the notebook, so the engine still knows what they
   * were based on.
   */
  static List<Known> retire(List<Known> known, List<String> facts) {
    return Prelude.map(known, k -> facts.contains(k.fact()) ? k.toBuilder().spent(true).build() : k);
  }

  /** Whether all inputs are still known with the same values. */
  public static boolean current(List<Input> inputs, List<Known> known) {
    if (inputs.isEmpty()) {
      return true;
    }
    List<Known> live = counting(known);
    return Prelude.all(inputs, i -> {
      Known k = Prelude.find(live, k2 -> k2.fact().equals(i.fact()));
      if (k != null) {
        return k.value().data().equals(i.value().data());
      }
      return false;
    });
  }

  /** Whether none of the inputs has another value now. Inputs that are no longer known don't matter. */
  static boolean undisturbed(List<Input> inputs, List<Known> known) {
    return Prelude.all(inputs, i -> {
      Known k = look(known, i.fact());
      if (k != null) {
        return k.value().data().equals(i.value().data());
      }
      return true;
    });
  }

  /** The facts whose values a line mentions. */
  static List<String> lineFacts(List<Piece> line) {
    return Prelude.flatMap(line, p -> {
      if (p instanceof Piece.Value) {
        List<String> facts = ((Piece.Value) p).facts();
        return facts;
      }
      if (p instanceof Piece.Words) {
        return List.<String>of();
      }
      throw Prelude.unreachable();
    });
  }

  /** The facts whose values are mentioned in the question of a {@code confirm} fact. */
  private static List<String> factNamed(Fact f) {
    if (f.how() instanceof How.Confirm) {
      List<Piece> line = ((How.Confirm) f.how()).line();
      return lineFacts(line);
    }
    return List.<String>of();
  }

  /** Whether a value that the question mentions has changed since, so that a yes to it no longer counts. */
  static boolean questionOutdated(Agent a, Question q, List<Known> known) {
    List<String> named = Prelude.or(Prelude.mapSome(agentFind(a, q.fact()), f -> factNamed(f)), List.<String>of());
    return !undisturbed(Prelude.filter(q.inputs(), i -> named.contains(i.fact())), known);
  }

  /**
   * Whether something that the known value depends on has changed, so that the user has to give an answer
   * again. The list of a {@code pick} doesn't matter here: if it's looked up again, what the user said may still fit an
   * item on it.
   */
  static boolean factLapsed(Fact f, List<Known> known) {
    Known k = Prelude.find(known, k2 -> k2.fact().equals(f.name()));
    if (k == null) {
      return false;
    }
    return !current(Prelude.filter(k.inputs(), i -> !factPicksFrom(f, i.fact())), known);
  }

  /**
   * Whether an act has already used this value, or the value is out of date because of an act. If the user
   * asked for two things at once, their words still count for the other one.
   */
  static boolean factUsed(Fact f, Value value, State s) {
    return Prelude.any(
          s.deeds(),
          d -> Prelude.any(d.inputs(), i -> i.fact().equals(f.name()) && i.value().data().equals(value.data()))
        ) ||
        Prelude.any(s.known(), k -> k.fact().equals(f.name()) && k.spent() && k.value().data().equals(value.data()));
  }

  /**
   * Whether anything the user has said so far can count for {@code fact}, and not only their last words. Older words
   * don't count if an act has been done with a value for it, because they may have been about that act. They also
   * don't count if the old value expires or no longer counts, because {@code keepSaid} wouldn't accept them.
   */
  static boolean recalls(Agent a, State s, String fact) {
    return Prelude.or(
          Prelude.mapSome(agentFind(a, fact), f -> f.lasts() == null && !factLapsed(f, s.known())),
          false
        ) &&
        !Prelude.any(s.deeds(), d -> agentLeads(a, agentDepth(a), d.fact(), fact)) &&
        !Prelude.any(s.known(), k -> k.fact().equals(fact) && k.spent());
  }

  public static boolean needHolds(Need n, List<Known> known) {
    Known k = look(known, n.fact());
    if (k != null) {
      return trustCovers(k.trust(), n.trust()) && testPasses(n.test(), k.value());
    }
    return false;
  }

  /** Whether everything {@code f} needs is known, trusted enough, and passes its tests. */
  public static boolean factReady(Fact f, List<Known> known) {
    if (factAllNeeds(f).isEmpty()) {
      return true;
    }
    List<Known> live = counting(known);
    return Prelude.all(
      factAllNeeds(f),
      group -> Prelude.any(group, way -> Prelude.all(way, n -> needHoldsIn(n, live)))
    );
  }

  /** {@code needHolds}, if {@code live} has everything that is known now. */
  static boolean needHoldsIn(Need n, List<Known> live) {
    Known k = Prelude.find(live, k2 -> k2.fact().equals(n.fact()));
    if (k != null) {
      return trustCovers(k.trust(), n.trust()) && testPasses(n.test(), k.value());
    }
    return false;
  }

  /** Removes repeated facts and keeps the first of each. */
  private static List<Input> distinct(List<Input> inputs) {
    return Prelude.fold(
      inputs,
      (all, i) -> Prelude.any(all, x -> x.fact().equals(i.fact())) ? all : Prelude.append(all, List.of(i)),
      List.<Input>of()
    );
  }

  /**
   * The values that meet the needs of {@code f}. This is what the value of {@code f} will be made from. Ways that aren't
   * met as a whole are left out.
   */
  static List<Input> factGather(Fact f, List<Known> known) {
    if (factAllNeeds(f).isEmpty()) {
      return List.<Input>of();
    }
    List<Known> live = counting(known);
    return distinct(
      Prelude.flatMap(
        factAllNeeds(f),
        group -> Prelude.flatMap(
          Prelude.filter(group, way -> Prelude.all(way, n -> needHoldsIn(n, live))),
          way -> Prelude.filterMap(
            way,
            n -> Prelude.mapSome(
              Prelude.find(live, k -> k.fact().equals(n.fact())),
              k -> new Input(k.fact(), k.value(), k.trust())
            )
          )
        )
      )
    );
  }

  /** Whether {@code inputs} alone meet this need. */
  public static boolean needMetBy(Need n, List<Input> inputs) {
    return Prelude.any(
      inputs,
      i -> i.fact().equals(n.fact()) && trustCovers(i.trust(), n.trust()) && testPasses(n.test(), i.value())
    );
  }

  /** Whether {@code inputs} alone meet everything {@code f} needs. */
  static boolean factMetBy(Fact f, List<Input> inputs) {
    return Prelude.all(
      factAllNeeds(f),
      group -> Prelude.any(group, way -> Prelude.all(way, n -> needMetBy(n, inputs)))
    );
  }

  /**
   * If there is a yes among the inputs, this removes everything that the yes doesn't cover. Another way to
   * meet a need may have been met since the question was asked.
   */
  static List<Input> agreed(Agent a, List<Known> known, List<Input> inputs) {
    List<Input> yeses = Prelude.filter(inputs, i -> agentIsConfirm(a, i.fact()));
    return Prelude.filter(
      inputs,
      i -> Prelude.all(
        yeses,
        yes -> yes.fact().equals(i.fact()) ||
            Prelude.any(
              Prelude.or(Prelude.mapSome(look(known, yes.fact()), k -> k.inputs()), List.<Input>of()),
              x -> x.fact().equals(i.fact())
            )
      )
    );
  }

  /** Traces {@code inputs} back to what the user, the application or the model gave. {@code fuel} limits the depth. */
  static List<Input> rootsOf(Agent a, List<Known> known, long fuel, List<Input> inputs) {
    if (fuel == 0L) {
      return List.<Input>of();
    }
    Order order = webOrder(origins(known));
    List<Known> live = counting(known);
    if (order.left().isEmpty() && Prelude.size(order.names()) < fuel) {
      return rootsAmong(
        a,
        Prelude.fold(
          order.names(),
          (found, fact) -> addRoots(a, live, found, fact),
          List.<Pair<String, List<Input>>>of()
        ),
        inputs
      );
    }
    return rootsAmong(a, rootsWithin(a, live, Math.max(0, fuel - 1L)), inputs);
  }

  /** What {@code rootsOf} gives for these inputs if {@code found} has what it gives for the inputs of each of them. */
  private static List<Input> rootsAmong(Agent a, List<Pair<String, List<Input>>> found, List<Input> inputs) {
    return distinct(
      Prelude.flatMap(
        inputs,
        i -> Prelude.append(
          Prelude.or(Prelude.mapSome(agentFind(a, i.fact()), f -> factOpen(f) || factSupplied(f)), false)
            ? List.of(i)
            : List.<Input>of(),
          Prelude.or(
            Prelude.mapSome(Prelude.find(found, x -> x.first().equals(i.fact())), x -> x.second()),
            List.<Input>of()
          )
        )
      )
    );
  }

  private static List<Pair<String, List<Input>>> addRoots(
    Agent a,
    List<Known> live,
    List<Pair<String, List<Input>>> found,
    String fact
  ) {
    return Prelude.append(
      List.of(
        new Pair<String, List<Input>>(
          fact,
          rootsAmong(
            a,
            found,
            Prelude.or(
              Prelude.mapSome(Prelude.find(live, k -> k.fact().equals(fact)), k -> k.inputs()),
              List.<Input>of()
            )
          )
        )
      ),
      found
    );
  }

  /** The roots of everything in {@code live}, if entries were made from each other in a circle. */
  private static List<Pair<String, List<Input>>> rootsWithin(Agent a, List<Known> live, long n) {
    if (n == 0L) {
      return List.<Pair<String, List<Input>>>of();
    }
    long fuel = n - 1;
    List<Pair<String, List<Input>>> found = rootsWithin(a, live, fuel);
    return Prelude.map(live, k -> new Pair<String, List<Input>>(k.fact(), rootsAmong(a, found, k.inputs())));
  }

  private static String pieceFill(Piece p, String tongue, List<Input> inputs) {
    if (p instanceof Piece.Words) {
      String text = ((Piece.Words) p).text();
      return text;
    }
    if (p instanceof Piece.Value) {
      List<String> facts = ((Piece.Value) p).facts();
      List<String> texts = Prelude.filterMap(
        facts,
        fact -> Prelude.mapSome(Prelude.find(inputs, i -> i.fact().equals(fact)), i -> valueTextIn(i.value(), tongue))
      );
      return texts.isEmpty() ? "…" : String.join(", ", texts);
    }
    throw Prelude.unreachable();
  }

  /** The text of a line with its values filled in. {@code tongue} is the language of the line. */
  public static String fill(String tongue, List<Piece> line, List<Input> inputs) {
    return Prelude.fold(line, (text, piece) -> text + pieceFill(piece, tongue, inputs), "");
  }

  public record Split(List<Piece> seen, List<Piece> kept) {
    /** Starts with the defaults of the core for all other fields. */
    public static Builder builder() {
      return new Builder();
    }

    /** Starts with the values of this one. */
    public Builder toBuilder() {
      return new Builder(this);
    }

    public static final class Builder {
      private List<Piece> seen;
      private List<Piece> kept;

      private Builder() {
        seen = List.<Piece>of();
        kept = List.<Piece>of();
      }

      private Builder(Split from) {
        seen = from.seen;
        kept = from.kept;
      }

      public Builder seen(List<Piece> seen) {
        this.seen = seen;
        return this;
      }

      public Builder kept(List<Piece> kept) {
        this.kept = kept;
        return this;
      }

      public Split build() {
        return new Split(seen, kept);
      }
    }
  }

  /**
   * The line up to and including its last value, or the whole line if it has none. People often start to
   * answer before the rest of the line is over.
   */
  static List<Piece> gist(List<Piece> line) {
    Split split = Prelude.fold(
      line,
      (s, piece) -> {
        List<Piece> seen = Prelude.append(s.seen(), List.<Piece>of(piece));
        if (piece instanceof Piece.Words) {
          return s.toBuilder().seen(seen).build();
        }
        if (piece instanceof Piece.Value) {
          return new Split(seen, seen);
        }
        throw Prelude.unreachable();
      },
      Split.builder().build()
    );
    return split.kept().isEmpty() ? line : split.kept();
  }

  /**
   * Whether the user has said these words, in this order, since turn {@code first}. The words may be spread over
   * several of their turns. This is how the engine checks the quotes in the model's notes.
   */
  static boolean quoted(List<Turn> talk, long first, String quote) {
    List<Turn> theirs = Prelude.filter(
      talk,
      t -> t.who() == Speaker.PERSON && first <= t.id() && !t.plain().isEmpty()
    );
    return !quote.isEmpty() &&
        Prelude.has(" " + String.join(" ", Prelude.map(theirs, t -> t.plain())) + " ", " " + quote + " ");
  }

  /** Whether the user said this for {@code fact} only before application code rejected the same value. */
  static boolean stateSaidBefore(State s, String fact, Value value, String quote) {
    Failure x = stateTurnedDown(s, fact);
    if (x != null) {
      return Prelude.any(s.known(), k -> k.fact().equals(fact) && k.value().data().equals(value.data())) &&
          quoted(s.talk(), 0L, quote) &&
          !quoted(s.talk(), x.id(), quote);
    }
    return false;
  }
}
