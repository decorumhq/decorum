import Decorum.Agent
import Decorum.Text.Ops

/-!
# What the engine remembers

The state is a plain value. Together with the agent it determines everything the engine does next, so a
conversation can be stored, resumed, replayed and tested without a model or a microphone.
-/

namespace Decorum

/-- A value that something else was made from. -/
structure Input where
  fact : String
  value : Value
  trust : Trust
deriving Repr, DecidableEq

/-- An entry in the notebook: the value of a fact and everything it was made from. It only counts while all of
its inputs still count and have the same values; see `look`. -/
structure Known where
  fact : String
  value : Value
  trust : Trust
  inputs : List Input := []
  since : Time
  /-- Whether this is a finished act. Its `inputs` are what the user gave for it. It stays done when one of
  them is forgotten, but it no longer counts when one of them gets another value. -/
  firm : Bool := false
  /-- Whether this no longer counts: an act or a "no" has made it out of date, or the user has left it out
  since, or has named another value that couldn't be noted yet. -/
  spent : Bool := false
  /-- What the user says from this turn on was said after this was noted, so it can correct this value. For
  something that was looked up or supplied, `turn` tells whether the value is new since the model last
  spoke. -/
  turn : Nat := 0
deriving Repr, DecidableEq

/-- Application code that has been started and hasn't returned yet. -/
structure Run where
  id : Nat
  fact : String
  inputs : List Input
  /-- What the user, the application and the model gave for it, traced back through any lookups in between. -/
  roots : List Input := []
  since : Time
  /-- Whether the user has been told to wait for this. -/
  told : Bool := false
  /-- Whether it took too long. The engine no longer waits for it, but a late result still counts. -/
  late : Bool := false
  /-- Whether this is a what-if. Its result is told to the model and doesn't change anything that is known. -/
  aside : Bool := false
  /-- Whether the user asked for it once more while it was running. -/
  again : Bool := false
  /-- Whether the user asked for something else while it was running. New values are then taken to be for that
  other request. -/
  past : Bool := false
deriving Repr, DecidableEq

structure Failure where
  /-- The id of the run that failed. -/
  id : Nat
  fact : String
  inputs : List Input
  roots : List Input := []
  reason : String
  /-- Whether this was an error or a timeout, as opposed to a "no". For an act this means that it's unclear
  whether it was done. -/
  broke : Bool := false
  /-- Whether the user wants it tried again with the same values. It still counts as an attempt. -/
  again : Bool := false
  /-- Whether this was a what-if. -/
  aside : Bool := false
  /-- Whether this doesn't count as an attempt. -/
  free : Bool := false
  /-- Whether the application code gave the exact words in which the user is told about this. -/
  worded : Bool := false
  /-- The facts that application code declared out of date with this "no". -/
  stale : List String := []
deriving Repr, DecidableEq

/-- An act that is done. -/
structure Deed where
  fact : String
  inputs : List Input
  value : Value
  since : Time
deriving Repr, DecidableEq

inductive Speaker | person | agent
deriving Repr, DecidableEq

inductive Hearing
  /-- It's being played or shown. -/
  | saying
  | heard
  /-- It was interrupted. `text` is only the part that the user heard. -/
  | cut
deriving Repr, DecidableEq

/-- One turn of the conversation: something that the user or the agent said. -/
structure Turn where
  id : Nat := 0
  who : Speaker := .agent
  text : String
  /-- The user's words in lower case and without punctuation. Quotes are looked up in this. -/
  plain : String := ""
  hearing : Hearing := .heard
  /-- Whether these are the model's own words. -/
  own : Bool := false
  /-- The fact that this line belongs to, if it's a line of the configuration. -/
  line : Option String := none
  inputs : List Input := []
  /-- What the user, the application and the model gave for the values in this line. -/
  roots : List Input := []
  /-- The part that the user has to hear even if they interrupt the rest: everything up to the last value. -/
  core : String := ""
  /-- Whether this tells the user the result of an act or a lookup. If the user doesn't hear it, it's said
  again. -/
  receipt : Bool := false
  /-- The last turn of the agent that the user had seen when they started to say this, if the host knows. -/
  seen : Option Nat := none
deriving Repr, DecidableEq

/-- Whether this can be an answer to turn `turn`: the user said it after that turn, and they had already seen
that turn when they started. Pressing a button doesn't count as words. -/
def Turn.answers (t : Turn) (turn : Nat) : Bool :=
  t.who == .person && !t.plain.isEmpty && turn < t.id && turn ≤ t.seen.getD turn

/-- Whether these are the model's own words from this call. -/
def Turn.isOf (t : Turn) (call : Nat) : Bool :=
  t.id == call && t.own

/-- A `confirm` line that the user has heard, with the values in it. New words only count as an answer while
this is the last thing the agent said, because a later "yes" may be meant for something else. -/
structure Question where
  /-- The turn in which it was asked. -/
  turn : Nat
  /-- The part that the user heard. -/
  text : String
  fact : String
  inputs : List Input
  /-- What the user, the application and the model gave for the values in the question. -/
  roots : List Input := []
deriving Repr, DecidableEq

/-- Whether the question contains a value of `fact`, or one that was made from it. -/
def Question.isAbout (q : Question) (fact : String) : Bool :=
  (q.inputs ++ q.roots).any fun i => i.fact == fact

/-- A value that the model noted for a fact. -/
structure Note where
  fact : String
  value : Value
  /-- The user's own words for it, in the same normalized form as `Turn.plain`. -/
  quote : String := ""
deriving Repr, DecidableEq

/-- How the reply to a `confirm` question was read. -/
inductive Reading
  /-- A clear yes to exactly this question. -/
  | yes
  | no
  /-- Anything else, such as a question, a condition, a correction, or something unrelated. -/
  | other
deriving Repr, DecidableEq

/-- A fact that the user leaves out, because they don't have it or don't want to say. -/
structure Omission where
  fact : String
  /-- The words in which the user said so, in the same normalized form as `Turn.plain`. -/
  quote : String := ""
deriving Repr, DecidableEq

/-- A question and the reply to it. A separate model call reads them without the rest of the conversation, so
that nothing said earlier can influence the result. -/
structure Exchange where
  question : String
  reply : String
  /-- Descriptions of the facts that the user had left out when the question was asked. If the reply now gives
  one of them, it isn't a yes to exactly this question. -/
  without : List String := []
deriving Repr, DecidableEq

/-- A lookup with other values than the ones that are known, for a question like "and what would it be for
fifty?" -/
structure Suppose where
  fact : String
  given : List Note
deriving Repr, DecidableEq

/-- Everything that a model can pass to the engine in one note, apart from the words to say. -/
structure Notes where
  facts : List Note := []
  /-- What the user asks for. The first one is what they want most. -/
  want : List String := []
  drop : List String := []
  /-- The facts that the model has just asked the user for. -/
  asked : List String := []
  /-- What the user leaves out. -/
  without : List Omission := []
  suppose : List Suppose := []
  /-- Whether the user asked for a moment. -/
  wait : Bool := false
  /-- Whether the user asked for a person, or needs one. -/
  human : Bool := false
  /-- The words with which the user says goodbye, or that they need nothing more. -/
  bye : Option String := none
  /-- What the host couldn't parse, such as a date that isn't one. The model is told about it. -/
  faults : List String := []
deriving Repr, DecidableEq

/-- All notes with values, including those for what-ifs. -/
def Notes.all (notes : Notes) : List Note :=
  notes.facts ++ notes.suppose.flatMap fun x => x.given

/-- A model call in progress. -/
structure Thought where
  id : Nat
  since : Time
  /-- The user's words so far in their normalized form, if the call was started before it was certain that the
  user had finished. `draft` has the same words as they were written. -/
  guess : Option String := none
  draft : String := ""
  /-- The question that the user may have just answered. A separate call reads whether the reply was a yes. -/
  question : Option Question := none
  reading : Option Reading := none
  /-- Words of the model that are held back until `held` is false and the check for `watch` facts is done. -/
  words : String := ""
  /-- Whether the rest of the model's words are dropped. This is the case when the user said yes and the
  engine goes ahead, when the answer was cut off and the rest would leave a gap, or when `mending` is set. -/
  muted : Bool := false
  /-- Whether the model has already asked the user something and is only called again to correct its note. Its
  words aren't said, because it would ask the same question again. -/
  mending : Bool := false
  /-- The facts that the model was told are missing, and in `asked` the ones that it says it asked for. -/
  shown : List String := []
  asked : List String := []
  /-- The requests that the model was told about. If it notes one of them again, that isn't a new request. -/
  wants : List String := []
  /-- The results of what-ifs that the model was told. -/
  asides : List String := []
  /-- The runs that the model was told have failed. -/
  failed : List Nat := []
  /-- Whether the model was told something that the user has to hear before the engine may ask for a yes. -/
  due : Bool := false
  /-- Whether the model was asked if the user really wants to leave. -/
  parting : Bool := false
  /-- Whether the model still has to note something that the user said. Such a call goes on even after the
  user has left. -/
  vital : Bool := false
  /-- Whether the model has written its note. Any words that come after it are ignored. -/
  noted : Bool := false
  /-- The note, while it's held back together with the words. -/
  notes : Option Notes := none
  finished : Bool := false
deriving Repr, DecidableEq

/-- Whether the words and the note have to be held back: it isn't certain yet that the user had finished, or
their reply to a question is still being read. -/
def Thought.held (t : Thought) : Bool :=
  t.guess.isSome || (t.question.isSome && t.reading.isNone)

/-- A separate model call that checks the user's words for the `watch` facts. -/
structure Lookout where
  id : Nat
  since : Time
  /-- The user's words, if the call was started before it was certain that the user had finished. -/
  guess : Option String := none
  /-- Whether it took too long. The reply no longer waits for it, but the result still counts when it
  arrives. -/
  late : Bool := false
  /-- The result, while it isn't certain yet that the user has said these words. -/
  found : Option (List Note) := none
deriving Repr, DecidableEq

/-- One message of the conversation, as the model sees it. -/
structure Message where
  who : Speaker
  text : String
deriving Repr, DecidableEq

structure Prompt where
  /-- The instructions. They stay the same for the whole conversation, so providers can cache them. -/
  system : String
  /-- The conversation so far. It only grows, so providers can cache this too. -/
  messages : List Message
  /-- The current situation. It comes last. -/
  situation : String
deriving Repr, DecidableEq

/-- Something that the host has to do. -/
inductive Effect
  /-- Call the model, and stream back `spoke`, `noted` and `thought` with this id. If there is an `exchange`,
  also make a separate call at the same time that reads whether the reply is a yes, and report `read`. -/
  | think (id : Nat) (prompt : Prompt) (exchange : Option Exchange)
  /-- Make a separate model call that checks this reply for the agent's `watch` facts. Run it at the same time
  as everything else, and report `sensed`. -/
  | watch (id : Nat) (exchange : Exchange)
  /-- The check with this id takes too long, so the reply goes out without it. Its result still counts when it
  arrives. -/
  | missed (id : Nat)
  /-- Cancel this model call. Nothing more follows under its id. -/
  | forget (id : Nat)
  /-- Say this next. More text may follow under the same id. -/
  | say (id : Nat) (text : String)
  /-- Nothing more follows under this id. -/
  | close (id : Nat)
  /-- Stop talking at once, and report `cut` for what was playing. -/
  | hush
  /-- Run the application code of this fact, and report `ran`. -/
  | run (id : Nat) (fact : String) (inputs : List Input)
  /-- Send `tick` at this time. This replaces the previous alarm. -/
  | wake (time : Time)
  /-- Hand the conversation over to a person. -/
  | handoff (reason : String)
  /-- End the conversation once everything has been played. If it isn't over yet, there's still something to
  check, so report `gone`. -/
  | leave
deriving Repr, DecidableEq

/-- The result of a what-if. -/
structure Aside where
  fact : String
  inputs : List Input
  /-- The result as the model is told. -/
  text : String
  /-- The turn in which the model told the user about this. They may not have heard it yet. -/
  turn : Option Nat := none
deriving Repr, DecidableEq

/-- A record that the user has been told about a failed run. -/
structure Admission where
  run : Nat
  /-- The turn in which the model told the user about this. They may not have heard it yet. -/
  turn : Nat
deriving Repr, DecidableEq

/-- The model noted a request for an act that was already done or running, and it couldn't know that when it was called. The
note may only have been about the act that the user was waiting for. -/
structure Repeat where
  fact : String
  /-- The number of the first model call that can know it. That call decides whether the user wants it once more. -/
  since : Nat
deriving Repr, DecidableEq

structure State where
  /-- The notebook. Use `look` to read it, because not every entry in it still counts. -/
  known : List Known := []
  /-- What the user has asked for, latest first. When the latest request is done, the engine goes back to the
  one before. -/
  wants : List String := []
  /-- The facts that the user has given or was asked for, latest first. This decides which way the engine
  continues with if there are several. -/
  leaning : List String := []
  runs : List Run := []
  failures : List Failure := []
  admitted : List Admission := []
  deeds : List Deed := []
  /-- The results of what-ifs. -/
  asides : List Aside := []
  /-- Everything that was said, oldest first. -/
  talk : List Turn := []
  /-- The ids of the user's turns that the model has declined to answer. It isn't shown them again, because it
  would decline every time. -/
  hidden : List Nat := []
  /-- Lines about results that haven't been said yet: a `done` or `unsure` line, or the words that came with a
  "no". -/
  receipts : List Turn := []
  /-- The question that the user has heard and that is waiting for a yes. -/
  question : Option Question := none
  /-- The questions that the user has heard so far. This is how the engine knows when to stop asking the same
  thing. -/
  asked : List Question := []
  /-- The questions that the user said no to. -/
  declined : List Question := []
  thought : Option Thought := none
  /-- The running checks for `watch` facts. -/
  lookouts : List Lookout := []
  /-- Whether something happened that the model should respond to. -/
  news : Bool := false
  /-- Whether the user has said something that no model call has noted yet. Until then, the engine doesn't ask
  for a yes, and it starts no acts except those that the user has just agreed to and those that are
  `urgent`. -/
  unread : Bool := false
  /-- Whether the user's last words have been noted without anything left to correct. A new request in a later
  note is then the model's own idea, until the user speaks again. -/
  settled : Bool := false
  /-- What the model has offered the user, and they haven't answered yet. It isn't done until they accept. -/
  offered : List String := []
  /-- The first turn of what the user said last. Quotes from this turn on can change what is known. -/
  latest : Nat := 0
  /-- Whether there is something that the model hasn't been told yet, and that the user has to hear before the
  engine may ask for a yes. -/
  due : Bool := false
  /-- The mistakes in the model's last note, for the model to correct. -/
  refused : List String := []
  /-- The number of extra model calls to correct something, since the user last spoke or the application
  supplied something that was missing. -/
  extra : Nat := 0
  /-- The number of all model calls since then. Each call can lead to more work and that to the next call, so
  there is a limit. -/
  calls : Nat := 0
  /-- The number of model calls that have failed in a row. -/
  lost : Nat := 0
  /-- Whether the user is talking right now. -/
  person : Bool := false
  /-- The time by which the user has to hear something, if they're waiting. -/
  owed : Option Time := none
  /-- Whether the user has said something or is waiting for a result, and hasn't had an answer since. A filler
  doesn't count as an answer. -/
  unanswered : Bool := false
  /-- Whether the model was called again because it had said nothing to the user. -/
  urged : Bool := false
  /-- The question that the user said yes to with their last words. -/
  agreed : Option String := none
  /-- Whether nothing has been done after that yes so far, and the user doesn't know it. -/
  vain : Bool := false
  fillers : Nat := 0
  /-- The number of fillers said in the whole conversation. This is used to take turns between them. -/
  filled : Nat := 0
  /-- How many times in a row the agent was cut off although nobody interrupted it. -/
  missed : Nat := 0
  /-- The time to check in, if nobody is talking. -/
  quiet : Option Time := none
  /-- Whether the user asked for a moment. The engine then waits longer before it checks in. -/
  patient : Bool := false
  /-- The values that the model has asked the user back about. Until the user has answered or the value has
  changed, the engine doesn't ask for a yes, because their answer could be taken for one. -/
  recheck : List Input := []
  /-- What the model has asked the user for since they last spoke. While that is missing, the engine doesn't
  ask a question of its own, and the model is told not to ask again. -/
  sought : List String := []
  /-- What the model has asked the user for so far. A fact is in here once for each time the user said
  something after being asked for it. -/
  begged : List String := []
  /-- The facts that the user leaves out, because they don't have them or don't want to say. -/
  waived : List String := []
  /-- What the user has said for a choice before the list was there, as the model noted it. The model is
  reminded of it as soon as the list is there. This is cleared when the user says something else, because they
  may have changed their mind. -/
  hints : List Note := []
  /-- Requests that only count if the model notes them again. -/
  repeats : List Repeat := []
  /-- In how many of the user's turns in a row the model has asked back. This is limited, so that a model that
  always lists something can't keep the engine from asking for a yes. -/
  rechecks : Nat := 0
  /-- The facts that were missing when the application last supplied something that the model hasn't seen
  yet. -/
  lacked : List String := []
  nudged : Nat := 0
  /-- Whether the user has been silent for so long that the agent should check in. -/
  lull : Bool := false
  /-- Whether the conversation ends once the current work is done. -/
  leaving : Bool := false
  /-- Set once the user has left. Nothing is said any more, and the engine works on their last words until
  this time. -/
  gone : Option Time := none
  over : Bool := false
  nextId : Nat := 1
  /-- The effects of the current step, in order. -/
  out : List Effect := []
deriving Repr, DecidableEq

/-- Whether the agent has to be silent, because the user is talking or has left. -/
def State.hushed (s : State) : Bool :=
  s.person || s.gone.isSome

/-- Whether the user has said something since the question was asked. A model decides whether that was a
yes. -/
def Question.replied (q : Question) (s : State) : Bool :=
  s.talk.any fun t => t.answers q.turn

/-- Whether the turn that tells the user about this is still being played. -/
def Aside.telling (x : Aside) (s : State) : Bool :=
  (x.turn.map fun id => s.talk.any fun t => t.id == id && t.hearing == .saying).getD false

/-- Whether this is dealt with: the user has heard it, or the model chose not to mention it. -/
def Aside.told (x : Aside) (s : State) : Bool :=
  x.turn.isSome && !x.telling s

/-- Whether the user has been told that `fact` failed for this `reason`. With `telling`, it's enough that it's
being said right now. -/
def State.knows (s : State) (fact reason : String) (telling : Bool := false) : Bool :=
  ((s.failures.reverse.find? fun x => x.fact == fact && x.reason == reason).map fun x =>
    s.admitted.any fun y =>
      y.run == x.id && (telling || !s.talk.any fun t => t.id == y.turn && t.hearing == .saying)).getD false

/-- Whether the application code gave the exact words in which the user is told about this failure. -/
def State.worded (s : State) (fact reason : String) : Bool :=
  ((s.failures.reverse.find? fun x => x.fact == fact && x.reason == reason).map fun x => x.worded).getD false

/-- The failure with which application code rejected the value of `fact`, unless a new value has been noted
since. -/
def State.turnedDown (s : State) (fact : String) : Option Failure :=
  match s.known.find? fun k => k.fact == fact with
  | none => none
  | some k => if !k.spent then none else s.failures.reverse.find? fun x => x.stale.contains fact && k.turn ≤ x.id

/-! ## The notebook -/

/-- Finds an entry and checks that it still counts: all of its inputs have to count too, and have the same
values as back then. If a `firm` entry has an input that is no longer known, it still counts. `fuel` limits
the depth. -/
def alive : Nat → List Known → String → Option Known
  | 0, _, _ => none
  | fuel + 1, known, fact =>
    match known.find? fun k => k.fact == fact with
    | none => none
    | some k =>
      if !k.spent && k.inputs.all fun i =>
          match alive fuel known i.fact with
          | some x => x.value.data == i.value.data
          | none => k.firm
      then some k else none

/-- What is known about `fact` now. An entry stops counting when one of its inputs changes, and counts again
when the old value comes back. -/
def look (known : List Known) (fact : String) : Option Known :=
  alive (known.length + 1) known fact

/-- Whether an entry counts, if `live` has everything that counts among its inputs. -/
def Known.counts (k : Known) (live : List Known) : Bool :=
  !k.spent && k.inputs.all fun i =>
    match live.find? fun x => x.fact == i.fact with
    | some x => x.value.data == i.value.data
    | none => k.firm

/-- The facts in the notebook, and which others in it each of them was made from. The oldest come first. -/
def origins (known : List Known) : Web :=
  known.reverse.map fun k =>
    let inputs := ((known.find? fun x => x.fact == k.fact).map fun x => x.inputs).getD []
    { name := k.fact, needs := (inputs.map fun i => i.fact).filter fun fact => known.any fun x => x.fact == fact }

/-- Adds the entry for `fact` to `live` if it counts. -/
def addLive (known live : List Known) (fact : String) : List Known :=
  match known.find? fun k => k.fact == fact with
  | some k => if k.counts live then k :: live else live
  | none => live

/-- Checks all entries, given the ones that counted so far. -/
def recount (known live : List Known) : List Known :=
  (known.filterMap fun k => known.find? fun x => x.fact == k.fact).filter fun k => k.counts live

/-- All entries that count. If entries were made from each other in a circle, there is no order, and they're
checked as often as `alive` would do it. -/
def counting (known : List Known) : List Known :=
  let order := (origins known).order
  if order.left.isEmpty then order.names.foldl (fun live fact => addLive known live fact) []
  else recount known (known.foldl (fun live _ => recount known live) [])

def lookFast (known : List Known) (fact : String) : Option Known :=
  match known.find? fun k => k.fact == fact with
  | none => none
  | some k =>
    if k.inputs.isEmpty then if k.spent then none else some k
    else (counting known).find? fun x => x.fact == fact

theorem alive_succ (fuel : Nat) (known live : List Known) (fact : String)
    (h : ∀ k, known.find? (fun k => k.fact == fact) = some k → ∀ i ∈ k.inputs,
      live.find? (fun x => x.fact == i.fact) = alive fuel known i.fact) :
    alive (fuel + 1) known fact = (known.find? fun k => k.fact == fact).filter fun k => k.counts live := by
  conv => lhs; unfold alive
  cases found : known.find? fun k => k.fact == fact with
  | none => rfl
  | some k =>
    have same : (k.inputs.all fun i => match alive fuel known i.fact with
        | some x => x.value.data == i.value.data
        | none => k.firm) = k.inputs.all fun i => match live.find? fun x => x.fact == i.fact with
        | some x => x.value.data == i.value.data
        | none => k.firm := by
      rw [Bool.eq_iff_iff]; simp only [List.all_eq_true]
      constructor <;> intro all i hi <;> have := all i hi <;> rw [h k found i hi] at * <;> exact this
    simp only [same, Option.filter, Known.counts]
    rfl

theorem recount_find (known live : List Known) (fact : String) :
    (recount known live).find? (fun k => k.fact == fact) = (known.find? fun k => k.fact == fact).filter fun k => k.counts live := by
  have first : ∀ e ∈ recount known live, (known.find? fun k => k.fact == e.fact) = some e ∧ e.counts live = true := by
    intro e he
    simp only [recount, List.mem_filter, List.mem_filterMap] at he
    obtain ⟨⟨k, _, found⟩, counts⟩ := he
    have : e.fact = k.fact := by simpa using List.find?_some found
    exact ⟨by rw [this]; exact found, counts⟩
  cases here : (recount known live).find? fun k => k.fact == fact with
  | some e =>
    have name : e.fact = fact := by simpa using List.find?_some here
    have := first e (List.mem_of_find?_eq_some here)
    rw [name] at this
    simp [this.1, this.2, Option.filter]
  | none =>
    cases found : known.find? fun k => k.fact == fact with
    | none => rfl
    | some k =>
      have name : k.fact = fact := by simpa using List.find?_some found
      by_cases counts : k.counts live = true
      · have : k ∈ recount known live := by
          simp only [recount, List.mem_filter, List.mem_filterMap]
          exact ⟨⟨k, List.mem_of_find?_eq_some found, by rw [name]; exact found⟩, counts⟩
        have := List.find?_eq_none.mp here k this
        simp [name] at this
      · simp [Option.filter, counts]

theorem recounts_find (known : List Known) (fact : String) : ∀ (counter live : List Known) (fuel : Nat),
    (∀ fact, live.find? (fun k => k.fact == fact) = alive fuel known fact) →
    (counter.foldl (fun live _ => recount known live) live).find? (fun k => k.fact == fact) = alive (fuel + counter.length) known fact
  | [], _, _, h => h fact
  | _ :: counter, live, fuel, h => by
    rw [List.foldl_cons, recounts_find known fact counter (recount known live) (fuel + 1) fun fact => by
      rw [recount_find, alive_succ fuel known live fact fun _ _ i _ => h i.fact]]
    simp only [List.length_cons]; congr 1; omega

theorem mem_origins {known : List Known} {x : String} {needs : List String} (h : ⟨x, needs⟩ ∈ origins known) :
    ∃ k, (known.find? fun k => k.fact == x) = some k
      ∧ needs = (k.inputs.map fun i => i.fact).filter fun fact => known.any fun x => x.fact == fact := by
  simp only [origins, List.mem_map, List.mem_reverse, Links.mk.injEq] at h
  obtain ⟨k, mem, rfl, rfl⟩ := h
  cases found : known.find? fun x => x.fact == k.fact with
  | none => have := List.find?_eq_none.mp found k mem; simp at this
  | some e => exact ⟨e, rfl, rfl⟩

theorem origins_mem {known : List Known} {k : Known} (h : k ∈ known) : ∃ needs, ⟨k.fact, needs⟩ ∈ origins known := by
  simp only [origins, List.mem_map, List.mem_reverse, Links.mk.injEq]
  exact ⟨_, k, h, rfl, rfl⟩

theorem alive_unknown {known : List Known} {fact : String} (h : (known.find? fun k => k.fact == fact) = none) (fuel : Nat) :
    alive fuel known fact = none := by
  cases fuel <;> simp [alive, h]

theorem counting_find (known : List Known) (fact : String) :
    (counting known).find? (fun k => k.fact == fact) = look known fact := by
  unfold counting look
  dsimp only
  split
  · rename_i none_left
    have all := Web.InOrder.fold (σ := List Known) 0 (value := fun fuel x => alive fuel known x)
      (get := fun live x => live.find? fun k => k.fact == x) (add := addLive known) (start := [])
      (fun live x y ne => by
        unfold addLive
        split
        · rename_i k found
          have : k.fact = x := by simpa using List.find?_some found
          split
          · rw [List.find?_cons_of_neg]; simp [this, Ne.symm ne]
          · rfl
        · rfl)
      (fun names live x needs sorted mem ready below other fuel enough => by
        obtain ⟨k, found, rfl⟩ := mem_origins mem
        have name : k.fact = x := by simpa using List.find?_some found
        have inputs := alive_succ fuel known live x fun e he i hi => by
          rw [found] at he; cases he
          by_cases here : (known.any fun x => x.fact == i.fact) = true
          · exact below _ (ready _ (List.mem_filter.mpr ⟨List.mem_map.mpr ⟨i, hi, rfl⟩, here⟩)) fuel enough
          · have : (known.find? fun x => x.fact == i.fact) = none := by
              rw [List.find?_eq_none]; intro x hx e; exact here (List.any_eq_true.mpr ⟨x, hx, e⟩)
            rw [alive_unknown this, other]; · rfl
            intro hn
            obtain ⟨_, h⟩ := sorted.mem hn
            obtain ⟨_, h, _⟩ := mem_origins h
            rw [this] at h; cases h
        rw [inputs]
        unfold addLive
        rw [found]
        by_cases counts : k.counts live = true
        · simp [counts, Option.filter, name]
        · simp only [counts, Option.filter]
          by_cases old : x ∈ names
          · have := below x old (fuel + 1) (by omega)
            rw [inputs, found] at this
            simpa [counts, Option.filter] using this
          · simpa using other x old)
      (origins known).order_sound.1.sorted
    by_cases here : fact ∈ (origins known).order.names
    · refine all.1 fact here _ ?_
      have := (origins known).order_size
      simp only [origins, List.length_map, List.length_reverse] at this ⊢; omega
    · have := all.2 fact here
      refine Eq.trans this (Eq.symm (alive_unknown ?_ _))
      rw [List.find?_eq_none]
      intro k hk e
      obtain ⟨needs, mem⟩ := origins_mem hk
      exact here (by simpa [show k.fact = fact by simpa using e] using Web.order_all none_left mem)
  · rw [recount_find, ← alive_succ known.length known _ fact fun _ _ i _ => ?_]
    have := recounts_find known i.fact known [] 0 fun _ => rfl
    simpa using this

@[csimp] theorem look_fast : @look = @lookFast := by
  funext known fact
  unfold lookFast
  split
  · rename_i none_found
    exact alive_unknown none_found _
  · rename_i k found
    split
    · rename_i empty
      unfold look alive
      simp only [found, List.isEmpty_iff.mp empty, List.all_nil, Bool.and_true]
      cases k.spent <;> rfl
    · exact (counting_find known fact).symm

/-- What is known about `fact`, or `none` if the user has left it out. -/
def stated (known : List Known) (fact : String) : Option Known :=
  match look known fact with
  | some k => if k.value.isNothing then none else some k
  | none => none

/-- The language that the user speaks, or `none` if that's the agent's first language. -/
def Agent.tongue (a : Agent) (known : List Known) : Option Tongue :=
  (a.language.bind fun l => look known l).bind fun k => a.tongues.find? fun t => t.language == k.value.data

/-- That language as `Rendering.pick` expects it. -/
def Agent.spoken (a : Agent) (known : List Known) : Option String :=
  (a.tongue known).map fun t => t.language

/-- The agent in the language that the user speaks. -/
def Agent.speaking (a : Agent) (known : List Known) : Agent :=
  match a.tongue known with
  | some t => a.inTongue t
  | none => a

/-- Stores an entry and removes the old one for the same fact. -/
def learn (known : List Known) (k : Known) : List Known :=
  k :: known.filter fun other => other.fact != k.fact

def forget (known : List Known) (facts : List String) : List Known :=
  known.filter fun k => !facts.contains k.fact

/-- Marks these facts as out of date. The entries stay in the notebook, so the engine still knows what they
were based on. -/
def retire (known : List Known) (facts : List String) : List Known :=
  known.map fun k => if facts.contains k.fact then { k with spent := true } else k

/-- Whether all inputs are still known with the same values. -/
def current (inputs : List Input) (known : List Known) : Bool :=
  inputs.all fun i =>
    match look known i.fact with
    | some k => k.value.data == i.value.data
    | none => false

def currentFast (inputs : List Input) (known : List Known) : Bool :=
  if inputs.isEmpty then true else
  let live := counting known
  inputs.all fun i =>
    match live.find? fun k => k.fact == i.fact with
    | some k => k.value.data == i.value.data
    | none => false

@[csimp] theorem current_fast : @current = @currentFast := by
  funext inputs known
  unfold current currentFast
  simp only [counting_find]
  cases inputs <;> rfl

/-- Whether none of the inputs has another value now. Inputs that are no longer known don't matter. -/
def undisturbed (inputs : List Input) (known : List Known) : Bool :=
  inputs.all fun i =>
    match look known i.fact with
    | some k => k.value.data == i.value.data
    | none => true

/-- The facts whose values a line mentions. -/
def Line.facts (line : Line) : List String :=
  line.flatMap fun p =>
    match p with
    | .value facts => facts
    | .words _ => []

/-- The facts whose values are mentioned in the question of a `confirm` fact. -/
def Fact.named (f : Fact) : List String :=
  match f.how with
  | .confirm line _ => line.facts
  | _ => []

/-- Whether a value that the question mentions has changed since, so that a yes to it no longer counts. -/
def Question.outdated (a : Agent) (q : Question) (known : List Known) : Bool :=
  let named := ((a.find q.fact).map fun f => f.named).getD []
  !undisturbed (q.inputs.filter fun i => named.contains i.fact) known

/-- Whether something that the known value depends on has changed, so that the user has to give an answer
again. The list of a `pick` doesn't matter here: if it's looked up again, what the user said may still fit an
item on it. -/
def Fact.lapsed (f : Fact) (known : List Known) : Bool :=
  match known.find? fun k => k.fact == f.name with
  | none => false
  | some k => !current (k.inputs.filter fun i => !f.picksFrom i.fact) known

/-- Whether an act has already used this value, or the value is out of date because of an act. If the user
asked for two things at once, their words still count for the other one. -/
def Fact.used (f : Fact) (value : Value) (s : State) : Bool :=
  (s.deeds.any fun d => d.inputs.any fun i => i.fact == f.name && i.value.data == value.data)
    || s.known.any fun k => k.fact == f.name && k.spent && k.value.data == value.data

/-- Whether anything the user has said so far can count for `fact`, and not only their last words. Older words
don't count if an act has been done with a value for it, because they may have been about that act. They also
don't count if the old value expires or no longer counts, because `keepSaid` wouldn't accept them. -/
def recalls (a : Agent) (s : State) (fact : String) : Bool :=
  ((a.find fact).map fun f => f.lasts.isNone && !f.lapsed s.known).getD false
    && !(s.deeds.any fun d => a.leads a.depth d.fact fact)
    && !s.known.any fun k => k.fact == fact && k.spent

/-! ## Needs -/

def Need.holds (n : Need) (known : List Known) : Bool :=
  match look known n.fact with
  | some k => k.trust.covers n.trust && n.test.passes k.value
  | none => false

/-- Whether everything `f` needs is known, trusted enough, and passes its tests. -/
def Fact.ready (f : Fact) (known : List Known) : Bool :=
  f.allNeeds.all fun group => group.any fun way => way.all fun n => n.holds known

/-- `Need.holds`, if `live` has everything that is known now. -/
def Need.holdsIn (n : Need) (live : List Known) : Bool :=
  match live.find? fun k => k.fact == n.fact with
  | some k => k.trust.covers n.trust && n.test.passes k.value
  | none => false

theorem Need.holdsIn_eq (n : Need) (known : List Known) : n.holdsIn (counting known) = n.holds known := by
  unfold Need.holdsIn Need.holds; rw [counting_find]

def Fact.readyFast (f : Fact) (known : List Known) : Bool :=
  if f.allNeeds.isEmpty then true else
  let live := counting known
  f.allNeeds.all fun group => group.any fun way => way.all fun n => n.holdsIn live

@[csimp] theorem Fact.ready_fast : @Fact.ready = @Fact.readyFast := by
  funext f known
  unfold Fact.ready Fact.readyFast
  simp only [Need.holdsIn_eq]
  cases f.allNeeds <;> rfl

/-- Removes repeated facts and keeps the first of each. -/
def distinct (inputs : List Input) : List Input :=
  inputs.foldl (fun all i => if all.any fun x => x.fact == i.fact then all else all ++ [i]) []

/-- The values that meet the needs of `f`. This is what the value of `f` will be made from. Ways that aren't
met as a whole are left out. -/
def Fact.gather (f : Fact) (known : List Known) : List Input :=
  distinct (f.allNeeds.flatMap fun group =>
    (group.filter fun way => way.all fun n => n.holds known).flatMap fun way => way.filterMap fun n =>
      (look known n.fact).map fun k => { fact := k.fact, value := k.value, trust := k.trust })

def Fact.gatherFast (f : Fact) (known : List Known) : List Input :=
  if f.allNeeds.isEmpty then [] else
  let live := counting known
  distinct (f.allNeeds.flatMap fun group =>
    (group.filter fun way => way.all fun n => n.holdsIn live).flatMap fun way => way.filterMap fun n =>
      (live.find? fun k => k.fact == n.fact).map fun k => { fact := k.fact, value := k.value, trust := k.trust })

@[csimp] theorem Fact.gather_fast : @Fact.gather = @Fact.gatherFast := by
  funext f known
  unfold Fact.gather Fact.gatherFast
  simp only [Need.holdsIn_eq, counting_find]
  cases f.allNeeds <;> rfl

/-- Whether `inputs` alone meet this need. -/
def Need.metBy (n : Need) (inputs : List Input) : Bool :=
  inputs.any fun i => i.fact == n.fact && i.trust.covers n.trust && n.test.passes i.value

/-- Whether `inputs` alone meet everything `f` needs. -/
def Fact.metBy (f : Fact) (inputs : List Input) : Bool :=
  f.allNeeds.all fun group => group.any fun way => way.all fun n => n.metBy inputs

/-- If there is a yes among the inputs, this removes everything that the yes doesn't cover. Another way to
meet a need may have been met since the question was asked. -/
def agreed (a : Agent) (known : List Known) (inputs : List Input) : List Input :=
  let yeses := inputs.filter fun i => a.isConfirm i.fact
  inputs.filter fun i => yeses.all fun yes =>
    yes.fact == i.fact
      || (((look known yes.fact).map fun k => k.inputs).getD []).any fun x => x.fact == i.fact

/-- Traces `inputs` back to what the user, the application or the model gave. `fuel` limits the depth. -/
def rootsOf (a : Agent) (known : List Known) : Nat → List Input → List Input
  | 0, _ => []
  | fuel + 1, inputs =>
    distinct (inputs.flatMap fun i =>
      (if ((a.find i.fact).map fun f => f.open || f.supplied).getD false then [i] else [])
        ++ rootsOf a known fuel (((look known i.fact).map fun k => k.inputs).getD []))

/-- What `rootsOf` gives for these inputs if `found` has what it gives for the inputs of each of them. -/
def rootsAmong (a : Agent) (found : List (String × List Input)) (inputs : List Input) : List Input :=
  distinct (inputs.flatMap fun i =>
    (if ((a.find i.fact).map fun f => f.open || f.supplied).getD false then [i] else [])
      ++ ((found.find? fun x => x.1 == i.fact).map fun x => x.2).getD [])

def addRoots (a : Agent) (live : List Known) (found : List (String × List Input)) (fact : String) :
    List (String × List Input) :=
  (fact, rootsAmong a found (((live.find? fun k => k.fact == fact).map fun k => k.inputs).getD [])) :: found

/-- The roots of everything in `live`, if entries were made from each other in a circle. -/
def rootsWithin (a : Agent) (live : List Known) : Nat → List (String × List Input)
  | 0 => []
  | fuel + 1 =>
    let found := rootsWithin a live fuel
    live.map fun k => (k.fact, rootsAmong a found k.inputs)

def rootsOfFast (a : Agent) (known : List Known) (fuel : Nat) (inputs : List Input) : List Input :=
  if fuel == 0 then [] else
  let order := (origins known).order
  let live := counting known
  if order.left.isEmpty && order.names.length < fuel then
    rootsAmong a (order.names.foldl (fun found fact => addRoots a live found fact) []) inputs
  else rootsAmong a (rootsWithin a live (fuel - 1)) inputs

theorem rootsAmong_eq {a : Agent} {known : List Known} {fuel : Nat} {found : List (String × List Input)} {inputs : List Input}
    (h : ∀ i ∈ inputs, ((found.find? fun x => x.1 == i.fact).map fun x => x.2).getD []
      = rootsOf a known fuel (((look known i.fact).map fun k => k.inputs).getD [])) :
    rootsAmong a found inputs = rootsOf a known (fuel + 1) inputs := by
  unfold rootsAmong; conv => rhs; unfold rootsOf
  rw [List.flatMap_def, List.flatMap_def, List.map_congr_left fun i hi => by rw [h i hi]]

theorem rootsOf_none (a : Agent) (known : List Known) (fuel : Nat) : rootsOf a known fuel [] = [] := by
  cases fuel <;> rfl

theorem rootsWithin_eq (a : Agent) (known : List Known) : ∀ (fuel : Nat) (fact : String),
    (((rootsWithin a (counting known) fuel).find? fun x => x.1 == fact).map fun x => x.2).getD []
      = rootsOf a known fuel (((look known fact).map fun k => k.inputs).getD [])
  | 0, _ => rfl
  | fuel + 1, fact => by
    unfold rootsWithin
    rw [← counting_find, List.find?_map]
    simp only [Function.comp_def, Option.map_map]
    cases (counting known).find? fun k => k.fact == fact with
    | none => exact (rootsOf_none a known _).symm
    | some k => exact rootsAmong_eq fun i _ => rootsWithin_eq a known fuel i.fact

theorem look_first {known : List Known} {fact : String} {k : Known} (h : look known fact = some k) :
    (known.find? fun k => k.fact == fact) = some k := by
  unfold look alive at h
  split at h
  · cases h
  · rename_i found
    split at h
    · rw [found, h]
    · cases h

theorem look_unknown {known : List Known} {fact : String} (h : ¬∃ k ∈ known, k.fact = fact) : look known fact = none :=
  alive_unknown (by rw [List.find?_eq_none]; intro k hk e; exact h ⟨k, hk, by simpa using e⟩) _

@[csimp] theorem rootsOf_fast : @rootsOf = @rootsOfFast := by
  funext a known fuel inputs
  unfold rootsOfFast
  cases fuel with
  | zero => rfl
  | succ fuel =>
    simp only [Nat.add_one_sub_one, Nat.succ_ne_zero, beq_iff_eq, ite_false]
    split
    · rename_i h
      simp only [Bool.and_eq_true, decide_eq_true_eq] at h
      obtain ⟨none_left, enough⟩ := h
      have all := Web.InOrder.fold 0 (value := fun fuel x => rootsOf a known fuel (((look known x).map fun k => k.inputs).getD []))
        (get := fun (found : List (String × List Input)) x => ((found.find? fun y => y.1 == x).map fun y => y.2).getD [])
        (add := addRoots a (counting known)) (start := [])
        (fun found x y ne => by simp [addRoots, Ne.symm ne])
        (fun names found x needs sorted mem ready below other fuel enough => by
          simp only [addRoots, List.find?_cons, beq_self_eq_true, Option.map_some, Option.getD_some, counting_find]
          refine rootsAmong_eq fun i hi => ?_
          by_cases here : ∃ k ∈ known, k.fact = i.fact
          · refine below _ (ready _ ?_) fuel enough
            obtain ⟨k, found, rfl⟩ := mem_origins mem
            cases now : look known x with
            | none => simp [now] at hi
            | some e =>
              rw [look_first now] at found; cases found
              simp only [now, Option.map_some, Option.getD_some] at hi
              simp only [List.mem_filter, List.mem_map, List.any_eq_true, beq_iff_eq]
              exact ⟨⟨i, hi, rfl⟩, here⟩
          · rw [look_unknown here]
            refine Eq.trans (other _ fun hn => here ?_) (rootsOf_none a known fuel).symm
            obtain ⟨_, h⟩ := sorted.mem hn
            obtain ⟨k, h, _⟩ := mem_origins h
            exact ⟨k, List.mem_of_find?_eq_some h, by simpa using List.find?_some h⟩)
        (origins known).order_sound.1.sorted
      refine (rootsAmong_eq fun i _ => ?_).symm
      by_cases here : i.fact ∈ (origins known).order.names
      · exact all.1 _ here _ (by omega)
      · refine Eq.trans (all.2 _ here) ?_
        rw [look_unknown]; · exact (rootsOf_none a known fuel).symm
        rintro ⟨k, hk, e⟩
        obtain ⟨needs, mem⟩ := origins_mem hk
        exact here (e ▸ Web.order_all none_left mem)
    · exact (rootsAmong_eq fun i _ => rootsWithin_eq a known fuel i.fact).symm

/-! ## Lines -/

def Piece.fill (p : Piece) (tongue : Option String) (inputs : List Input) : String :=
  match p with
  | .words text => text
  | .value facts =>
    let texts := facts.filterMap fun fact =>
      (inputs.find? fun i => i.fact == fact).map fun i => i.value.textIn tongue
    if texts.isEmpty then "…" else ", ".intercalate texts

/-- The text of a line with its values filled in. `tongue` is the language of the line. -/
def fill (tongue : Option String) (line : Line) (inputs : List Input) : String :=
  line.foldl (fun text piece => text ++ piece.fill tongue inputs) ""

structure Split where
  seen : Line := []
  kept : Line := []

/-- The line up to and including its last value, or the whole line if it has none. People often start to
answer before the rest of the line is over. -/
def gist (line : Line) : Line :=
  let split := line.foldl (fun (s : Split) piece =>
    let seen := s.seen ++ [piece]
    match piece with
    | .words _ => { s with seen := seen }
    | .value _ => { seen := seen, kept := seen }) {}
  if split.kept.isEmpty then line else split.kept

/-! ## Quotes -/

/-- Whether the user has said these words, in this order, since turn `first`. The words may be spread over
several of their turns. This is how the engine checks the quotes in the model's notes. -/
def quoted (talk : List Turn) (first : Nat) (quote : String) : Bool :=
  let theirs := talk.filter fun t => t.who == .person && first ≤ t.id && !t.plain.isEmpty
  !quote.isEmpty
    && Text.has (" " ++ " ".intercalate (theirs.map fun t => t.plain) ++ " ") (" " ++ quote ++ " ")

/-- Whether the user said this for `fact` only before application code rejected the same value. -/
def State.saidBefore (s : State) (fact : String) (value : Value) (quote : String) : Bool :=
  match s.turnedDown fact with
  | some x =>
    (s.known.any fun k => k.fact == fact && k.value.data == value.data)
      && quoted s.talk 0 quote && !quoted s.talk x.id quote
  | none => false

end Decorum
