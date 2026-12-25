import Lean
import Decorum.Proofs.Guarantees
import Decorum.Proofs.Secrets
import Decorum.Proofs.Words
import Decorum.Proofs.Watch
import Decorum.Proofs.Meaning
import Decorum.Proofs.Numeral
import Decorum.Proofs.Same

/-!
# Checks the guarantees

Building this file checks the proofs of all guarantees, and the proofs that the faster definitions in the core give the
same results as the ones the guarantees are about. It fails if one of them uses more than Lean's three standard axioms,
so none can contain `sorry`, `native_decide` or an axiom of Decorum's own.
-/

open Lean Elab Command

def standard : List Name := [``propext, ``Classical.choice, ``Quot.sound]

def standsOn (theorem_ : Name) : CommandElabM Unit := do
  let others := (← liftCoreM <| collectAxioms theorem_).filter fun x => !standard.contains x
  unless others.isEmpty do
    throwError "{theorem_} rests on {others.toList}"

elab "guaranteed " names:ident+ : command => do
  for name in names do
    withRef name do standsOn (← liftCoreM <| realizeGlobalConstNoOverload name)

guaranteed
  Decorum.step_changes
  Decorum.gate
  Decorum.consent
  Decorum.consent_named
  Decorum.button
  Decorum.once
  Decorum.no_repeat
  Decorum.picked
  Decorum.up_to_date
  Decorum.last_word
  Decorum.never_talks_over
  Decorum.stops_talking
  Decorum.nobody_there
  Decorum.secrets_kept
  Decorum.asides_kept
  Decorum.lines_kept
  Decorum.mistakes_kept
  Decorum.locks_hold
  Decorum.held_back
  Decorum.dropped
  Decorum.exchange_kept
  Decorum.suppose_secret
  Decorum.said_watched
  Decorum.in_time
  Decorum.stale_gone
  Decorum.expired

-- What the words in them mean.
guaranteed
  Decorum.covers_iff
  Decorum.passes_iff
  Decorum.needs_all
  Decorum.left_out
  Decorum.isAct_iff
  Decorum.isAway_iff
  Decorum.isConfirm_iff
  Decorum.wantsButton_iff
  Decorum.item_value
  Decorum.textIn_is
  Decorum.fill_words
  Decorum.reworded_spoken
  Decorum.gist_start
  Decorum.quoted_in_order
  Decorum.voice_plays
  Decorum.utter_plays
  Decorum.leftOut_has
  Decorum.leftOut_only
  Decorum.leaves_all
  Decorum.unseen_false
  Decorum.noticed
  Decorum.noticed_later
  Decorum.look_retired

-- JSON: nothing is lost by writing and reading, and the order of the fields makes no difference.
guaranteed
  Decorum.Json.read_text
  Decorum.Json.read_twice
  Decorum.Json.int_proper
  Decorum.Json.same_iff

-- The guarantees are about simple definitions. Some of them are replaced by faster ones when the core is compiled or
-- translated, and each `@[csimp]` theorem says that nothing changes.
#eval show CommandElabM Unit from do
  let replaced := (Compiler.CSimp.ext.getState (← getEnv)).map.fold (init := []) fun all _ entry =>
    if (`Decorum).isPrefixOf entry.thmName then entry.thmName :: all else all
  if replaced.isEmpty then throwError "no theorems about faster definitions were found"
  replaced.forM standsOn

/-!
## Examples

A theorem about something that can never happen would be worthless, so these examples show that the guarantees
apply to real cases. The first is an agent that passes the check, with a conversation in which an act is
started after a yes. Without the yes it isn't started. If the user hangs up right after replying, it's still
started. The second is an agent with a secret PIN: the model is shown exactly the same for two different PINs.
-/

namespace Decorum.Example

def agent : Agent :=
  { role := "You book tables.", opening := "", fallback := "Sorry?"
    facts := [
      { name := "guests", about := "how many", how := .ask },
      { name := "agreed", about := "they agree",
        how := .confirm [.words "A table for ", .value ["guests"], .words "?"] false
        needs := [[[{ fact := "guests" }]]] },
      { name := "book", about := "books a table", how := .run { act := true }
        needs := [[[{ fact := "guests" }]], [[{ fact := "agreed" }]]] }]
    can := ["book"] }

def four : Value := { data := "4", text := "four", number := some 40000 }

/-- The user asks for a table for four, hears the question, and replies. After that come the events in `more`,
and the reply is read as `reading`. -/
def conversation (reading : Reading) (more : List Event) : List (Time × Event) :=
  let ask : List Event := [
    .said "A table for four, please." "a table for four please" none,
    .noted 2 { facts := [{ fact := "guests", value := four, quote := "four" }], want := ["book"] },
    .thought 2, .heard 3, .said "Go on then." "go on then" none]
  let answer : List Event := [.read 5 reading, .noted 5 {}, .thought 5]
  (ask ++ more ++ answer).map fun e => (0, e)

def started (reading : Reading) (more : List Event := []) : List (String × List String) :=
  (play agent (conversation reading more)).2.filterMap fun
    | .did (.run _ fact inputs) => some (fact, inputs.map fun i => i.value.text)
    | _ => none

#guard agent.problems == []
#guard started .yes == [("book", ["four", "yes"])]
#guard started .other == []
#guard started .no == []
#guard started .yes [.gone false] == [("book", ["four", "yes"])]
#guard started .other [.gone false] == []
#guard started .yes [.gone true] == []

def guarded : Agent :=
  { role := "You tell balances.", opening := "", fallback := "Sorry?"
    facts := [
      { name := "pin", about := "their PIN", how := .ask, secret := true },
      { name := "balance", about := "the balance", how := .run {}
        needs := [[[{ fact := "pin" }]]] }]
    can := ["balance"] }

def pin (digits : String) : Value := { data := digits, text := digits }

theorem passed : Checked guarded := rfl

/-- Swaps two PINs. -/
def exchanged : Disguise guarded where
  swap fact v :=
    if fact = "pin" then
      if v.data = "1234" then pin "4711" else if v.data = "4711" then pin "1234" else v
    else v
  plain fact v h := by
    split
    · rename_i same; subst same; simp [Agent.isSecret, Agent.find, guarded] at h
    · rfl
  same fact v w := by
    split
    · repeat' split
      all_goals simp_all [pin, eq_comm]
    · rfl
  limits f mem group hg way hw n hn v := by
    have : n = { fact := "pin" } := by
      rcases List.mem_cons.mp mem with rfl | mem
      · simp [Fact.allNeeds] at hg
      · rcases List.mem_cons.mp mem with rfl | mem
        · simp only [Fact.allNeeds, List.mem_singleton] at hg
          subst hg
          rw [List.mem_singleton.mp hw] at hn
          exact List.mem_singleton.mp hn
        · cases mem
    subst this
    simp only [Test.passes, ↓reduceIte]
    repeat' split
    all_goals simp_all [pin]

def knowing (digits : String) : State :=
  { known := [{ fact := "pin", value := pin digits, trust := .heard, since := 0 }] }

example : brief guarded (knowing "4711") = brief guarded (knowing "1234") :=
  secrets_kept exchanged passed (knowing "1234")

end Decorum.Example
