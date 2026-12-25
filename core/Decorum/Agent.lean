import Decorum.Order

/-!
# What an agent is

An agent is a list of facts. Each fact says how the engine gets its value and what it `needs` first. There is
nothing else to configure about the flow of a conversation: the engine starts from what the user wants and
works backwards through the needs to find the next step, the way `make` works backwards from a target.
-/

namespace Decorum

/-- A time or a duration in milliseconds. The core has no clock: the host passes the current time with every
event. -/
abbrev Time := Nat

/-! ## Values -/

/-- The text of a value in one of the agent's other languages. -/
structure Rendering where
  /-- The `data` of the language, as in `Tongue`. -/
  language : String
  text : String
deriving Repr, DecidableEq

/-- The text for the language `tongue`. `none` stands for the agent's first language. If there is no text for
`tongue`, this returns the one in the first language. -/
def Rendering.pick (tongue : Option String) (text : String) (also : List Rendering) : String :=
  ((tongue.bind fun l => also.find? fun r => r.language == l).map fun r => r.text).getD text

/-- An item of a list that the user can choose from. All items of a list have different texts. -/
structure Item where
  /-- The value that application code receives, as JSON text. The core only compares it for equality and never
  parses it. -/
  data : String
  /-- The text that is said to the user and shown to the model. -/
  text : String
  /-- The number in ten-thousandths, if the value is one. This makes `atMost` and `atLeast` exact. -/
  number : Option Int := none
  /-- The text in the agent's other languages, where it differs. -/
  also : List Rendering := []
deriving Repr, DecidableEq

structure Value where
  /-- The value that application code receives, as JSON text. The core only compares it for equality and never
  parses it. -/
  data : String
  /-- The text that is said to the user and shown to the model. -/
  text : String
  /-- The number in ten-thousandths, if the value is one. This makes `atMost` and `atLeast` exact. -/
  number : Option Int := none
  /-- The items to choose from, if the value is a list for a `pick`. -/
  items : List Item := []
  /-- A remark for the model, such as "there are more on other days". The engine never says it. -/
  note : String := ""
  /-- The text in the agent's other languages, where it differs. -/
  also : List Rendering := []
deriving Repr, DecidableEq

def Item.textIn (i : Item) (tongue : Option String) : String := Rendering.pick tongue i.text i.also
def Value.textIn (v : Value) (tongue : Option String) : String := Rendering.pick tongue v.text v.also

/-- Whether `text` is the text of this value in any of the languages. -/
def Value.reads (v : Value) (text : String) : Bool := v.text == text || v.also.any fun r => r.text == text

/-- The value of a fact that the user has left out. Application code gets `null`, and lines contain `text`. -/
def Value.nothing (text : String) : Value := { data := "null", text := text }

def Value.isNothing (v : Value) : Bool := v.data == "null"

/-- The value of a `watch` fact as long as nothing has been found. -/
def Value.unseen : Value := { data := "false", text := "no" }

def Item.value (i : Item) : Value := { data := i.data, text := i.text, number := i.number, also := i.also }

/-- How far a value can be trusted. Nothing the model does can make a value `verified`. -/
inductive Trust
  /-- The model concluded it. -/
  | assumed
  /-- The user said it, and the quote was found in their words. A yes in words also counts as `heard`, and so
  does an answer that the user leaves out. -/
  | heard
  /-- It came from application code or from a button, or the user has heard the line. -/
  | verified
deriving Repr, DecidableEq

def Trust.covers (got need : Trust) : Bool :=
  match got, need with
  | .verified, _ => true
  | .heard, .verified => false
  | .heard, _ => true
  | .assumed, .assumed => true
  | .assumed, _ => false

/-!
## Needs

There is no test for "not known". Every test requires a value, so a missing value can never meet a need.
-/

inductive Test
  /-- The fact is known and isn't `false`, so a check that returns `false` doesn't meet the need. -/
  | holds
  /-- The fact is known, even if it's `false`. -/
  | known
  | is (data : String)
  | isNot (data : String)
  | atMost (limit : Int)
  | atLeast (limit : Int)
deriving Repr, DecidableEq

def Test.passes (t : Test) (v : Value) : Bool :=
  match t with
  | .holds => v.data != "false"
  | .known => true
  | .is data => v.data == data
  | .isNot data => v.data != data
  | .atMost limit => (v.number.map fun n => decide (n ≤ limit)).getD false
  | .atLeast limit => (v.number.map fun n => decide (limit ≤ n)).getD false

structure Need where
  fact : String
  trust : Trust := .heard
  test : Test := .holds
deriving Repr, DecidableEq

/-- One way to meet a group of needs: all needs in the list have to be met. -/
abbrev Way := List Need

/-! ## Exact words -/

inductive Piece
  | words (text : String)
  /-- The texts of these facts, filled in when the line is said. There is more than one fact only if the
  placeholder stands for an `either`. In that case the facts that aren't known are skipped. -/
  | value (facts : List String)
deriving Repr, DecidableEq

/-- A text that the engine says itself, word for word. -/
abbrev Line := List Piece

/-! ## Facts -/

/-- A lookup or an act: how the application code for it is run, and what is said about it. -/
structure Work where
  /-- Whether this is an act, which changes something, or a lookup, which only finds something out. -/
  act : Bool := false
  /-- Said when the user has to wait for it. -/
  wait : Line := []
  /-- Said when it's done. Only acts have this line. -/
  done : Line := []
  /-- Said when it failed with an error or a timeout, so it's unclear whether it was done. Only acts have this
  line. -/
  unsure : Line := []
  /-- After this many failed attempts it isn't started again in this conversation. If this is `none`, only
  errors and timeouts count, and the limit is three. -/
  tries : Option Nat := none
  /-- The facts that are out of date once this is done. If this is `none`, these are all lookups that aren't
  secret. -/
  changes : Option (List String) := none
  /-- How long it may take before the engine continues without it. If this is `none`, `Pace.limit` applies. -/
  limit : Option Time := none
  /-- The user leaves the conversation when this runs, for example because a call is transferred. -/
  away : Bool := false
  /-- Whether the model may ask for this lookup with other values than the user's, to answer a what-if. -/
  whatIf : Bool := true
deriving Repr, DecidableEq

inductive How
  /-- The user says it, and the model can quote the words. -/
  | ask
  /-- The model works it out, for example a search query. -/
  | infer
  /-- The user picks one of the items in the value of the fact `list`. -/
  | pick (list : String)
  /-- Application code looks it up or does it. -/
  | run (work : Work)
  /-- The agent says `line`. The fact is known once the user has heard all of it. -/
  | say (line : Line)
  /-- The agent asks `line`, and the fact is known once the user has said yes. A yes is used up by the act it
  starts, and it no longer counts once the user says something else. With `button`, a yes in words is not
  enough. -/
  | confirm (line : Line) (button : Bool)
  /-- Reference text. The model only sees it while the needs are met. -/
  | know (text : String)
  /-- The application supplies it, for example the signed-in customer. -/
  | given
  /-- A separate model call looks for it in everything the user says, while the main model prepares the
  answer. -/
  | watch
deriving Repr, DecidableEq

structure Fact where
  name : String
  /-- A short description of the fact, for the model. -/
  about : String
  how : How
  /-- Every group has to be met. A group is met when all needs in at least one of its ways are met. -/
  needs : List (List Way) := []
  /-- How long the value counts after it was learned. If this is `none`, it doesn't expire. -/
  lasts : Option Time := none
  /-- Never show the value to the model and never say it. The model is only told that the fact is known. -/
  secret : Bool := false
  /-- For a `given` fact: the user chooses the value in the application, like the bike they have open. A new
  value then means that they want something else, so an act that was done for the old value doesn't count as
  done for the new one. -/
  chosen : Bool := false
  /-- Set if the user can leave this out. Lines then contain this text in its place, and application code gets
  `null`. -/
  optional : Option String := none
  /-- The model doesn't ask for this fact and only notes it if the user mentions it. -/
  unasked : Bool := false
  /-- The user needs some time for this, for example to find a code in an email. While it's missing, the
  engine waits four times as long before it checks in. -/
  slow : Bool := false
deriving Repr, DecidableEq

/-- Time limits in milliseconds. The defaults are meant for a phone call. For a chat, where a pause means
nothing, the host sets a longer `first` and sets `quiet` to 0. -/
structure Pace where
  /-- The longest silence before the first word of a reply. -/
  first : Time := 800
  /-- The longest silence after that, while the user is still waiting. It gets longer with each filler. -/
  again : Time := 6000
  /-- How long application code or the model may take before the engine continues without it. -/
  limit : Time := 15000
  /-- How long the user can be silent before the agent checks in. With 0 it never does. -/
  quiet : Time := 9000
  /-- How many times the agent checks in before it says goodbye. The model finds the words. -/
  nudges : Nat := 2
  /-- How long a reply waits for the check of the `watch` facts. -/
  watch : Time := 1500
deriving Repr, DecidableEq

/-- The lines of one fact in another language. A line that is empty here is said in the first language. -/
structure Wording where
  fact : String
  /-- The line of a `say` or a `confirm`. -/
  line : Line := []
  wait : Line := []
  done : Line := []
  unsure : Line := []
  /-- The text to use when the user leaves the fact out, as in `Fact.optional`. -/
  blank : Option String := none
deriving Repr, DecidableEq

/-- Everything the engine says itself, in another language. -/
structure Tongue where
  /-- The `data` that the fact `Agent.language` has when the user speaks this language. -/
  language : String
  opening : String := ""
  fillers : List String := []
  fallback : String := ""
  lines : List Wording := []
deriving Repr, DecidableEq

structure Agent where
  /-- Who the agent is, in the second person: "You are the AI receptionist at …". -/
  role : String
  /-- The first thing the agent says. -/
  opening : String := ""
  facts : List Fact
  /-- The facts that the user can ask for. -/
  can : List String := []
  /-- Facts that the engine takes care of without being asked, such as a legal notice, or a lookup that should
  run as soon as it can. -/
  always : List String := []
  /-- Instructions for the model. It follows them most of the time. If something has to be enforced, make it a
  need. -/
  guidance : List String := []
  /-- Whether the host can hand the conversation over to a person. -/
  human : Bool := false
  /-- Leave the built-in instructions on how to talk out of the prompt. -/
  bare : Bool := false
  pace : Pace := {}
  /-- Said when the silence gets too long and the model hasn't said anything yet. They take turns. They should
  be true no matter what comes next, like "One moment." -/
  fillers : List String := []
  /-- Said when there is no answer from the model, like "Sorry, could you say that again?" -/
  fallback : String := ""
  /-- The fact that says which language the user speaks. -/
  language : Option String := none
  /-- The agent's other languages. Everything above is written in the first one. -/
  tongues : List Tongue := []
deriving Repr, DecidableEq

/-! ## Languages -/

def Line.or (line other : Line) : Line := if line.isEmpty then other else line

def How.reworded (how : How) (w : Wording) : How :=
  match how with
  | .run work =>
    .run { work with
      wait := w.wait.or work.wait, done := w.done.or work.done, unsure := w.unsure.or work.unsure }
  | .say line => .say (w.line.or line)
  | .confirm line button => .confirm (w.line.or line) button
  | how => how

def Fact.reworded (f : Fact) (w : Wording) : Fact :=
  { f with how := f.how.reworded w, optional := f.optional.map fun text => w.blank.getD text }

/-- The same agent with its lines in another language. Everything else stays the same. -/
def Agent.inTongue (a : Agent) (t : Tongue) : Agent :=
  { a with
    opening := if t.opening.isEmpty then a.opening else t.opening
    fillers := if t.fillers.isEmpty then a.fillers else t.fillers
    fallback := if t.fallback.isEmpty then a.fallback else t.fallback
    facts := a.facts.map fun f => ((t.lines.find? fun w => w.fact == f.name).map fun w => f.reworded w).getD f }

/-- The agent in each of its languages. `none` stands for the first one. -/
def Agent.versions (a : Agent) : List (Option String × Agent) :=
  (none, a) :: a.tongues.map fun t => (some t.language, a.inTongue t)

def Agent.find (a : Agent) (name : String) : Option Fact :=
  a.facts.find? fun f => f.name == name

/-- Everything the fact needs, including the list that a `pick` chooses from. -/
def Fact.allNeeds (f : Fact) : List (List Way) :=
  match f.how with
  | .pick list => [[{ fact := list }]] :: f.needs
  | _ => f.needs

/-- The names of all facts in its needs, including those in alternatives that aren't used. -/
def Fact.needed (f : Fact) : List String :=
  f.allNeeds.flatMap fun group => group.flatMap fun way => way.map fun n => n.fact

/-- The list that a `pick` chooses from. -/
def Fact.list (f : Fact) : Option String :=
  match f.how with
  | .pick list => some list
  | _ => none

def Fact.picksFrom (f : Fact) (fact : String) : Bool :=
  match f.how with
  | .pick list => list == fact
  | _ => false

/-- The settings of a lookup or an act, or `none` for any other kind of fact. -/
def Fact.work (f : Fact) : Option Work :=
  match f.how with
  | .run work => some work
  | _ => none

/-- Whether this is an act. -/
def Fact.acts (f : Fact) : Bool :=
  match f.how with
  | .run work => work.act
  | _ => false

def Fact.away (f : Fact) : Bool :=
  match f.how with
  | .run w => w.away
  | _ => false

/-- Whether this is a question that needs a yes. -/
def Fact.confirms (f : Fact) : Bool :=
  match f.how with
  | .confirm _ _ => true
  | _ => false

/-- Whether this is a question that only a button can answer. -/
def Fact.button (f : Fact) : Bool :=
  match f.how with
  | .confirm _ button => button
  | _ => false

/-- Whether the user or the model can give another value for this. -/
def Fact.open (f : Fact) : Bool :=
  match f.how with
  | .ask => true
  | .infer => true
  | .pick _ => true
  | _ => false

/-- The value that is stored when the user leaves this out, or `none` if they can't. A `pick` can't be left
out. If the user should be able to skip it, put an item like "no preference" on the list. -/
def Fact.blank (f : Fact) : Option Value :=
  match f.how with
  | .ask => f.optional.map Value.nothing
  | .infer => f.optional.map Value.nothing
  | _ => none

/-- `Fact.blank` with its text in every language. -/
def Agent.blank (a : Agent) (f : Fact) : Option Value :=
  f.blank.map fun v =>
    { v with also := a.tongues.filterMap fun t =>
        ((t.lines.find? fun w => w.fact == f.name).bind fun w => w.blank).map fun text =>
          { language := t.language, text := text } }

/-- Whether the model works this out. Its result can be different each time, even if the user hasn't changed
their mind. -/
def Fact.guessed (f : Fact) : Bool :=
  match f.how with
  | .infer => true
  | _ => false

/-- Whether only the application can supply this. -/
def Fact.supplied (f : Fact) : Bool :=
  match f.how with
  | .given => true
  | _ => false

/-- Whether this is a `watch` fact. -/
def Fact.watched (f : Fact) : Bool :=
  match f.how with
  | .watch => true
  | _ => false

/-- Whether this can change without the user wanting something else, like a balance after a payment. -/
def Fact.drifts (f : Fact) : Bool :=
  f.supplied && !f.chosen

def Agent.isAct (a : Agent) (fact : String) : Bool :=
  ((a.find fact).map fun f => f.acts).getD false

def Agent.isAway (a : Agent) (fact : String) : Bool :=
  ((a.find fact).map fun f => f.away).getD false

def Agent.isConfirm (a : Agent) (fact : String) : Bool :=
  ((a.find fact).map fun f => f.confirms).getD false

def Agent.isOpen (a : Agent) (fact : String) : Bool :=
  ((a.find fact).map fun f => f.open).getD false

/-- Whether the user picks this from a list. -/
def Fact.isPick (f : Fact) : Bool :=
  match f.how with
  | .pick _ => true
  | _ => false

def Agent.isPick (a : Agent) (fact : String) : Bool :=
  ((a.find fact).map fun f => f.isPick).getD false

/-- The facts the user can change that the list for this `pick` depends on. If one of them changes, there will
be other choices. -/
def Agent.sways (a : Agent) (pick : String) : List String :=
  let list := ((a.find pick).bind Fact.list).bind a.find
  ((list.map Fact.needed).getD []).foldl
    (fun all fact => if a.isOpen fact && !all.contains fact then all ++ [fact] else all) []

def Agent.wantsButton (a : Agent) (fact : String) : Bool :=
  ((a.find fact).map fun f => f.button).getD false

/-- Whether `name` is `fact`, or needs it directly or through other facts. `fuel` limits the depth. -/
def Agent.leads (a : Agent) : Nat → String → String → Bool
  | 0, _, _ => false
  | fuel + 1, name, fact =>
    name == fact || (((a.find name).map fun f => f.needed).getD []).any fun n => a.leads fuel n fact

/-- The names of the facts that this one needs directly. -/
def Agent.neededBy (a : Agent) (name : String) : List String :=
  ((a.find name).map fun f => f.needed).getD []

/-- `names` and everything that they need, down to `fuel` levels. `seen` has the levels above. -/
def Agent.below (a : Agent) : Nat → List String → List String → List String
  | 0, seen, _ => seen
  | fuel + 1, seen, names =>
    if names.isEmpty then seen else
    let seen := seen ++ names
    a.below fuel seen (unseen seen (names.flatMap fun n => a.neededBy n))

def Agent.leadsFast (a : Agent) (fuel : Nat) (name fact : String) : Bool :=
  (a.below fuel [] [name]).contains fact

theorem Agent.leads_succ {a : Agent} {fuel : Nat} {name fact : String} :
    a.leads (fuel + 1) name fact = true ↔ name = fact ∨ ∃ n ∈ a.neededBy name, a.leads fuel n fact = true := by
  simp [Agent.leads, Agent.neededBy]

theorem Agent.leads_more {a : Agent} {fact : String} : ∀ {fuel : Nat} {name : String},
    a.leads fuel name fact = true → a.leads (fuel + 1) name fact = true
  | 0, _, h => by simp [Agent.leads] at h
  | fuel + 1, _, h => by
    rw [Agent.leads_succ] at h ⊢
    exact h.imp id fun ⟨n, hn, h⟩ => ⟨n, hn, Agent.leads_more h⟩

/-- What a name that was seen leads to has been seen as well, or something in the next level leads to it. -/
theorem Agent.leads_seen {a : Agent} {fact : String} {seen next : List String}
    (closed : ∀ m ∈ seen, ∀ n ∈ a.neededBy m, n ∈ seen ∨ n ∈ next) : ∀ {fuel : Nat} {m : String}, m ∈ seen →
    a.leads fuel m fact = true → fact ∈ seen ∨ ∃ n ∈ next, a.leads fuel n fact = true
  | 0, _, _, h => by simp [Agent.leads] at h
  | fuel + 1, m, hm, h => by
    rcases Agent.leads_succ.mp h with rfl | ⟨n, hn, h⟩
    · exact .inl hm
    · rcases closed m hm n hn with hn | hn
      · exact (Agent.leads_seen closed hn h).imp id fun ⟨n, hn, h⟩ => ⟨n, hn, Agent.leads_more h⟩
      · exact .inr ⟨n, hn, Agent.leads_more h⟩

theorem Agent.mem_below {a : Agent} {fact : String} : ∀ {fuel : Nat} {seen names : List String},
    (∀ m ∈ seen, ∀ n ∈ a.neededBy m, n ∈ seen ∨ n ∈ names) →
    (fact ∈ a.below fuel seen names ↔ fact ∈ seen ∨ ∃ n ∈ names, a.leads fuel n fact = true)
  | 0, _, _, _ => by simp [Agent.below, Agent.leads]
  | fuel + 1, seen, names, closed => by
    unfold Agent.below
    split
    · rename_i empty; simp [List.isEmpty_iff.mp empty]
    · have next : ∀ m ∈ seen ++ names, ∀ n ∈ a.neededBy m,
          n ∈ seen ++ names ∨ n ∈ unseen (seen ++ names) (names.flatMap fun n => a.neededBy n) := by
        intro m hm n hn
        by_cases old : n ∈ seen ++ names
        · exact .inl old
        · refine .inr (mem_unseen.mpr ⟨?_, old⟩)
          rcases List.mem_append.mp hm with hm | hm
          · exact absurd (List.mem_append.mpr (closed m hm n hn)) old
          · exact List.mem_flatMap.mpr ⟨m, hm, hn⟩
      rw [Agent.mem_below next]
      simp only [mem_unseen, List.mem_flatMap, List.mem_append, Agent.leads_succ]
      constructor
      · rintro ((h | h) | ⟨n, ⟨⟨m, hm, hn⟩, _⟩, h⟩)
        · exact .inl h
        · exact .inr ⟨fact, h, .inl rfl⟩
        · exact .inr ⟨m, hm, .inr ⟨n, hn, h⟩⟩
      · rintro (h | ⟨m, hm, rfl | ⟨n, hn, h⟩⟩)
        · exact .inl (.inl h)
        · exact .inl (.inr hm)
        · rcases next m (List.mem_append.mpr (.inr hm)) n hn with old | new
          · simpa [mem_unseen, List.mem_flatMap] using Agent.leads_seen next old h
          · exact .inr ⟨n, by simpa [mem_unseen, List.mem_flatMap] using new, h⟩

@[csimp] theorem Agent.leads_fast : @Agent.leads = @Agent.leadsFast := by
  funext a fuel name fact
  rw [Bool.eq_iff_iff, Agent.leadsFast, List.contains_iff_mem, Agent.mem_below (by simp)]
  simp

/-- A depth that is enough to reach every fact, because `needs` has no cycles. -/
def Agent.depth (a : Agent) : Nat := a.facts.length + 1

/-- What each fact needs. Needs that don't exist are left out. -/
def Agent.web (a : Agent) : Web :=
  a.facts.map fun f => { name := f.name, needs := (a.neededBy f.name).filter fun n => (a.find n).isSome }

/-- Whether `name` is `fact`, or `fact` is in the list that `found` has for `name`. -/
def lists (found : List (String × List String)) (name fact : String) : Bool :=
  name == fact || (((found.find? fun x => x.1 == name).map fun x => x.2).getD []).contains fact

/-- Finds out for every name which of `facts` it leads to. That's faster than calling `leads` for each of them. -/
def Agent.reach (a : Agent) (facts : List String) : List (String × List String) :=
  let order := a.web.order
  if order.left.isEmpty then
    order.names.foldl (fun found name =>
      let needs := a.neededBy name
      (name, facts.filter fun fact => needs.any fun n => lists found n fact) :: found) []
  else a.facts.map fun f => (f.name, facts.filter fun fact => a.leads a.depth f.name fact)

theorem Agent.find_some {a : Agent} {name : String} {f : Fact} (h : a.find name = some f) : f ∈ a.facts ∧ f.name = name :=
  ⟨List.mem_of_find?_eq_some h, by simpa using List.find?_some h⟩

theorem Agent.neededBy_none {a : Agent} {name : String} (h : a.find name = none) : a.neededBy name = [] := by
  simp [Agent.neededBy, h]

theorem Agent.mem_web {a : Agent} {name : String} {needs : List String} (h : ⟨name, needs⟩ ∈ a.web) :
    (a.find name).isSome = true ∧ needs = (a.neededBy name).filter fun n => (a.find n).isSome := by
  simp only [Agent.web, List.mem_map, Links.mk.injEq] at h
  obtain ⟨f, mem, rfl, rfl⟩ := h
  refine ⟨?_, rfl⟩
  rw [Agent.find, List.find?_isSome]
  exact ⟨f, mem, by simp⟩

theorem Agent.web_mem {a : Agent} {name : String} {f : Fact} (h : a.find name = some f) : ∃ needs, ⟨name, needs⟩ ∈ a.web := by
  simp only [Agent.web, List.mem_map, Links.mk.injEq]
  exact ⟨_, f, (Agent.find_some h).1, (Agent.find_some h).2, rfl⟩

theorem Agent.leads_unknown {a : Agent} {name : String} (h : a.find name = none) (fuel : Nat) (fact : String) :
    a.leads (fuel + 1) name fact = (name == fact) := by
  simp [Agent.leads, h]

theorem Agent.reach_eq {a : Agent} {facts : List String} {fact : String} (mem : fact ∈ facts) (name : String) :
    lists (a.reach facts) name fact = a.leads a.depth name fact := by
  unfold Agent.reach Agent.depth
  dsimp only
  split
  · rename_i none_left
    have all := Web.InOrder.fold 1 (value := fun fuel x => a.leads fuel x fact) (get := fun found x => lists found x fact)
      (add := fun found x => (x, facts.filter fun fact => (a.neededBy x).any fun n => lists found n fact) :: found) (start := [])
      (fun found x y ne => by simp [lists, Ne.symm ne])
      (fun names found x needs sorted inWeb ready below other fuel enough => by
        have next : (a.neededBy x).any (fun n => lists found n fact) = (a.neededBy x).any fun n => a.leads fuel n fact := by
          rw [Bool.eq_iff_iff]; simp only [List.any_eq_true]
          have each : ∀ n ∈ a.neededBy x, lists found n fact = a.leads fuel n fact := by
            intro n hn
            cases known : a.find n with
            | some f =>
              refine below n (ready n ?_) fuel enough
              rw [(Agent.mem_web inWeb).2]; exact List.mem_filter.mpr ⟨hn, by simp [known]⟩
            | none =>
              obtain ⟨fuel, rfl⟩ : ∃ m, fuel = m + 1 := ⟨fuel - 1, by omega⟩
              rw [Agent.leads_unknown known, other]; · simp [lists]
              intro hn; obtain ⟨_, h⟩ := sorted.mem hn
              simpa [known] using (Agent.mem_web h).1
          constructor <;> rintro ⟨n, hn, h⟩ <;> exact ⟨n, hn, by simpa [each n hn] using h⟩
        have : a.leads (fuel + 1) x fact = (x == fact || (a.neededBy x).any fun n => a.leads fuel n fact) := rfl
        rw [this, ← next]
        simp only [lists, List.find?_cons, beq_self_eq_true, Option.map_some, Option.getD_some]
        congr 1
        rw [Bool.eq_iff_iff, List.contains_iff_mem, List.mem_filter]
        exact ⟨fun h => h.2, fun h => ⟨mem, h⟩⟩)
      a.web.order_sound.1.sorted
    by_cases here : name ∈ a.web.order.names
    · refine all.1 name here _ ?_
      have := a.web.order_size
      simp only [Agent.web, List.length_map] at this ⊢; omega
    · refine Eq.trans (all.2 name here) ?_
      cases known : a.find name with
      | none => rw [Agent.leads_unknown known]; simp [lists]
      | some f => obtain ⟨_, h⟩ := Agent.web_mem known; exact absurd (Web.order_all none_left h) here
  · unfold lists
    rw [List.find?_map]
    simp only [Function.comp_def]
    cases known : a.facts.find? fun f => f.name == name with
    | none => rw [Agent.leads_unknown known]; simp
    | some f =>
      have e : f.name = name := (Agent.find_some known).2
      simp only [Option.map_some, Option.getD_some, e]
      rw [Bool.eq_iff_iff]
      simp only [Bool.or_eq_true, List.contains_iff_mem, List.mem_filter, beq_iff_eq]
      exact ⟨fun h => h.elim (fun h => Agent.leads_succ.mpr (.inl h)) (·.2), fun h => .inr ⟨mem, h⟩⟩

/-- Everything in `always` that depends on a `watch` fact. -/
def Agent.alerts (a : Agent) : List String :=
  a.always.filter fun w => a.facts.any fun f => f.watched && a.leads a.depth w f.name

/-- Whether something in this way is `fact` or depends on it. -/
def Agent.covers (a : Agent) (fact : String) (way : Way) : Bool :=
  way.any fun n => a.leads a.depth n.fact fact

/-- The names of all lookups that aren't secret. These are out of date after an act, unless it lists its own
`changes`. -/
def Agent.visible (a : Agent) : List String :=
  (a.facts.filter fun f => f.work.isSome && !f.acts && !f.secret).map fun f => f.name

/-- The facts that are out of date once this is done. -/
def Work.outdates (w : Work) (a : Agent) : List String :=
  w.changes.getD a.visible

/-- Whether this matters to the user: they can ask for it, it's in `always` and isn't an act, or it's
reference text that needs something. -/
def Fact.shows (f : Fact) (a : Agent) : Bool :=
  match f.how with
  | .know _ => !f.needs.isEmpty
  | _ => a.can.contains f.name || (a.always.contains f.name && !f.acts)

/-- Whether `fact` is only used by acts in `always`, which run in the background. -/
def Agent.quiet (a : Agent) (fact : String) : Bool :=
  (a.always.any fun w => a.isAct w && a.leads a.depth w fact)
    && !a.facts.any fun f => f.shows a && a.leads a.depth f.name fact

/-- Whether the fact is secret. An unknown fact counts as secret, to be safe. -/
def Agent.isSecret (a : Agent) (fact : String) : Bool :=
  ((a.find fact).map fun f => f.secret).getD true

end Decorum
