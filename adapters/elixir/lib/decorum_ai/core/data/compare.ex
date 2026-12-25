# Generated from core/ by `lake exe render`. Don't edit it.

alias DecorumAI.Core.Data
alias DecorumAI.Core.Text

defmodule DecorumAI.Core.Data.Compare do
  @moduledoc """
  # Comparing a value with the one that an eval expects
  """

  # A value as people would write it, without quotes. Lists have commas between their items.
  @spec json_words(Data.Json.json()) :: String.t()
  defp json_words(:null), do: "null"
  defp json_words({:bool, value}), do: if(value, do: "true", else: "false")
  defp json_words({:num, text}), do: text
  defp json_words({:str, text}), do: text

  defp json_words({:list, items}) do
    Enum.map_join(items, ",", fn item -> if item == :null, do: "", else: json_words(item) end)
  end

  defp json_words({:obj, _}), do: "[object Object]"

  @doc """
  Whether a value is the expected one. An object can have more fields than expected. Texts are compared without their case and extra spaces, and a
  number is equal to its text. `nil` is a field that's missing.
  """
  @spec json_fits?(Data.Json.json(), Data.Json.json() | nil) :: boolean()
  def json_fits?({:list, items}, actual) do
    case actual do
      {:list, there} ->
        length(items) == length(there) and
          Enum.all?(Enum.zip(items, there), fn pair ->
            json_fits?(elem(pair, 0), elem(pair, 1))
          end)

      _ ->
        false
    end
  end

  def json_fits?({:obj, fields}, actual) do
    case actual do
      {:obj, there} ->
        Enum.all?(fields, fn field ->
          json_fits?(elem(field, 1), Data.Json.json_get({:obj, there}, elem(field, 0)))
        end)

      {:list, _} ->
        fields == []

      _ ->
        false
    end
  end

  def json_fits?(expected, actual) do
    Text.Lines.loose(json_words(expected)) ==
      Text.Lines.loose(if actual, do: json_words(actual), else: "undefined")
  end
end
