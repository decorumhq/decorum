# Generated from core/ by `lake exe render`. Don't edit it.

alias DecorumAI.Core.Data
alias DecorumAI.Core.Text
alias DecorumAI.Core.Values
alias DecorumAI.Prelude

defmodule DecorumAI.Core.Values.Languages do
  @moduledoc """
  # Languages, and texts in several of them
  """

  @typedoc """
  A text, or one for each language of the agent: `{ "en": "One moment.", "es": "Un momento." }`.
  """
  @type phrase ::
          {:same, String.t()}
          | {:each, [{String.t(), String.t()}]}

  @doc """
  The text for a language. If there is none, it's the first text.
  """
  @spec phrase_text_in(phrase(), String.t()) :: String.t()
  def phrase_text_in({:same, text}, _language), do: text

  def phrase_text_in({:each, texts}, language) do
    if t = Enum.find(texts, &(elem(&1, 0) == language)) || List.first(texts) do
      elem(t, 1)
    else
      ""
    end
  end

  @doc """
  Reads a text or an object with texts. Returns `nil` for anything else, and if there is no text.
  """
  @spec phrase_of_json(Data.Json.json()) :: phrase() | nil
  def phrase_of_json({:str, text}), do: {:same, text}

  def phrase_of_json({:obj, fields}) do
    texts =
      fields
      |> Enum.map(fn
        {language, text} -> if text2 = Data.Json.json_as_text(text), do: {language, text2}
      end)
      |> Enum.reject(&is_nil/1)

    if texts == [] or length(texts) != length(fields), do: nil, else: {:each, texts}
  end

  def phrase_of_json(_json), do: nil

  @doc """
  The phrase as it's written in an agent.
  """
  @spec phrase_json(phrase()) :: Data.Json.json()
  def phrase_json({:same, text}), do: {:str, text}

  def phrase_json({:each, texts}) do
    {:obj,
     Enum.map(texts, fn
       {language, text} -> {language, {:str, text}}
     end)}
  end

  @locale_place_table_file Path.join(__DIR__, "../tables/locale_place_table.txt")
  @external_resource @locale_place_table_file
  @locale_place_table File.read!(@locale_place_table_file)

  @doc """
  The English names of scripts and regions.
  """
  @spec locale_place_table() :: String.t()
  def locale_place_table(), do: @locale_place_table

  # The names that belong to exactly this tag: the English one, and the one in the language itself. Both can be empty.
  @spec locale_names(String.t()) :: {String.t(), String.t()}
  defp locale_names(tag) do
    case if line = Values.Locale.line_for(Values.Locale.locale_name_table(), tag, "="),
           do: String.split(line, "=") do
      [english, own] -> {english, own}
      _ -> {"", ""}
    end
  end

  # The English name with the script and the region behind it, such as `Spanish (Mexico)` for `es-MX`.
  @spec locale_placed(String.t()) :: String.t()
  defp locale_placed(tag) do
    parts = String.split(tag, "-")

    places =
      parts
      |> Enum.drop(1)
      |> Enum.map(fn place ->
        Values.Locale.line_for(locale_place_table(), place, "=") || place
      end)

    elem(locale_names(List.first(parts) || ""), 0) <>
      if places == [], do: "", else: " (" <> Enum.join(places, ", ") <> ")"
  end

  @doc """
  The English name of a language, for the model: `Spanish`, `Mexican Spanish`, `Spanish (Argentina)`. For a tag that isn't known, it's the
  tag.
  """
  @spec language_name(String.t()) :: String.t()
  def language_name(language) do
    case Values.Locale.locale_usual(language) do
      nil ->
        language

      tag ->
        own = elem(locale_names(tag), 0)
        if own == "", do: locale_placed(tag), else: own
    end
  end

  # What people call a language, in small letters: in English, also as `Spanish (Mexico)`, and in the language itself. With `loosely`, it's the names without the region, such
  # as "Spanish" for `es-MX`.
  @spec names_of(String.t(), boolean()) :: [String.t()]
  defp names_of(language, loosely) do
    tag = Values.Locale.locale_tag_of(language) || language

    all =
      if loosely do
        Enum.flat_map(Values.Locale.locale_above(tag), fn t ->
          [elem(locale_names(t), 0), elem(locale_names(t), 1)]
        end)
      else
        [
          language_name(language),
          elem(locale_names(tag), 1),
          elem(locale_names(language), 1)
          | [language | Values.Locale.locale_above(tag)]
            |> Enum.filter(&String.contains?(&1, "-"))
            |> Enum.map(&locale_placed/1)
        ]
      end

    for(name <- all, name != "", do: Text.Tables.lower(name))
  end

  @doc """
  Finds the entry of `languages` for a tag like `es` or `es-MX`, or for the name of a language, in English or in the language itself.
  Returns `nil` if there is none.
  """
  @spec among([String.t()], String.t()) :: String.t() | nil
  def among(languages, written) do
    wanted = Enum.join(String.split(Text.Tables.lower(Text.Tables.strip(written)), "_"), "-")

    if wanted == "" do
      nil
    else
      base = fn tag -> List.first(String.split(Text.Tables.lower(tag), "-")) || "" end

      is_tag =
        Values.Locale.locale_only_letters?(base.(wanted), 2) or
          Values.Locale.locale_only_letters?(base.(wanted), 3)

      bare = Enum.join(String.split(Enum.join(String.split(wanted, "（"), "("), " ("), "(")

      is_name = fn name ->
        wanted == name or
          Prelude.take(Prelude.size(name) + 1, bare) ==
            Enum.join(String.split(name, " ("), "(") <> "("
      end

      Enum.find(languages, &(Text.Tables.lower(&1) == wanted)) ||
        if(is_tag, do: Enum.find(languages, &(base.(&1) == base.(wanted)))) ||
        (Enum.find(languages, &(wanted in names_of(&1, false))) ||
           Enum.find(languages, &Enum.any?(names_of(&1, true), is_name)))
    end
  end
end
