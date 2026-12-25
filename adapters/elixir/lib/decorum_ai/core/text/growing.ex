# Generated from core/ by `lake exe render`. Don't edit it.

alias DecorumAI.Core.TextGrowing

defmodule DecorumAI.Core.TextGrowing do
  @moduledoc """
  Pieces of a text in the order in which they were added.
  """

  defstruct full: [], blocks: [], recent: []

  @type t :: %__MODULE__{
          # Full blocks of blocks.
          full: [[[String.t()]]],
          blocks: [[String.t()]],
          recent: [String.t()]
        }
end

defmodule DecorumAI.Core.Text.Growing do
  @moduledoc """
  # Texts that grow piece by piece

  In most languages, `text ++ piece` copies the whole text. Done for every character of a long text, that takes minutes. So the
  pieces are collected in blocks of 64, and those in blocks again, and only the last ones are copied.
  """

  @doc """
  Adds a piece at the end.
  """
  @spec add(TextGrowing.t(), String.t()) :: TextGrowing.t()
  def add(g, piece) do
    cond do
      length(g.recent) < 64 -> %{g | recent: g.recent ++ [piece]}
      length(g.blocks) < 64 -> %{g | blocks: g.blocks ++ [g.recent], recent: [piece]}
      true -> %TextGrowing{full: g.full ++ [g.blocks], blocks: [g.recent], recent: [piece]}
    end
  end

  @doc """
  All pieces in their order.
  """
  @spec pieces(TextGrowing.t()) :: [String.t()]
  def pieces(g) do
    Enum.flat_map(Enum.flat_map(g.full, fn blocks -> blocks end) ++ g.blocks, fn block ->
      block
    end) ++ g.recent
  end

  @doc """
  All pieces as one text.
  """
  @spec text(TextGrowing.t()) :: String.t()
  def text(g), do: Enum.join(pieces(g))

  @doc """
  Whether there are no pieces. The last one is always in `recent`.
  """
  @spec empty?(TextGrowing.t()) :: boolean()
  def empty?(g), do: g.recent == []
end
