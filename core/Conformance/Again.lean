import Conformance.Lines

/-!
# Replays conversations in Lean

`lake exe again` reads conversations that were held somewhere else: for each, one line for the agent,
`{"agent":…}`, and one for each event, `{"now":…,"event":…}`. It takes the same steps and writes the same kind
of lines about them as `traces`.
-/

open Decorum hiding Json
open Conformance
open Lean (Json)

partial def main : IO Unit := do
  let (input, out) := (← IO.getStdin, ← IO.getStdout)
  let rec go (a : Agent) (s : State) : IO Unit := do
    let line ← input.getLine
    if line.isEmpty then return
    let j ← IO.ofExcept (Json.parse line)
    match j.getObjVal? "agent" with
    | .ok agent =>
      let a ← IO.ofExcept (read Agent "Agent" agent)
      out.putStrLn (started a).compress
      go a {}
    | .error _ =>
      let (now, e) ← IO.ofExcept (do return (← field j "now", ← field j "event") : Except String (Nat × Event))
      let s := step a now e s
      out.putStrLn (stepped a now e s).compress
      go a s
  go { role := "", facts := [] } {}
