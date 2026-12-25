import Decorum
import Conformance.Lines
import Conformance.Random
import Conformance.Scenes

/-!
# Random conversations, as JSON lines

`lake exe traces <seed> <agents> <steps>` makes up agents and events and runs `Decorum.step`. A rendered core
has to reach exactly the same states. Every line is one of

* `{"kind":"agent","agent":…,"problems":…}`: a new conversation starts,
* `{"kind":"resume","agent":…}`: the same conversation continues with another version of its agent,
* `{"kind":"step","now":…,"event":…,"state":…,"missing":…,"pending":…}`: one step.

First come some large agents whose facts need each other in many ways, with a user who answers everything, and the conversations in
`Scenes.lean`. All other agents are random. Their events are chosen by looking at the state, so that most of them make sense. The rest are
noise: ids that don't exist, notes about unknown facts, results that come twice.
-/

open Decorum hiding Json
open Conformance Conformance.Random
open Lean (Json)

deriving instance Inhabited for Trust, Reading

/-! ## Small sets of values, so that the same ones often occur twice, including all the awkward ones -/

def texts : List String :=
  ["", "", "", "0", "né", "日本", "😀 x", "forty two", "$&", "a\nb", "\"q\"", "{x}", "ok", "İ"]
def datas : List String := ["\"\"", "0", "null", "1", "\"é\"", "true", "false", "[]"]
def words : List String := ["yes", "no", "né", "ß", "日本", "😀", "i\u0307", "a", "aa", "0", "42"]

def number : Gen (Option Int) := maybe? 60 (one [0, 0, 1, -1, 2, 10, 9007199254740991])
/-- Texts in other languages, sometimes in one that the agent doesn't speak. -/
def also : Gen (List Rendering) := many 2 (return { language := ← one datas, text := ← one texts })
def item : Gen Item :=
  return { data := ← one datas, text := ← one texts, number := ← number, also := ← also }
def value : Gen Value :=
  return { data := ← one datas, text := ← one texts, number := ← number, items := [], also := ← also }
/-- A value from the application. Sometimes it's a list, whose texts are all different. -/
def supplied : Gen Value := do
  let v := { (← value) with note := ← if ← chance 20 then one texts else pure "" }
  if ← chance 60 then return v
  let mut items := []
  for _ in [0:← below 5] do
    let i ← item
    unless items.any (·.text == i.text) do items := i :: items
  return { v with items := items }

def utterance : Gen String :=
  return " ".intercalate ((← one words) :: (← many 4 (one words)))

/-! ## Agents -/

def names : List String := ["a", "b", "né", "日本", "😀", "f", "g", "h", "", "k", "l", "m"]

def test : Gen Test := do
  match ← below 10 with
  | 0 => return .is (← one datas)
  | 1 => return .isNot (← one datas)
  | 2 => return .atMost (← one [0, 1, -1])
  | 3 => return .atLeast (← one [0, 1, -1])
  | 4 | 5 => return .known
  | _ => return .holds

def lineOf (from_ : List String) (values : Nat) : Gen Line :=
  many 4 do
    if ← chance values then return .value (← many 1 (oneOf from_ (one names)))
    else return .words (← one texts)

/-- Application code, with every combination of its options. -/
def work (act : Bool) (wait done : Line) (changes : Option (List String)) : Gen How :=
  return .run { act := act, wait := wait, done := done, changes := changes
                unsure := ← if act then many 1 (return .words (← one texts)) else pure []
                tries := ← maybe? 40 (below 4), limit := ← maybe? 30 (one [1, 30, 3000, 60000])
                away := act && (← chance 10), whatIf := !(← chance 10) }

/-- Any fact at all; most agents made of these have problems. -/
def wildFact (all : List String) (name : String) : Gen Fact := do
  let any := do if ← chance 90 then oneOf all (one names) else one names
  let need : Gen Need := return { fact := ← any, trust := ← one [.assumed, .heard, .verified], test := ← test }
  let needs ← many 2 (many 2 (many 2 need))
  let line := lineOf all 50
  let how : How ← match ← below 10 with
    | 8 => pure .watch
    | 0 => pure .ask
    | 1 => pure .infer
    | 2 => pure (.pick (← any))
    | 3 | 4 => work (← chance 50) (← line) (← line) (← maybe? 50 (many 2 any))
    | 5 => pure (.say (← line))
    | 6 => pure (.confirm (← line) (← chance 50))
    | 7 => pure (.know (← one texts))
    | _ => pure .given
  return { name := name, about := ← one texts, how := how, needs := needs,
           lasts := ← maybe? 20 (one [0, 10, 20000]), secret := ← chance 20
           optional := ← maybe? 15 (one texts), unasked := ← chance 10, slow := ← chance 20 }

/-- The highest trust that a fact of this kind can have. -/
def trustOf (f : Fact) : Gen Trust := do
  match f.best with
  | .assumed => return .assumed
  | .heard => one [.assumed, .heard, .heard, .heard]
  | .verified => one [.assumed, .heard, .heard, .verified]

/-- A fact that can be learned, given the ones before it. -/
def tameFacts (before : List Fact) (name : String) : Gen (List Fact) := do
  let usable := before.filter fun f => match f.how with | .know _ => false | _ => true
  let need : Gen (Option Need) := do
    match usable[← below usable.length]? with
    | none => return none
    | some f =>
      return some { fact := f.name, trust := ← trustOf f, test := ← if ← chance 35 then test else pure .holds }
  let way : Gen Way := return (← need).toList ++ (← if ← chance 40 then need else pure none).toList
  let group : Gen (List Way) := do
    if ← chance 75 then return (← need).toList.map fun n => [n]
    return (← way) :: (← way) :: (← if ← chance 20 then way else pure []) :: []
  let needs := ((← many 3 group).map fun g => g.filter fun w => !w.isEmpty).filter fun g => !g.isEmpty
  let sure := needs.filterMap fun g => match g with | [[n]] => some n.fact | _ => none
  let line (extra : List String) : Gen Line := do
    if (sure ++ extra).isEmpty then return [.words (← one texts)] else lineOf (sure ++ extra) 50
  let asks := needs.flatten.flatten.filterMap fun n => match (before.find? fun f => f.name == n.fact).map Fact.how with
    | some .ask | some (.pick _) => some n.fact
    | _ => none
  let base : Fact := { name := name, about := ← one texts, how := .ask, needs := needs,
                       lasts := ← maybe? 15 (one [10, 5000, 60000]), secret := ← chance 15, chosen := ← chance 30 }
  let lists := before.filter fun f => match f.how with | .run _ | .given => true | _ => false
  let optional ← maybe? 30 (one ["nothing", "né", "none"])
  let open_ : Fact := { base with optional := optional, unasked := optional.isSome && (← chance 30), slow := ← chance 20 }
  match ← below 14 with
  | 0 | 1 => return [open_]
  | 13 => return [{ base with how := .watch, needs := [] }]
  | 2 => return [{ open_ with how := .infer }]
  | 3 | 12 => match lists[← below lists.length]? with
    | some l => return [{ base with how := .pick l.name }]
    | none => return [{ base with how := .given, needs := [] }]
  | 4 => return [{ base with how := .given, needs := [] }]
  | 5 => return [{ base with how := .know (← one texts) }]
  | 6 | 7 =>
    return [{ base with how := ← work false (← line []) [] none }]
  | 8 => return [{ base with how := .say ((← line []) ++ [.words "."]) }]
  | _ =>
    -- An act, usually with a question that needs a yes.
    let changes ← maybe? 50 (some? 40 (before.map (·.name)))
    let done ← if ← chance 80 then line [name] else pure []
    let how ← work true (← line []) done changes
    if ← chance 25 then return [{ base with how := how }]
    let question := (← if ← chance 50 then line [] else pure []) ++ asks.map (fun n => Piece.value [n])
      ++ (if ← chance 60 then [Piece.words "?"] else [])
    let question := if question.isEmpty then [Piece.words "Shall I?"] else question
    let agreed : Fact :=
      { name := name ++ "Agreed", about := "yes", how := .confirm question (← chance 25), needs := needs }
    let trust ← one [Trust.heard, .heard, .heard, .verified]
    return [agreed, { base with how := how, needs := needs ++ [[[{ fact := agreed.name, trust := trust }]]] }]

def pace : Gen Pace :=
  return { first := ← one [0, 800, 5], again := ← one [0, 6000, 7], limit := ← one [15000, 15000, 30, 1, 0],
           quiet := ← one [0, 9000, 9000, 20], nudges := ← below 3, watch := ← one [0, 5, 1500, 1500] }

/-- Lines for some facts in another language, for when `language` has this value. A translation that leaves a
value out of a question is a problem that the check has to find, so sometimes one does. -/
def tongue (facts : List Fact) : Gen Tongue := do
  let other (line : Line) : Gen Line := do
    if ← chance 30 then return []
    if ← chance 10 then return [.words (← one texts)]
    return .words (← one texts) :: line
  let wording (f : Fact) : Gen Wording := do
    match f.how with
    | .run w => return { fact := f.name, wait := ← other w.wait, done := ← other w.done, unsure := ← other w.unsure }
    | .say l | .confirm l _ => return { fact := f.name, line := ← other l }
    | _ => return { fact := f.name, blank := ← maybe? 60 (one ["nada", "né", ""]) }
  return { language := ← one datas, opening := ← one texts, fillers := ← many 2 (one texts)
           fallback := ← one ["", "¿Cómo?"], lines := ← (← some? 70 facts).mapM wording }

def agent : Gen Agent := do
  let wild ← chance 20
  let facts ← if wild then do
      let mut all := []
      for _ in [0:1 + (← below 8)] do all := (← one names) :: all
      all.mapM (wildFact all)
    else do
      let mut facts : List Fact := []
      for name in names.take (3 + (← below 8)) do facts := facts ++ (← tameFacts facts name)
      pure facts
  let all := facts.map (·.name)
  let goals := (facts.filter fun f => match f.how with | .run _ | .say _ => true | _ => false).map (·.name)
  let stray ← if wild then many 1 (one names) else pure []
  let plain := (facts.filter fun f => !f.secret).map (·.name)
  let language ← maybe? 30 (oneOf (if wild then all else plain) (one names))
  let tongues ← if language.isSome || (← chance 2) then many 3 (tongue facts) else pure []
  return { role := ← one texts, opening := ← one texts, facts := facts
           can := (← some? 85 goals) ++ (← some? 15 all) ++ stray
           always := (← some? 25 all) ++ stray
           guidance := ← many 2 (one texts), human := ← chance 50, bare := ← chance 50, pace := ← pace
           fillers := ← many 3 (one texts), fallback := ← one ["", "Pardon? é", "Again?"]
           language := language, tongues := tongues }

/-- The next version of an agent: a fact is gone, or has become something else. -/
def revise (a : Agent) (s : State) : Gen Agent := do
  let all := a.facts.map (·.name)
  let busy := (s.question.toList.map (·.fact)) ++ s.runs.map (·.fact)
  let i := (all.findIdx? (· == (← oneOf busy (one names)))).getD (← below all.length)
  let other ← wildFact all ""
  -- A `pick` could make the needs circular.
  let how := match other.how with | .pick _ => .infer | how => how
  let gone ← chance 50
  return { a with facts := a.facts.zipIdx.filterMap fun (f, j) =>
    if j != i then some f else if gone then none else some { f with how := how, lasts := other.lasts } }

/-! ## Events -/

/-- A quote from the user's words: the last ones, earlier ones, or something they never said. -/
def quote (s : State) : Gen String := do
  let said := (s.talk.filter fun t => t.who == .person && !t.plain.isEmpty).map (·.plain)
  match ← below 10 with
  | 0 => one ["", "x", "yes no", " "]
  | 1 => one words
  | 2 | 3 => oneOf said (one words)
  | _ => match said.getLast? with
    | some plain => if ← chance 50 then return plain else oneOf (plain.splitOn " ") (one words)
    | none => one words

def note (a : Agent) (s : State) : Gen Note := do
  let notable := a.facts.filter fun f => match f.how with | .ask | .infer | .pick _ => true | _ => false
  let name ← match ← below 10 with
    | 0 => oneOf (a.facts.map (·.name)) (one names)
    | 1 | 2 | 3 => oneOf (notable.map (·.name)) (one names)
    | _ => oneOf (missing a s) (oneOf (notable.map (·.name)) (one names))
  let v ← supplied
  let v ← match (a.find name).map Fact.how with
    | some (.pick list) => do
      let items := ((look s.known list).map fun k => k.value.items).getD []
      pure { v with text := ← if ← chance 90 then oneOf (items.map (·.text)) (one texts) else one texts }
    | _ => pure v
  return { fact := name, value := v, quote := ← quote s }

/-- Something that the user can ask for, or has already asked for. -/
def wish (a : Agent) (s : State) : Gen String := do
  match ← below 20 with
  | 0 => one names
  | n => oneOf (if n < 7 then s.wants else a.can) (one names)

/-- What the check for `watch` facts might report. -/
def signs (a : Agent) (s : State) : Gen (List Note) := do
  let watched := (a.facts.filter Fact.watched).map (·.name)
  if ← chance 40 then return []
  many 2 do return { (← note a s) with fact := ← if ← chance 90 then oneOf watched (one names) else one names }

def notes (a : Agent) (s : State) : Gen Notes := do
  let lookups := (a.facts.filter fun f => f.work.isSome && !f.acts).map (·.name)
  let suppose : Gen Suppose := return {
    fact := ← if ← chance 80 then oneOf lookups (one names) else oneOf (a.facts.map (·.name)) (one names)
    given := ← many 3 (note a s) }
  return {
    facts := ← many 4 (note a s)
    want := ← if ← chance (if s.wants.isEmpty then 85 else 20) then many 2 (wish a s) else pure []
    drop := ← if ← chance 6 then many 2 (oneOf s.wants (one names)) else pure []
    asked := ← match ← below 3 with
      | 0 => some? 60 (missing a s)
      | 1 => some? 30 (a.facts.map (·.name))
      | _ => many 1 (one names)
    without := ← do
      let names ← match ← below 4 with
        | 0 => some? 60 (missing a s)
        | 1 => many 1 (one names)
        | _ => pure []
      names.mapM fun name => return { fact := name, quote := ← quote s }
    suppose := ← if ← chance 20 then many 2 suppose else pure []
    wait := ← chance 8, human := ← chance 3, bye := ← if ← chance 6 then some <$> quote s else pure none
    faults := ← if ← chance 8 then many 2 (one texts) else pure [] }

def outcome : Gen Outcome := do
  match ← below 10 with
  | 0 | 1 => do
    let tell ← if ← chance 30 then one texts else pure ""
    let stale ← if ← chance 30 then many 2 (one names) else pure []
    return .no (← one texts) tell stale (← chance 30)
  | 2 => return .broke (← one texts)
  | _ => return .ok (← supplied)

def anyId (s : State) : Gen Nat := below (s.nextId + 2)

def said (s : State) : Gen Event := do
  let plain ← match s.thought.bind (·.guess) with
    | some guess => if ← chance 75 then pure guess else utterance
    | none => if ← chance 6 then pure "" else utterance
  let asked := (s.question.map (·.turn)).toList
  let seen ← if ← chance 15 then some <$> (if ← chance 60 then oneOf asked (anyId s) else anyId s) else pure none
  return .said (plain ++ (← one ["", "!", "…"])) plain seen

/-- Something the model, the host or the application might report at this moment. -/
def likely (a : Agent) (s : State) : Gen (List Event) := do
  let mut out := []
  if let some t := s.thought then
    unless t.noted do
      out := out ++ [.spoke t.id (← one texts), .noted t.id (← notes a s), .noted t.id (← notes a s)]
    out := out ++ [.thought t.id]
    if ← chance 10 then out := out ++ [.lost t.id (← chance 30)]
    if t.question.isSome && t.reading.isNone then
      let r ← one [Reading.yes, .yes, .yes, .no, .other]
      out := out ++ [.read t.id r, .read t.id r]
    if t.guess.isSome then out := out ++ [← said s, ← said s, .maybe "x" (t.guess.getD "")]
  for t in s.talk.filter (·.hearing == .saying) do
    let part := String.ofList (t.text.toList.take (1 + (← below t.text.length)))
    out := out ++ [.heard t.id, .heard t.id]
    if s.person || (← chance (if t.line.isSome then 40 else 15)) then out := out ++ [.cut t.id part, .cut t.id (if ← chance 50 then t.text else "")]
  for w in s.lookouts do out := out ++ [.sensed w.id (← signs a s), .sensed w.id (← signs a s)]
  for r in s.runs do out := out ++ [.ran r.id (← outcome)]
  if let some q := s.question then
    out := out ++ [.pressed (← chance 70) q.turn]
    unless q.replied s do out := out ++ [← said s, ← said s]
  if s.person then out := out ++ [← said s, ← said s]
  return out

def noise (a : Agent) (s : State) : Gen Event := do
  match ← below 15 with
  | 13 => return .sensed (← anyId s) (← signs a s)
  | 0 => return .speaking
  | 1 => do
    let plain ← if ← chance 10 then pure "" else utterance
    return .maybe (plain ++ "?") plain
  | 2 => return .pressed (← chance 50) (← anyId s)
  | 3 => return .heard (← anyId s)
  | 4 => return .cut (← anyId s) (← one texts)
  | 5 => return .spoke (← anyId s) (← one texts)
  | 6 => return .read (← anyId s) (← one [.yes, .no, .other])
  | 7 => return .noted (← anyId s) (← notes a s)
  | 8 => return .thought (← anyId s)
  | 9 => return .lost (← anyId s) (← chance 30)
  | 10 => return .ran (← anyId s) (← outcome)
  | 11 =>
    let name ← if ← chance 80 then oneOf (a.facts.map (·.name)) (one names) else one names
    return .told name (← maybe? 60 supplied)
  | 12 => do
    match ← below 10 with
    | 0 => return .gone (← chance 20)
    | 2 | 3 | 4 => return .resumed
    | 1 => return .finish (← one texts)
    | _ => return .begin
  | _ => return .tick

def event (a : Agent) (s : State) : Gen Event := do
  let givens := a.facts.filter fun f => f.how == .given && (look s.known f.name).isNone
  if !givens.isEmpty && (← chance 40) then
    return .told ((← oneOf (givens.map (·.name)) (pure ""))) (some (← supplied))
  -- Sometimes the user leaves at an arbitrary point.
  if (← below 150) == 0 then return .gone false
  match ← below 20 with
  | 0 | 1 => noise a s
  | 2 | 3 => said s
  | 4 => return .speaking
  | 5 => do
    let plain ← utterance
    return .maybe plain plain
  | 6 | 7 => return .tick
  | _ => oneOf (← likely a s) (do if ← chance 60 then said s else return .tick)

/-- Usually only a few milliseconds pass. A tick usually comes when the engine asked to be woken. -/
def later (s : State) (now : Nat) (e : Event) : Gen Nat := do
  let alarm := (s.out.filterMap fun x => match x with | .wake t => some t | _ => none).head?.getD now
  match e, ← below 20 with
  | .tick, n => return if n < 16 then max now alarm else now + n * 400
  | _, 0 => return now + (← one [5, 900, 7000, 16000])
  | _, 1 | _, 2 => return now
  | _, n => return now + n

/-! ## Large agents

If two facts both need two others, which both need two more, the number of paths doubles with every layer. An engine
that follows each of them takes seconds for a step. The last agent has as many facts in a row as the check allows, so
a language that runs out of stack fails here. -/

/-- `deep` layers with `wide` facts each. `needs` says what the facts of a layer need, given the names in the one below
it and their own position. The facts of the lowest layer are asked for. -/
def layers (deep wide : Nat) (how : How) (needs : List String → Nat → List (List Way)) : List Fact :=
  let name (layer i : Nat) := s!"f{layer}x{i}"
  (List.range deep).flatMap fun layer => (List.range wide).map fun i =>
    if layer == 0 then { name := name layer i, about := "a", how := .ask }
    else { name := name layer i, about := "a", how := how,
           needs := needs ((List.range wide).map (name (layer - 1))) i }

def needsAll (names : List String) : List (List Way) := names.map fun n => [[{ fact := n }]]

/-- In a row, each needing the `back` facts before it. -/
def row (count back : Nat) (how : How) : List Fact :=
  (List.range count).map fun i =>
    { name := s!"f{i}", about := "a", how := if i < back then .ask else how
      needs := if i < back then [] else needsAll ((List.range back).map fun j => s!"f{i - 1 - j}") }

def tangled : List Agent :=
  let lookup : How := .run {}
  let named (facts : List Fact) (goal : String) : Agent := { role := "r", fallback := "Sorry?", facts := facts, can := [goal] }
  let below := needsAll ["f18x0", "f18x1"]
  let either (names : List String) (_ : Nat) : List (List Way) := [names.map fun n => [{ fact := n }]]
  let pairs (names : List String) (_ : Nat) : List (List Way) :=
    match names with
    | [a, b, c, d] => [[[{ fact := a }, { fact := b }], [{ fact := c }, { fact := d }]], [[{ fact := b }], [{ fact := c }]]]
    | _ => []
  let conditions (names : List String) (i : Nat) : List (List Way) :=
    match names with
    | [a, b] =>
      if i == 0 then [[[{ fact := a, test := .is "1" }]], [[{ fact := b, test := .atMost 10000 }]]]
      else [[[{ fact := a, test := .is "2" }], [{ fact := b, test := .known }]], [[{ fact := b }]]]
    | _ => []
  [ named (layers 19 2 lookup (fun names _ => needsAll names) ++ [
      { name := "agreed", about := "a", how := .confirm [.words "Shall I?"] false, needs := below },
      { name := "goal", about := "a", how := .run { act := true }, needs := below ++ needsAll ["agreed"] }]) "goal",
    named (row 40 2 lookup).reverse "f39",
    named (layers 20 2 .ask either) "f19x0",
    named (layers 10 4 lookup pairs) "f9x0",
    named (layers 10 4 .ask pairs) "f9x0",
    named (layers 20 2 lookup conditions) "f19x0",
    named (row 100 1 .ask) "f99" ]

/-- What happens next if the user answers everything and everything works. `none` if there's nothing left to do. -/
def smoothly (a : Agent) (s : State) : Option Event :=
  let one : Value := { data := "1", text := "1", number := some 10000 }
  let left := missing a s
  match s.runs, s.thought, s.talk.find? fun t => t.hearing == .saying with
  | r :: _, _, _ => some (.ran r.id (.ok one))
  | _, some t, _ =>
    if !t.noted then
      some (.noted t.id { want := a.can, asked := left, facts := left.map fun x => { fact := x, value := one, quote := "one" } })
    else if t.question.isSome && t.reading.isNone then some (.read t.id .yes)
    else some (.thought t.id)
  | _, _, some t => some (.heard t.id)
  | _, _, none => if s.known.isEmpty || !left.isEmpty || s.question.isSome then some (.said "one" "one" none) else none

/-! ## Output -/

def main (args : List String) : IO Unit := do
  let [seed, agents, steps] := (args.filterMap (·.toNat?)) | throw (IO.userError "usage: <seed> <agents> <steps>")
  let out ← IO.getStdout
  let say (j : Json) : IO Unit := out.putStrLn j.compress
  for a in tangled do
    say (started a)
    let mut s : State := {}
    let mut now := 1000
    for _ in [0:steps] do
      let some e := if now == 1000 then some .begin else smoothly a s | break
      now := now + 10
      s := step a now e s
      say (stepped a now e s)
  for scene in scenes do
    say (started scene.agent)
    let mut a := scene.agent
    let mut s : State := {}
    let mut now := 1000
    for cue in scene.cues do
      match cue with
      | .revise next =>
        a := next
        say (resumed a)
      | .happens after event =>
        let e := event s
        now := now + after
        s := step a now e s
        say (stepped a now e s)
  let mut g := seed
  for _ in [0:agents] do
    let (first, g') := agent.run g
    g := g'
    let mut a := first
    say (started a)
    let mut s : State := {}
    let mut now := 1000
    for _ in [0:steps] do
      let (next, g₁) := (maybe? 1 (revise a s)).run g
      g := g₁
      if let some next := next then
        a := next
        say (resumed a)
      let ((now', e), g') := (do let e ← event a s; return (← later s now e, e) : Gen _).run g
      g := g'
      now := now'
      s := step a now e s
      say (stepped a now e s)
      -- A few more steps after the end, to check that nothing more happens.
      if s.over && (← pure (now % 4 == 0)) then break
