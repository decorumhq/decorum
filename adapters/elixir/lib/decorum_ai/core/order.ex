# Generated from core/ by `lake exe render`. Don't edit it.

alias DecorumAI.Core.Links
alias DecorumAI.Core.Order

defmodule DecorumAI.Core.Links do
  @moduledoc """
  A name and the names that it needs.
  """

  @enforce_keys [:name, :needs]
  defstruct [:name, :needs]

  @type t :: %__MODULE__{name: String.t(), needs: [String.t()]}
end

defmodule DecorumAI.Core.Order do
  @moduledoc """
  # Working things out in order

  Facts need each other, and what is known was made from other things that are known. If two facts both need two
  others, which both need two more, the number of paths doubles with every level. Definitions like `todo` follow
  every path, because that is the simplest way to say what they mean. Right after such a definition comes a faster
  one, with a theorem that both always give the same result. The theorem is marked with `@[csimp]`, so Lean compiles
  the faster one, and `Render.Extract` translates it.

  The faster ones first sort the names, so that each comes after everything it needs. Then a single loop is enough, in
  which every name is worked out once.

  `names` are sorted: each comes after everything it needs. `left` has the ones that are still missing
  something.
  """

  defstruct names: [], left: []

  @type t :: %__MODULE__{names: [String.t()], left: web()}

  @type web :: [Links.t()]

  # Goes through everything in `left` once. The next time, it goes through the rest in the opposite direction, so
  # it's fast no matter if a list starts or ends with what the others need.
  @spec pass(Order.t()) :: Order.t()
  defp pass(o) do
    Enum.reduce(o.left, %{o | left: []}, fn x, o2 ->
      if Enum.all?(x.needs, &(&1 in o2.names)) do
        %{o2 | names: o2.names ++ [x.name]}
      else
        %{o2 | left: [x | o2.left]}
      end
    end)
  end

  @doc """
  Sorts the names of `web`. The ones in `left` need themselves, directly or through others, or they need such a
  name.
  """
  @spec web_order(web()) :: Order.t()
  def web_order(web) do
    Enum.reduce(web, %Order{left: web}, fn _, o -> if o.left == [], do: o, else: pass(o) end)
  end

  @doc """
  `names` without the ones in `seen` and without repeats.
  """
  @spec unseen([String.t()], [String.t()]) :: [String.t()]
  def unseen(seen, names) do
    Enum.reduce(names, [], fn x, all -> if x in seen or x in all, do: all, else: all ++ [x] end)
  end
end
