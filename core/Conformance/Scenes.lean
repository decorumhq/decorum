import Decorum

/-!
# Scenes for rules that random conversations don't get to

Each scene is a short conversation that's written down event by event. The comment above it names the rules that it's for. A mistake in one of
them changes a state, or what the model is told.
-/

namespace Conformance
open Decorum

/-- What happens next in a scene. The event can look at the state, because that has the ids. -/
inductive Cue
  | happens (after : Nat) (event : State → Event)
  /-- The conversation goes on with another version of the agent. -/
  | revise (agent : Agent)

structure Scene where
  agent : Agent
  cues : List Cue

namespace Scene

def thing (text : String) : Value := { data := "\"" ++ text ++ "\"", text := text }
def listOf (texts : List String) : Value :=
  { data := toString texts, text := "", items := texts.map fun text => { data := "\"" ++ text ++ "\"", text := text } }

def says (text : String) : Cue := .happens 10 fun _ => .said text text none
def call (s : State) : Nat := (s.thought.map fun t => t.id).getD 0
def notes (n : Notes) : Cue := .happens 10 fun s => .noted (call s) n
/-- The model notes one value, with the user's words for it. -/
def note (fact text quote : String) (want : List String := []) : Cue :=
  notes { facts := [{ fact := fact, value := thing text, quote := quote }], want := want }
def done : Cue := .happens 10 fun s => .thought (call s)
def words (text : String) : Cue := .happens 10 fun s => .spoke (call s) text
def reads (reading : Reading) : Cue := .happens 10 fun s => .read (call s) reading
def ran (outcome : Outcome) : Cue := .happens 100 fun s => .ran ((s.runs.head?.map fun r => r.id).getD 0) outcome
def finds (value : Value) : Cue := ran (.ok value)
/-- The user hears everything that has been said so far. -/
def hears : Cue := .happens 500 fun s => .heard (((s.talk.filter fun t => t.hearing == .saying).getLast?.map fun t => t.id).getD 0)
def waits (time : Nat) : Cue := .happens time fun _ => .tick
def supplies (fact : String) (value : Value) : Cue := .happens 10 fun _ => .told fact (some value)

def need (names : List String) : List (List Way) := names.map fun n => [[{ fact := n }]]
def fact (name : String) (how : How) (needs : List String := []) : Fact := { name, about := name, how, needs := need needs }
def seller (facts : List Fact) (can : List String) (always : List String := []) : Agent :=
  { role := "You sell tickets.", opening := "Hi.", fallback := "Sorry?", facts, can, always }

/-- A lookup that runs for something in `always`: `Agent.quiet` and `Fact.shows`. The model is only called for the result if the user could
ask for something that needs it, or if something else that they see does. -/
def background : List Scene :=
  let facts (more : List Fact) : List Fact :=
    [fact "day" .ask, fact "weather" (.run {}) ["day"], fact "log" (.run { act := true }) ["weather"],
     fact "price" (.run {}) ["day"]] ++ more
  let cues (change : List Cue) : List Cue := [says "monday", note "day" "monday" "monday", done] ++ change ++ [finds (thing "rain"), waits 10]
  let first := seller (facts []) ["price"] ["log"]
  let shown := seller (facts [fact "outlook" (.run {}) ["weather"]]) ["price", "outlook"] ["log"]
  [ { agent := first, cues := cues [] },
    { agent := shown, cues := cues [] },
    { agent := seller (facts [fact "outlook" (.run {}) ["weather"]]) ["price"] ["log", "outlook"], cues := cues [] },
    { agent := seller (facts [fact "rules" (.know "Bring a coat.") ["weather"]]) ["price"] ["log"], cues := cues [] },
    -- While the lookup runs, a new version of the agent comes that no longer needs it, or no longer has it.
    { agent := shown, cues := cues [.revise (seller (facts [fact "count" (.run { act := true }) ["price"]]) ["price"] ["count"])] },
    { agent := shown, cues := cues [.revise (seller [fact "day" .ask, fact "price" (.run {}) ["day"]] ["price"] ["weather"])] } ]

/-- Application code turns down what the user gave: `State.saidBefore`, `State.turnedDown` and `turnedDownLine`. The user speaks first, so
their words are the first turn. -/
def turnedDown : List Scene :=
  let seat := seller [fact "seat" .ask, fact "price" (.run {}) ["seat"], fact "weather" (.run {})] ["price", "weather"]
  let start (tell : String) : List Cue :=
    [says "row two", note "seat" "2" "row two" ["price"], done, ran (.no "row two is taken" tell ["seat"] false)]
  [ { agent := seat, cues := start "It's taken." ++ [note "seat" "2" "row two", done, hears] ++
        [says "what is the weather", notes { want := ["weather"] }, done, finds (thing "rain"), words "Rain. Which seat?", done, hears] ++
        [says "row two again please", note "seat" "2" "row two again", done] },
    { agent := seat, cues := start "" ++ [words "Row two is taken.", done, hears] } ]

/-- Words from before an act: `Fact.used` and `recalls`. -/
def older : List Scene :=
  let sell (changes : Option (List String)) : Agent :=
    seller [fact "film" .ask, fact "snack" .ask, fact "agreed" (.confirm [.words "Buy ", .value ["film"], .words "?"] false) ["film"],
      fact "buy" (.run { act := true, done := [.words "Bought."], changes := changes }) ["film", "agreed"], fact "order" (.run {}) ["snack"]]
      ["buy", "order"]
  let bought : List Cue := [says "dune with nuts or an apple and later alien",
    notes { facts := [{ fact := "film", value := thing "dune", quote := "dune" }, { fact := "snack", value := thing "nuts", quote := "nuts" }], want := ["buy"] },
    done, hears, says "yes", reads .yes, done, finds (thing "42"), hears]
  let next (fact text quote want : String) : List Cue := [says "the other thing now", note fact text quote [want], done]
  [ { agent := sell none, cues := bought ++ next "film" "alien" "alien" "buy" ++ [says "alien", note "film" "alien" "alien", done]
        ++ next "film" "dune" "dune" "buy" },
    { agent := sell (some ["snack"]), cues := bought ++ next "snack" "nuts" "nuts" "order" ++ next "snack" "apple" "an apple" "order" } ]

/-- What the model is told about a choice that's missing: `recalls`. -/
def choices : List Scene :=
  let sell (seat : Fact) (seats : How) (changes : Option (List String)) : Agent :=
    seller [fact "day" .ask, fact "seats" seats (if seats == .given then [] else ["day"]), seat, fact "check" (.run {}) ["seat"],
      fact "agreed" (.confirm [.words "Take ", .value ["seat"], .words "?"] false) ["seat"],
      fact "take" (.run { act := true, done := [.words "Done."], changes := changes }) ["seat", "agreed"]] ["take", "check"]
  let seat := fact "seat" (.pick "seats") ["day"]
  let looked := sell seat (.run {}) none
  let seats := listOf ["front", "back"]
  let start (want : String) : List Cue := [says "monday in front", note "day" "monday" "monday" [want], done]
  let picks : List Cue := [note "seat" "front" "front", done]
  [ -- Nothing speaks against the older words. Then the day changes.
    { agent := looked, cues := start "take" ++ [finds seats] ++ picks ++ [hears] ++
        [says "no tuesday", reads .other, note "day" "tuesday" "tuesday", done, finds seats] },
    { agent := sell { seat with lasts := some 60000 } (.run {}) none, cues := start "take" ++ [finds seats] },
    -- The seat has been used, and then there's a new list.
    { agent := sell seat .given (some []), cues := supplies "seats" seats :: start "take" ++ picks ++
        [hears, says "yes", reads .yes, done, finds (thing "42"), hears, says "one more"] ++ [notes { want := ["take"] }, done, notes { want := ["take"] }] ++
        [supplies "seats" (listOf ["left", "back"]), done] },
    -- Application code turns it down.
    { agent := looked, cues := start "check" ++ [finds seats] ++ picks ++ [ran (.no "it is broken" "It's broken." ["seat"] false)] } ]

/-- A lookup takes too long, after the model has said something: `overdue`. -/
def slow : List Scene :=
  [{ agent := seller [fact "seat" .ask, fact "price" (.run { limit := some 3000 }) ["seat"]] ["price"]
     cues := [says "row two", words "One moment.", note "seat" "2" "row two" ["price"], done, hears, waits 3000] }]

/-- Problems that the check has to find: a limit of 0, and a line with alternatives that may all be unknown. -/
def faulty : List Scene :=
  let either (names : List String) : List (List Way) := [names.map fun n => [{ fact := n }]]
  [{ agent := seller [fact "name" .ask, fact "number" .ask, fact "code" .ask, fact "price" (.run { limit := some 0, wait := [.value ["name", "code"], .value ["name", "number"]] }),
      { fact "greeting" (.say [.value ["name", "number"], .value ["name", "code"]]) with needs := either ["name", "number"] }] ["price", "greeting"], cues := [] }]

end Scene

def scenes : List Scene :=
  Scene.background ++ Scene.turnedDown ++ Scene.older ++ Scene.choices ++ Scene.slow ++ Scene.faulty

end Conformance
