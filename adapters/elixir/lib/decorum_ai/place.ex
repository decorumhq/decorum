defmodule DecorumAI.Place do
  @moduledoc """
  Reads JSON strictly: a field that's missing, unknown, or has the wrong type is an error that says where it is. The generated
  `DecorumAI.Core.Wire` uses this for the types of the core. The rules are in `conformance/README.steps.md`.

  A place is a value from `parse/1`, and where it was.
  """

  alias DecorumAI.Place

  @enforce_keys [:value, :path]
  defstruct [:value, :path]

  # The names of fields and the numbers of items that lead here, starting with the last one.
  @type t :: %__MODULE__{value: term(), path: [String.t() | non_neg_integer()]}
  @type reader(a) :: (t() -> a)

  defmodule Error do
    @moduledoc "Something in the JSON doesn't fit."
    defexception [:message]
  end

  @most 2 ** 53 - 1

  @doc """
  Parses a JSON text. An object is `{:object, fields}`, with the fields in their order.
  """
  @spec parse(String.t()) :: {:ok, term()} | {:error, String.t()}
  def parse(text) do
    decoders = [
      object_start: fn _ -> [] end,
      object_push: fn name, value, fields -> [{name, value} | fields] end,
      object_finish: fn fields, all -> {{:object, ordered(fields)}, all} end,
      float: &number_from/1
    ]

    case JSON.decode(whole(text), nil, decoders) do
      {value, nil, rest} ->
        if rest =~ ~r/\A[ \t\r\n]*\z/,
          do: {:ok, value},
          else: {:error, "there's something after the end"}

      {:error, reason} ->
        {:error, "this isn't JSON: #{inspect(reason)}"}
    end
  rescue
    error in Error -> {:error, error.message}
  end

  @doc "Reads a value. `name` is what the path in an error starts with."
  @spec read(term(), String.t(), reader(a)) :: {:ok, a} | {:error, String.t()} when a: term()
  def read(value, name, read) do
    {:ok, read.(%Place{value: value, path: [name]})}
  rescue
    error in Error -> {:error, error.message}
  end

  @doc """
  Reads the fields of an object, in the order in which they're given, as `name: {name_in_json, reader}`. With `:optional` after that, a
  missing field is left out. Other fields are an error, except for the ones in `more`.
  """
  @spec fields(t(), keyword(), [String.t()]) :: keyword()
  def fields(at, specs, more \\ []) do
    given = object(at)
    names = more ++ Enum.map(specs, fn {_, spec} -> elem(spec, 0) end)

    for {name, _} <- given, name not in names, do: fail(at, "there is no field \"#{name}\"")

    Enum.flat_map(specs, fn {key, spec} ->
      name = elem(spec, 0)

      case {List.keyfind(given, name, 0), spec} do
        {{_, value}, _} -> [{key, elem(spec, 1).(below(at, name, value))}]
        {nil, {_, _, :optional}} -> []
        {nil, {_, _}} -> fail(at, "the field \"#{name}\" is missing")
      end
    end)
  end

  @doc "Reads the fields of a struct. What's missing gets the default that the struct has."
  @spec struct(t(), module(), keyword()) :: struct()
  def struct(at, module, specs), do: struct!(module, fields(at, specs))

  @doc "All fields of an object, in their order."
  @spec entries(t(), reader(a)) :: [{String.t(), a}] when a: term()
  def entries(at, read) do
    for {name, value} <- object(at), do: {name, read.(below(at, name, value))}
  end

  @doc "An item of a list that's known to have it."
  @spec item(t(), non_neg_integer(), reader(a)) :: a when a: term()
  def item(at, index, read), do: read.(below(at, index, Enum.fetch!(at.value, index)))

  @doc "One of several texts, each with what it stands for."
  @spec one_of(t(), [{String.t(), a}]) :: a when a: term()
  def one_of(at, options) do
    case List.keyfind(options, at.value, 0) do
      {_, value} ->
        value

      nil ->
        fail(at, "expected " <> Enum.map_join(options, " or ", fn {name, _} -> "\"#{name}\"" end))
    end
  end

  @doc "The kind of a union."
  @spec kind(t(), [String.t()]) :: String.t()
  def kind(at, names) do
    case List.keyfind(object(at), "kind", 0) do
      {_, value} -> at |> below("kind", value) |> one_of(Enum.map(names, &{&1, &1}))
      nil -> fail(at, "the field \"kind\" is missing")
    end
  end

  @spec natural(t()) :: non_neg_integer()
  def natural(at), do: whole_number(at, 0)

  @spec integer(t()) :: integer()
  def integer(at), do: whole_number(at, -@most)

  @spec flag(t()) :: boolean()
  def flag(%Place{value: value}) when is_boolean(value), do: value
  def flag(at), do: fail(at, "expected true or false")

  @spec text(t()) :: String.t()
  def text(%Place{value: value}) when is_binary(value), do: value
  def text(at), do: fail(at, "expected a text")

  @spec items(reader(a)) :: reader([a]) when a: term()
  def items(read) do
    fn
      %Place{value: items} = at when is_list(items) ->
        for {value, index} <- Enum.with_index(items), do: read.(below(at, index, value))

      at ->
        fail(at, "expected a list")
    end
  end

  @spec option(reader(a)) :: reader(a | nil) when a: term()
  def option(read), do: fn at -> if at.value != nil, do: read.(at) end

  @spec pair(reader(a), reader(b)) :: reader({a, b}) when a: term(), b: term()
  def pair(first, second) do
    fn
      %Place{value: [_, _]} = at ->
        a = item(at, 0, first)
        {a, item(at, 1, second)}

      at ->
        fail(at, "expected a list with two items")
    end
  end

  @doc "The text of a number."
  @spec digits(number()) :: String.t()
  def digits(value), do: to_string(value)

  @doc "A number that the core has as a text."
  @spec number(String.t()) :: number()
  def number(text) do
    case Integer.parse(text) do
      {value, ""} -> value
      _ -> number_from(text)
    end
  end

  @doc "What `write` makes of a value, and `nil` for `nil`."
  @spec maybe(a | nil, (a -> b)) :: b | nil when a: term(), b: term()
  def maybe(nil, _write), do: nil
  def maybe(value, write), do: write.(value)

  defp below(at, step, value), do: %Place{value: value, path: [step | at.path]}

  @spec fail(t(), String.t()) :: no_return()
  defp fail(at, why) do
    [name | steps] = Enum.reverse(at.path)
    path = Enum.map(steps, &if(is_integer(&1), do: "[#{&1}]", else: ".#{&1}"))
    raise Error, "#{name}#{path}: #{why}"
  end

  defp object(%Place{value: {:object, fields}}), do: fields
  defp object(at), do: fail(at, "expected an object")

  defp whole_number(%Place{value: value}, least)
       when is_integer(value) and value >= least and value <= @most,
       do: value

  defp whole_number(at, least), do: fail(at, "expected a whole number from #{least} to #{@most}")

  # If a name is there twice, the last field counts, and stays where the first one was.
  defp ordered(fields) do
    fields = Enum.reverse(fields)
    last = Map.new(fields)

    if map_size(last) == length(fields),
      do: fields,
      else:
        fields |> Enum.uniq_by(&elem(&1, 0)) |> Enum.map(fn {name, _} -> {name, last[name]} end)
  end

  # `1.0` and `1e3` are whole numbers. In Elixir, a float needs its point.
  defp number_from(text) do
    case Float.parse(if text =~ ".", do: text, else: String.replace(text, ~r/[eE]/, ".0e")) do
      {float, ""} -> if trunc(float) == float, do: trunc(float), else: float
      _ -> raise Error, "the number #{text} is too large"
    end
  end

  # A pair of halves, a half on its own, or any other escape. The search goes from one escape to the next, so a backslash that is escaped
  # itself can't start another one.
  @escape ~r/\\(?:u[dD][89abAB]\w\w\\u[dD][c-fC-F]\w\w|u[dD][89a-fA-F]\w\w|.)/s

  # Halves of surrogate pairs become U+FFFD.
  defp whole(text) do
    if String.contains?(text, ["\\ud", "\\uD"]) do
      Regex.replace(@escape, text, fn
        half when byte_size(half) == 6 -> "\\ufffd"
        other -> other
      end)
    else
      text
    end
  end
end
