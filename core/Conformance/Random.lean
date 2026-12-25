/-!
# Random choices

The generator is in this file, so that a seed gives the same recording in every version of Lean.
-/

namespace Conformance.Random

abbrev Gen := StateM Nat

/-- A number below `n` (0 if `n` is 0). -/
def below (n : Nat) : Gen Nat := do
  let x := ((← get) * 6364136223846793005 + 1442695040888963407) % 18446744073709551616
  set x
  return if n == 0 then 0 else (x / 4294967296) % n

/-- True in `n` of 100 cases. -/
def chance (n : Nat) : Gen Bool := return (← below 100) < n

def one [Inhabited α] (xs : List α) : Gen α := return xs[← below xs.length]?.getD default

/-- One of `xs`, or `other` when there is none. -/
def oneOf (xs : List α) (other : Gen α) : Gen α := do
  match xs[← below xs.length]? with
  | some x => return x
  | none => other

def many (most : Nat) (g : Gen α) : Gen (List α) := do
  let mut out := []
  for _ in [0:← below (most + 1)] do out := (← g) :: out
  return out

def maybe? (percent : Nat) (g : Gen α) : Gen (Option α) := do
  if ← chance percent then return some (← g) else return none

/-- Some of them, in order. -/
def some? (percent : Nat) (xs : List α) : Gen (List α) :=
  xs.filterMapM fun x => do if ← chance percent then return some x else return none

end Conformance.Random
