// Generated from core/ by `lake exe render`. Don't edit it.

package com.decorumhq.decorum.internal.core;

import static com.decorumhq.decorum.internal.core.DataJsonCore.*;
import static com.decorumhq.decorum.internal.core.AgentCore.*;
import static com.decorumhq.decorum.internal.core.StepCore.*;

import com.decorumhq.decorum.internal.Pair;
import com.decorumhq.decorum.internal.Place;
import com.decorumhq.decorum.internal.Prelude;
import com.decorumhq.decorum.internal.Writer;
import java.util.List;
import java.util.Objects;
import java.util.function.Function;

/*
 * # One function for each basic operation
 *
 * They're printed for every language like the core itself, next to its tests. `lake exe operations` calls each of them with all
 * combinations of unusual arguments, and every language has to give the same results. A function that's added here is
 * tested everywhere without another line.
 *
 * The second half is about how the code is written rather than about one operation: patterns, names, and variables that get their
 * value later.
 */
public final class OperationsCore {
  private OperationsCore() {}

  public static boolean operationsNot(boolean a) {
    return !a;
  }

  public static boolean operationsAnd(boolean a, boolean b) {
    return a && b;
  }

  public static boolean operationsOr(boolean a, boolean b) {
    return a || b;
  }

  public static boolean operationsEq(long a, long b) {
    return Objects.equals(a, b);
  }

  public static boolean operationsEqInt(long a, long b) {
    return Objects.equals(a, b);
  }

  public static boolean operationsEqText(String a, String b) {
    return a.equals(b);
  }

  public static boolean operationsEqEnum(Trust a, Trust b) {
    return a == b;
  }

  public static boolean operationsEqOption(String a, String b) {
    return Objects.equals(a, b);
  }

  public static boolean operationsEqList(List<String> a, List<String> b) {
    return a.equals(b);
  }

  public static boolean operationsEqPair(Pair<String, Long> a, Pair<String, Long> b) {
    return a.equals(b);
  }

  public static boolean operationsEqUnion(Test a, Test b) {
    return a.equals(b);
  }

  public static boolean operationsEqStructure(Need a, Need b) {
    return a.equals(b);
  }

  public static boolean operationsNe(long a, long b) {
    return !Objects.equals(a, b);
  }

  public static boolean operationsNeText(String a, String b) {
    return !a.equals(b);
  }

  public static boolean operationsNeOption(Need a, Need b) {
    return !Objects.equals(a, b);
  }

  public static boolean operationsNeList(List<Long> a, List<Long> b) {
    return !a.equals(b);
  }

  public static boolean operationsLt(long a, long b) {
    return a < b;
  }

  public static boolean operationsLtInt(long a, long b) {
    return a < b;
  }

  public static boolean operationsLe(long a, long b) {
    return a <= b;
  }

  public static boolean operationsLeInt(long a, long b) {
    return a <= b;
  }

  public static long operationsAdd(long a, long b) {
    return a + b;
  }

  public static long operationsAddInt(long a, long b) {
    return a + b;
  }

  public static long operationsMul(long a, long b) {
    return a * b;
  }

  public static long operationsMulInt(long a, long b) {
    return a * b;
  }

  public static long operationsMin(long a, long b) {
    return Math.min(a, b);
  }

  public static long operationsMinInt(long a, long b) {
    return Math.min(a, b);
  }

  public static long operationsMax(long a, long b) {
    return Math.max(a, b);
  }

  public static long operationsMaxInt(long a, long b) {
    return Math.max(a, b);
  }

  public static long operationsSub(long a, long b) {
    return Math.max(0, a - b);
  }

  public static long operationsDiv(long a, long b) {
    return Prelude.div(a, b);
  }

  public static long operationsMod(long a, long b) {
    return Prelude.mod(a, b);
  }

  public static long operationsIntSub(long a, long b) {
    return a - b;
  }

  public static long operationsIntNeg(long a) {
    return -a;
  }

  public static long operationsNatToInt(long a, long b) {
    return a - b;
  }

  public static final long OPERATIONS_LARGEST = 9007199254740991L;

  public static String operationsStrAppend(String a, String b) {
    return a + "-" + b;
  }

  public static boolean operationsStrIsEmpty(String a) {
    return a.isEmpty();
  }

  public static String operationsStrJoin(List<String> parts, String mark) {
    return String.join(mark, parts);
  }

  public static List<String> operationsStrSplit(String text, String mark) {
    return Prelude.split(text, mark);
  }

  public static boolean operationsStrContains(String text, String part) {
    return Prelude.has(text, part);
  }

  public static String operationsStrLower(String text) {
    return Prelude.lower(text);
  }

  public static String operationsStrTrim(String text) {
    return Prelude.trim(text);
  }

  public static List<String> operationsStrChars(String text) {
    return Prelude.chars(text);
  }

  public static long operationsStrCode(String text) {
    return Prelude.codeOf(text);
  }

  public static String operationsStrOfCode(long n) {
    return Prelude.charOf(n);
  }

  /** The numbers of all characters that a text can start with, there and back. */
  public static String operationsStrCodes(String text) {
    return String.join("", Prelude.map(Prelude.chars(text), c -> Prelude.charOf(Prelude.codeOf(c))));
  }

  public static long operationsStrLength(String text) {
    return Prelude.length(text);
  }

  /** What's in front of a place and behind it. For most texts, the last number is too large. */
  public static List<Pair<String, String>> operationsStrParts(String text) {
    return Prelude.map(
      List.of(0L, 1L, 2L, 3L, 4L, 5L, 9007199254740991L),
      n -> new Pair<String, String>(Prelude.takeText(n, text), Prelude.dropText(n, text))
    );
  }

  public static List<String> operationsStrPieces(String text, String marks) {
    return Prelude.pieces(text, marks);
  }

  public static List<String> operationsStrTokens(String json) {
    return Prelude.tokens(json);
  }

  public static String operationsStrQuote(String text) {
    return Prelude.quote(text);
  }

  /** Only for ASCII, like the operation itself. */
  public static long operationsStrByte(String table, long i) {
    return Prelude.all(Prelude.chars(table), c -> Prelude.codeOf(c) < 128L) ? Prelude.byteAt(table, i) : 0L;
  }

  public static List<String> operationsStrSorted(List<String> texts) {
    return Prelude.sorted(texts);
  }

  public static String operationsStrOfNat(long n) {
    return Long.toString(n);
  }

  public static String operationsStrOfInt(long n) {
    return Long.toString(n);
  }

  /** The characters that some language would treat in a special way. */
  public static final String OPERATIONS_STRANGE = "\"'\\/\n\r\t$&${x}#{x}{x}%s`<&>?? é日本😀 ";

  public static List<Long> operationsListAppend(List<Long> a, List<Long> b) {
    return Prelude.append(a, b);
  }

  /** With single items and more than two lists. */
  public static List<Long> operationsListAppends(List<Long> a, List<Long> b, long n) {
    return Prelude.append(List.of(n), a, List.of(n, n), b);
  }

  public static boolean operationsListIsEmpty(List<Long> l) {
    return l.isEmpty();
  }

  public static long operationsListLength(List<String> l) {
    return Prelude.size(l);
  }

  public static List<Long> operationsListMap(List<String> l) {
    return Prelude.map(l, s -> Prelude.length(s));
  }

  public static List<Long> operationsListFilter(List<Long> l, long n) {
    return Prelude.filter(l, x -> x < n);
  }

  public static List<Long> operationsListFilterMap(List<Long> l) {
    return Prelude.filterMap(l, x -> x);
  }

  public static List<Long> operationsListFlatMap(List<List<Long>> l) {
    return Prelude.flatMap(l, x -> Prelude.append(x, List.of(0L)));
  }

  public static boolean operationsListAny(List<Long> l, long n) {
    return Prelude.any(l, x -> n < x);
  }

  public static boolean operationsListAll(List<Long> l, long n) {
    return Prelude.all(l, x -> n < x);
  }

  public static Long operationsListFind(List<Long> l, long n) {
    return Prelude.find(l, x -> n < x);
  }

  public static Long operationsListFindSome(List<Long> l, long n) {
    return Prelude.findSome(l, x -> Prelude.mapSome(x, y -> n < y ? Long.valueOf(y) : null));
  }

  public static List<Long> operationsListTakeWhile(List<Long> l, long n) {
    return Prelude.takeWhile(l, x -> x < n);
  }

  public static boolean operationsListContains(List<Long> l, long n) {
    return l.contains(n);
  }

  public static boolean operationsListContainsText(List<String> l, String text) {
    return l.contains(text);
  }

  public static boolean operationsListContainsStructure(List<Need> l, Need need) {
    return l.contains(need);
  }

  public static boolean operationsListContainsOption(List<Long> l, Long n) {
    return Prelude.contains(l, n);
  }

  /** The order matters in this one. */
  public static String operationsListFoldl(List<String> l) {
    return Prelude.fold(l, (all, s) -> "(" + all + s + ")", "");
  }

  public static List<Long> operationsListReverse(List<Long> l) {
    return Prelude.reverse(l);
  }

  public static Long operationsListHead(List<Long> l) {
    return Prelude.first(l);
  }

  public static Long operationsListLast(List<Long> l) {
    return Prelude.last(l);
  }

  public static List<Long> operationsListTake(List<Long> l, long n) {
    return Prelude.take(l, n);
  }

  public static List<Long> operationsListDrop(List<Long> l, long n) {
    return Prelude.drop(l, n);
  }

  public static List<Pair<Long, String>> operationsListZip(List<Long> a, List<String> b) {
    return Prelude.zip(a, b);
  }

  /** In some languages, a part of a list is a place in the whole one. */
  public static boolean operationsEqPart(List<Long> l, long n) {
    return Prelude.take(l, n).equals(l);
  }

  public static boolean operationsOptIsSome(Long a) {
    return a != null;
  }

  public static boolean operationsOptIsNone(String a) {
    return a == null;
  }

  public static long operationsOptGetD(Long a, long n) {
    return Prelude.or(a, n);
  }

  public static Boolean operationsOptMap(Long a) {
    return Prelude.mapSome(a, n -> n == 0L);
  }

  public static String operationsOptBind(Long a) {
    return Prelude.mapSome(a, n -> n == 0L ? null : Long.toString(n));
  }

  public static Long operationsOptOr(Long a, Long b) {
    return Prelude.or(a, b);
  }

  public static List<String> operationsOptToList(String a) {
    return Prelude.listOf(a);
  }

  public static String operationsFst(Pair<String, Long> a) {
    return a.first();
  }

  public static long operationsSnd(Pair<String, Long> a) {
    return a.second();
  }

  /** A type that contains itself. {@code null}, {@code OperationsTree.Tree} and {@code OperationsTree.List} are names that some languages use for something else. */
  public sealed interface OperationsTree {
    record None() implements OperationsTree {}
    record Tree(OperationsTree left, OperationsTree right) implements OperationsTree {}
    record List(java.util.List<OperationsTree> items) implements OperationsTree {}
    /** @param self can be {@code null} */
    record Named(String type, OperationsTree self) implements OperationsTree {}
  }

  public static long operationsWeight(long deep, OperationsTree t) {
    if (deep == 0L) {
      return 0L;
    }
    if (t instanceof OperationsTree.None) {
      return 1L;
    }
    if (deep > 0L && t instanceof OperationsTree.Tree) {
      long deep2 = deep - 1;
      OperationsTree left = ((OperationsTree.Tree) t).left();
      OperationsTree right = ((OperationsTree.Tree) t).right();
      return operationsWeight(deep2, left) + operationsWeight(deep2, right);
    }
    if (deep > 0L && t instanceof OperationsTree.List) {
      long deep2 = deep - 1;
      List<OperationsTree> items = ((OperationsTree.List) t).items();
      return Prelude.fold(items, (n, t2) -> n + operationsWeight(deep2, t2), 1L);
    }
    if (deep > 0L && t instanceof OperationsTree.Named) {
      long deep2 = deep - 1;
      OperationsTree self = ((OperationsTree.Named) t).self();
      return Prelude.or(Prelude.mapSome(self, t2 -> operationsWeight(deep2, t2)), 2L);
    }
    throw Prelude.unreachable();
  }

  public static boolean operationsSameTree(OperationsTree a, OperationsTree b) {
    return a.equals(b);
  }

  /**
   * A structure that contains itself, with a function as an argument of another one.
   *
   * @param best can be {@code null}
   */
  public record OperationsBranch(String text, List<OperationsBranch> twigs, OperationsBranch best) {
    /** Starts with the defaults of the core for all other fields. */
    public static Builder builder() {
      return new Builder();
    }

    /** Starts with the values of this one. */
    public Builder toBuilder() {
      return new Builder(this);
    }

    public static final class Builder {
      private String text;
      private List<OperationsBranch> twigs;
      private OperationsBranch best;

      private Builder() {
        text = "leaf";
        twigs = List.<OperationsBranch>of();
        best = null;
      }

      private Builder(OperationsBranch from) {
        text = from.text;
        twigs = from.twigs;
        best = from.best;
      }

      public Builder text(String text) {
        this.text = text;
        return this;
      }

      public Builder twigs(List<OperationsBranch> twigs) {
        this.twigs = twigs;
        return this;
      }

      public Builder best(OperationsBranch best) {
        this.best = best;
        return this;
      }

      public OperationsBranch build() {
        return new OperationsBranch(text, twigs, best);
      }
    }
  }

  public static List<String> operationsVisit(long deep, Function<String, Boolean> f, OperationsBranch b) {
    if (deep == 0L) {
      return List.<String>of();
    }
    long deep2 = deep - 1;
    return Prelude.append(
      f.apply(b.text()) ? List.of(b.text()) : List.<String>of(),
      Prelude.flatMap(b.twigs(), b2 -> operationsVisit(deep2, f, b2)),
      Prelude.or(Prelude.mapSome(b.best(), b2 -> operationsVisit(deep2, f, b2)), List.<String>of())
    );
  }

  public static List<String> operationsVisits(OperationsBranch b, String text) {
    return operationsVisit(5L, t -> !t.equals(text), b);
  }

  public static boolean operationsSameBranch(OperationsBranch a, OperationsBranch b) {
    return a.equals(b);
  }

  /**
   * Values that are JSON themselves, for example the answer of a function.
   *
   * @param last can be {@code null}
   */
  public record OperationsAnswered(Json_ data, List<Json_> more, Json_ last) {
    /** Starts with the defaults of the core for all other fields. */
    public static Builder builder(Json_ data) {
      return new Builder(data);
    }

    /** Starts with the values of this one. */
    public Builder toBuilder() {
      return new Builder(this);
    }

    public static final class Builder {
      private Json_ data;
      private List<Json_> more;
      private Json_ last;

      private Builder(Json_ data) {
        this.data = data;
        more = List.<Json_>of(new Json_.Obj(List.of(new Pair<String, Json_>("a", new Json_.Num("1")))));
        last = null;
      }

      private Builder(OperationsAnswered from) {
        data = from.data;
        more = from.more;
        last = from.last;
      }

      public Builder data(Json_ data) {
        this.data = data;
        return this;
      }

      public Builder more(List<Json_> more) {
        this.more = more;
        return this;
      }

      public Builder last(Json_ last) {
        this.last = last;
        return this;
      }

      public OperationsAnswered build() {
        return new OperationsAnswered(data, more, last);
      }
    }
  }

  public static List<String> operationsDataOf(OperationsAnswered a) {
    return Prelude.map(
      Prelude.append(List.<Json_>of(a.data()), a.more(), Prelude.listOf(a.last())),
      json -> jsonText(json)
    );
  }

  /** The first pattern that fits decides, also inside of lists and options. */
  public static String operationsPlaces(List<Long> l) {
    if (l.isEmpty()) {
      return "empty";
    }
    if (!l.isEmpty() && l.getFirst() == null && Prelude.drop(l, 1).isEmpty()) {
      return "one none";
    }
    if (!l.isEmpty() && l.getFirst() == null && !Prelude.drop(l, 1).isEmpty() &&
        Prelude.drop(l, 1).getFirst() != null &&
        Prelude.drop(l, 1).getFirst() == 0L) {
      return "none and zero";
    }
    if (!l.isEmpty() && l.getFirst() != null && l.getFirst() > 0L) {
      long n = l.getFirst() - 1;
      List<Long> rest = Prelude.drop(l, 1);
      return Long.toString(n) + " before " + Long.toString(Prelude.size(rest));
    }
    if (!l.isEmpty() && l.getFirst() == null) {
      List<Long> rest = Prelude.drop(l, 1);
      return "none before " + Long.toString(Prelude.size(rest));
    }
    if (!l.isEmpty() && l.getFirst() != null && l.getFirst() == 0L) {
      return "zero";
    }
    throw Prelude.unreachable();
  }

  public static String operationsBoth(Test a, Pair<Trust, List<String>> b) {
    if (a != null && a instanceof Test.Is && b.first() == Trust.HEARD && !b.second().isEmpty() &&
        Prelude.drop(b.second(), 1).isEmpty()) {
      String data = ((Test.Is) a).data();
      String text = b.second().getFirst();
      return data + text;
    }
    if (a != null && a instanceof Test.AtMost && !b.second().isEmpty()) {
      long limit = ((Test.AtMost) a).limit();
      return Long.toString(limit);
    }
    if (a == null && b.first() == Trust.VERIFIED) {
      return "none";
    }
    if (a != null && a instanceof Test.Holds) {
      Trust trust = b.first();
      List<String> texts = b.second();
      return trust == Trust.ASSUMED ? "assumed" : String.join("", texts);
    }
    List<String> texts = b.second();
    return Long.toString(Prelude.size(texts));
  }

  /** {@code chosen} and {@code size} are assigned in branches, and have the type of a union and of an option. */
  public static Pair<Test, Long> operationsLater(Test a, long n) {
    Test chosen;
    if (a != null && a instanceof Test.AtMost) {
      long limit = ((Test.AtMost) a).limit();
      chosen = limit < 0L ? new Test.Is(Long.toString(limit)) : new Test.Known();
    } else if (a != null) {
      Test t = a;
      chosen = t;
    } else if (a == null) {
      chosen = n == 0L ? null : new Test.AtLeast(n);
    } else {
      throw Prelude.unreachable();
    }
    long size;
    if (chosen != null && chosen instanceof Test.Is) {
      String data = ((Test.Is) chosen).data();
      size = Prelude.length(data);
    } else if (chosen != null && chosen instanceof Test.IsNot) {
      size = n;
    } else if (chosen != null) {
      size = 1L;
    } else if (chosen == null) {
      size = 0L;
    } else {
      throw Prelude.unreachable();
    }
    return new Pair<Test, Long>(chosen, size);
  }

  /** Changes some fields and keeps the others, inside of an expression. */
  public static List<Need> operationsUpdates(List<Need> needs, String fact) {
    return Prelude.map(
      needs,
      n -> n.fact().equals(fact)
        ? n.toBuilder().trust(Trust.VERIFIED).test(new Test.Is(fact)).build()
        : n.toBuilder().fact(fact).build()
    );
  }

  /** Matches inside of an argument, of a condition and of a function. */
  public static List<String> operationsNested(List<Long> l, String text) {
    boolean value;
    if (!l.isEmpty() && l.getFirst() != null) {
      long n = l.getFirst();
      value = n == 0L;
    } else {
      value = text.isEmpty();
    }
    if (value && Prelude.size(l) < 5L) {
      return Prelude.map(l, x2 -> {
        if (x2 != null) {
          long n = x2;
          long double_ = n + n;
          return double_ == 0L ? text : Long.toString(Prelude.mod(n, 10L)) + text;
        }
        return "none";
      });
    }
    String value2;
    if (l.isEmpty()) {
      value2 = "empty";
    } else {
      List<Long> rest = Prelude.drop(l, 1);
      value2 = Long.toString(Prelude.size(rest));
    }
    return List.of(text + value2);
  }

  /** Names that are words of some language, or that its library uses. */
  public static String operationsWords(String type, long self, Long end, List<Long> list) {
    String string = type + Long.toString(self);
    long range = Prelude.mod(Prelude.or(end, self), 100L);
    long len = Prelude.size(list);
    Function<Long, Long> func = it_ -> Prelude.mod(it_, 100L) + range;
    long match = Prelude.fold(Prelude.map(list, func), (default_, case_) -> default_ + case_, len);
    return string + Long.toString(match);
  }

  public static long operationsRounds(long n) {
    return Prelude.mod(n, 100000L);
  }

  /** Each new value needs the old one of the other. */
  private static List<Long> operationsLoopsTurns(long n, long a, long b) {
    while (true) {
      if (n == 0L) {
        return List.of(a, b);
      }
      long n2 = n - 1;
      n = n2;
      long nextA = b;
      b = Prelude.mod(a + b, 1000L);
      a = nextA;
    }
  }

  private static List<Need> operationsLoopsSwaps(long n, Need a, Need b) {
    while (true) {
      if (n == 0L) {
        return List.of(a, b);
      }
      long n2 = n - 1;
      n = n2;
      Need nextA = b;
      b = a;
      a = nextA;
    }
  }

  /** The call is the last half of a condition. */
  private static boolean operationsLoopsRising(List<Long> ns, long least) {
    while (true) {
      if (ns.isEmpty()) {
        return true;
      }
      long x2 = ns.getFirst();
      List<Long> rest = Prelude.drop(ns, 1);
      if (least <= x2) {
        ns = rest;
        least = x2 + 1L;
        continue;
      }
      return false;
    }
  }

  private static boolean operationsLoopsReaches(long n, long x2) {
    while (true) {
      if (n == 0L) {
        return false;
      }
      long n2 = n - 1;
      if (Objects.equals(n2, x2)) {
        return true;
      }
      n = n2;
    }
  }

  /** Functions inside the loop use what changes, and {@code need} stays the same, but ends up in the result. */
  private static List<Need> operationsLoopsCollect(Need need, long n, List<Long> nextL, List<Need> found) {
    while (true) {
      List<Long> l = nextL;
      if (n == 0L) {
        return l.isEmpty() ? List.of(need) : found;
      }
      long n2 = n - 1;
      List<Long> next = Prelude.any(l, x -> Objects.equals(x, n2))
        ? Prelude.map(l, x -> x + Prelude.mod(n2, 3L) + Prelude.size(l))
        : Prelude.append(List.of(Prelude.mod(n2, 5L)), Prelude.take(l, 3L));
      n = n2;
      nextL = next;
      found = Prelude.size(found) < Prelude.size(l)
        ? Prelude.append(found, List.of(need))
        : Prelude.filter(found, x -> !x.equals(need) || l.contains(4L));
    }
  }

  /** The new value is a part of the old one. */
  private static OperationsTree operationsLoopsDown(long n, OperationsTree t) {
    while (true) {
      if (n > 0L && t instanceof OperationsTree.Tree) {
        long n2 = n - 1;
        OperationsTree left = ((OperationsTree.Tree) t).left();
        n = n2;
        t = left;
        continue;
      }
      if (n > 0L && t instanceof OperationsTree.Named && ((OperationsTree.Named) t).self() != null) {
        long n2 = n - 1;
        OperationsTree t2 = ((OperationsTree.Named) t).self();
        n = n2;
        t = t2;
        continue;
      }
      if (n > 0L && t instanceof OperationsTree.List && !((OperationsTree.List) t).items().isEmpty()) {
        long n2 = n - 1;
        OperationsTree t2 = ((OperationsTree.List) t).items().getFirst();
        if (Prelude.mod(n2, 2L) == 0L) {
          n = n2;
          t = t2;
          continue;
        }
        return t2;
      }
      return t;
    }
  }

  /** A text of {@code 2 ^ n} copies. */
  private static String operationsLoopsCopies(long n, String text) {
    while (true) {
      if (n == 0L) {
        return text;
      }
      long n2 = n - 1;
      n = n2;
      text = text + text;
    }
  }

  /** The sum of the characters at every place of an ASCII text. */
  private static long operationsLoopsSum(String table, long n, long total) {
    while (true) {
      if (n == 0L) {
        return total;
      }
      long n2 = n - 1;
      n = n2;
      total = Prelude.mod(total + Prelude.byteAt(table, n2), 1000003L);
    }
  }

  /** A list of what's left to do, with a function that stays the same. */
  private static List<String> operationsLoopsSearch(
    Function<String, Boolean> f,
    long n,
    List<OperationsBranch> branchs,
    List<String> found
  ) {
    while (true) {
      if (n == 0L) {
        return found;
      }
      if (branchs.isEmpty()) {
        return found;
      }
      if (n > 0L && !branchs.isEmpty()) {
        long n2 = n - 1;
        OperationsBranch b = branchs.getFirst();
        List<OperationsBranch> rest = Prelude.drop(branchs, 1);
        n = n2;
        branchs = Prelude.append(b.twigs(), rest);
        found = f.apply(b.text()) ? Prelude.append(found, List.of(b.text())) : found;
        continue;
      }
      throw Prelude.unreachable();
    }
  }

  /** The texts, and everything that they lead to, one level after the other. {@code seen} is new in each round, and a function uses it. */
  private static List<String> operationsLoopsBelow(
    List<OperationsBranch> links,
    long n,
    List<String> seen,
    List<String> texts
  ) {
    while (true) {
      if (n == 0L) {
        return seen;
      }
      long n2 = n - 1;
      if (texts.isEmpty()) {
        return seen;
      }
      List<String> seen2 = Prelude.append(seen, texts);
      List<String> next = Prelude.flatMap(
        texts,
        text -> Prelude.flatMap(
          Prelude.filter(links, b -> b.text().equals(text)),
          b -> Prelude.map(b.twigs(), b2 -> b2.text())
        )
      );
      n = n2;
      seen = seen2;
      texts = Prelude.filter(next, text -> !seen2.contains(text));
    }
  }

  public static List<Long> operationsFibonacci(long n) {
    return operationsLoopsTurns(operationsRounds(n), 0L, 1L);
  }

  public static List<Need> operationsSwap(long n, Need a, Need b) {
    return operationsLoopsSwaps(operationsRounds(n), a, b);
  }

  public static boolean operationsIsRising(List<Long> l, long n) {
    return operationsLoopsRising(l, n);
  }

  public static boolean operationsCountsTo(long n, long x) {
    return operationsLoopsReaches(operationsRounds(n), operationsRounds(x));
  }

  public static List<Need> operationsCollected(Need need, long n, List<Long> l) {
    return operationsLoopsCollect(need, Prelude.mod(n, 1000L), l, List.<Need>of());
  }

  public static OperationsTree operationsLeftmost(long n, OperationsTree t) {
    return operationsLoopsDown(n, t);
  }

  public static List<String> operationsTexts(OperationsBranch b, String text) {
    return operationsLoopsSearch(t -> !t.equals(text), 100L, List.of(b), List.<String>of());
  }

  /** About a million code points. An operation that looks at a text from its start for each of them would need hours here. */
  public static List<Long> operationsStrLong(boolean emoji) {
    String text = operationsLoopsCopies(17L, emoji ? "a😀\\\",[" : "ab\n\"c\\\",");
    long half = Prelude.div(Prelude.length(text), 2L);
    String ascii = operationsLoopsCopies(17L, "ab{\\\"}, ");
    return List.of(
      Prelude.length(text),
      Prelude.length(Prelude.takeText(half, text)),
      Prelude.codeOf(Prelude.dropText(half + 1L, text)),
      Prelude.size(Prelude.pieces(text, ",[")),
      Prelude.size(Prelude.tokens(text)),
      Prelude.size(Prelude.tokens("\"" + operationsLoopsCopies(19L, "\\\\"))),
      Prelude.length(Prelude.quote(text)),
      Prelude.size(Prelude.sorted(Prelude.pieces(text, ",["))),
      operationsLoopsSum(ascii, Prelude.length(ascii), 0L)
    );
  }

  public static List<String> operationsLeadsTo(String text, String other) {
    List<OperationsBranch> links = List.of(
      OperationsBranch.builder()
          .text(text)
          .twigs(
            List.of(OperationsBranch.builder().text("one").build(), OperationsBranch.builder().text("two").build())
          )
          .build(),
      OperationsBranch.builder().text("one").twigs(List.of(OperationsBranch.builder().text(other).build())).build(),
      OperationsBranch.builder()
          .text(other)
          .twigs(
            List.of(
              OperationsBranch.builder().text("two").build(),
              OperationsBranch.builder().text(text).build(),
              OperationsBranch.builder().text("three").build()
            )
          )
          .build(),
      OperationsBranch.builder()
          .text("three")
          .twigs(
            List.of(OperationsBranch.builder().text("one").build(), OperationsBranch.builder().text("end").build())
          )
          .build()
    );
    return operationsLoopsBelow(links, 1000L, List.<String>of(), List.of(text));
  }

  public static OperationsTree readOperationsTree(Place at) {
    return switch (at.kind("none", "Tree", "list", "named")) {
      case "none" -> {
        at.only("kind");
        yield new OperationsTree.None();
      }
      case "Tree" -> {
        at.only("kind", "left", "right");
        yield new OperationsTree.Tree(
          at.field("left", OperationsCore::readOperationsTree),
          at.field("right", OperationsCore::readOperationsTree)
        );
      }
      case "list" -> {
        at.only("kind", "items");
        yield new OperationsTree.List(at.field("items", Place.list(OperationsCore::readOperationsTree)));
      }
      case "named" -> {
        at.only("kind", "type", "self");
        yield new OperationsTree.Named(
          at.field("type", Place::text),
          at.field("self", Place.option(OperationsCore::readOperationsTree))
        );
      }
      default -> throw Prelude.unreachable();
    };
  }

  public static void writeOperationsTree(Writer to, OperationsTree x) {
    to.open();
    switch (x) {
      case OperationsTree.None it -> to.kind("none");
      case OperationsTree.Tree it -> {
        to.kind("Tree");
        to.field("left", it.left(), OperationsCore::writeOperationsTree);
        to.field("right", it.right(), OperationsCore::writeOperationsTree);
      }
      case OperationsTree.List it -> {
        to.kind("list");
        to.field("items", it.items(), Writer.list(OperationsCore::writeOperationsTree));
      }
      case OperationsTree.Named it -> {
        to.kind("named");
        to.field("type", it.type(), Writer::text);
        to.field("self", it.self(), Writer.option(OperationsCore::writeOperationsTree));
      }
    }
    to.close();
  }

  public static OperationsBranch readOperationsBranch(Place at) {
    at.only("text", "twigs", "best");
    var other = OperationsBranch.builder().build();
    return new OperationsBranch(
      at.fieldOr("text", Place::text, other.text()),
      at.fieldOr("twigs", Place.list(OperationsCore::readOperationsBranch), other.twigs()),
      at.fieldOr("best", Place.option(OperationsCore::readOperationsBranch), other.best())
    );
  }

  public static void writeOperationsBranch(Writer to, OperationsBranch x) {
    to.open();
    to.field("text", x.text(), Writer::text);
    to.field("twigs", x.twigs(), Writer.list(OperationsCore::writeOperationsBranch));
    to.field("best", x.best(), Writer.option(OperationsCore::writeOperationsBranch));
    to.close();
  }

  public static OperationsAnswered readOperationsAnswered(Place at) {
    at.only("data", "more", "last");
    var other = OperationsAnswered.builder(null).build();
    return new OperationsAnswered(
      at.field("data", Wire::readJson_),
      at.fieldOr("more", Place.list(Wire::readJson_), other.more()),
      at.fieldOr("last", Place.option(Wire::readJson_), other.last())
    );
  }

  public static void writeOperationsAnswered(Writer to, OperationsAnswered x) {
    to.open();
    to.field("data", x.data(), Wire::writeJson_);
    to.field("more", x.more(), Writer.list(Wire::writeJson_));
    to.field("last", x.last(), Writer.option(Wire::writeJson_));
    to.close();
  }
}
