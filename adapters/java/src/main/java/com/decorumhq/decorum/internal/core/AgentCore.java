// Generated from core/ by `lake exe render`. Don't edit it.

package com.decorumhq.decorum.internal.core;

import static com.decorumhq.decorum.internal.core.OrderCore.*;

import com.decorumhq.decorum.internal.Pair;
import com.decorumhq.decorum.internal.Prelude;
import java.util.List;

/*
 * # What an agent is
 *
 * An agent is a list of facts. Each fact says how the engine gets its value and what it `needs` first. There is
 * nothing else to configure about the flow of a conversation: the engine starts from what the user wants and
 * works backwards through the needs to find the next step, the way `make` works backwards from a target.
 */
public final class AgentCore {
  private AgentCore() {}

  /**
   * The text of a value in one of the agent's other languages.
   *
   * @param language The {@code data} of the language, as in {@code Tongue}.
   */
  public record Rendering(String language, String text) {}

  /**
   * The text for the language {@code tongue}. {@code null} stands for the agent's first language. If there is no text for
   * {@code tongue}, this returns the one in the first language.
   */
  private static String renderingPick(String tongue, String text, List<Rendering> also) {
    return Prelude.or(
      Prelude.mapSome(Prelude.mapSome(tongue, l -> Prelude.find(also, r -> r.language().equals(l))), r -> r.text()),
      text
    );
  }

  /**
   * An item of a list that the user can choose from. All items of a list have different texts.
   *
   * @param data The value that application code receives, as JSON text. The core only compares it for equality and never
   *     parses it.
   * @param text The text that is said to the user and shown to the model.
   * @param number The number in ten-thousandths, if the value is one. This makes {@code atMost} and {@code atLeast} exact.
   *     It can be {@code null}.
   * @param also The text in the agent's other languages, where it differs.
   */
  public record Item(String data, String text, Long number, List<Rendering> also) {
    /** Starts with the defaults of the core for all other fields. */
    public static Builder builder(String data, String text) {
      return new Builder(data, text);
    }

    /** Starts with the values of this one. */
    public Builder toBuilder() {
      return new Builder(this);
    }

    public static final class Builder {
      private String data;
      private String text;
      private Long number;
      private List<Rendering> also;

      private Builder(String data, String text) {
        this.data = data;
        this.text = text;
        number = null;
        also = List.<Rendering>of();
      }

      private Builder(Item from) {
        data = from.data;
        text = from.text;
        number = from.number;
        also = from.also;
      }

      public Builder data(String data) {
        this.data = data;
        return this;
      }

      public Builder text(String text) {
        this.text = text;
        return this;
      }

      public Builder number(Long number) {
        this.number = number;
        return this;
      }

      public Builder also(List<Rendering> also) {
        this.also = also;
        return this;
      }

      public Item build() {
        return new Item(data, text, number, also);
      }
    }
  }

  /**
   * @param data The value that application code receives, as JSON text. The core only compares it for equality and never
   *     parses it.
   * @param text The text that is said to the user and shown to the model.
   * @param number The number in ten-thousandths, if the value is one. This makes {@code atMost} and {@code atLeast} exact.
   *     It can be {@code null}.
   * @param items The items to choose from, if the value is a list for a {@code pick}.
   * @param note A remark for the model, such as "there are more on other days". The engine never says it.
   * @param also The text in the agent's other languages, where it differs.
   */
  public record Value(String data, String text, Long number, List<Item> items, String note, List<Rendering> also) {
    /** Starts with the defaults of the core for all other fields. */
    public static Builder builder(String data, String text) {
      return new Builder(data, text);
    }

    /** Starts with the values of this one. */
    public Builder toBuilder() {
      return new Builder(this);
    }

    public static final class Builder {
      private String data;
      private String text;
      private Long number;
      private List<Item> items;
      private String note;
      private List<Rendering> also;

      private Builder(String data, String text) {
        this.data = data;
        this.text = text;
        number = null;
        items = List.<Item>of();
        note = "";
        also = List.<Rendering>of();
      }

      private Builder(Value from) {
        data = from.data;
        text = from.text;
        number = from.number;
        items = from.items;
        note = from.note;
        also = from.also;
      }

      public Builder data(String data) {
        this.data = data;
        return this;
      }

      public Builder text(String text) {
        this.text = text;
        return this;
      }

      public Builder number(Long number) {
        this.number = number;
        return this;
      }

      public Builder items(List<Item> items) {
        this.items = items;
        return this;
      }

      public Builder note(String note) {
        this.note = note;
        return this;
      }

      public Builder also(List<Rendering> also) {
        this.also = also;
        return this;
      }

      public Value build() {
        return new Value(data, text, number, items, note, also);
      }
    }
  }

  public static String itemTextIn(Item i, String tongue) {
    return renderingPick(tongue, i.text(), i.also());
  }

  public static String valueTextIn(Value v, String tongue) {
    return renderingPick(tongue, v.text(), v.also());
  }

  /** Whether {@code text} is the text of this value in any of the languages. */
  static boolean valueReads(Value v, String text) {
    return v.text().equals(text) || Prelude.any(v.also(), r -> r.text().equals(text));
  }

  /** The value of a fact that the user has left out. Application code gets {@code null}, and lines contain {@code text}. */
  public static Value valueNothing(String text) {
    return Value.builder("null", text).build();
  }

  public static boolean valueIsNothing(Value v) {
    return v.data().equals("null");
  }

  /** The value of a {@code watch} fact as long as nothing has been found. */
  static final Value VALUE_UNSEEN = Value.builder("false", "no").build();

  static Value itemValue(Item i) {
    return Value.builder(i.data(), i.text()).number(i.number()).also(i.also()).build();
  }

  /** How far a value can be trusted. Nothing the model does can make a value {@code Trust.VERIFIED}. */
  public enum Trust {
    /** The model concluded it. */
    ASSUMED,
    /**
     * The user said it, and the quote was found in their words. A yes in words also counts as {@code Trust.HEARD}, and so
     * does an answer that the user leaves out.
     */
    HEARD,
    /** It came from application code or from a button, or the user has heard the line. */
    VERIFIED,
  }

  public static boolean trustCovers(Trust got, Trust need) {
    if (got == Trust.VERIFIED) {
      return true;
    }
    if (got == Trust.HEARD && need == Trust.VERIFIED) {
      return false;
    }
    if (got == Trust.HEARD) {
      return true;
    }
    if (got == Trust.ASSUMED && need == Trust.ASSUMED) {
      return true;
    }
    if (got == Trust.ASSUMED) {
      return false;
    }
    throw Prelude.unreachable();
  }

  public sealed interface Test {
    /** The fact is known and isn't {@code false}, so a check that returns {@code false} doesn't meet the need. */
    record Holds() implements Test {}
    /** The fact is known, even if it's {@code false}. */
    record Known() implements Test {}
    record Is(String data) implements Test {}
    record IsNot(String data) implements Test {}
    record AtMost(long limit) implements Test {}
    record AtLeast(long limit) implements Test {}
  }

  public static boolean testPasses(Test t, Value v) {
    switch (t) {
      case Test.Holds it -> {
        return !v.data().equals("false");
      }
      case Test.Known it -> {
        return true;
      }
      case Test.Is it -> {
        String data = it.data();
        return v.data().equals(data);
      }
      case Test.IsNot it -> {
        String data = it.data();
        return !v.data().equals(data);
      }
      case Test.AtMost it -> {
        long limit = it.limit();
        return v.number() != null && v.number() <= limit;
      }
      case Test.AtLeast it -> {
        long limit = it.limit();
        return v.number() != null && limit <= v.number();
      }
    }
  }

  public record Need(String fact, Trust trust, Test test) {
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
      private Trust trust;
      private Test test;

      private Builder(String fact) {
        this.fact = fact;
        trust = Trust.HEARD;
        test = new Test.Holds();
      }

      private Builder(Need from) {
        fact = from.fact;
        trust = from.trust;
        test = from.test;
      }

      public Builder fact(String fact) {
        this.fact = fact;
        return this;
      }

      public Builder trust(Trust trust) {
        this.trust = trust;
        return this;
      }

      public Builder test(Test test) {
        this.test = test;
        return this;
      }

      public Need build() {
        return new Need(fact, trust, test);
      }
    }
  }

  public sealed interface Piece {
    record Words(String text) implements Piece {}
    /**
     * The texts of these facts, filled in when the line is said. There is more than one fact only if the
     * placeholder stands for an {@code either}. In that case the facts that aren't known are skipped.
     */
    record Value(List<String> facts) implements Piece {}
  }

  /**
   * A lookup or an act: how the application code for it is run, and what is said about it.
   *
   * @param act Whether this is an act, which changes something, or a lookup, which only finds something out.
   * @param wait_ Said when the user has to wait for it.
   * @param done Said when it's done. Only acts have this line.
   * @param unsure Said when it failed with an error or a timeout, so it's unclear whether it was done. Only acts have this
   *     line.
   * @param tries After this many failed attempts it isn't started again in this conversation. If this is {@code null}, only
   *     errors and timeouts count, and the limit is three. It can be {@code null}.
   * @param changes The facts that are out of date once this is done. If this is {@code null}, these are all lookups that aren't
   *     secret. It can be {@code null}.
   * @param limit How long it may take before the engine continues without it. If this is {@code null}, {@code Pace.limit} applies.
   *     It can be {@code null}.
   * @param away The user leaves the conversation when this runs, for example because a call is transferred.
   * @param whatIf Whether the model may ask for this lookup with other values than the user's, to answer a what-if.
   */
  public record Work(
    boolean act,
    List<Piece> wait_,
    List<Piece> done,
    List<Piece> unsure,
    Long tries,
    List<String> changes,
    Long limit,
    boolean away,
    boolean whatIf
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
      private boolean act;
      private List<Piece> wait_;
      private List<Piece> done;
      private List<Piece> unsure;
      private Long tries;
      private List<String> changes;
      private Long limit;
      private boolean away;
      private boolean whatIf;

      private Builder() {
        act = false;
        wait_ = List.<Piece>of();
        done = List.<Piece>of();
        unsure = List.<Piece>of();
        tries = null;
        changes = null;
        limit = null;
        away = false;
        whatIf = true;
      }

      private Builder(Work from) {
        act = from.act;
        wait_ = from.wait_;
        done = from.done;
        unsure = from.unsure;
        tries = from.tries;
        changes = from.changes;
        limit = from.limit;
        away = from.away;
        whatIf = from.whatIf;
      }

      public Builder act(boolean act) {
        this.act = act;
        return this;
      }

      public Builder wait_(List<Piece> wait_) {
        this.wait_ = wait_;
        return this;
      }

      public Builder done(List<Piece> done) {
        this.done = done;
        return this;
      }

      public Builder unsure(List<Piece> unsure) {
        this.unsure = unsure;
        return this;
      }

      public Builder tries(Long tries) {
        this.tries = tries;
        return this;
      }

      public Builder changes(List<String> changes) {
        this.changes = changes;
        return this;
      }

      public Builder limit(Long limit) {
        this.limit = limit;
        return this;
      }

      public Builder away(boolean away) {
        this.away = away;
        return this;
      }

      public Builder whatIf(boolean whatIf) {
        this.whatIf = whatIf;
        return this;
      }

      public Work build() {
        return new Work(act, wait_, done, unsure, tries, changes, limit, away, whatIf);
      }
    }
  }

  public sealed interface How {
    /** The user says it, and the model can quote the words. */
    record Ask() implements How {}
    /** The model works it out, for example a search query. */
    record Infer() implements How {}
    /** The user picks one of the items in the value of the fact {@code list}. */
    record Pick(String list) implements How {}
    /** Application code looks it up or does it. */
    record Run(Work work) implements How {}
    /** The agent says {@code line}. The fact is known once the user has heard all of it. */
    record Say(List<Piece> line) implements How {}
    /**
     * The agent asks {@code line}, and the fact is known once the user has said yes. A yes is used up by the act it
     * starts, and it no longer counts once the user says something else. With {@code button}, a yes in words is not
     * enough.
     */
    record Confirm(List<Piece> line, boolean button) implements How {}
    /** Reference text. The model only sees it while the needs are met. */
    record Know(String text) implements How {}
    /** The application supplies it, for example the signed-in customer. */
    record Given() implements How {}
    /**
     * A separate model call looks for it in everything the user says, while the main model prepares the
     * answer.
     */
    record Watch() implements How {}
  }

  /**
   * @param about A short description of the fact, for the model.
   * @param needs Every group has to be met. A group is met when all needs in at least one of its ways are met.
   * @param lasts How long the value counts after it was learned. If this is {@code null}, it doesn't expire.
   *     It can be {@code null}.
   * @param secret Never show the value to the model and never say it. The model is only told that the fact is known.
   * @param chosen For a {@code given} fact: the user chooses the value in the application, like the bike they have open. A new
   *     value then means that they want something else, so an act that was done for the old value doesn't count as
   *     done for the new one.
   * @param optional Set if the user can leave this out. Lines then contain this text in its place, and application code gets
   *     {@code null}. It can be {@code null}.
   * @param unasked The model doesn't ask for this fact and only notes it if the user mentions it.
   * @param slow The user needs some time for this, for example to find a code in an email. While it's missing, the
   *     engine waits four times as long before it checks in.
   */
  public record Fact(
    String name,
    String about,
    How how,
    List<List<List<Need>>> needs,
    Long lasts,
    boolean secret,
    boolean chosen,
    String optional,
    boolean unasked,
    boolean slow
  ) {
    /** Starts with the defaults of the core for all other fields. */
    public static Builder builder(String name, String about, How how) {
      return new Builder(name, about, how);
    }

    /** Starts with the values of this one. */
    public Builder toBuilder() {
      return new Builder(this);
    }

    public static final class Builder {
      private String name;
      private String about;
      private How how;
      private List<List<List<Need>>> needs;
      private Long lasts;
      private boolean secret;
      private boolean chosen;
      private String optional;
      private boolean unasked;
      private boolean slow;

      private Builder(String name, String about, How how) {
        this.name = name;
        this.about = about;
        this.how = how;
        needs = List.<List<List<Need>>>of();
        lasts = null;
        secret = false;
        chosen = false;
        optional = null;
        unasked = false;
        slow = false;
      }

      private Builder(Fact from) {
        name = from.name;
        about = from.about;
        how = from.how;
        needs = from.needs;
        lasts = from.lasts;
        secret = from.secret;
        chosen = from.chosen;
        optional = from.optional;
        unasked = from.unasked;
        slow = from.slow;
      }

      public Builder name(String name) {
        this.name = name;
        return this;
      }

      public Builder about(String about) {
        this.about = about;
        return this;
      }

      public Builder how(How how) {
        this.how = how;
        return this;
      }

      public Builder needs(List<List<List<Need>>> needs) {
        this.needs = needs;
        return this;
      }

      public Builder lasts(Long lasts) {
        this.lasts = lasts;
        return this;
      }

      public Builder secret(boolean secret) {
        this.secret = secret;
        return this;
      }

      public Builder chosen(boolean chosen) {
        this.chosen = chosen;
        return this;
      }

      public Builder optional(String optional) {
        this.optional = optional;
        return this;
      }

      public Builder unasked(boolean unasked) {
        this.unasked = unasked;
        return this;
      }

      public Builder slow(boolean slow) {
        this.slow = slow;
        return this;
      }

      public Fact build() {
        return new Fact(name, about, how, needs, lasts, secret, chosen, optional, unasked, slow);
      }
    }
  }

  /**
   * Time limits in milliseconds. The defaults are meant for a phone call. For a chat, where a pause means
   * nothing, the host sets a longer {@code first} and sets {@code quiet} to 0.
   *
   * @param first The longest silence before the first word of a reply.
   * @param again The longest silence after that, while the user is still waiting. It gets longer with each filler.
   * @param limit How long application code or the model may take before the engine continues without it.
   * @param quiet How long the user can be silent before the agent checks in. With 0 it never does.
   * @param nudges How many times the agent checks in before it says goodbye. The model finds the words.
   * @param watch How long a reply waits for the check of the {@code watch} facts.
   */
  public record Pace(long first, long again, long limit, long quiet, long nudges, long watch) {
    /** Starts with the defaults of the core for all other fields. */
    public static Builder builder() {
      return new Builder();
    }

    /** Starts with the values of this one. */
    public Builder toBuilder() {
      return new Builder(this);
    }

    public static final class Builder {
      private long first;
      private long again;
      private long limit;
      private long quiet;
      private long nudges;
      private long watch;

      private Builder() {
        first = 800L;
        again = 6000L;
        limit = 15000L;
        quiet = 9000L;
        nudges = 2L;
        watch = 1500L;
      }

      private Builder(Pace from) {
        first = from.first;
        again = from.again;
        limit = from.limit;
        quiet = from.quiet;
        nudges = from.nudges;
        watch = from.watch;
      }

      public Builder first(long first) {
        this.first = first;
        return this;
      }

      public Builder again(long again) {
        this.again = again;
        return this;
      }

      public Builder limit(long limit) {
        this.limit = limit;
        return this;
      }

      public Builder quiet(long quiet) {
        this.quiet = quiet;
        return this;
      }

      public Builder nudges(long nudges) {
        this.nudges = nudges;
        return this;
      }

      public Builder watch(long watch) {
        this.watch = watch;
        return this;
      }

      public Pace build() {
        return new Pace(first, again, limit, quiet, nudges, watch);
      }
    }
  }

  /**
   * The lines of one fact in another language. A line that is empty here is said in the first language.
   *
   * @param line The line of a {@code say} or a {@code confirm}.
   * @param blank The text to use when the user leaves the fact out, as in {@code Fact.optional}. It can be {@code null}.
   */
  public record Wording(
    String fact,
    List<Piece> line,
    List<Piece> wait_,
    List<Piece> done,
    List<Piece> unsure,
    String blank
  ) {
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
      private List<Piece> line;
      private List<Piece> wait_;
      private List<Piece> done;
      private List<Piece> unsure;
      private String blank;

      private Builder(String fact) {
        this.fact = fact;
        line = List.<Piece>of();
        wait_ = List.<Piece>of();
        done = List.<Piece>of();
        unsure = List.<Piece>of();
        blank = null;
      }

      private Builder(Wording from) {
        fact = from.fact;
        line = from.line;
        wait_ = from.wait_;
        done = from.done;
        unsure = from.unsure;
        blank = from.blank;
      }

      public Builder fact(String fact) {
        this.fact = fact;
        return this;
      }

      public Builder line(List<Piece> line) {
        this.line = line;
        return this;
      }

      public Builder wait_(List<Piece> wait_) {
        this.wait_ = wait_;
        return this;
      }

      public Builder done(List<Piece> done) {
        this.done = done;
        return this;
      }

      public Builder unsure(List<Piece> unsure) {
        this.unsure = unsure;
        return this;
      }

      public Builder blank(String blank) {
        this.blank = blank;
        return this;
      }

      public Wording build() {
        return new Wording(fact, line, wait_, done, unsure, blank);
      }
    }
  }

  /**
   * Everything the engine says itself, in another language.
   *
   * @param language The {@code data} that the fact {@code Agent.language} has when the user speaks this language.
   */
  public record Tongue(String language, String opening, List<String> fillers, String fallback, List<Wording> lines) {
    /** Starts with the defaults of the core for all other fields. */
    public static Builder builder(String language) {
      return new Builder(language);
    }

    /** Starts with the values of this one. */
    public Builder toBuilder() {
      return new Builder(this);
    }

    public static final class Builder {
      private String language;
      private String opening;
      private List<String> fillers;
      private String fallback;
      private List<Wording> lines;

      private Builder(String language) {
        this.language = language;
        opening = "";
        fillers = List.<String>of();
        fallback = "";
        lines = List.<Wording>of();
      }

      private Builder(Tongue from) {
        language = from.language;
        opening = from.opening;
        fillers = from.fillers;
        fallback = from.fallback;
        lines = from.lines;
      }

      public Builder language(String language) {
        this.language = language;
        return this;
      }

      public Builder opening(String opening) {
        this.opening = opening;
        return this;
      }

      public Builder fillers(List<String> fillers) {
        this.fillers = fillers;
        return this;
      }

      public Builder fallback(String fallback) {
        this.fallback = fallback;
        return this;
      }

      public Builder lines(List<Wording> lines) {
        this.lines = lines;
        return this;
      }

      public Tongue build() {
        return new Tongue(language, opening, fillers, fallback, lines);
      }
    }
  }

  /**
   * @param role Who the agent is, in the second person: "You are the AI receptionist at …".
   * @param opening The first thing the agent says.
   * @param can The facts that the user can ask for.
   * @param always Facts that the engine takes care of without being asked, such as a legal notice, or a lookup that should
   *     run as soon as it can.
   * @param guidance Instructions for the model. It follows them most of the time. If something has to be enforced, make it a
   *     need.
   * @param human Whether the host can hand the conversation over to a person.
   * @param bare Leave the built-in instructions on how to talk out of the prompt.
   * @param fillers Said when the silence gets too long and the model hasn't said anything yet. They take turns. They should
   *     be true no matter what comes next, like "One moment."
   * @param fallback Said when there is no answer from the model, like "Sorry, could you say that again?"
   * @param language The fact that says which language the user speaks. It can be {@code null}.
   * @param tongues The agent's other languages. Everything above is written in the first one.
   */
  public record Agent(
    String role,
    String opening,
    List<Fact> facts,
    List<String> can,
    List<String> always,
    List<String> guidance,
    boolean human,
    boolean bare,
    Pace pace,
    List<String> fillers,
    String fallback,
    String language,
    List<Tongue> tongues
  ) {
    /** Starts with the defaults of the core for all other fields. */
    public static Builder builder(String role, List<Fact> facts) {
      return new Builder(role, facts);
    }

    /** Starts with the values of this one. */
    public Builder toBuilder() {
      return new Builder(this);
    }

    public static final class Builder {
      private String role;
      private String opening;
      private List<Fact> facts;
      private List<String> can;
      private List<String> always;
      private List<String> guidance;
      private boolean human;
      private boolean bare;
      private Pace pace;
      private List<String> fillers;
      private String fallback;
      private String language;
      private List<Tongue> tongues;

      private Builder(String role, List<Fact> facts) {
        this.role = role;
        opening = "";
        this.facts = facts;
        can = List.<String>of();
        always = List.<String>of();
        guidance = List.<String>of();
        human = false;
        bare = false;
        pace = Pace.builder().build();
        fillers = List.<String>of();
        fallback = "";
        language = null;
        tongues = List.<Tongue>of();
      }

      private Builder(Agent from) {
        role = from.role;
        opening = from.opening;
        facts = from.facts;
        can = from.can;
        always = from.always;
        guidance = from.guidance;
        human = from.human;
        bare = from.bare;
        pace = from.pace;
        fillers = from.fillers;
        fallback = from.fallback;
        language = from.language;
        tongues = from.tongues;
      }

      public Builder role(String role) {
        this.role = role;
        return this;
      }

      public Builder opening(String opening) {
        this.opening = opening;
        return this;
      }

      public Builder facts(List<Fact> facts) {
        this.facts = facts;
        return this;
      }

      public Builder can(List<String> can) {
        this.can = can;
        return this;
      }

      public Builder always(List<String> always) {
        this.always = always;
        return this;
      }

      public Builder guidance(List<String> guidance) {
        this.guidance = guidance;
        return this;
      }

      public Builder human(boolean human) {
        this.human = human;
        return this;
      }

      public Builder bare(boolean bare) {
        this.bare = bare;
        return this;
      }

      public Builder pace(Pace pace) {
        this.pace = pace;
        return this;
      }

      public Builder fillers(List<String> fillers) {
        this.fillers = fillers;
        return this;
      }

      public Builder fallback(String fallback) {
        this.fallback = fallback;
        return this;
      }

      public Builder language(String language) {
        this.language = language;
        return this;
      }

      public Builder tongues(List<Tongue> tongues) {
        this.tongues = tongues;
        return this;
      }

      public Agent build() {
        return new Agent(
          role,
          opening,
          facts,
          can,
          always,
          guidance,
          human,
          bare,
          pace,
          fillers,
          fallback,
          language,
          tongues
        );
      }
    }
  }

  private static List<Piece> lineOr(List<Piece> line, List<Piece> other) {
    return line.isEmpty() ? other : line;
  }

  private static How howReworded(How how, Wording w) {
    switch (how) {
      case How.Run it -> {
        Work work = it.work();
        return new How.Run(
          work.toBuilder()
              .wait_(lineOr(w.wait_(), work.wait_()))
              .done(lineOr(w.done(), work.done()))
              .unsure(lineOr(w.unsure(), work.unsure()))
              .build()
        );
      }
      case How.Say it -> {
        List<Piece> line = it.line();
        return new How.Say(lineOr(w.line(), line));
      }
      case How.Confirm it -> {
        List<Piece> line = it.line();
        boolean button = it.button();
        return new How.Confirm(lineOr(w.line(), line), button);
      }
      default -> {
        return how;
      }
    }
  }

  private static Fact factReworded(Fact f, Wording w) {
    return f.toBuilder()
        .how(howReworded(f.how(), w))
        .optional(Prelude.mapSome(f.optional(), text -> Prelude.or(w.blank(), text)))
        .build();
  }

  /** The same agent with its lines in another language. Everything else stays the same. */
  static Agent agentInTongue(Agent a, Tongue t) {
    return a.toBuilder()
        .opening(t.opening().isEmpty() ? a.opening() : t.opening())
        .facts(
          Prelude.map(
            a.facts(),
            f -> Prelude.or(
              Prelude.mapSome(Prelude.find(t.lines(), w -> w.fact().equals(f.name())), w -> factReworded(f, w)),
              f
            )
          )
        )
        .fillers(t.fillers().isEmpty() ? a.fillers() : t.fillers())
        .fallback(t.fallback().isEmpty() ? a.fallback() : t.fallback())
        .build();
  }

  public static Fact agentFind(Agent a, String name) {
    return Prelude.find(a.facts(), f -> f.name().equals(name));
  }

  /** Everything the fact needs, including the list that a {@code pick} chooses from. */
  public static List<List<List<Need>>> factAllNeeds(Fact f) {
    if (f.how() instanceof How.Pick) {
      String list = ((How.Pick) f.how()).list();
      return Prelude.append(List.of(List.of(List.of(Need.builder(list).build()))), f.needs());
    }
    return f.needs();
  }

  /** The names of all facts in its needs, including those in alternatives that aren't used. */
  public static List<String> factNeeded(Fact f) {
    return Prelude.flatMap(factAllNeeds(f), group -> Prelude.flatMap(group, way -> Prelude.map(way, n -> n.fact())));
  }

  /** The list that a {@code pick} chooses from. */
  static String factList(Fact f) {
    if (f.how() instanceof How.Pick) {
      String list = ((How.Pick) f.how()).list();
      return list;
    }
    return null;
  }

  static boolean factPicksFrom(Fact f, String fact) {
    if (f.how() instanceof How.Pick) {
      String list = ((How.Pick) f.how()).list();
      return list.equals(fact);
    }
    return false;
  }

  /** The settings of a lookup or an act, or {@code null} for any other kind of fact. */
  public static Work factWork(Fact f) {
    if (f.how() instanceof How.Run) {
      Work work = ((How.Run) f.how()).work();
      return work;
    }
    return null;
  }

  /** Whether this is an act. */
  public static boolean factActs(Fact f) {
    if (f.how() instanceof How.Run) {
      Work work = ((How.Run) f.how()).work();
      return work.act();
    }
    return false;
  }

  public static boolean factAway(Fact f) {
    if (f.how() instanceof How.Run) {
      Work w = ((How.Run) f.how()).work();
      return w.away();
    }
    return false;
  }

  /** Whether this is a question that needs a yes. */
  public static boolean factConfirms(Fact f) {
    return f.how() instanceof How.Confirm;
  }

  /** Whether this is a question that only a button can answer. */
  public static boolean factButton(Fact f) {
    if (f.how() instanceof How.Confirm) {
      boolean button = ((How.Confirm) f.how()).button();
      return button;
    }
    return false;
  }

  /** Whether the user or the model can give another value for this. */
  public static boolean factOpen(Fact f) {
    return f.how() instanceof How.Ask || f.how() instanceof How.Infer || f.how() instanceof How.Pick;
  }

  /**
   * The value that is stored when the user leaves this out, or {@code null} if they can't. A {@code pick} can't be left
   * out. If the user should be able to skip it, put an item like "no preference" on the list.
   */
  static Value factBlank(Fact f) {
    switch (f.how()) {
      case How.Ask it -> {
        return Prelude.mapSome(f.optional(), AgentCore::valueNothing);
      }
      case How.Infer it -> {
        return Prelude.mapSome(f.optional(), AgentCore::valueNothing);
      }
      default -> {
        return null;
      }
    }
  }

  /** {@code factBlank} with its text in every language. */
  static Value agentBlank(Agent a, Fact f) {
    return Prelude.mapSome(
      factBlank(f),
      v -> v.toBuilder()
          .also(
            Prelude.filterMap(
              a.tongues(),
              t -> Prelude.mapSome(
                Prelude.mapSome(Prelude.find(t.lines(), w -> w.fact().equals(f.name())), w -> w.blank()),
                text -> new Rendering(t.language(), text)
              )
            )
          )
          .build()
    );
  }

  /**
   * Whether the model works this out. Its result can be different each time, even if the user hasn't changed
   * their mind.
   */
  static boolean factGuessed(Fact f) {
    return f.how() instanceof How.Infer;
  }

  /** Whether only the application can supply this. */
  static boolean factSupplied(Fact f) {
    return f.how() instanceof How.Given;
  }

  /** Whether this is a {@code watch} fact. */
  public static boolean factWatched(Fact f) {
    return f.how() instanceof How.Watch;
  }

  /** Whether this can change without the user wanting something else, like a balance after a payment. */
  static boolean factDrifts(Fact f) {
    return factSupplied(f) && !f.chosen();
  }

  public static boolean agentIsAct(Agent a, String fact) {
    Fact f = agentFind(a, fact);
    return f != null && factActs(f);
  }

  public static boolean agentIsAway(Agent a, String fact) {
    Fact f = agentFind(a, fact);
    return f != null && factAway(f);
  }

  public static boolean agentIsConfirm(Agent a, String fact) {
    Fact f = agentFind(a, fact);
    return f != null && factConfirms(f);
  }

  static boolean agentIsOpen(Agent a, String fact) {
    Fact f = agentFind(a, fact);
    return f != null && factOpen(f);
  }

  /** Whether the user picks this from a list. */
  private static boolean factIsPick(Fact f) {
    return f.how() instanceof How.Pick;
  }

  static boolean agentIsPick(Agent a, String fact) {
    Fact f = agentFind(a, fact);
    return f != null && factIsPick(f);
  }

  /**
   * The facts the user can change that the list for this {@code pick} depends on. If one of them changes, there will
   * be other choices.
   */
  static List<String> agentSways(Agent a, String pick) {
    Fact list = Prelude.mapSome(Prelude.mapSome(agentFind(a, pick), AgentCore::factList), name -> agentFind(a, name));
    return Prelude.fold(
      Prelude.or(Prelude.mapSome(list, AgentCore::factNeeded), List.<String>of()),
      (all, fact) -> agentIsOpen(a, fact) && !all.contains(fact) ? Prelude.append(all, List.of(fact)) : all,
      List.<String>of()
    );
  }

  public static boolean agentWantsButton(Agent a, String fact) {
    Fact f = agentFind(a, fact);
    return f != null && factButton(f);
  }

  /** Whether {@code name} is {@code fact}, or needs it directly or through other facts. {@code fuel} limits the depth. */
  static boolean agentLeads(Agent a, long fuel, String name, String fact) {
    return agentBelow(a, fuel, List.<String>of(), List.of(name)).contains(fact);
  }

  /** The names of the facts that this one needs directly. */
  static List<String> agentNeededBy(Agent a, String name) {
    return Prelude.or(Prelude.mapSome(agentFind(a, name), f -> factNeeded(f)), List.<String>of());
  }

  /** {@code names} and everything that they need, down to {@code fuel} levels. {@code seen} has the levels above. */
  static List<String> agentBelow(Agent a, long n, List<String> seen, List<String> names) {
    while (true) {
      if (n == 0L) {
        return seen;
      }
      long fuel = n - 1;
      if (names.isEmpty()) {
        return seen;
      }
      List<String> seen2 = Prelude.append(seen, names);
      n = fuel;
      seen = seen2;
      names = unseen(seen2, Prelude.flatMap(names, n2 -> agentNeededBy(a, n2)));
    }
  }

  /** A depth that is enough to reach every fact, because {@code needs} has no cycles. */
  static long agentDepth(Agent a) {
    return Prelude.size(a.facts()) + 1L;
  }

  /** What each fact needs. Needs that don't exist are left out. */
  static List<Links> agentWeb(Agent a) {
    return Prelude.map(
      a.facts(),
      f -> new Links(f.name(), Prelude.filter(agentNeededBy(a, f.name()), n -> agentFind(a, n) != null))
    );
  }

  /** Whether {@code name} is {@code fact}, or {@code fact} is in the list that {@code found} has for {@code name}. */
  static boolean lists(List<Pair<String, List<String>>> found, String name, String fact) {
    return name.equals(fact) ||
        Prelude.or(
          Prelude.mapSome(Prelude.find(found, x -> x.first().equals(name)), x -> x.second()),
          List.<String>of()
        ).contains(fact);
  }

  /** Finds out for every name which of {@code facts} it leads to. That's faster than calling {@code agentLeads} for each of them. */
  static List<Pair<String, List<String>>> agentReach(Agent a, List<String> facts) {
    Order order = webOrder(agentWeb(a));
    if (order.left().isEmpty()) {
      return Prelude.fold(
        order.names(),
        (found, name) -> {
          List<String> needs = agentNeededBy(a, name);
          return Prelude.append(
            List.of(
              new Pair<String, List<String>>(
                name,
                Prelude.filter(facts, fact -> Prelude.any(needs, n -> lists(found, n, fact)))
              )
            ),
            found
          );
        },
        List.<Pair<String, List<String>>>of()
      );
    }
    return Prelude.map(
      a.facts(),
      f -> new Pair<String, List<String>>(
        f.name(),
        Prelude.filter(facts, fact -> agentLeads(a, agentDepth(a), f.name(), fact))
      )
    );
  }

  /** Everything in {@code always} that depends on a {@code watch} fact. */
  static List<String> agentAlerts(Agent a) {
    return Prelude.filter(
      a.always(),
      w -> Prelude.any(a.facts(), f -> factWatched(f) && agentLeads(a, agentDepth(a), w, f.name()))
    );
  }

  /**
   * The names of all lookups that aren't secret. These are out of date after an act, unless it lists its own
   * {@code changes}.
   */
  private static List<String> agentVisible(Agent a) {
    return Prelude.map(
      Prelude.filter(a.facts(), f -> factWork(f) != null && !factActs(f) && !f.secret()),
      f -> f.name()
    );
  }

  /** The facts that are out of date once this is done. */
  static List<String> workOutdates(Work w, Agent a) {
    return Prelude.orGet(w.changes(), () -> agentVisible(a));
  }

  /**
   * Whether this matters to the user: they can ask for it, it's in {@code always} and isn't an act, or it's
   * reference text that needs something.
   */
  private static boolean factShows(Fact f, Agent a) {
    if (f.how() instanceof How.Know) {
      return !f.needs().isEmpty();
    }
    return a.can().contains(f.name()) || a.always().contains(f.name()) && !factActs(f);
  }

  /** Whether {@code fact} is only used by acts in {@code always}, which run in the background. */
  static boolean agentQuiet(Agent a, String fact) {
    return Prelude.any(a.always(), w -> agentIsAct(a, w) && agentLeads(a, agentDepth(a), w, fact)) &&
        !Prelude.any(a.facts(), f -> factShows(f, a) && agentLeads(a, agentDepth(a), f.name(), fact));
  }

  /** Whether the fact is secret. An unknown fact counts as secret, to be safe. */
  public static boolean agentIsSecret(Agent a, String fact) {
    Fact f = agentFind(a, fact);
    return f == null || f.secret();
  }
}
