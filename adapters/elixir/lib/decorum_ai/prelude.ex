defmodule DecorumAI.Prelude do
  @moduledoc """
  The operations of the core that Elixir doesn't have in exactly this form. They're written by hand and not proved.
  `lake exe operations` checks them against the results from Lean, with unusual arguments.
  """

  @doc "Division of natural numbers. It rounds down, and dividing by zero gives zero."
  @spec quotient(non_neg_integer(), non_neg_integer()) :: non_neg_integer()
  def quotient(_a, 0), do: 0
  def quotient(a, b), do: div(a, b)

  @doc "The rest of that division. With zero as the divisor, it's the number itself."
  @spec remainder(non_neg_integer(), non_neg_integer()) :: non_neg_integer()
  def remainder(a, 0), do: a
  def remainder(a, b), do: rem(a, b)

  @doc "Whether `part` occurs in `text`. Unlike with `String.contains?/2`, an empty part never does."
  @spec has?(String.t(), String.t()) :: boolean()
  def has?(text, part), do: part != "" and String.contains?(text, part)

  @doc "Splits a text at every mark. With an empty mark, the text isn't split."
  @spec split(String.t(), String.t()) :: [String.t()]
  def split(text, ""), do: [text]
  def split(text, mark), do: String.split(text, mark)

  @doc "Takes away spaces, tabs and line ends at both ends. No other character counts as a space."
  @spec trim(String.t()) :: String.t()
  def trim(<<c, rest::binary>>) when c in ~c" \t\n\r", do: trim(rest)
  def trim(text), do: trim_end(text, byte_size(text))

  # A regular expression takes quadratic time if there are many spaces in the middle.
  defp trim_end(text, n) when n > 0 and binary_part(text, n - 1, 1) in [" ", "\t", "\n", "\r"],
    do: trim_end(text, n - 1)

  defp trim_end(text, n), do: binary_part(text, 0, n)

  @doc "The number of the first code point, or 0 for an empty text."
  @spec code(String.t()) :: non_neg_integer()
  def code(""), do: 0
  def code(<<code::utf8, _::binary>>), do: code

  @doc "The code point with this number. If there's none, as for halves of surrogate pairs, it's U+0000."
  @spec of_code(non_neg_integer()) :: String.t()
  def of_code(code) when code > 0x10FFFF or code in 0xD800..0xDFFF, do: <<0>>
  def of_code(code), do: <<code::utf8>>

  @doc "How many code points a text has. `String.length/1` counts characters, which can have several."
  @spec size(String.t()) :: non_neg_integer()
  def size(text), do: size(text, 0)
  defp size(<<_::utf8, rest::binary>>, n), do: size(rest, n + 1)
  defp size("", n), do: n

  @doc "The first `n` code points."
  @spec take(non_neg_integer(), String.t()) :: String.t()
  def take(n, text), do: binary_part(text, 0, byte_size(text) - byte_size(drop(n, text)))

  @doc "What comes after the first `n` code points."
  @spec drop(non_neg_integer(), String.t()) :: String.t()
  def drop(n, <<_::utf8, rest::binary>>) when n > 0, do: drop(n - 1, rest)
  def drop(_n, text), do: text

  @doc "Cuts a text before and after each code point that is in `marks`."
  @spec pieces(String.t(), String.t()) :: [String.t()]
  def pieces(text, marks), do: pieces(text, String.to_charlist(marks), text, 0)

  # `text` starts with the piece that's still open, which has `n` bytes so far.
  defp pieces(<<c::utf8, rest::binary>>, marks, text, n) do
    if c in marks do
      left = byte_size(text) - n - byte_size(rest)
      open(text, n) ++ [binary_part(text, n, left) | pieces(rest, marks, rest, 0)]
    else
      pieces(rest, marks, text, byte_size(text) - byte_size(rest))
    end
  end

  defp pieces("", _marks, text, n), do: open(text, n)

  defp open(_text, 0), do: []
  defp open(text, n), do: [binary_part(text, 0, n)]

  @doc "Cuts a JSON text into texts with their quotes, the marks `{}[]:,`, and whatever is between them."
  @spec tokens(String.t()) :: [String.t()]
  def tokens(""), do: []
  def tokens(<<?", rest::binary>> = json), do: token(json, in_text(rest))
  def tokens(<<c, rest::binary>> = json) when c in ~c"{}[]:,", do: token(json, rest)
  def tokens(<<_, rest::binary>> = json), do: token(json, between(rest))

  # The token is what's in front of `rest`.
  defp token(json, rest),
    do: [binary_part(json, 0, byte_size(json) - byte_size(rest)) | tokens(rest)]

  # A text ends behind the next quote, or in front of a control character.
  defp in_text(<<?", rest::binary>>), do: rest
  defp in_text(<<?\\, c, rest::binary>>) when c >= 32, do: in_text(rest)
  defp in_text(<<c, rest::binary>>) when c >= 32, do: in_text(rest)
  defp in_text(rest), do: rest

  defp between(<<c, _::binary>> = rest) when c in ~c"\"{}[]:,", do: rest
  defp between(<<_, rest::binary>>), do: between(rest)
  defp between(""), do: ""

  @doc "The text as a JSON string with its quotes."
  @spec quoted(String.t()) :: String.t()
  def quoted(text), do: quoted(text, "\"")

  defp quoted("", out), do: out <> "\""
  defp quoted(<<?", rest::binary>>, out), do: quoted(rest, out <> "\\\"")
  defp quoted(<<?\\, rest::binary>>, out), do: quoted(rest, out <> "\\\\")
  defp quoted(<<?\n, rest::binary>>, out), do: quoted(rest, out <> "\\n")
  defp quoted(<<?\r, rest::binary>>, out), do: quoted(rest, out <> "\\r")
  defp quoted(<<?\t, rest::binary>>, out), do: quoted(rest, out <> "\\t")
  defp quoted(<<?\b, rest::binary>>, out), do: quoted(rest, out <> "\\b")
  defp quoted(<<?\f, rest::binary>>, out), do: quoted(rest, out <> "\\f")

  defp quoted(<<c, rest::binary>>, out) when c < 32,
    do: quoted(rest, out <> "\\u00" <> Base.encode16(<<c>>, case: :lower))

  defp quoted(<<c, rest::binary>>, out), do: quoted(rest, <<out::binary, c>>)

  @doc "The number of the character at a place of an ASCII text, or 0 behind the end."
  @spec byte(String.t(), non_neg_integer()) :: non_neg_integer()
  def byte(table, i) when i < byte_size(table), do: :binary.at(table, i)
  def byte(_table, _i), do: 0

  @doc "What `f` returns. It only runs the first time, so it always has to be the same."
  @spec once(term(), (-> a)) :: a when a: term()
  def once(key, f) do
    with nil <- :persistent_term.get(key, nil) do
      value = f.()
      :persistent_term.put(key, value)
      value
    end
  end

  @doc "The result of `f` for a value, and `nil` for `nil`."
  @spec map_some(a | nil, (a -> b)) :: b | nil when a: term(), b: term()
  def map_some(nil, _f), do: nil
  def map_some(value, f), do: f.(value)

  @doc "The value, or another one instead of `nil`. Unlike with `||`, `false` is a value."
  @spec or_else(a | nil, a) :: a when a: term()
  def or_else(nil, other), do: other
  def or_else(value, _other), do: value

  @doc "A list with the value, or an empty one for `nil`. Unlike `List.wrap/1`, it also puts a list in a list."
  @spec to_list(a | nil) :: [a] when a: term()
  def to_list(nil), do: []
  def to_list(value), do: [value]
end
