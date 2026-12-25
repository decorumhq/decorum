import Decorum
import Conformance.Everything

/-!
# The lines of a trace

`traces` writes them about conversations that it makes up, and `again` about conversations that it reads.
-/

namespace Conformance
open Decorum hiding Json
open Lean (Json)

partial def jsonOf : Json → Decorum.Json
  | .null => .null
  | .bool b => .bool b
  | .num n => .num (Decorum.Json.number (toString n))
  | .str s => .str s
  | .arr items => .list (items.toList.map jsonOf)
  | .obj fields => .obj (fields.toList.map fun (k, v) => (k, jsonOf v))

/-- A value that's JSON itself is written as it is. -/
partial def jsonFrom : Decorum.Json → Json
  | .null => .null
  | .bool b => .bool b
  | .num text => ((Json.parse text).toOption).getD (.str ("not a number: " ++ text))
  | .str s => .str s
  | .list items => .arr (items.map jsonFrom).toArray
  | .obj fields => Json.mkObj (fields.map fun (k, v) => (k, jsonFrom v))

instance : Wire Decorum.Json where
  wire := jsonFrom
  readAt _ j := .ok (jsonOf j)
  sample := .null
  shapes := [Json.arr #[.null, .bool true, (1 : Nat), "x"], Json.mkObj [("kind", "né"), ("a", Json.mkObj [])]]

derive_wire_for_all_types

/-- A new conversation starts. -/
def started (a : Agent) : Json :=
  Json.mkObj [("kind", "agent"), ("agent", wire a), ("problems", wire a.allProblems)]

/-- The conversation goes on with another version of the agent. -/
def resumed (a : Agent) : Json := Json.mkObj [("kind", "resume"), ("agent", wire a)]

/-- One step has led to the state `s`. -/
def stepped (a : Agent) (now : Nat) (e : Event) (s : State) : Json :=
  Json.mkObj [("kind", "step"), ("now", wire now), ("event", wire e), ("state", wire s),
    ("missing", wire (missing a s)), ("pending", wire (pending a s))]

end Conformance
