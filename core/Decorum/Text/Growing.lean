import Decorum.Text.Ops

/-!
# Texts that grow piece by piece

In most languages, `text ++ piece` copies the whole text. Done for every character of a long text, that takes minutes. So the
pieces are collected in blocks of 64, and those in blocks again, and only the last ones are copied.
-/

namespace Decorum
namespace Text

/-- Pieces of a text in the order in which they were added. -/
structure Growing where
  /-- Full blocks of blocks. -/
  full : List (List (List String)) := []
  blocks : List (List String) := []
  recent : List String := []
deriving Repr, DecidableEq, Inhabited

/-- Adds a piece at the end. -/
def Growing.add (g : Growing) (piece : String) : Growing :=
  if g.recent.length < 64 then { g with recent := g.recent ++ [piece] }
  else if g.blocks.length < 64 then { g with blocks := g.blocks ++ [g.recent], recent := [piece] }
  else { full := g.full ++ [g.blocks], blocks := [g.recent], recent := [piece] }

/-- All pieces in their order. -/
def Growing.pieces (g : Growing) : List String :=
  ((g.full.flatMap fun blocks => blocks) ++ g.blocks).flatMap (fun block => block) ++ g.recent

/-- All pieces as one text. -/
def Growing.text (g : Growing) : String := "".intercalate g.pieces

/-- Whether there are no pieces. The last one is always in `recent`. -/
def Growing.isEmpty (g : Growing) : Bool := g.recent.isEmpty

end Text
end Decorum
