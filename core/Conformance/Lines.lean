import Decorum
import Conformance.Wire

/-!
# The lines of a trace

`traces` writes them about conversations that it makes up, and `again` about conversations that it reads.
-/

namespace Conformance
open Decorum
open Lean (Json)

deriving instance Wire for Rendering, Item, Value, Trust, Test, Need, Piece, Work, How, Fact, Pace, Wording, Tongue, Agent
deriving instance Wire for Input, Known, Run, Failure, Admission, Repeat, Deed, Aside, Speaker, Hearing, Turn, Question, Note, Omission,
  Reading, Exchange, Suppose, Notes, Thought, Lookout, Message, Prompt, Effect, State, Outcome, Event

/-- A new conversation starts. -/
def started (a : Agent) : Json :=
  Json.mkObj [("kind", "agent"), ("agent", wire a), ("problems", wire a.allProblems)]

/-- One step has led to the state `s`. -/
def stepped (a : Agent) (now : Nat) (e : Event) (s : State) : Json :=
  Json.mkObj [("kind", "step"), ("now", wire now), ("event", wire e), ("state", wire s),
    ("missing", wire (missing a s)), ("pending", wire (pending a s))]

end Conformance
