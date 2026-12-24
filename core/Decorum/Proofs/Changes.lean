import Decorum.Proofs.Log
import Decorum.Proofs.Known

/-!
# Everything the engine does is one of a few changes

`step` is long, but only a few of the things it does matter for safety. `Change` lists them, each with the
condition under which it happens, and `step_changes` proves that every step is a series of these changes. The
guarantees are proved for each change separately. So the rest of the engine can be rewritten without touching
them, as long as `step_changes` can still be proved.
-/

namespace Decorum

/-- Nothing that a guarantee is about has changed. -/
structure Same (s t : State) : Prop where
  known : t.known = s.known := by rfl
  runs : t.runs = s.runs := by rfl
  failures : t.failures = s.failures := by rfl
  talk : t.talk = s.talk := by rfl
  question : t.question = s.question := by rfl
  thought : t.thought = s.thought := by rfl
  person : t.person = s.person := by rfl
  gone : t.gone = s.gone := by rfl
  lookouts : t.lookouts = s.lookouts := by rfl
  nextId : t.nextId = s.nextId := by rfl
  out : t.out = s.out := by rfl

/-- Effects that say nothing, start nothing, ask nothing and don't hand the conversation over. -/
def Effect.minor : Effect → Bool
  | .missed _ | .forget _ | .close _ | .hush | .wake _ | .leave => true
  | _ => false

/-- The user doesn't have to be there for this effect: nothing is said to them, and they aren't taken
anywhere. -/
def Effect.unseen (a : Agent) : Effect → Bool
  | .say _ _ | .handoff _ => false
  | .run _ fact _ => !a.isAway fact
  | _ => true

/-- It failed with an error, so nobody knows whether application code has done something. -/
def Outcome.unclear : Outcome → Bool
  | .broke _ => true
  | _ => false

/-- The line of a `say` or `confirm`. -/
def Fact.spoken (f : Fact) : Option Line :=
  match f.how with
  | .say line => some line
  | .confirm line _ => some line
  | _ => none

/-- In the language `tongue`, `line` is what the agent says for this fact. -/
def Agent.Says (a : Agent) (tongue : Option String) (name : String) (line : Line) : Prop :=
  ∃ v, (tongue, v) ∈ a.versions ∧ ∃ f, v.find name = some f ∧ f.spoken = some line

/-- This is the value of the fact when the user leaves it out. -/
def Agent.Leaves (a : Agent) (name : String) (value : Value) : Prop :=
  ∃ f, a.find name = some f ∧ a.blank f = some value

/-- Whether this event is a yes from the user. -/
def Event.isYes : Event → Bool
  | .pressed yes _ => yes
  | .read _ reading => reading == .yes
  | _ => false

/-- Whether the user has finished speaking or has pressed a button. -/
def Event.ends : Event → Bool
  | .said _ _ _ | .pressed _ _ => true
  | _ => false

/-- The note gives this value for `fact`. If the fact is picked from a list, the note only has the text of the
choice, and the rest of the value comes from the list. -/
def Means (a : Agent) (fact : String) (value : Value) (n : Note) : Prop :=
  n.fact = fact ∧ value.text = n.value.text ∧ (value = { n.value with items := [] }
    ∨ ∃ f ∈ a.facts, f.name = fact ∧ ∃ list, f.how = .pick list)

/-- The model has written a note with this value. If the value counts as heard, the note has a quote that the
user has really said. -/
def Noting (a : Agent) (s : State) (fact : String) (value : Value) (trust : Trust) : Prop :=
  ∃ t notes n, s.thought = some t ∧ t.notes = some notes ∧ n ∈ notes.all ∧ Means a fact value n
    ∧ (trust = .heard → ∃ first, quoted s.talk first n.quote = true)

/-- The ways in which the engine learns something, except for a yes. -/
inductive Origin (a : Agent) (e : Event) (s : State) (k : Known) : Prop
  /-- The model noted it, and it isn't trusted more than what the user says. Its needs were met. If it was
  picked, it's one of the items on the list. -/
  | noted (f : Fact) (mem : f ∈ a.facts) (name : k.fact = f.name) (opens : f.open = true)
      (trust : k.trust ≠ .verified) (noting : Noting a s k.fact k.value k.trust)
      (met : f.metBy k.inputs = true) (soft : k.firm = false)
      (offered : ∀ list, f.how = .pick list → ∃ x ∈ s.known, x.fact = list
        ∧ ∃ item ∈ x.value.items, k.value = item.value)
  /-- The user leaves it out, and the agent allows that. Its needs were met. -/
  | skipped (f : Fact) (mem : f ∈ a.facts) (name : k.fact = f.name)
      (value : a.Leaves f.name k.value) (trust : k.trust = .heard) (met : f.metBy k.inputs = true)
      (soft : k.firm = false)
  /-- Application code returned it. The result of a lookup counts as long as all of its inputs do. An act
  stays done. -/
  | found (r : Run) (mem : r ∈ s.runs) (name : k.fact = r.fact) (first : s.out = [])
      (event : e = .ran r.id (.ok k.value)) (real : r.aside = false)
      (f : Fact) (how : a.find k.fact = some f) (work : f.work.isSome = true)
      (trust : k.trust = .verified) (firm : k.firm = f.acts)
      (inputs : f.acts = false → k.inputs = r.inputs)
  /-- The user has heard all of a line that doesn't need a yes. -/
  | told (t : Turn) (mem : t ∈ s.talk) (saying : t.hearing = .saying)
      (line : t.line = some k.fact) (first : s.out = []) (event : e = .heard t.id)
      (f : Fact) (words : Line) (found : a.find k.fact = some f) (how : f.how = .say words)
      (inputs : k.inputs = t.inputs) (trust : k.trust = .verified) (soft : k.firm = false)
  /-- The application supplied it. -/
  | given (f : Fact) (found : a.find k.fact = some f) (how : f.how = .given)
      (event : e = .told k.fact (some k.value)) (trust : k.trust = .verified) (soft : k.firm = false)
  /-- A `watch` fact for which nothing has been found yet. -/
  | unseen (f : Fact) (mem : f ∈ a.facts) (name : k.fact = f.name) (how : f.how = .watch)
      (value : k.value = .unseen) (trust : k.trust = .assumed) (soft : k.firm = false)
  /-- A `watch` fact that a check has found in the user's words. -/
  | sensed (f : Fact) (find : a.find k.fact = some f) (how : f.how = .watch) (w : Lookout)
      (mem : w ∈ s.lookouts) (found : List Note) (reported : w.found = some found) (n : Note)
      (here : n ∈ found) (means : Means a k.fact k.value n) (trust : k.trust = .assumed)
      (soft : k.firm = false)

/-- An entry that is only supposed for a what-if. The same limits apply to it as to a noted one: it never
counts as verified, and if it was picked, it's one of the items on the list. -/
structure Supposed (a : Agent) (s : State) (k : Known) : Prop where
  low : k.trust ≠ .verified
  noting : Noting a s k.fact k.value k.trust
  plain : k.value.items = []
  soft : k.firm = false
  offered : ∃ f ∈ a.facts, k.fact = f.name ∧ f.open = true ∧ f.metBy k.inputs = true
    ∧ ∀ list, f.how = .pick list →
      ∃ x ∈ s.known, x.fact = list ∧ ∃ item ∈ x.value.items, k.value = item.value

/-- The notebook has `k`, although it may have been marked as out of date since. -/
def Stands (s : State) (k : Known) : Prop :=
  ∃ x ∈ s.known, x.fact = k.fact ∧ x.value = k.value ∧ x.trust = k.trust ∧ x.inputs = k.inputs
    ∧ x.firm = k.firm

/-- The user's words are never still on their way. They don't change, and they're only added when the user has
said them. -/
def Heard (e : Event) (s : State) (t : Turn) : Prop :=
  t ∈ s.talk ∨ (∃ x ∈ s.talk, x.who = .person ∧ x.hearing = .saying)
    ∨ (t.hearing = .heard ∧ t.id < s.nextId
      ∧ (t.plain.isEmpty = false → s.out = [] ∧ e = .said t.text t.plain t.seen))

/-- A change, and how many yeses from the user it takes in. -/
inductive Change (a : Agent) (e : Event) : Nat → State → State → Prop
  | other {s t : State} (same : Same s t) : Change a e 0 s t
  | signal (s : State) (x : Effect) (minor : x.minor = true) :
      Change a e 0 s { s with out := s.out ++ [x] }
  /-- A person takes over. This only happens while the user is still there. -/
  | handoff (s : State) (reason : String) (near : s.gone.isSome = false) :
      Change a e 0 s { s with out := s.out ++ [.handoff reason] }
  | number (s : State) (n : Nat) (more : s.nextId ≤ n) : Change a e 0 s { s with nextId := n }
  /-- The user starts or stops talking. In a step that says something, they can't start after that. -/
  | person (s : State) (b : Bool) (first : b = true → ∀ id text, Effect.say id text ∉ s.out)
      (last : b = false → e.ends = true) :
      Change a e 0 s { s with person := b }
  /-- The user has left. This is the first thing that happens in a step, and they don't come back. -/
  | left (s : State) (limit : Time) (first : s.out = []) : Change a e 0 s { s with gone := some limit }
  /-- Exact words. If they're a line of the configuration, they're exactly that line with its values filled
  in, and both are in the language that the user speaks as far as the notebook knows. -/
  | say (s : State) (t : Turn) (silent : s.hushed = false) (ours : t.who = .agent)
      (id : t.id = s.nextId)
      (exact : ∀ name, t.line = some name → ∃ line, a.Says (a.spoken s.known) name line
        ∧ t.text = fill (a.spoken s.known) line t.inputs
        ∧ t.core = fill (a.spoken s.known) (gist line) t.inputs) :
      Change a e 0 s { s with talk := s.talk ++ [t], out := s.out ++ [.say t.id t.text] }
  /-- Words of the model. -/
  | voice (s : State) (id : Nat) (text : String) (silent : s.hushed = false)
      (heeded : watching s = false) :
      Change a e 0 s { s with out := s.out ++ [.say id text] }
  /-- Turns are added, heard, cut off or removed. Exact words don't change while they're on their way. -/
  | talk (s : State) (ts : List Turn)
      (old : ∀ t ∈ ts, t.hearing = .saying → t.line = none ∨ t ∈ s.talk)
      (theirs : ∀ t ∈ ts, t.who = .person → Heard e s t) :
      Change a e 0 s { s with talk := ts }
  /-- Application code is started with values that meet all its needs. They come from a notebook in which
  everything is known, or is supposed for a what-if. If this is an act, all of its values are known, a yes
  among them is used up, and no earlier start of it is still open. -/
  | launch (s : State) (f : Fact) (r : Run) (known read : List Known) (found : a.find f.name = some f)
      (id : r.id = s.nextId) (name : r.fact = f.name) (new : r.late = false) (met : f.metBy r.inputs = true)
      (own : ∀ k ∈ read, Stands s k ∨ Supposed a s k)
      (real : ∀ i ∈ r.inputs, ∃ k, look read i.fact = some k ∧ k.value = i.value ∧ k.trust = i.trust)
      (acts : f.acts = true →
        r.aside = false ∧ r.inputs = agreed a s.known (f.gather s.known)
        ∧ known = forget s.known ((r.inputs.filter fun i => a.isConfirm i.fact).map fun i => i.fact)
        ∧ (∀ x ∈ s.runs, x.fact = f.name → x.aside = true ∨ x.late = true)
        ∧ ∀ x ∈ s.failures, x.fact = f.name → x.broke = false)
      (looks : f.acts = false → known = s.known) (near : s.gone.isSome = true → f.away = false) :
      Change a e 0 s
        { s with
          nextId := s.nextId + 1
          runs := s.runs ++ [r]
          known := known
          out := s.out ++ [.run r.id f.name r.inputs] }
  /-- Runs end, run late or fail. The start of an act is only forgotten after a clear answer. -/
  | runs (s : State) (runs : List Run) (failures : List Failure)
      (old : ∀ r ∈ runs, ∃ x ∈ s.runs, x.id = r.id ∧ x.fact = r.fact ∧ x.inputs = r.inputs)
      (named : ∀ x ∈ failures, (∃ y ∈ s.failures, y.id = x.id ∧ y.fact = x.fact)
        ∨ ∃ r ∈ s.runs, r.id = x.id ∧ r.fact = x.fact)
      (kept : ∀ r ∈ s.runs, r.aside = false → r.late = false → a.isAct r.fact = true →
        (∃ x ∈ runs, x.id = r.id ∧ x.fact = r.fact ∧ x.aside = false ∧ x.late = false)
        ∨ (∃ x ∈ failures, x.id = r.id ∧ x.broke = true)
        ∨ (s.out = [] ∧ ∃ o, e = .ran r.id o ∧ o.unclear = false))
      (stuck : ∀ x ∈ s.failures, x.broke = true →
        (∃ y ∈ failures, y.id = x.id ∧ y.broke = true)
        ∨ (s.out = [] ∧ ∃ o, e = .ran x.id o ∧ o.unclear = false)) :
      Change a e 0 s { s with runs := runs, failures := failures }
  | learn (s : State) (k : Known) (origin : Origin a e s k) :
      Change a e 0 s { s with known := learn s.known k }
  | forget (s : State) (keep : Known → Bool) :
      Change a e 0 s { s with known := s.known.filter keep }
  /-- Results of lookups are out of date, or a choice has been used. -/
  | retire (s : State) (facts : List String) :
      Change a e 0 s { s with known := retire s.known facts }
  /-- The model is called. If the user has replied to a question, a separate call reads that: the question as
  the user heard it, what they've said since, and what they've left out of it. The last part of the reply may
  still be a guess. -/
  | think (s : State) (t : Thought) (prompt : Prompt) (x : Option Exchange) (unread : t.reading = none)
      (blank : t.notes = none)
      (question : ∀ q, t.question = some q → a.wantsButton q.fact = false ∧ s.question = some q
        ∧ ∃ parts, parts ≠ [] ∧ x = some { question := q.text, reply := " ".intercalate parts, without := q.leaves a }
          ∧ ∀ part ∈ parts, (∃ u ∈ s.talk, u.answers q.turn = true ∧ u.text = part)
            ∨ (t.guess.isSome = true ∧ part = t.draft))
      (fresh : t.id < s.nextId) :
      Change a e 0 s { s with thought := some t, out := s.out ++ [.think t.id prompt x] }
  | unthink (s : State) : Change a e 0 s { s with thought := none }
  /-- A reply that was being read when the model call was cancelled still belongs to its question. -/
  | reopen (s : State) (t : Thought) (q : Question) (thought : s.thought = some t)
      (question : t.question = some q) : Change a e 0 s { s with question := some q }
  /-- A guess only counts as the user's words once they have said exactly that. -/
  | mind (s : State) (t u : Thought) (thought : s.thought = some t) (id : u.id = t.id)
      (question : u.question = t.question ∨ u.question = none)
      (reading : u.reading = t.reading)
      (notes : u.notes = t.notes ∨ u.notes = none
        ∨ ∃ all, u.notes = some all ∧ e = .noted t.id all)
      (guess : (u.guess = t.guess ∧ u.draft = t.draft) ∨ (u.guess = none ∧ (u.question.isSome = true →
        ∃ plain seen, plain.isEmpty = false ∧ e = .said t.draft plain seen))) :
      Change a e 0 s { s with thought := some u }
  /-- The result of reading the reply. -/
  | read (s : State) (t : Thought) (reading : Reading) (thought : s.thought = some t)
      (first : s.out = []) (event : e = .read t.id reading) (unread : t.reading = none) :
      Change a e (if e.isYes then 1 else 0) s
        { s with thought := some { t with reading := some reading } }
  /-- The user has heard all values in a line that needs a yes, so the question is now open. -/
  | put (s : State) (t : Turn) (q : Question) (f : Fact) (line : Line) (button : Bool)
      (mem : t ∈ s.talk) (saying : t.hearing = .saying) (first : s.out = [])
      (event : (e = .heard t.id ∧ q.text = t.text)
        ∨ (e = .cut t.id q.text ∧ Text.has q.text t.core = true))
      (is : t.line = some q.fact) (found : a.find q.fact = some f) (how : f.how = .confirm line button)
      (turn : q.turn = t.id) (inputs : q.inputs = t.inputs) :
      Change a e 0 s { s with question := some q }
  | unask (s : State) : Change a e 0 s { s with question := none }
  /-- The user's words are given to the model that checks for `watch` facts. -/
  | lookOut (s : State) (w : Lookout) (x : Exchange) (blank : w.found = none) (soon : w.late = false) :
      Change a e 0 s { s with lookouts := s.lookouts ++ [w], out := s.out ++ [.watch w.id x] }
  /-- The checks for `watch` facts change. A new result must have just been reported. The engine only stops
  waiting for a check when its result came in, it took too long, or it was cancelled. -/
  | look (s : State) (ws : List Lookout)
      (reported : ∀ w ∈ ws, ∀ found, w.found = some found →
        (∃ x ∈ s.lookouts, x.id = w.id ∧ x.found = some found) ∨ e = .sensed w.id found)
      (kept : ∀ w ∈ s.lookouts, w.late = false →
        (∃ x ∈ ws, x.id = w.id ∧ x.late = false) ∨ .forget w.id ∈ s.out ∨ .missed w.id ∈ s.out
          ∨ (∃ x ∈ s.lookouts, x.id = w.id ∧ x.found.isSome = true)
          ∨ ∃ found, e = .sensed w.id found) :
      Change a e 0 s { s with lookouts := ws }
  /-- A yes from a button. -/
  | pressed (s : State) (q : Question) (k : Known) (question : s.question = some q)
      (event : e = .pressed true q.turn) (fact : k.fact = q.fact) (inputs : k.inputs = q.inputs)
      (trust : k.trust = .verified) (soft : k.firm = false) :
      Change a e 1 s { s with question := none, known := learn s.known k }
  /-- A yes that a model has read in the user's words. -/
  | agreed (s : State) (t : Thought) (q : Question) (k : Known) (thought : s.thought = some t)
      (question : t.question = some q) (yes : t.reading = some .yes) (sure : t.guess = none)
      (fact : k.fact = q.fact) (inputs : k.inputs = q.inputs) (trust : k.trust = .heard)
      (soft : k.firm = false) :
      Change a e 0 s
        { s with
          question := none
          thought := some { t with question := none }
          known := learn s.known k }

/-- A series of changes, and how many yeses it takes in. -/
inductive Changes (a : Agent) (e : Event) : Nat → State → State → Prop
  | refl (s : State) : Changes a e 0 s s
  | tail {m n : Nat} {s t u : State} (cs : Changes a e m s t) (c : Change a e n t u) :
      Changes a e (m + n) s u

namespace Changes

variable {a : Agent} {e : Event}

theorem trans {m n : Nat} {s t u : State} (h : Changes a e m s t)
    (k : Changes a e n t u) : Changes a e (m + n) s u := by
  induction k with
  | refl => exact h
  | tail _ c ih => rw [← Nat.add_assoc]; exact .tail (ih h) c

theorem one {n : Nat} {s t : State} (c : Change a e n s t) : Changes a e n s t := by
  have := Changes.tail (.refl s) c
  rwa [Nat.zero_add] at this

theorem same {s t : State} (h : Same s t) : Changes a e 0 s t := one (.other h)

theorem then_ {m : Nat} {s t u : State} (h : Changes a e m s t) (k : Changes a e 0 t u) :
    Changes a e m s u := trans h k

theorem first {m : Nat} {s t u : State} (h : Changes a e 0 s t) (k : Changes a e m t u) :
    Changes a e m s u := by
  have := trans h k
  rwa [Nat.zero_add] at this

end Changes

end Decorum
