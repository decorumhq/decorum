# Generated from core/ by `lake exe render`. Don't edit it.

alias DecorumAI.Conformance.OperationsAnswered
alias DecorumAI.Conformance.OperationsBranch
alias DecorumAI.Core.Agent
alias DecorumAI.Core.Data
alias DecorumAI.Core.Need
alias DecorumAI.Prelude

defmodule DecorumAI.Conformance.OperationsBranch do
  @moduledoc """
  A structure that contains itself, with a function as an argument of another one.
  """

  defstruct text: "leaf", twigs: [], best: nil

  @type t :: %__MODULE__{
          text: String.t(),
          twigs: [OperationsBranch.t()],
          best: OperationsBranch.t() | nil
        }
end

defmodule DecorumAI.Conformance.OperationsAnswered do
  @moduledoc """
  Values that are JSON themselves, for example the answer of a function.
  """

  @enforce_keys [:data]
  defstruct [:data, more: [{:obj, [{"a", {:num, "1"}}]}], last: nil]

  @type t :: %__MODULE__{
          data: Data.Json.json(),
          more: [Data.Json.json()],
          last: Data.Json.json() | nil
        }
end

defmodule DecorumAI.Conformance.Operations do
  @moduledoc """
  # One function for each basic operation

  They're printed for every language like the core itself, next to its tests. `lake exe operations` calls each of them with all
  combinations of unusual arguments, and every language has to give the same results. A function that's added here is
  tested everywhere without another line.

  The second half is about how the code is written rather than about one operation: patterns, names, and variables that get their
  value later.
  """

  @spec not?(boolean()) :: boolean()
  def not?(a), do: not a

  @spec and?(boolean(), boolean()) :: boolean()
  def and?(a, b), do: a and b

  @spec or?(boolean(), boolean()) :: boolean()
  def or?(a, b), do: a or b

  @spec eq?(non_neg_integer(), non_neg_integer()) :: boolean()
  def eq?(a, b), do: a == b

  @spec eq_int?(integer(), integer()) :: boolean()
  def eq_int?(a, b), do: a == b

  @spec eq_text?(String.t(), String.t()) :: boolean()
  def eq_text?(a, b), do: a == b

  @spec eq_enum?(Agent.trust(), Agent.trust()) :: boolean()
  def eq_enum?(a, b), do: a == b

  @spec eq_option?(String.t() | nil, String.t() | nil) :: boolean()
  def eq_option?(a, b), do: a == b

  @spec eq_list?([String.t()], [String.t()]) :: boolean()
  def eq_list?(a, b), do: a == b

  @spec eq_pair?({String.t(), non_neg_integer() | nil}, {String.t(), non_neg_integer() | nil}) ::
          boolean()
  def eq_pair?(a, b), do: a == b

  @spec eq_union?(Agent.test(), Agent.test()) :: boolean()
  def eq_union?(a, b), do: a == b

  @spec eq_structure?(Need.t(), Need.t()) :: boolean()
  def eq_structure?(a, b), do: a == b

  @spec ne?(non_neg_integer(), non_neg_integer()) :: boolean()
  def ne?(a, b), do: a != b

  @spec ne_text?(String.t(), String.t()) :: boolean()
  def ne_text?(a, b), do: a != b

  @spec ne_option?(Need.t() | nil, Need.t() | nil) :: boolean()
  def ne_option?(a, b), do: a != b

  @spec ne_list?([integer() | nil], [integer() | nil]) :: boolean()
  def ne_list?(a, b), do: a != b

  @spec lt?(non_neg_integer(), non_neg_integer()) :: boolean()
  def lt?(a, b), do: a < b

  @spec lt_int?(integer(), integer()) :: boolean()
  def lt_int?(a, b), do: a < b

  @spec le?(non_neg_integer(), non_neg_integer()) :: boolean()
  def le?(a, b), do: a <= b

  @spec le_int?(integer(), integer()) :: boolean()
  def le_int?(a, b), do: a <= b

  @spec add(non_neg_integer(), non_neg_integer()) :: non_neg_integer()
  def add(a, b), do: a + b

  @spec add_int(integer(), integer()) :: integer()
  def add_int(a, b), do: a + b

  @spec mul(non_neg_integer(), non_neg_integer()) :: non_neg_integer()
  def mul(a, b), do: a * b

  @spec mul_int(integer(), integer()) :: integer()
  def mul_int(a, b), do: a * b

  @spec min_(non_neg_integer(), non_neg_integer()) :: non_neg_integer()
  def min_(a, b), do: min(a, b)

  @spec min_int(integer(), integer()) :: integer()
  def min_int(a, b), do: min(a, b)

  @spec max_(non_neg_integer(), non_neg_integer()) :: non_neg_integer()
  def max_(a, b), do: max(a, b)

  @spec max_int(integer(), integer()) :: integer()
  def max_int(a, b), do: max(a, b)

  @spec sub(non_neg_integer(), non_neg_integer()) :: non_neg_integer()
  def sub(a, b), do: max(a - b, 0)

  @spec div_(non_neg_integer(), non_neg_integer()) :: non_neg_integer()
  def div_(a, b), do: Prelude.quotient(a, b)

  @spec mod(non_neg_integer(), non_neg_integer()) :: non_neg_integer()
  def mod(a, b), do: Prelude.remainder(a, b)

  @spec int_sub(integer(), integer()) :: integer()
  def int_sub(a, b), do: a - b

  @spec int_neg(integer()) :: integer()
  def int_neg(a), do: -a

  @spec nat_to_int(non_neg_integer(), non_neg_integer()) :: integer()
  def nat_to_int(a, b), do: a - b

  @spec largest() :: non_neg_integer()
  def largest(), do: 9_007_199_254_740_991

  @spec str_append(String.t(), String.t()) :: String.t()
  def str_append(a, b), do: "#{a}-#{b}"

  @spec str_empty?(String.t()) :: boolean()
  def str_empty?(a), do: a == ""

  @spec str_join([String.t()], String.t()) :: String.t()
  def str_join(parts, mark), do: Enum.join(parts, mark)

  @spec str_split(String.t(), String.t()) :: [String.t()]
  def str_split(text, mark), do: Prelude.split(text, mark)

  @spec str_contains?(String.t(), String.t()) :: boolean()
  def str_contains?(text, part), do: Prelude.has?(text, part)

  @spec str_lower(String.t()) :: String.t()
  def str_lower(text), do: String.downcase(text, :ascii)

  @spec str_trim(String.t()) :: String.t()
  def str_trim(text), do: Prelude.trim(text)

  @spec str_chars(String.t()) :: [String.t()]
  def str_chars(text), do: String.codepoints(text)

  @spec str_code(String.t()) :: non_neg_integer()
  def str_code(text), do: Prelude.code(text)

  @spec str_of_code(non_neg_integer()) :: String.t()
  def str_of_code(n), do: Prelude.of_code(n)

  @doc """
  The numbers of all characters that a text can start with, there and back.
  """
  @spec str_codes(String.t()) :: String.t()
  def str_codes(text) do
    Enum.map_join(String.codepoints(text), "", &Prelude.of_code(Prelude.code(&1)))
  end

  @spec str_length(String.t()) :: non_neg_integer()
  def str_length(text), do: Prelude.size(text)

  @doc """
  What's in front of a place and behind it. For most texts, the last number is too large.
  """
  @spec str_parts(String.t()) :: [{String.t(), String.t()}]
  def str_parts(text) do
    Enum.map([0, 1, 2, 3, 4, 5, 9_007_199_254_740_991], fn n ->
      {Prelude.take(n, text), Prelude.drop(n, text)}
    end)
  end

  @spec str_pieces(String.t(), String.t()) :: [String.t()]
  def str_pieces(text, marks), do: Prelude.pieces(text, marks)

  @spec str_tokens(String.t()) :: [String.t()]
  def str_tokens(json), do: Prelude.tokens(json)

  @spec str_quote(String.t()) :: String.t()
  def str_quote(text), do: Prelude.quoted(text)

  @doc """
  Only for ASCII, like the operation itself.
  """
  @spec str_byte(String.t(), non_neg_integer()) :: non_neg_integer()
  def str_byte(table, i) do
    if Enum.all?(String.codepoints(table), &(Prelude.code(&1) < 128)) do
      Prelude.byte(table, i)
    else
      0
    end
  end

  @spec str_sorted([String.t()]) :: [String.t()]
  def str_sorted(texts), do: Enum.sort(texts)

  @spec str_of_nat(non_neg_integer()) :: String.t()
  def str_of_nat(n), do: Integer.to_string(n)

  @spec str_of_int(integer()) :: String.t()
  def str_of_int(n), do: Integer.to_string(n)

  @doc """
  The characters that some language would treat in a special way.
  """
  @spec strange() :: String.t()
  def strange(), do: "\"'\\/\n\r\t$&${x}\#{x}{x}%s`<&>?? é日本😀\u{2028}\u{85}"

  @spec list_append([non_neg_integer()], [non_neg_integer()]) :: [non_neg_integer()]
  def list_append(a, b), do: a ++ b

  @doc """
  With single items and more than two lists.
  """
  @spec list_appends([non_neg_integer()], [non_neg_integer()], non_neg_integer()) :: [
          non_neg_integer()
        ]
  def list_appends(a, b, n), do: [n] ++ a ++ [n, n | b]

  @spec list_empty?([non_neg_integer()]) :: boolean()
  def list_empty?(l), do: l == []

  @spec list_length([String.t()]) :: non_neg_integer()
  def list_length(l), do: length(l)

  @spec list_map([String.t()]) :: [non_neg_integer()]
  def list_map(l), do: Enum.map(l, &Prelude.size(&1))

  @spec list_filter([non_neg_integer()], non_neg_integer()) :: [non_neg_integer()]
  def list_filter(l, n), do: Enum.filter(l, &(&1 < n))

  @spec list_filter_map([non_neg_integer() | nil]) :: [non_neg_integer()]
  def list_filter_map(l), do: l |> Enum.map(fn x -> x end) |> Enum.reject(&is_nil/1)

  @spec list_flat_map([[non_neg_integer()]]) :: [non_neg_integer()]
  def list_flat_map(l), do: Enum.flat_map(l, &(&1 ++ [0]))

  @spec list_any?([non_neg_integer()], non_neg_integer()) :: boolean()
  def list_any?(l, n), do: Enum.any?(l, &(n < &1))

  @spec list_all?([non_neg_integer()], non_neg_integer()) :: boolean()
  def list_all?(l, n), do: Enum.all?(l, &(n < &1))

  @spec list_find([non_neg_integer()], non_neg_integer()) :: non_neg_integer() | nil
  def list_find(l, n), do: Enum.find(l, &(n < &1))

  @spec list_find_some([non_neg_integer() | nil], non_neg_integer()) :: non_neg_integer() | nil
  def list_find_some(l, n), do: Enum.find_value(l, fn x -> if x, do: if(n < x, do: x) end)

  @spec list_take_while([non_neg_integer()], non_neg_integer()) :: [non_neg_integer()]
  def list_take_while(l, n), do: Enum.take_while(l, &(&1 < n))

  @spec list_contains?([non_neg_integer()], non_neg_integer()) :: boolean()
  def list_contains?(l, n), do: n in l

  @spec list_contains_text?([String.t()], String.t()) :: boolean()
  def list_contains_text?(l, text), do: text in l

  @spec list_contains_structure?([Need.t()], Need.t()) :: boolean()
  def list_contains_structure?(l, need), do: need in l

  @spec list_contains_option?([non_neg_integer() | nil], non_neg_integer() | nil) :: boolean()
  def list_contains_option?(l, n), do: n in l

  @doc """
  The order matters in this one.
  """
  @spec list_foldl([String.t()]) :: String.t()
  def list_foldl(l), do: Enum.reduce(l, "", fn s, all -> "(#{all}#{s})" end)

  @spec list_reverse([non_neg_integer()]) :: [non_neg_integer()]
  def list_reverse(l), do: Enum.reverse(l)

  @spec list_head([non_neg_integer()]) :: non_neg_integer() | nil
  def list_head(l), do: List.first(l)

  @spec list_last([non_neg_integer()]) :: non_neg_integer() | nil
  def list_last(l), do: List.last(l)

  @spec list_take([non_neg_integer()], non_neg_integer()) :: [non_neg_integer()]
  def list_take(l, n), do: Enum.take(l, n)

  @spec list_drop([non_neg_integer()], non_neg_integer()) :: [non_neg_integer()]
  def list_drop(l, n), do: Enum.drop(l, n)

  @spec list_zip([non_neg_integer()], [String.t()]) :: [{non_neg_integer(), String.t()}]
  def list_zip(a, b), do: Enum.zip(a, b)

  @doc """
  In some languages, a part of a list is a place in the whole one.
  """
  @spec eq_part?([non_neg_integer()], non_neg_integer()) :: boolean()
  def eq_part?(l, n), do: Enum.take(l, n) == l

  @spec opt_some?(non_neg_integer() | nil) :: boolean()
  def opt_some?(a), do: a != nil

  @spec opt_none?(String.t() | nil) :: boolean()
  def opt_none?(a), do: is_nil(a)

  @spec opt_get_d(non_neg_integer() | nil, non_neg_integer()) :: non_neg_integer()
  def opt_get_d(a, n), do: a || n

  @spec opt_map(non_neg_integer() | nil) :: boolean() | nil
  def opt_map(a), do: if(a, do: a == 0)

  @spec opt_bind(non_neg_integer() | nil) :: String.t() | nil
  def opt_bind(a), do: if(a, do: if(a == 0, do: nil, else: Integer.to_string(a)))

  @spec opt_or(non_neg_integer() | nil, non_neg_integer() | nil) :: non_neg_integer() | nil
  def opt_or(a, b), do: a || b

  @spec opt_to_list(String.t() | nil) :: [String.t()]
  def opt_to_list(a), do: List.wrap(a)

  @spec fst({String.t(), non_neg_integer()}) :: String.t()
  def fst(a), do: elem(a, 0)

  @spec snd({String.t(), non_neg_integer()}) :: non_neg_integer()
  def snd(a), do: elem(a, 1)

  @typedoc """
  A type that contains itself. `nil`, `:tree` and `:list` are names that some languages use for something else.
  """
  @type tree ::
          :none
          | {:tree, %{left: tree(), right: tree()}}
          | {:list, [tree()]}
          | {:named, %{type: String.t(), self: tree() | nil}}

  @spec weight(non_neg_integer(), tree()) :: non_neg_integer()
  def weight(0, _t), do: 0
  def weight(_deep, :none), do: 1

  def weight(deep2, {:tree, %{left: left, right: right}}) do
    weight(deep2 - 1, left) + weight(deep2 - 1, right)
  end

  def weight(deep2, {:list, items}) do
    Enum.reduce(items, 1, fn t2, n -> n + weight(deep2 - 1, t2) end)
  end

  def weight(deep2, {:named, %{self: self}}), do: if(self, do: weight(deep2 - 1, self), else: 2)

  @spec same_tree?(tree(), tree()) :: boolean()
  def same_tree?(a, b), do: a == b

  @spec visit(non_neg_integer(), (String.t() -> boolean()), OperationsBranch.t()) :: [String.t()]
  def visit(0, _f, _b), do: []

  def visit(deep2, f, b) do
    if(f.(b.text), do: [b.text], else: []) ++
      Enum.flat_map(b.twigs, &visit(deep2 - 1, f, &1)) ++
      if b.best, do: visit(deep2 - 1, f, b.best), else: []
  end

  @spec visits(OperationsBranch.t(), String.t()) :: [String.t()]
  def visits(b, text), do: visit(5, &(&1 != text), b)

  @spec same_branch?(OperationsBranch.t(), OperationsBranch.t()) :: boolean()
  def same_branch?(a, b), do: a == b

  @spec data_of(OperationsAnswered.t()) :: [String.t()]
  def data_of(a) do
    Enum.map([a.data] ++ a.more ++ List.wrap(a.last), &Data.Json.json_text(&1))
  end

  @doc """
  The first pattern that fits decides, also inside of lists and options.
  """
  @spec places([non_neg_integer() | nil]) :: String.t()
  def places([]), do: "empty"
  def places([nil]), do: "one none"
  def places([nil, 0 | _]), do: "none and zero"
  def places([n | rest]) when n > 0, do: "#{n - 1} before #{length(rest)}"
  def places([nil | rest]), do: "none before #{length(rest)}"
  def places([0 | _]), do: "zero"

  @spec both(Agent.test() | nil, {Agent.trust(), [String.t()]}) :: String.t()
  def both({:is, data}, {:heard, [text]}), do: "#{data}#{text}"
  def both({:at_most, limit}, {_, [_ | _]}), do: Integer.to_string(limit)
  def both(nil, {:verified, _}), do: "none"

  def both(:holds, {trust, texts}) do
    if trust == :assumed, do: "assumed", else: Enum.join(texts)
  end

  def both(_a, {_, texts}), do: Integer.to_string(length(texts))

  @doc """
  `chosen` and `size` are assigned in branches, and have the type of a union and of an option.
  """
  @spec later(Agent.test() | nil, non_neg_integer()) :: {Agent.test() | nil, non_neg_integer()}
  def later(a, n) do
    chosen =
      case a do
        {:at_most, limit} -> if limit < 0, do: {:is, Integer.to_string(limit)}, else: :known
        t when not is_nil(t) -> t
        nil -> if n == 0, do: nil, else: {:at_least, n}
      end

    size =
      case chosen do
        {:is, data} -> Prelude.size(data)
        {:is_not, _} -> n
        value when not is_nil(value) -> 1
        nil -> 0
      end

    {chosen, size}
  end

  @doc """
  Changes some fields and keeps the others, inside of an expression.
  """
  @spec updates([Need.t()], String.t()) :: [Need.t()]
  def updates(needs, fact) do
    Enum.map(needs, fn n ->
      if n.fact == fact, do: %{n | trust: :verified, test: {:is, fact}}, else: %{n | fact: fact}
    end)
  end

  @doc """
  Matches inside of an argument, of a condition and of a function.
  """
  @spec nested([non_neg_integer() | nil], String.t()) :: [String.t()]
  def nested(l, text) do
    value =
      case l do
        [n | _] when not is_nil(n) -> n == 0
        _ -> text == ""
      end

    if value and length(l) < 5 do
      Enum.map(l, fn
        n when not is_nil(n) ->
          double = n + n
          if double == 0, do: text, else: "#{rem(n, 10)}#{text}"

        nil ->
          "none"
      end)
    else
      value =
        case l do
          [] -> "empty"
          [_ | rest] -> Integer.to_string(length(rest))
        end

      ["#{text}#{value}"]
    end
  end

  @doc """
  Names that are words of some language, or that its library uses.
  """
  @spec words(String.t(), non_neg_integer(), non_neg_integer() | nil, [non_neg_integer()]) ::
          String.t()
  def words(type, self, end_, list) do
    string = "#{type}#{self}"
    range = rem(end_ || self, 100)
    len = length(list)
    func = &(rem(&1, 100) + range)
    match = list |> Enum.map(func) |> Enum.reduce(len, fn case, default -> default + case end)
    "#{string}#{match}"
  end

  @spec rounds(non_neg_integer()) :: non_neg_integer()
  def rounds(n), do: rem(n, 100_000)

  # Each new value needs the old one of the other.
  @spec loops_turns(non_neg_integer(), non_neg_integer(), non_neg_integer()) :: [
          non_neg_integer()
        ]
  defp loops_turns(0, a, b), do: [a, b]
  defp loops_turns(n2, a, b), do: loops_turns(n2 - 1, b, rem(a + b, 1000))

  @spec loops_swaps(non_neg_integer(), Need.t(), Need.t()) :: [Need.t()]
  defp loops_swaps(0, a, b), do: [a, b]
  defp loops_swaps(n2, a, b), do: loops_swaps(n2 - 1, b, a)

  # The call is the last half of a condition.
  @spec loops_rising?([non_neg_integer()], non_neg_integer()) :: boolean()
  defp loops_rising?([], _least), do: true
  defp loops_rising?([x2 | rest], least), do: least <= x2 and loops_rising?(rest, x2 + 1)

  @spec loops_reaches?(non_neg_integer(), non_neg_integer()) :: boolean()
  defp loops_reaches?(0, _x2), do: false
  defp loops_reaches?(n2, x2), do: n2 - 1 == x2 or loops_reaches?(n2 - 1, x2)

  # Functions inside the loop use what changes, and `need` stays the same, but ends up in the result.
  @spec loops_collect(Need.t(), non_neg_integer(), [non_neg_integer()], [Need.t()]) :: [Need.t()]
  defp loops_collect(need, 0, l, found), do: if(l == [], do: [need], else: found)

  defp loops_collect(need, n2, l, found) do
    next =
      if Enum.any?(l, &(&1 == n2 - 1)) do
        Enum.map(l, &(&1 + rem(n2 - 1, 3) + length(l)))
      else
        [rem(n2 - 1, 5) | Enum.take(l, 3)]
      end

    loops_collect(
      need,
      n2 - 1,
      next,
      if(length(found) < length(l),
        do: found ++ [need],
        else: Enum.filter(found, &(&1 != need or 4 in l))
      )
    )
  end

  # The new value is a part of the old one.
  @spec loops_down(non_neg_integer(), tree()) :: tree()
  defp loops_down(n2, {:tree, %{left: left}}) when n2 > 0, do: loops_down(n2 - 1, left)

  defp loops_down(n2, {:named, %{self: t2}}) when n2 > 0 and not is_nil(t2) do
    loops_down(n2 - 1, t2)
  end

  defp loops_down(n2, {:list, [t2 | _]}) when n2 > 0 do
    if rem(n2 - 1, 2) == 0, do: loops_down(n2 - 1, t2), else: t2
  end

  defp loops_down(_n, t), do: t

  # A text of `2 ^ n` copies.
  @spec loops_copies(non_neg_integer(), String.t()) :: String.t()
  defp loops_copies(0, text), do: text
  defp loops_copies(n2, text), do: loops_copies(n2 - 1, "#{text}#{text}")

  # The sum of the characters at every place of an ASCII text.
  @spec loops_sum(String.t(), non_neg_integer(), non_neg_integer()) :: non_neg_integer()
  defp loops_sum(_table, 0, total), do: total

  defp loops_sum(table, n2, total) do
    loops_sum(table, n2 - 1, rem(total + Prelude.byte(table, n2 - 1), 1_000_003))
  end

  # A list of what's left to do, with a function that stays the same.
  @spec loops_search((String.t() -> boolean()), non_neg_integer(), [OperationsBranch.t()], [
          String.t()
        ]) :: [String.t()]
  defp loops_search(_f, 0, _branchs, found), do: found
  defp loops_search(_f, _n, [], found), do: found

  defp loops_search(f, n2, [b | rest], found) do
    loops_search(f, n2 - 1, b.twigs ++ rest, if(f.(b.text), do: found ++ [b.text], else: found))
  end

  # The texts, and everything that they lead to, one level after the other. `seen` is new in each round, and a function uses it.
  @spec loops_below([OperationsBranch.t()], non_neg_integer(), [String.t()], [String.t()]) :: [
          String.t()
        ]
  defp loops_below(_links, 0, seen, _texts), do: seen

  defp loops_below(links, n2, seen, texts) do
    if texts == [] do
      seen
    else
      seen = seen ++ texts
      next = for(text <- texts, b <- links, b.text == text, b2 <- b.twigs, do: b2.text)
      loops_below(links, n2 - 1, seen, Enum.reject(next, &(&1 in seen)))
    end
  end

  @spec fibonacci(non_neg_integer()) :: [non_neg_integer()]
  def fibonacci(n), do: loops_turns(rounds(n), 0, 1)

  @spec swap(non_neg_integer(), Need.t(), Need.t()) :: [Need.t()]
  def swap(n, a, b), do: loops_swaps(rounds(n), a, b)

  @spec rising?([non_neg_integer()], non_neg_integer()) :: boolean()
  def rising?(l, n), do: loops_rising?(l, n)

  @spec counts_to?(non_neg_integer(), non_neg_integer()) :: boolean()
  def counts_to?(n, x), do: loops_reaches?(rounds(n), rounds(x))

  @spec collected(Need.t(), non_neg_integer(), [non_neg_integer()]) :: [Need.t()]
  def collected(need, n, l), do: loops_collect(need, rem(n, 1000), l, [])

  @spec leftmost(non_neg_integer(), tree()) :: tree()
  def leftmost(n, t), do: loops_down(n, t)

  @spec texts(OperationsBranch.t(), String.t()) :: [String.t()]
  def texts(b, text), do: loops_search(&(&1 != text), 100, [b], [])

  @doc """
  About a million code points. An operation that looks at a text from its start for each of them would need hours here.
  """
  @spec str_long(boolean()) :: [non_neg_integer()]
  def str_long(emoji) do
    text = loops_copies(17, if(emoji, do: "a😀\\\",[", else: ~s(ab\n"c\\",)))
    half = div(Prelude.size(text), 2)
    ascii = loops_copies(17, "ab{\\\"}, ")

    [
      Prelude.size(text),
      Prelude.size(Prelude.take(half, text)),
      Prelude.code(Prelude.drop(half + 1, text)),
      length(Prelude.pieces(text, ",[")),
      length(Prelude.tokens(text)),
      length(Prelude.tokens("\"" <> loops_copies(19, "\\\\"))),
      Prelude.size(Prelude.quoted(text)),
      length(Enum.sort(Prelude.pieces(text, ",["))),
      loops_sum(ascii, Prelude.size(ascii), 0)
    ]
  end

  @spec leads_to(String.t(), String.t()) :: [String.t()]
  def leads_to(text, other) do
    links = [
      %OperationsBranch{
        text: text,
        twigs: [%OperationsBranch{text: "one"}, %OperationsBranch{text: "two"}]
      },
      %OperationsBranch{text: "one", twigs: [%OperationsBranch{text: other}]},
      %OperationsBranch{
        text: other,
        twigs: [
          %OperationsBranch{text: "two"},
          %OperationsBranch{text: text},
          %OperationsBranch{text: "three"}
        ]
      },
      %OperationsBranch{
        text: "three",
        twigs: [%OperationsBranch{text: "one"}, %OperationsBranch{text: "end"}]
      }
    ]

    loops_below(links, 1000, [], [text])
  end
end
