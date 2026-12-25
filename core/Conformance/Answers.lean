import Conformance.Random
import Conformance.Texts

/-!
# Calls of the functions about texts, JSON and values

* `lake exe texts` reads one call per line, such as `["plain", "Hello!"]`, and writes the result of each as a line of JSON.
  `conformance/compare/texts.ts` compares them with TypeScript.
* `lake exe texts again` reads a recording of such calls, and writes it with the answers that Lean gives now.
* `lake exe texts <seed> <count>` reads the same recording, and writes new calls that are made of parts of the old ones.
-/

open Decorum Conformance.Random

def recorded (call : Json) : String :=
  let line := call.text
  (Json.obj [("args", .list [.str line]), ("kind", .str "call"), ("name", .str "Texts.answer"), ("value", .str (Texts.answer line))]).text

/-! ## New calls -/

/-- The calls of each function. -/
abbrev Pool := Array (String × Array (List Json))

def Pool.add (pool : Pool) (f : String) (args : List Json) : Pool :=
  match pool.findIdx? (·.1 == f) with
  | some i => pool.modify i fun (f, calls) => (f, calls.push args)
  | none => pool.push (f, #[args])

/-- A part of a text with up to `most` characters. -/
def partOf (text : List Char) (most : Nat) : Gen (List Char) := return (text.drop (← below text.length)).take (← below (most + 1))

/-- A character that is near one in the text, so mostly from the same script. -/
def near (text : List Char) : Gen Char := do
  let c := text[← below text.length]?.getD 'a'
  return Char.ofNat (c.toNat + (← below 64) - 32)

/-- One of two texts, or something in between. -/
def blended (a b : List Char) : Gen (List Char) := do
  let place ← below (a.length + 1)
  let (front, behind) := (a.take place, a.drop place)
  match ← below 9 with
  | 0 | 1 => return a
  | 2 => return b
  | 3 => return front ++ (← partOf b 6) ++ behind
  | 4 => return front ++ behind.drop (← below 4)
  | 5 => return front ++ [← near (a ++ b)] ++ behind
  | 6 => return front ++ [← near (a ++ b)] ++ behind.drop 1
  | 7 => return front ++ (← partOf a 3) ++ behind
  | _ => return front ++ b.drop (← below (b.length + 1))

partial def mixed (one other : Json) : Gen Json := do
  match one, other with
  | .str a, .str b => return .str (String.ofList (← blended a.toList b.toList))
  | .list a, .list b =>
    let items ← a.zipIdx.mapM fun (item, i) => do
      if ← chance 40 then mixed item (((b.drop i).head?.or b.head?).getD item) else return item
    match ← below 6 with
    | 0 => return .list (items.drop 1 ++ b.take 1)
    | 1 => return .list (items ++ b.take (← below 4))
    | _ => return .list items
  | .obj a, .obj b =>
    return .obj (← a.zipIdx.mapM fun ((name, item), i) => return (name, ← mixed item (((b.drop i).head?.map (·.2)).getD item)))
  | _, _ => return if ← chance 80 then one else other

/-- The arguments come from two calls of the same function, and most of the texts are changed. -/
def fresh (pool : Pool) : Gen Json := do
  let (f, calls) := (pool[← below pool.size]?).getD ("", #[])
  let (one, other) := ((calls[← below calls.size]?).getD [], (calls[← below calls.size]?).getD [])
  let args ← (one.zip (other ++ one.drop other.length)).mapM fun (a, b) => mixed a b
  return .list (.str f :: args)

/-! ## Output -/

partial def lines (input : IO.FS.Stream) (f : α → String → IO α) (a : α) : IO α := do
  let line ← input.getLine
  if line.isEmpty then return a else lines input f (← f a line)

def callIn (line : String) : IO (String × List Json) := do
  if let .value entry := Json.read line then
    if let some (.list [.str call]) := entry.get "args" then
      if let .value (.list (.str f :: args)) := Json.read call then return (f, args)
  throw (IO.userError s!"this isn't a recorded call: {line}")

def main (options : List String) : IO Unit := do
  let (input, out) := (← IO.getStdin, ← IO.getStdout)
  let lines {α : Type} (f : α → String → IO α) (a : α) : IO α := lines input f a
  match options with
  | [] => lines (fun _ line => out.putStrLn (Texts.answer line)) ()
  | ["again"] => lines (fun _ line => do let (f, args) ← callIn line; out.putStrLn (recorded (.list (.str f :: args)))) ()
  | _ =>
    let [seed, count] := options.filterMap (·.toNat?) | throw (IO.userError "usage: [again | <seed> <count>]")
    -- New ones of these would take minutes.
    let once := ["long", "tables", "neighbours"]
    let pool ← lines (fun (pool : Pool) line => return let (f, args) := (← callIn line); if once.contains f then pool else pool.add f args) #[]
    let mut state := seed
    for _ in [0:count] do
      let (call, next) := (fresh pool).run state
      state := next
      out.putStrLn (recorded call)
