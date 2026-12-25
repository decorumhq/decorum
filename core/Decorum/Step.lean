import Decorum.Brief

/-!
# The engine

`step` takes the agent, the time, an event and the state, and returns the next state. The `out` field of that
state lists what the host has to do. The host is the code around the core, such as
`adapters/typescript/src/conversation.ts`. It plays the words, calls the models, runs the application code, and reports
the results as more events. `step` itself is a pure function.

Every step has three parts:

1. `absorb` writes down what has happened: what was said, heard, noted or returned.
2. `drive` does everything that doesn't need a model.
3. `rest` calls the model if there is still something to say, or waits.

Application code is only started in `launch`, exact words are only said in `utter`, and the words of the model
are only passed on in `voice`. That makes it possible to prove something about them.
-/

namespace Decorum

/-- What application code returned. -/
inductive Outcome
  | ok (value : Value)
  /-- A clear no: not found, not allowed, not available. The user is told `tell` in exactly these words,
  unless it's empty. The facts in `stale` are out of date, like the list of free tables when one was just
  taken. With `free`, this doesn't count as an attempt. -/
  | no (reason : String) (tell : String) (stale : List String) (free : Bool)
  /-- It threw an error, or never returned. -/
  | broke (reason : String)
deriving Repr, DecidableEq

inductive Event
  | begin
  /-- The user started to talk. -/
  | speaking
  /-- The user has probably finished. This is what they've said so far. -/
  | maybe (text : String) (plain : String)
  /-- The user has finished. `plain` is `text` in lower case and without punctuation. It's empty if there was
  only noise. `seen` is the last turn that the user had seen when they started, if the host knows. -/
  | said (text : String) (plain : String) (seen : Option Nat)
  /-- The user pressed a button to answer the question in turn `turn`. -/
  | pressed (yes : Bool) (turn : Nat)
  /-- Everything that there is of this turn so far has been played or shown. -/
  | heard (id : Nat)
  /-- This turn was interrupted. `text` is what the user heard of it. -/
  | cut (id : Nat) (text : String)
  /-- The next words of the model. -/
  | spoke (call : Nat) (text : String)
  /-- How the reply to the question of this call was read. -/
  | read (call : Nat) (reading : Reading)
  | noted (call : Nat) (notes : Notes)
  /-- The check for `watch` facts is done, and this is what it found. -/
  | sensed (lookout : Nat) (found : List Note)
  /-- The model call is over. -/
  | thought (call : Nat)
  /-- The model call failed. If the model `declined` to answer, there is no point in asking the same thing
  again. -/
  | lost (call : Nat) (declined : Bool)
  | ran (run : Nat) (outcome : Outcome)
  /-- The application supplies the value of a `given` fact, or takes it back. -/
  | told (fact : String) (value : Option Value)
  /-- The application ends the conversation with these words. -/
  | finish (text : String)
  /-- The user has left. Nothing more is said, but the engine still works on what they said last, for up to 30
  seconds. With `atOnce` it stops right away, and only application code that is already running may finish. -/
  | gone (atOnce : Bool)
  /-- The conversation continues after the engine wasn't running for a while. The time limits of everything
  that was running start again, and the model is called again. -/
  | resumed
  | tick
deriving Repr, DecidableEq

/-! ## Talking -/

/-- Whether something the agent says is still being played. -/
def audible (s : State) : Bool :=
  s.talk.any fun t => t.hearing == .saying

/-- Whether a question that needs a yes is open or is being said right now. If a value in it has changed, it no longer
counts, and the engine asks again without waiting for an answer. -/
def asking (a : Agent) (s : State) : Bool :=
  (s.question.map fun q => !q.outdated a s.known).getD false
    || s.talk.any fun t => t.hearing == .saying && (t.line.map a.isConfirm).getD false

/-- Whether it's the user's turn to say yes or no. If they've said something else instead, for example because
the question needs a button, it's the agent's turn. -/
def awaiting (a : Agent) (s : State) : Bool :=
  asking a s && !(s.question.map fun q => q.replied s).getD false

/-- Says exact words. Does nothing while the user is talking or after they've left. An open question is
closed, because a "yes" could now be meant for these words. -/
def utter (t : Turn) (s : State) : State :=
  if s.hushed || t.text.isEmpty then s else
  { s with
    nextId := s.nextId + 1
    talk := s.talk ++ [{ t with id := s.nextId, who := .agent, hearing := .saying }]
    question := none
    owed := none
    unanswered := false
    quiet := none
    out := s.out ++ [.say s.nextId t.text, .close s.nextId] }

/-- Says the `fallback`, so that the user isn't left in silence when there is no answer. -/
def apologize (a : Agent) (s : State) : State :=
  { utter { text := (a.speaking s.known).fallback } s with unanswered := false, vain := false }

/-- Passes on words of the model. Does nothing while the user is talking or after they've left. If the engine
has said something since the model's last words, such as a filler, the model's turn moves behind that, because
`talk` is in the order in which things are played. -/
def voice (id : Nat) (text : String) (s : State) : State :=
  if s.hushed || text.isEmpty then s else
  let before := ((s.talk.find? fun t => t.isOf id).map fun t => t.text).getD ""
  { s with
    talk := (s.talk.filter fun t => !t.isOf id)
      ++ [{ id := id, text := before ++ text, hearing := .saying, own := true }]
    question := none
    owed := none
    unanswered := false
    vain := false
    quiet := none
    out := s.out ++ [.say id text] }

/-- Whether the user's words are still being checked for `watch` facts, and the check hasn't taken too long
yet. While this is true, no answer goes out. -/
def watching (s : State) : Bool :=
  s.lookouts.any fun w => !w.late

/-- Cancels the model call. `news` is set, so that the model is called again, if the call hadn't written its note
yet, if the note is still held back, or if the model was told something that the user has to hear. -/
def abandon (s : State) : State :=
  match s.thought with
  | none => s
  | some t =>
    { s with
      thought := none
      news := s.news || (!t.mending && (!t.noted || t.held || watching s)) || t.due
      due := s.due || t.due
      out := s.out ++ [.forget t.id] }

/-- If the reply to a question is still being read, opens that question again, even if something else has been
said since. -/
def reopen (s : State) : State :=
  match s.thought.bind fun t => t.question with
  | none => s
  | some q => { s with question := some q }

/-- Cancels the model call and restores what it was meant to deal with: the user's words still need an answer,
and the question that they may have answered is open again. If the call asked whether the user really wants to
leave, the next one asks that again. -/
def dropThought (s : State) : State :=
  let left := (s.thought.map fun t => t.parting && (!t.noted || t.held || watching s)).getD false
  let s := abandon (reopen s)
  if left then { s with refused := s.refused ++ [tooEarly] } else s

/-- Hands the conversation over to a person, unless the user has already left. -/
def handOff (reason : String) (s : State) : State :=
  if s.gone.isSome then s else
  let s := abandon s
  { s with over := true, out := s.out ++ [.handoff reason] }

def refuse (why : String) (s : State) : State :=
  { s with refused := s.refused ++ [why] }

/-! ## Yes and no -/

/-- The user agreed to exactly the values in `q`. If one of them has another value now, the yes doesn't count
and the engine asks again. If one is only out of date, it's looked up again first, and the yes counts if the
result is the same. -/
def grant (a : Agent) (now : Time) (trust : Trust) (q : Question) (s : State) : State :=
  -- The user has answered, so the number of times they've been asked starts again at zero.
  let s :=
    { s with
      question := none, agreed := some q.fact, vain := true, asked := s.asked.filter fun x => x.fact != q.fact }
  match a.find q.fact with
  | none => s
  | some f =>
    if f.confirms && undisturbed q.inputs s.known then
      { s with
        known := learn s.known
          { fact := f.name, value := { data := "true", text := "yes" }, trust := trust,
            inputs := q.inputs, since := now } }
    else s

/-- Drops the requests that the user won't say yes to for now. They're taken up again when the user asks for
them. -/
def shelve (a : Agent) (s : State) : State :=
  { s with wants := s.wants.filter fun w => (refused a s w).isEmpty }

/-- Calls `shelve` once the user's last words have been understood. Before that it's too early: the words may
contain the yes, or other values that make it a new question. -/
def giveUp (a : Agent) (s : State) : State :=
  if s.unread then s else shelve a s

def decline (q : Question) (s : State) : State :=
  { s with question := none, declined := s.declined ++ [q] }

/-- Acts on how the reply was read. If it was neither yes nor no, the question is closed for now and asked
again later. -/
def judge (a : Agent) (now : Time) (q : Question) (reading : Reading) (s : State) : State :=
  match reading with
  | .yes => grant a now .heard q s
  | .no => decline q s
  | .other => { s with question := none }

/-! ## Taking notes -/

/-- The user gave the same value again after something had failed with it, so it may be tried once more. It's
not enough if the model notes the same value again by itself, because that could go on forever. -/
def insist (fact : String) (s : State) : State :=
  { s with
    failures := s.failures.map fun x =>
      if x.id < s.latest && x.inputs.any fun i => i.fact == fact then { x with again := true }
      else x }

/-- Application code had rejected the value of `fact`, and the user has given one again. It's tried again even
if the value is the same, because only the application can tell whether it's enough now. This doesn't apply to
values that the model worked out by itself. -/
def offer (fact : String) (trust : Trust) (s : State) : State :=
  { s with
    failures := s.failures.map fun x =>
      if trust == .heard && x.stale.contains fact then { x with again := true } else x }

/-- The user has given another value for `fact`, so the questions about the old one are forgotten, including a
no to them. If the user goes back to the old value, they're asked again. -/
def reconsider (fact : String) (s : State) : State :=
  { s with
    asked := s.asked.filter fun q => !q.isAbout fact
    declined := s.declined.filter fun q => !q.isAbout fact }

/-- The user has just named something else for `f`, but it's too early to note that. The old value is marked
as out of date, so that it doesn't count again later, even if everything it was based on comes back the
same. -/
def supplant (f : Fact) (text : String) (s : State) : State :=
  if s.known.any fun k => k.fact == f.name && !k.value.reads text then
    { s with known := retire s.known [f.name] }
  else s

/-- The user wants this tried once more with the same values. -/
def retry (a : Agent) (want : String) (s : State) : State :=
  let stopped := (plan a s want).filterMap fun t =>
    match t with
    | .fix fact _ => some fact
    | _ => none
  { s with
    failures := s.failures.map fun x =>
      if x.id < s.latest && stopped.contains x.fact then { x with again := true } else x }

/-- Stores what the model noted. Only `fresh` words can change something that is already known. -/
def keep (now : Time) (f : Fact) (value : Value) (trust : Trust) (fresh : Bool) (s : State) :
    State :=
  let old := stated s.known f.name
  if (old.map fun k => k.value.data == value.data).getD false then
    if fresh then insist f.name s else s
  else if old.isSome && !fresh then
    refuse ("That is too old to change " ++ f.name ++ ". Quote what they have said since, or ask them.") s
  else if f.ready s.known then
    let s := { s with
      known := learn s.known
        { fact := f.name, value := value, trust := trust, inputs := f.gather s.known,
          since := now, turn := s.nextId } }
    if fresh then reconsider f.name (offer f.name trust s) else s
  else refuse ("It is too early for " ++ f.name ++ ".") (if fresh then supplant f value.text s else s)

/-- The first turn whose words can count for `value`. This is normally the user's latest turn. If the value
replaces another one, it can be any turn after the old one was noted, because the model often asks back before
it notes a correction. -/
def freshFrom (f : Fact) (value : Value) (s : State) : Nat :=
  match stated s.known f.name with
  | some k => if k.value.data == value.data then s.latest else min s.latest k.turn
  | none => s.latest

/-- Checks the quote for something the user said, and stores the value. The quote has to be in the turns from
`freshFrom` on, or in any turn if `old` words are accepted. If the value is already known, a wrong quote is
ignored. -/
def keepSaid (now : Time) (f : Fact) (value : Value) (quote : String) (old : Bool) (s : State) :
    State :=
  let fresh := quoted s.talk (freshFrom f value s) quote
  if s.saidBefore f.name value quote then
    refuse ("\"" ++ quote ++ "\" is too old for " ++ f.name ++ ". They have to say it again.") s
  else if fresh || (old && quoted s.talk 0 quote) then keep now f value .heard fresh s
  else if ((look s.known f.name).map fun k => k.value.data == value.data).getD false then s
  else if quoted s.talk 0 quote then
    refuse ("\"" ++ quote ++ "\" is too old for " ++ f.name ++ ". They have to say it again.") s
  else if quote.isEmpty then refuse ("The quote for " ++ f.name ++ " is missing. Copy what they said for it.") s
  else refuse ("They did not say \"" ++ quote ++ "\" for " ++ f.name ++ ".") s

/-- Whether older words can count for `value`. They can't if the fact expires, if the value has been used
already, or if the last answer belonged to something that has changed: another problem needs another
solution. -/
def oldWillDo (f : Fact) (value : Value) (s : State) : Bool :=
  f.lasts.isNone && !f.lapsed s.known && !f.used value s

def takeNote (now : Time) (f : Fact) (n : Note) (s : State) : State :=
  match f.how with
  | .infer => keep now f { n.value with items := [] } .assumed true s
  | .ask => keepSaid now f { n.value with items := [] } n.quote (oldWillDo f n.value s) s
  | .pick list =>
    match look s.known list with
    -- The list isn't there yet, so nothing can be picked. But the user no longer wants what they picked
    -- before if they now say something else.
    | none =>
      let first := ((s.known.find? fun k => k.fact == f.name).map fun k => min s.latest k.turn).getD s.latest
      if quoted s.talk first n.quote then supplant f n.value.text s else s
    | some k =>
      match k.value.items.find? fun i => i.text == n.value.text with
      | none => refuse (n.value.text ++ " is not how a choice for " ++ f.name ++ " is written. If they mean one of the choices, note it as it is listed, and say nothing about this. If not, do not note it again, but tell them that there is no such choice, and which there are.") s
      | some item => keepSaid now f item.value n.quote (oldWillDo f item.value s) s
  | _ => refuse ("You cannot note " ++ f.name ++ ".") s

/-- Takes one of the notes. If it's rejected, but the model has `asked` the user for the same fact in this
answer, the mistake isn't reported. The user is about to say it, and another model call would only ask them a
second time. -/
def takeOne (now : Time) (asked : List String) (f : Fact) (n : Note) (s : State) : State :=
  let next := takeNote now f n s
  if asked.contains f.name then { next with refused := s.refused } else next

/-- Takes all notes in the order of the configuration, so it doesn't matter in which order the model wrote
them. -/
def takeAll (a : Agent) (now : Time) (notes : List Note) (asked : List String) (s : State) : State :=
  a.facts.foldl (fun s f =>
    match notes.find? fun n => n.fact == f.name with
    | some n => takeOne now asked f n s
    | none => s) s

/-- Stores a blank value for something that the user leaves out. If they say it after all, the new value
replaces the blank, and whatever was made without it is out of date. -/
def skip (a : Agent) (now : Time) (f : Fact) (s : State) : State :=
  match a.blank f with
  | none => s
  | some value =>
    if !f.ready s.known then s else
    { s with
      known := learn s.known
        { fact := f.name, value := value, trust := .heard, inputs := f.gather s.known, since := now } }

/-! ## Starting work -/

/-- Starts application code. This is the only place that does. The inputs have to meet every need by
themselves. Acts with `away` aren't started once the user has left. -/
def launch (a : Agent) (now : Time) (f : Fact) (known : List Known) (aside : Bool) (s : State) :
    State :=
  let inputs := agreed a known (f.gather known)
  if !f.metBy inputs || (f.away && s.gone.isSome) then s else
  { s with
    nextId := s.nextId + 1
    runs := s.runs ++ [{ id := s.nextId, fact := f.name, inputs := inputs,
                         roots := rootsOf a known a.depth inputs, since := now, aside := aside }]
    -- The act uses up the yes.
    known := if f.acts then
        forget s.known ((inputs.filter fun i => a.isConfirm i.fact).map fun i => i.fact)
      else s.known
    -- The result of an act sets `news` again, so the model isn't called before that. Acts in `always` run in
    -- the background and don't do this.
    news := s.news && (!f.acts || a.always.contains f.name)
    vain := s.vain && !(f.acts && inputs.any fun i => a.isConfirm i.fact)
    out := s.out ++ [.run s.nextId f.name inputs] }

/-- Says the `wait` line of this run. -/
def tellWait (a : Agent) (r : Run) (s : State) : State :=
  match ((a.speaking s.known).find r.fact).bind fun f => f.work with
  | none => s
  | some w =>
    let s := utter { text := fill (a.spoken s.known) w.wait r.inputs } s
    { s with runs := s.runs.map fun x => if x.id == r.id then { x with told := true } else x }

/-- Whether nothing has been said since the user spoke. -/
def silent (s : State) : Bool :=
  (s.talk.getLast?.map fun t => t.who == .person).getD false

/-- Starts application code. For an act, the `wait` line is said right away if nothing else has been said
since the user spoke, because they have just told the agent to do it. An act with `away` is always announced,
so that nobody is taken out of the conversation without a word. -/
def start (a : Agent) (now : Time) (f : Fact) (s : State) : State :=
  let s := launch a now f s.known false s
  match s.runs.getLast? with
  | some r => if f.acts && (silent s || f.away) && r.fact == f.name then tellWait a r s else s
  | none => s

/-- Whether the same what-if has been tried since the user last spoke, or is running right now. -/
def tried (f : Fact) (inputs : List Input) (s : State) : Bool :=
  (s.asides.any fun x => x.fact == f.name && x.inputs == inputs)
    || s.runs.any fun r => r.aside && !r.late && r.fact == f.name && r.inputs == inputs

/-- Skips what the user leaves out for `name`, so that a what-if about it can do without it too. -/
def skipAll (a : Agent) (now : Time) (name : String) (s : State) : State :=
  (plan a s name).foldl (fun s t =>
    match t with
    | .skip fact => ((a.find fact).map fun f => skip a now f s).getD s
    | _ => s) s

/-- Starts a lookup with other values. This doesn't change anything that is known, so the quotes can come from
anything the user has said. A secret lookup can't be tried out, because it would already give too much away if
the model knew whether it works. -/
def suppose (a : Agent) (now : Time) (s : State) (x : Suppose) : State :=
  match a.find x.fact with
  | none => refuse ("There is no " ++ x.fact ++ ".") s
  | some f =>
    match f.work with
    | none => refuse ("Only a lookup can be tried out, not " ++ f.name ++ ".") s
    | some w =>
      let s := skipAll a now f.name s
      if w.act || f.secret || !w.whatIf then refuse (f.name ++ " cannot be tried out.") s
      else if w.limitOfTries ≤ attempts f w true s then
        refuse (f.name ++ " has been tried too often.") s
      else
        let supposed := takeAll a now x.given [] { s with latest := 0, refused := [] }
        let other := supposed.known
        -- If one of the values was rejected, the result would be the answer to a different question.
        if !supposed.refused.isEmpty then { s with refused := s.refused ++ supposed.refused }
        else if tried f (agreed a other (f.gather other)) s then s
        else if f.ready other then launch a now f other true s
        else refuse ("There is not enough to look up " ++ f.name ++ " yet.") s

/-! ## Moves that need no model -/

inductive Move
  | start (fact : String)
  | tell (fact : String)
  /-- Continue without this fact. -/
  | skip (fact : String)
  /-- Tell the user about a result. -/
  | report (news : Turn)
  /-- Remove this request, because it's done. -/
  | close (want : String)
deriving Repr, DecidableEq

/-- Whether the model isn't in the middle of an answer: no words are held back, and no more are coming. -/
def settled (s : State) : Bool :=
  !watching s && (s.thought.map fun t => !t.held && (t.noted || t.muted)).getD true

/-- Whether the agent was cut off three times in a row although the user said nothing. Repeating it doesn't
help then, so the engine waits until the user says something. -/
def unheard (s : State) : Bool :=
  3 ≤ s.missed

/-- Whether the engine can say something or start an act now. Once the user has left, it only has to wait
until the model is done and their reply to a question has been read. -/
def free (a : Agent) (s : State) : Bool :=
  !s.person && settled s
    && if s.gone.isSome then (answered a s).isNone else !asking a s && !unheard s

/-- Whether this is the wrong moment to ask for a yes. That's the case if the user is waiting for an answer,
wants a moment, is about to leave, or has just been asked about something else. Users who hear two questions
at once tend to answer only one. -/
def untimely (s : State) : Bool :=
  s.due || (s.thought.map fun t => t.due).getD false || s.patient || s.leaving
    || (s.recheck.any fun i => current [i] s.known)
    || (s.sought.any fun x => (look s.known x).isNone)
    || s.runs.any fun r => r.aside && !r.late

/-- Whether an act is running that will put out of date what this question is about. The question has to wait
for it. The engine doesn't wait for acts that have a longer `limit` than usual. -/
def unsettled (a : Agent) (fact : String) (s : State) : Bool :=
  s.runs.any fun r => !r.late && !a.always.contains r.fact
    && (((a.find r.fact).bind fun f => f.work).map fun w =>
      w.act && decide (w.limit.getD a.pace.limit ≤ a.pace.limit)
        && (w.outdates a).any fun x => a.leads a.depth fact x).getD false

/-- Whether the user has agreed to this act with their last words. A yes no longer counts once they say
something else. -/
def agreedTo (a : Agent) (fact : String) (s : State) : Bool :=
  ((a.find fact).map fun f =>
    (f.gather s.known).any fun i => a.isConfirm i.fact).getD false

/-- Whether this is in `always`, depends on a `watch` fact and needs nothing from the user. It then doesn't
have to wait until the rest of what the user said has been understood. -/
def urgent (a : Agent) (fact : String) : Bool :=
  a.alerts.contains fact && (a.takes fact).isEmpty

/-- Turns the next step into a move, if it can be done now. While the user's last words haven't been
understood, the engine doesn't ask for a yes, and it starts no acts except those that the user has just agreed
to and those that are `urgent`. Once the user has left, nothing is said to them, and no act with `away` is
started. -/
def Todo.move (a : Agent) (s : State) (t : Todo) : Option Move :=
  match t with
  | .start fact =>
    if a.isAway fact && s.gone.isSome then none
    else if !a.isAct fact || urgent a fact || (free a s && (!s.unread || agreedTo a fact s)) then some (.start fact)
    else none
  | .tell fact =>
    if s.gone.isNone && free a s && !(a.isConfirm fact && (s.unread || untimely s || unsettled a fact s)) then some (.tell fact) else none
  | .skip fact => some (.skip fact)
  | _ => none

/-- Everything the engine should work on: first what's in `always`, then the request it's working on, then
whatever can already be done for the other requests. -/
def agenda (a : Agent) (s : State) : List Todo :=
  (a.always.flatMap fun w => plan a s w) ++ focus a s
    ++ (s.wants.flatMap fun w => plan a s w).filter Todo.isReady

/-- `focus` makes the same plans. -/
def agendaFast (a : Agent) (s : State) : List Todo :=
  let plans := s.wants.map fun w => plan a s w
  (a.always.flatMap fun w => plan a s w) ++ (plans.find? fun way => !way.any Todo.isStuck).getD []
    ++ (plans.flatMap fun way => way).filter Todo.isReady

@[csimp] theorem agenda_fast : @agenda = @agendaFast := by
  funext a s
  simp [agenda, agendaFast, focus, List.flatMap_map]

/-- The steps for everything in `always` that depends on a `watch` fact. They come before everything else,
even before results that the user hasn't been told yet. -/
def pressing (a : Agent) (s : State) : List Todo :=
  a.alerts.flatMap fun w => plan a s w

def nextMove (a : Agent) (s : State) : Option Move :=
  match (pressing a s).findSome? fun t => t.move a s with
  | some move => some move
  | none =>
    match s.wants.find? fun w => ((a.find w).map fun f => f.holds s).getD true with
    | some w => some (.close w)
    | none =>
      match if free a s && s.gone.isNone then s.receipts.head? else none with
      | some news => some (.report news)
      | none => (agenda a s).findSome? fun t => t.move a s

/-- Says a line of the configuration. -/
def tell (a : Agent) (f : Fact) (line : Line) (s : State) : State :=
  if !f.ready s.known then s else
  let inputs := f.gather s.known
  let tongue := a.spoken s.known
  let s := utter
    { text := fill tongue line inputs, line := some f.name, inputs := inputs
      roots := rootsOf a s.known a.depth inputs, core := fill tongue (gist line) inputs }
    s
  -- The question counts as an answer to what the user said.
  if f.confirms then { s with news := false, vain := false } else s

def perform (a : Agent) (now : Time) (m : Move) (s : State) : State :=
  match m with
  | .start fact => ((a.find fact).map fun f => start a now f s).getD s
  | .skip fact => ((a.find fact).map fun f => skip a now f s).getD s
  | .tell fact =>
    match (a.speaking s.known).find fact with
    | none => s
    | some f =>
      match f.how with
      | .say line => tell a f line s
      | .confirm line _ => tell a f line s
      | _ => s
  | .report news =>
    { utter { text := news.text, core := news.core, receipt := true } s with
      receipts := s.receipts.drop 1 }
  | .close want =>
    { s with wants := s.wants.filter fun w => w != want, news := true, due := true }

/-- Does everything that can be done without a model. -/
def drive (a : Agent) (now : Time) : Nat → State → State
  | 0, s => s
  | fuel + 1, s =>
    match nextMove a s with
    | some m => drive a now fuel (perform a now m s)
    | none => s

/-! ## The model's words and notes -/

/-- The user asks again for something that is still in `wants`: they want it done first, tried again, or want
to be asked again. If it's running right now, they may want it once more, and the model is asked about that when
it's done. If it needs no yes, it isn't repeated, because there is only the model's word for it. -/
def urge (a : Agent) (f : Fact) (s : State) : State :=
  if f.acts && running f s then
    if f.needed.any a.isConfirm then
      { s with runs := s.runs.map fun r => if r.fact == f.name then { r with again := true } else r }
    else refuse (f.name ++ " is being done already.") s
  else
    let left := refused a s f.name
    retry a f.name
      { s with
        wants := f.name :: s.wants.filter fun x => x != f.name
        asked := s.asked.filter fun q => !left.contains q.fact }

/-- Whether the last time this was done was with the values that are known now. Also true if it was never
done. -/
def Fact.repeats (f : Fact) (s : State) : Bool :=
  match s.deeds.reverse.find? fun d => d.fact == f.name with
  | some d => undisturbed d.inputs s.known
  | none => true

/-- Whether this is known or done with values that haven't changed. If an act has used up a choice, that alone
isn't a change. Otherwise the user would be asked for a second yes when the model notes the request once more
after the act. If the user has named another choice, that is a change, even if it's too early to note it. -/
def doneAsIs (w : String) (s : State) : Bool :=
  match look s.known w with
  | none => false
  | some k => undisturbed k.inputs s.known && !(s.hints.any fun h =>
      k.inputs.any fun i => i.fact == h.fact && !i.value.reads h.value.text)

/-- The user may want it once more, or may only have asked about the one that has just been done. The next model call
sees that it's done, so it can tell. -/
def doubt (w : String) (s : State) : State :=
  refuse (w ++ " has been done by now. If they have asked for one more, or for a change that it can make, note want for it again. If they were only talking about this one, leave it.")
    { s with repeats := { fact := w, since := s.nextId } :: s.repeats.filter fun r => r.fact != w }

/-- The user asks for something. If the engine had given up on it, it's taken up again. If it's done, they
want it done once more. If the user has said nothing `new`, there is only the model's word for it, and a
request that the model was already told about (`shown`) is ignored. If it was done while the model was writing,
the model is asked again. The same goes for an act that the user has already said yes to with the same values: "Am
I all set?" is often noted as a request, and the user would be asked for another yes. If the model notes it once
more after that, it is `sure`. -/
def want (a : Agent) (shown : List String) (new sure : Bool) (w : String) (s : State) : State :=
  match if a.can.contains w then a.find w else none with
  | none => refuse ("They cannot ask for " ++ w ++ ".") s
  | some f =>
    -- If they're leaving and it's done, another model call would only say goodbye once more.
    if !new && (shown.contains w || (s.leaving && doneAsIs w s)) then s
    else if shown.contains w && s.wants.contains w then urge a f s
    else if f.holds s && !f.acts then s
    else if !new && !(refused a s w).isEmpty then s
    else if doneAsIs w s && (shown.contains w || (new && !sure && f.needed.any a.isConfirm)) then doubt w s
    else if !new && doneAsIs w s then
      refuse (w ++ " is done already. Leave it, and do not offer to do it once more. Only if they have asked for another one as well, note want again, together with what is different about that one, with their words for it as the quote.") s
    else if f.holds s && !(f.needed.any a.isConfirm) && f.repeats s then
      refuse (w ++ " is done already, with the same values.") s
    else
      let s := { s with known := forget s.known [w], wants := w :: s.wants.filter fun x => x != w }
      let left := refused a s w ++ f.needed
      retry a w
        { s with
          asked := s.asked.filter fun q => !left.contains q.fact
          declined := s.declined.filter fun q => !left.contains q.fact }

/-- Whether this request is an act without a `confirm` line that is only the model's idea, because the user has
said nothing since their requests were noted. Nothing would ask the user for a yes before it's done, so they
have to ask for it themselves first. -/
def idea (a : Agent) (shown : List String) (w : String) (s : State) : Bool :=
  s.settled && !shown.contains w && !s.wants.contains w
    && !doneAsIs w s
    && ((a.find w).map fun f => a.can.contains w && f.acts && !f.needed.any a.isConfirm).getD false

/-- Takes one of the noted requests. If it's only the model's idea, it counts as an offer, but only if the
user hears what the model says with it. -/
def wish (a : Agent) (t : Thought) (new : Bool) (w : String) (s : State) : State :=
  if !idea a t.wants w s then
    let sure := s.repeats.any fun r => r.fact == w && r.since ≤ t.id
    want a t.wants (new || sure) sure w s
  else if t.muted then s
  else if s.talk.any fun x => x.id == t.id then { s with offered := w :: s.offered.filter fun x => x != w }
  else refuse ("They have not asked for " ++ w ++ ", so it is not done. Offer it to them, and note want when they accept.") s

/-- Starts the act that the user has just agreed to, if there is one. This happens before the rest of the note
is taken, because the note can change values or hand the conversation over to a person. -/
def honour (a : Agent) (now : Time) (s : State) : State :=
  ((agenda a s).findSome? fun t =>
    match t with
    | .start fact => if agreedTo a fact s then some (perform a now (.start fact) s) else none
    | _ => none).getD s


/-- The values that the model asks back about, as they were before its note. This only counts if the model has
said something to the user. Facts that the application supplies are left out, because the user can't confirm
them with a yes or no. -/
def askedBack (a : Agent) (before : List Known) (asked : List String) (s : State) : List Input :=
  if !spoke s then [] else
  asked.filterMap fun fact =>
    if ((a.find fact).map fun f => f.supplied).getD true then none else
    (look before fact).map fun k => { fact := fact, value := k.value, trust := k.trust }

/-- Remembers what the model asks back about, which delays the engine's own question. This works three times
in a row. As long as the user says nothing `new`, it counts as the same time. -/
def hold (new : Bool) (back : List Input) (s : State) : State :=
  if back.isEmpty then { s with rechecks := if new then 0 else s.rechecks }
  else if !new && !s.recheck.isEmpty then { s with recheck := back }
  else if s.rechecks < 3 then { s with recheck := back, rechecks := s.rechecks + 1 }
  else s

/-- Remembers what the model has asked for that is still missing. This doesn't need a limit, because the
engine can't continue without it anyway. -/
def seek (a : Agent) (asked : List String) (s : State) : State :=
  if spoke s then
    { s with sought := (missing a s).filter fun x => asked.contains x || s.sought.contains x }
  else s

/-- Whether this is picked from a list that isn't there yet. -/
def early (a : Agent) (s : State) (fact : String) : Bool :=
  match a.find fact with
  | none => false
  | some f =>
    match f.how with
    | .pick list => (look s.known list).isNone && !f.secret
    | _ => false

/-- Whether the text that was noted for a choice names this item, in full or in part. -/
def Item.isNamed (i : Item) (text : String) : Bool :=
  (i.text :: i.also.map fun r => r.text).any fun name => Text.has name text || Text.has text name

/-- Whether this note is about the second of two things that the user asked for at once, when only the first
is done. Older words can count for the second one, but it has to be on the list that they chose from.
Otherwise the model might repeat something that was about the first one, like "as soon as possible". -/
def another (a : Agent) (n : Note) (s : State) : Bool :=
  let used := s.deeds.flatMap fun d => d.inputs.filter fun i => i.fact == n.fact
  let list := (((a.find n.fact).bind Fact.list).bind fun l => s.known.find? fun k => k.fact == l).map fun k => k.value.items
  let named := (list.getD []).filter fun i => i.isNamed n.value.text
  !used.isEmpty && !named.isEmpty && !(named.any fun i => used.any fun u => u.value.data == i.data)
    && quoted s.talk 0 n.quote

/-- The hints after this note. A hint is dropped once the choice is known. -/
def hinted (a : Agent) (notes : List Note) (s : State) : List Note :=
  let new := notes.filter fun n => early a s n.fact && (quoted s.talk s.latest n.quote || another a n s)
  (s.hints.filter fun h => (look s.known h.fact).isNone && !new.any fun n => n.fact == h.fact) ++ new

/-- Whether the user has just said yes to a question about this request, and the model already knew about the
request. If something about it didn't work out, noting it again means more than that yes. -/
def consented (a : Agent) (shown : List String) (s : State) (w : String) : Bool :=
  shown.contains w && (s.agreed.map fun q => a.leads a.depth w q).getD false
    && !(plan a s w).any fun t => t.isFix

/-- The user asks for something else while application code is running. New values are then taken to be for
the new request. -/
def passOn (wants : List String) (s : State) : State :=
  if wants.isEmpty then s
  else
    { s with runs := s.runs.map fun r => if wants.contains r.fact then r else { r with past := true } }

/-- The facts in a note that show which way the user wants to go, clearest first. If the model asks for
something that it wasn't told is missing, that must be because of what the user has just said, so it comes
first. What it was told is missing comes last, because the model asks for that in any case. -/
def Notes.named (notes : Notes) (t : Thought) : List String :=
  (notes.asked.filter fun x => !t.shown.contains x) ++ (notes.facts.map fun n => n.fact)
    ++ notes.asked.filter fun x => t.shown.contains x

/-- Whether the user has been asked this question with the values that are known now, even if they interrupted
it. -/
def wasPut (a : Agent) (s : State) (fact : String) : Bool :=
  (s.asked.any fun q => q.fact == fact && current (lasting a q.roots) s.known)
    || s.talk.any fun t => t.line == some fact && t.hearing == .cut && current (lasting a t.roots) s.known

/-- Whether the current request only needs a yes that the user hasn't been asked for yet. -/
def ahead (a : Agent) (s : State) : Bool :=
  let way := focus a s
  let next := (s.wants.find? fun w => !(plan a s w).any Todo.isStuck).bind fun w => a.find w
  (next.map fun f => f.needed.any a.isConfirm).getD false
    && !(way.any fun t =>
      match t with
      | .ask _ => true
      | .outside _ => true
      | .fix _ _ => true
      | _ => false)
    && way.any fun t =>
      match t with
      | .tell fact => !wasPut a s fact
      | .skip _ => true
      | .start fact => !a.isAct fact
      | .busy fact => !a.isAct fact && !a.isConfirm fact
      | _ => false

/-- Whether this request is waiting for the user, or for something that they may have to do. -/
def waits (a : Agent) (s : State) (w : String) : Bool :=
  (plan a s w).any fun t =>
    match t with
    | .ask _ => true
    | .outside _ => true
    | .fix fact reason => !s.knows fact reason
    | .tell fact => a.isConfirm fact
    | .busy fact => a.isConfirm fact
    | _ => false

/-- The model says that the user is leaving. This only counts if the user has said something `new`, or if the
model was `asked` about it. The quote has to be in what they said last, because models like to say goodbye first
and then take their own words for the user's. The model may also think that something is done when it isn't. So the
engine doesn't hang up while it's about to ask a question that the user has never heard. If they've already heard
it, or if anything else is missing, the model is asked once whether the user really wants to go. -/
def part (a : Agent) (notes : Notes) (new asked : Bool) (s : State) : State :=
  match notes.bye with
  | none => s
  | some words =>
    if !(new || asked) || ahead a s then s
    else if !asked && !quoted s.talk s.latest words then refuse (notTheirs words) s
    else if new && s.wants.any (waits a s) then refuse tooEarly s
    else { s with leaving := true }

/-- What the model is told when it leaves something out and the user hasn't said so. -/
def notLeftOut (fact : String) : String :=
  "They have not said that they leave out " ++ fact ++ ". Ask them for it, or quote the words in which they said so."

/-- What the model is told when it leaves out something that can't be left out. -/
def notWithout (fact : String) : String :=
  "It does not go without " ++ fact ++ ". If they do not want to give it, tell them so."

/-- Whether the user can leave this out. -/
def Agent.spares (a : Agent) (fact : String) : Bool :=
  ((a.find fact).bind Fact.blank).isSome

def waiveOne (s : State) (x : Omission) : State :=
  { s with
    known := if (stated s.known x.fact).isSome then retire s.known [x.fact] else s.known
    waived := if s.waived.contains x.fact then s.waived else s.waived ++ [x.fact] }

/-- Stores what the user doesn't have or doesn't want to say. A value that they gave before no longer counts.
The quote has to be from what they said last. Otherwise the model could skip something that nobody has asked
the user for. -/
def waive (a : Agent) (without : List Omission) (s : State) : State :=
  (without.filter fun x => a.spares x.fact && quoted s.talk s.latest x.quote).foldl waiveOne s

/-- Tells the model that something doesn't count as left out, but only while it's missing. Models note the
same omission again and again with the old quote. If they were called again for that, they would ask for
something that is already settled. There's also nothing to correct if the model has `asked` the user for it in
the same answer. Once the user has left, they can't be asked or told anything. -/
def dispute (a : Agent) (without : List Omission) (asked : List String) (s : State) : State :=
  let gaps := if s.gone.isSome then [] else missing a s
  { s with
    refused := s.refused
      ++ (without.filter fun x => gaps.contains x.fact && !asked.contains x.fact).map fun x =>
        if a.spares x.fact then notLeftOut x.fact else notWithout x.fact }

/-- The part of a note that still counts once the user has left. They can't be asked, waited for or handed
over to a person any more, and nobody needs the answer to a what-if. -/
def Notes.last (notes : Notes) : Notes :=
  { notes with asked := [], suppose := [], wait := false, human := false, bye := none }

/-- Clears the mistakes and outdated hints once the user has left. They won't say anything again, so the
engine continues with what it has. -/
def contented (a : Agent) (s : State) : State :=
  { s with refused := [], hints := s.hints.filter fun h => early a s h.fact }

/-- If the model has said anything, the user counts as told about the failures that the model was shown. -/
def admit (t : Thought) (s : State) : State :=
  { s with
    admitted := s.admitted ++ if t.muted || !(s.talk.any fun x => x.id == t.id) then []
      else t.failed.map fun run => { run, turn := t.id } }

def takeNotes (a : Agent) (now : Time) (t : Thought) (notes : Notes) (s : State) : State :=
  let notes := if s.gone.isSome then notes.last else notes
  let new := s.unread
  let before := s.known
  -- If the model's words weren't said, the user hasn't been asked anything.
  let asked := if t.muted then [] else notes.asked
  let named := notes.named t
  let s :=
    { s with
      unread := false
      refused := s.refused ++ notes.faults
      -- If the user has spoken since the offer, this note already contains their answer.
      offered := if s.settled then s.offered else []
      leaning := named ++ s.leaning.filter fun x => !named.contains x
      -- Values that come in from here on may be from the user, and not from the application.
      lacked := arrived a s
      hints := hinted a notes.facts s }
  -- If the user says yes to a request, that isn't a new request.
  let agreed := notes.want.filter (consented a t.wants s)
  -- What the user said yes to is started first, with the values from the question.
  let s := if s.agreed.isNone then s else honour a now s
  let s := takeAll a now notes.facts asked (waive a notes.without s)
  -- If something new is among the requests, the ones that the model already knew are only listed with it. They aren't
  -- asked for again.
  let more := notes.want.any fun w => !t.wants.contains w
  -- Each request goes on top of the list, so they're taken in reverse to get the first one on top.
  let s := (notes.want.filter fun w => !(agreed.contains w || (more && t.wants.contains w))).reverse.foldl (fun s w => wish a t new w s) s
  let s := passOn notes.want s
  let s := notes.suppose.foldl (suppose a now) s
  let s := hold new (askedBack a before asked s) s
  let s := dispute a notes.without asked (seek a asked s)
  let s :=
    { s with
      -- If the model lists something as wanted and as dropped, the user still wants it.
      wants := s.wants.filter fun w => !(notes.drop.contains w && !notes.want.contains w)
      hints := hinted a notes.facts s
      patient := s.patient || notes.wait
      settled := s.settled || s.refused.isEmpty }
  let s := part a notes new t.parting s
  if notes.human && a.human then handOff "they need a person" s
  -- The mistake may be about a value in the next question, so it's corrected before the engine asks for a
  -- yes. If the model has asked the user something, it's their turn. The engine then doesn't ask for a yes
  -- anyway, and the user doesn't need to hear more.
  else if !s.refused.isEmpty && s.extra < 2 then
    { s with news := true, due := s.due || !theirTurn a (admit t s), extra := s.extra + 1 }
  else if s.gone.isSome then contented a s
  else s

/-- The words of the model are complete, and what the user said has been dealt with. The user now counts as
told about the what-ifs that the model was shown, except for those that another turn is telling them right
now. If the model's words were cut off or dropped, nothing counts as told. -/
def endThought (t : Thought) (s : State) : State :=
  let spoke := s.talk.any fun x => x.id == t.id
  { admit t s with
    thought := none
    lost := 0
    unread := false
    news := s.news || (t.muted && t.due)
    due := s.due || (t.muted && t.due)
    asides := s.asides.map fun x =>
      if !t.muted && t.asides.contains x.text && !x.telling s then { x with turn := some t.id } else x
    repeats := s.repeats.filter fun r => t.id < r.since
    out := if spoke then s.out ++ [.close t.id] else s.out }

/-- The model call is over. The model gets another turn if something is missing that it didn't ask for, either
because it couldn't know about it or because it answered without a note. It also gets one if the user has a
new request that can't be done, because it couldn't know that either. Once the user has left, only a missing
note counts. -/
def wrapUp (a : Agent) (t : Thought) (s : State) : State :=
  let forgetful := s.unread && !t.noted
  let s := endThought t s
  let gaps := missing a s
  let hanging := !gaps.isEmpty && !s.patient && !s.leaving && !t.muted
    && !(gaps.any fun x => t.asked.contains x)
    && (forgetful || !(gaps.any fun x => t.shown.contains x))
  let vain := s.wants.any fun w => !t.wants.contains w && (plan a s w).any Todo.isStuck
  let s := if s.gone.isSome then
      if t.noted then s
      else if hanging && forgetful && s.extra < 2 then { s with news := true, unread := true, extra := s.extra + 1 }
      else contented a s
    else if (hanging || vain) && !s.news && s.extra < 2 then
      { s with news := true, extra := s.extra + 1 }
    else s
  -- If the model said nothing to the user, the next call tells it so, whatever else that call is for.
  { s with urged := s.urged || (s.news && s.unanswered && !t.muted) }

/-- These turns weren't heard, so the user doesn't know what was in them. A model call that is already running
was shown them as if they were being said. If it doesn't mention the results in them, that doesn't mean that
the user knows. -/
def untold (turns : List Nat) (s : State) : State :=
  let lost := s.asides.filter fun x => turns.any fun id => x.turn == some id
  { s with
    asides := s.asides.map fun x =>
      if turns.any fun id => x.turn == some id then { x with turn := none } else x
    admitted := s.admitted.filter fun x => !turns.contains x.turn
    thought := s.thought.map fun r =>
      { r with asides := r.asides.filter fun text => !lost.any fun x => x.text == text } }

/-- Takes back everything that is waiting to be said, and drops the rest of a model answer that is part of it.
The engine says it again later if it's still needed. It's recorded as not heard right away, without waiting
for the output to report it, because the model would otherwise think that the user has heard it. -/
def withdraw (s : State) : State :=
  let left := s.talk.filter fun t => t.hearing == .saying
  untold (left.map fun t => t.id)
    { s with
      thought := s.thought.map fun r =>
        { r with muted := r.muted || left.any fun t => t.isOf r.id }
      talk := s.talk.filter fun t => t.hearing != .saying
      receipts := s.receipts ++ left.filter fun t => t.receipt
      out := s.out ++ [.hush] }

/-- Whether something in `always` that depends on this fact can start or be said now. -/
def calls (a : Agent) (s : State) (fact : String) : Bool :=
  a.always.any fun w => a.leads a.depth w fact && (plan a s w).any fun t =>
    match t with
    | .start _ => true
    | .tell _ => true
    | _ => false

/-- Takes back the answer and everything that is still waiting to be said, because it was made without knowing
what the check has found. An open question would be in the way, so it's closed and asked again later. -/
def alert (s : State) : State :=
  let s := dropThought s
  let s := if audible s && !s.person then withdraw s else s
  { s with question := none, news := true, due := true }

/-- Whether something in `always` that a `watch` fact calls for could happen now if there were no answer on its
way. That's the case if the check found it while the user was still talking. -/
def summoned (a : Agent) (s : State) : Bool :=
  let after := alert s
  !s.person && s.gone.isNone && a.facts.any fun f =>
    f.watched && ((look s.known f.name).map fun k => k.value.data != "false").getD false
      && a.always.any fun w => a.leads a.depth w f.name && (plan a after w).any fun t =>
        match t with
        | .start _ => (t.move a after).isSome
        | .tell _ => (t.move a after).isSome
        | _ => false

/-- Continues with a model call once nothing holds it back any more: first with how the reply was read, then
with its words, then with its note. After a yes the engine goes ahead and the words aren't said, because "All
done!" would come too early. If a `watch` fact calls for something else first, and nothing of the answer has been said
yet, the answer is dropped. -/
def proceed (a : Agent) (now : Time) (s : State) : State :=
  match s.thought with
  | none => s
  | some t =>
    if !watching s && !(s.talk.any fun x => x.isOf t.id) && summoned a s then alert s
    else if t.held || watching s then s else
    let s := (t.question.map fun q => judge a now q (t.reading.getD .other) s).getD s
    let next : Thought :=
      { t with question := none, words := "", muted := t.muted || t.reading == some .yes }
    let s := { s with thought := some next }
    let s := if next.muted then s else voice next.id t.words s
    let s := (t.notes.map fun notes => takeNotes a now next notes s).getD s
    let s := { s with thought := s.thought.map fun t => { t with notes := none } }
    if next.finished && s.thought.isSome then wrapUp a next s else s

def onSpoke (call : Nat) (text : String) (s : State) : State :=
  match s.thought with
  | none => s
  | some t =>
    if t.id != call || t.noted || t.muted then s
    else if t.held || watching s then { s with thought := some { t with words := t.words ++ text } }
    else voice t.id text s

def onRead (a : Agent) (now : Time) (call : Nat) (reading : Reading) (s : State) : State :=
  match s.thought with
  | none => s
  | some t =>
    if t.id != call || t.question.isNone || t.reading.isSome then s
    else proceed a now { s with thought := some { t with reading := some reading } }

def onNoted (a : Agent) (now : Time) (call : Nat) (notes : Notes) (s : State) : State :=
  match s.thought with
  | none => s
  | some t =>
    if t.id != call || t.noted then s
    else
      proceed a now
        { s with thought := some { t with noted := true, notes := some notes, asked := notes.asked } }

def onThought (a : Agent) (now : Time) (call : Nat) (s : State) : State :=
  match s.thought with
  | none => s
  | some t =>
    if t.id != call then s
    else proceed a now { s with thought := some { t with finished := true } }

/-- Whether the user has said something that no model call has noted yet, that was noted with a mistake, or
that couldn't be noted until now. Words that the model has declined to answer don't count, because it wouldn't
help to show them again. -/
def untaken (a : Agent) (s : State) : Bool :=
  (s.unread && s.talk.any fun t =>
      t.who == .person && s.latest ≤ t.id && !t.plain.isEmpty && !s.hidden.contains t.id)
    || (s.refused.any fun why => why != tooEarly)
    || s.hints.any fun h => (look s.known h.fact).isNone && !early a s h.fact

/-- The failed runs that the model is told about now and that the user doesn't know about yet. -/
def untoldFailures (a : Agent) (s : State) : List Nat :=
  (s.failures.filter fun x =>
    !s.knows x.fact x.reason && s.wants.any fun w => (plan a s w).any fun t => t == .fix x.fact x.reason).map fun x => x.id

/-- Calls the model. If the user's words may be the reply to a question, a separate call reads that. Requests
that the user has said no to aren't shown as something they want, so that the model can note them if the user
wants them after all. If the application has supplied something that was missing, that may be what the user
asked for a moment for, or was asked back about. So this call has to say again whether that is still open. -/
def think (a : Agent) (now : Time) (guess : Option String) (draft : String) (s : State) : State :=
  let question := answered a s
  let shown := shelve a s
  let mending := mends a shown
  let come := arrived a s
  { s with
    nextId := s.nextId + 1
    thought := some
      { id := s.nextId, since := now, guess := guess, draft := draft, question := question, muted := mending, mending := mending
        shown := missing a shown, wants := shown.wants, due := s.due, parting := s.refused.contains tooEarly
        vital := untaken a s
        asides := (s.asides.filter fun x => !x.told s).map fun x => x.text
        failed := untoldFailures a shown }
    calls := if come.isEmpty then s.calls + 1 else 1
    extra := if come.isEmpty then s.extra else 0
    patient := s.patient && come.isEmpty
    recheck := s.recheck.filter fun i => !s.wants.any fun w =>
      a.leads a.depth w i.fact && come.any (a.leads a.depth w)
    lacked := []
    news := false
    due := false
    lull := false
    refused := []
    out := s.out ++ [.think s.nextId (brief a shown) (question.map fun q => q.exchange a s)] }

/-! ## Taking events in -/

/-- Whether the agent has said nothing after this turn. -/
def isLast (turn : Nat) (s : State) : Bool :=
  ((s.talk.filter fun x => x.who == .agent).getLast?.map fun x => x.id == turn).getD false

/-- Adds the user's words to the conversation. If they hadn't seen the question when they started, or have
heard something else since, their words aren't an answer to it. -/
def hear (text plain : String) (seen : Option Nat) (s : State) : State :=
  { s with
    latest := if s.unread then s.latest else s.nextId
    hints := []
    unread := true
    settled := false
    nextId := s.nextId + 1
    talk := s.talk ++ [{ id := s.nextId, who := .person, text := text, plain := plain, seen := seen }]
    question := s.question.bind fun q =>
      if q.turn ≤ seen.getD q.turn && isLast q.turn s then some q else none }

/-- Resets the counts when the user says something. A yes that hasn't been used by then no longer counts. -/
def fresh (a : Agent) (now : Time) (s : State) : State :=
  { s with
    known := s.known.filter fun k => !a.isConfirm k.fact
    person := false
    owed := some (now + a.pace.first)
    unanswered := true
    urged := false
    quiet := none
    fillers := 0
    missed := 0
    nudged := 0
    lull := false
    refused := []
    extra := 0
    calls := 0
    asides := s.asides.filter fun x => !x.told s
    patient := false
    begged := s.begged ++ s.sought
    sought := []
    recheck := []
    lacked := []
    repeats := []
    agreed := none
    vain := false
    leaving := false }

/-! ## What the agent watches for -/

/-- What the agent said last, as context for the check for `watch` facts. The words of a `confirm` question
are left out. They only repeat what the user has already said, and a yes to "The furnace smelled of gas last
week. Shall I book it?" must not be taken for an alarm. -/
def backdrop (a : Agent) (s : State) : String :=
  match (s.talk.filter fun t => t.who == .agent).getLast? with
  | none => ""
  | some t =>
    if (t.line.map a.isConfirm).getD false then "(reads back what it is about to do, and asks whether that is right)"
    else t.text

/-- Starts a check for `watch` facts, on everything in `heard` that the user has said and that hasn't been
understood yet. -/
def lookOut (a : Agent) (now : Time) (guess : Option String) (heard s : State) : State :=
  if !a.facts.any Fact.watched then s else
  { s with
    nextId := s.nextId + 1
    lookouts := s.lookouts ++ [{ id := s.nextId, since := now, guess := guess }]
    out := s.out ++ [.watch s.nextId
      { question := backdrop a heard
        reply := " ".intercalate
          ((heard.talk.filter fun t => t.who == .person && heard.latest ≤ t.id && !t.plain.isEmpty).map fun t => t.text) }] }

/-- Sets every `watch` fact that isn't known yet to `false`. -/
def calm (a : Agent) (now : Time) (s : State) : State :=
  a.facts.foldl (fun s f =>
    if !f.watched || (look s.known f.name).isSome then s
    else { s with
      known := learn s.known { fact := f.name, value := .unseen, trust := .assumed, since := now } }) s

/-- Cancels the checks that were started on a guess, because the user didn't say that after all. -/
def dropGuesses (s : State) : State :=
  { s with
    lookouts := s.lookouts.filter fun w => w.guess.isNone
    out := s.out ++ (s.lookouts.filter fun w => w.guess.isSome).map fun w => .forget w.id }

/-- Stores one of the `watch` facts that a check has found. -/
def sign (a : Agent) (now : Time) (s : State) (n : Note) : State :=
  match a.find n.fact with
  | none => s
  | some f =>
    if !f.watched || ((look s.known f.name).map fun k => k.value.data == n.value.data).getD false then s
    else
      { s with
        known := learn s.known
          { fact := f.name, value := { n.value with items := [] }, trust := .assumed, since := now } }

/-- A `watch` fact no longer applies. An answer that was made before this was known would only confuse the
user, so the model makes a new one. If the user is already hearing the old one, the new one comes after it. -/
def allClear (s : State) : State :=
  let heard := (s.thought.map fun r => s.talk.any fun t => t.isOf r.id).getD false
  { (if heard then s else dropThought s) with news := true, due := true }

/-- Stores the result of a check as soon as it's certain that the user has said those words. If something in
`always` can now be done, it comes before any answer. Once the user has left, there is no answer that could be
in its way. -/
def heed (a : Agent) (now : Time) (s : State) : State :=
  match s.lookouts.find? fun w => w.guess.isNone && w.found.isSome with
  | none => s
  | some w =>
    let notes := w.found.getD []
    let before := s.known
    let s := notes.foldl (sign a now) s
    let s := { s with lookouts := s.lookouts.filter fun x => x.id != w.id }
    let new := notes.filter fun n =>
      ((look before n.fact).map fun k => k.value.data) != (look s.known n.fact).map fun k => k.value.data
    if s.gone.isSome then s
    else if new.any fun n => n.value.data != "false" && calls a s n.fact then alert s
    else if new.any fun n => n.value.data == "false" then allClear s
    else s

def onSensed (a : Agent) (now : Time) (id : Nat) (found : List Note) (s : State) : State :=
  proceed a now (heed a now
    { s with lookouts := s.lookouts.map fun w =>
        if w.id == id && w.found.isNone then { w with found := some found } else w })

/-- The agent was cut off in turn `t`, but the user didn't want to say anything, so the model continues from
there. If these were the model's own words, the engine doesn't ask for a yes before that, and takes back what
is still waiting to be said after them. The user may not have heard what the model asked for, so it has to ask
again. -/
def resume (a : Agent) (now : Time) (t : Option Turn) (s : State) : State :=
  let own := (t.map fun t => t.own).getD false
  let s := if own then { s with sought := [] } else s
  if t.isSome && (s.news || s.extra < 2) then
    let s := if own && audible s then withdraw s else s
    { s with
      news := true
      due := s.due || own
      extra := if s.news then s.extra else s.extra + 1
      owed := some (now + a.pace.first) }
  else if s.news then { s with owed := some (now + a.pace.first) }
  else s

/-- What sounded like the user was only noise. -/
def onNoise (a : Agent) (now : Time) (s : State) : State :=
  let guessed := (s.thought.map fun t => t.guess.isSome).getD false
  let s := dropGuesses (if guessed then dropThought s else s)
  let last := s.talk.getLast?.bind fun t =>
    if t.who == .agent && t.hearing == .cut then some t else none
  resume a now last { s with person := false }

/-- Whether the answer that was prepared for a guess can be used for what the user said in the end. If the
words may be the reply to a question, they have to be exactly the same, including the punctuation. -/
def Thought.fits (t : Thought) (text plain : String) (question : Option Question) : Bool :=
  t.guess == some plain
    && (t.question.map fun q => q.turn) == (question.map fun q => q.turn)
    && (t.question.isNone || t.draft == text)

/-- The user has finished. If they said what was guessed, the prepared answer is used. Otherwise it's thrown
away. -/
def onSaid (a : Agent) (now : Time) (text plain : String) (seen : Option Nat) (s : State) : State :=
  if plain.isEmpty then onNoise a now s else
  let next := hear text plain seen (fresh a now s)
  let next := if next.lookouts.any fun w => w.guess == some plain then
      { next with lookouts := next.lookouts.map fun w =>
          if w.guess == some plain then { w with guess := none } else w }
    else lookOut a now none next (dropGuesses next)
  let next := match s.thought with
    | some t =>
      if t.fits text plain (answered a next) && !s.news then
        { next with thought := some { t with guess := none } }
      else { abandon next with news := true }
    | none => { next with news := true }
  proceed a now (heed a now next)

/-- Prepares an answer before it's certain that the user has finished. Its words and its note are held back
until then. -/
def onMaybe (a : Agent) (now : Time) (text plain : String) (s : State) : State :=
  let s := { s with person := true }
  let heard := hear text plain none s
  if plain.isEmpty || (s.thought.map fun t => t.fits text plain (answered a heard)).getD false then s
  else
    let s := dropGuesses (dropThought s)
    let s := lookOut a now (some plain) (hear text plain none s) s
    let next := think a now (some plain) text (hear text plain none s)
    { next with talk := s.talk, question := s.question, unread := s.unread, latest := s.latest, hints := s.hints }

/-- The user has pressed a button, so no model has to read the reply. But if they've also written something that
hasn't been read yet, such as "make it three o'clock", a yes to the old question could be wrong. Then the words
decide: they're read first, and if they weren't a yes, the question is asked again. -/
def onPressed (a : Agent) (now : Time) (yes : Bool) (turn : Nat) (s : State) : State :=
  match s.question.bind fun q => if q.turn == turn then some q else none with
  | none => s
  | some q =>
    let written := s.unread && q.replied s
    let s := abandon (hear (if yes then "[yes]" else "[no]") "" none (fresh a now s))
    if yes && written then { s with news := true }
    else if yes then { grant a now .verified q s with news := s.due, unread := false }
    else { shelve a (decline q s) with news := true }

/-- The user has heard a question. If they've already answered while the agent was still talking, that answer
is read now. -/
def ask (t : Turn) (f : Fact) (s : State) : State :=
  let q : Question :=
    { turn := t.id, text := t.text, fact := f.name, inputs := t.inputs, roots := t.roots }
  let s := { s with asked := s.asked ++ [q] }
  if !isLast t.id s then s
  else if q.replied s then { abandon s with question := some q, unread := true, news := true }
  else { s with question := some q }

/-- The user has heard all of a line or, if `all` isn't set, the part up to its last value. The text of `t` is
what they heard. -/
def reached (a : Agent) (now : Time) (t : Turn) (all : Bool) (s : State) : State :=
  match t.line.bind a.find with
  | none => s
  | some f =>
    match f.how with
    | .confirm _ _ => ask t f s
    | .say _ =>
      if all && current t.inputs s.known then
        { s with
          known := learn s.known
            { fact := f.name, value := { data := "true", text := "told" }, trust := .verified,
              inputs := t.inputs, since := now } }
      else s
    | _ => s

/-- The user has heard this turn. Turns never overlap, so everything before it has been played as well. -/
def onHeard (a : Agent) (now : Time) (id : Nat) (s : State) : State :=
  match s.talk.find? fun t => t.id == id && t.hearing == .saying with
  | none => s
  | some t =>
    let before := s.talk.takeWhile fun x => x.id != id
    reached a now t true
      { s with
        missed := 0
        talk := s.talk.map fun x =>
          if x.hearing == .saying && (x.id == id || before.any fun y => y.id == x.id) then
            { x with hearing := .heard }
          else x }

/-- If the user has heard none of the model's words, they haven't been asked anything either. -/
def unasked (t : Turn) (text : String) (s : State) : State :=
  if t.own && text.isEmpty then { s with sought := [], recheck := [] } else s

/-- The agent was cut off, by the user or by something else. If the user said nothing, this is counted,
because the agent might otherwise repeat the same thing forever. The rest of a reply that was cut off isn't
said, because there would be a gap in it. -/
def onCut (a : Agent) (now : Time) (id : Nat) (text : String) (s : State) : State :=
  match s.talk.find? fun t => t.id == id && t.hearing == .saying with
  | none => s
  | some t =>
    let through := Text.has text t.core
    -- If the user has spoken since, they were the one who interrupted, and the report is only late.
    let theirs := (s.talk.reverse.takeWhile fun x => x.id != id).any fun x => x.who == .person
    let s :=
      { s with
        receipts := if t.receipt && !through then s.receipts ++ [t] else s.receipts
        unanswered := s.unanswered || text.isEmpty

        talk :=
          if text.isEmpty then s.talk.filter fun x => !(x.id == id && x.hearing == .saying)
          else s.talk.map fun x =>
            if x.id == id && x.hearing == .saying then { x with hearing := .cut, text := text }
            else x }
    let s := untold [id] (if through then reached a now { t with text := text } false s else s)
    let s := unasked t text s
    if s.person then
      -- If the user hasn't heard a word of the answer, they still need one, even if they only cleared their
      -- throat.
      if t.own && text.isEmpty then { s with news := true, due := true } else s
    else
      let broke := (s.thought.map fun r => t.isOf r.id).getD false
      let s :=
        { s with
          missed := s.missed + 1
          thought := s.thought.map fun r => if broke then { r with muted := true } else r }
      if theirs then s
      else if s.unread && !broke then
        -- The model is already working on what the user said, and was shown this turn as if they had heard
        -- all of it.
        if t.own then { dropThought s with news := true, due := true } else s
      else resume a now (some t) s

/-- An act is done. It stays done until the user gives or chooses other values for it. If a lookup or the
application now says something else, it isn't done again, because the act itself may have caused that. The
request stays open only if the user gave other values that weren't for something else. If they seem to have asked
for it once more while it was running, the model is asked whether they did. The list that they chose from is out of
date, and so is their choice, unless they've chosen something else by now. -/
def finish (a : Agent) (now : Time) (f : Fact) (w : Work) (r : Run) (value : Value) (s : State) :
    State :=
  let theirs := (lasting a r.roots).filter fun i => !((a.find i.fact).map fun g => g.guessed).getD false
  let same := undisturbed theirs s.known
  let over := same || (r.past && !r.again)
  let known := if same then
      learn s.known
        { fact := f.name, value := value, trust := .verified, inputs := theirs, since := now,
          firm := true }
    else s.known
  let done := ((((a.speaking s.known).find f.name).bind fun g => g.work).map fun w => w.done).getD w.done
  let tongue := a.spoken s.known
  let old := w.outdates a
  let chosen := (a.facts.filter fun g =>
    old.any g.picksFrom && r.inputs.any fun i => i.fact == g.name
      && s.known.any fun k => k.fact == g.name && k.value.data == i.value.data).map fun g => g.name
  let all := r.inputs ++ [{ fact := f.name, value := value, trust := .verified }]
  -- Values from the application are always up to date, because it reports every change itself.
  let stale := old.filter fun x => !((a.find x).map fun g => g.supplied).getD false
  let s :=
    { s with
      known := retire known (stale ++ chosen)
      -- Lookups that are still running may return values from before the act, so they're dropped too.
      runs := s.runs.filter fun x => x.aside || a.isAct x.fact || !old.contains x.fact
      deeds := s.deeds ++ [{ fact := f.name, inputs := r.inputs, value := value, since := now }]
      wants := if over then s.wants.filter fun w => w != f.name else s.wants
      receipts := if done.isEmpty then s.receipts else s.receipts ++
        [{ text := fill tongue done all, core := fill tongue (gist done) all, receipt := true }] }
  if same && r.again then { doubt f.name s with news := true, due := true } else s

/-- The result of a what-if, as the model is told. -/
def asideLine (a : Agent) (tongue : Option String) (r : Run) (result : String) : String :=
  r.fact ++ " with "
    ++ ", ".intercalate ((r.inputs.filter fun i => !a.isSecret i.fact && !a.isConfirm i.fact).map
        fun i => i.value.textIn tongue)
    ++ ": " ++ result

/-- Whether this is a lookup for something the user said, and isn't only there for an act in `always` that
runs in the background. -/
def Run.about (r : Run) (a : Agent) : Bool :=
  !a.isAct r.fact && !a.quiet r.fact && r.inputs.any fun i => i.trust == .heard

/-- Whether the act has a `done` line in the language of the conversation. -/
def Fact.closes (f : Fact) (a : Agent) (s : State) : Bool :=
  ((((a.speaking s.known).find f.name).bind fun g => g.work).map fun w => !w.done.isEmpty).getD false

/-- Whether the conversation was waiting for this, or the user should be told about it. The model isn't called
for work that runs in the background. -/
def matters (a : Agent) (s : State) (r : Run) : Bool :=
  r.aside || awaited a s r.fact || r.about a || (a.isAct r.fact && !a.always.contains r.fact)

/-- Whether the user is waiting for this result. If it was already looked up since they last spoke, it's only
looked up again because something has changed in the application, and the user doesn't know about that. -/
def expected (a : Agent) (s : State) (r : Run) : Bool :=
  r.aside || (a.isAct r.fact && !a.always.contains r.fact)
    || (awaited a s r.fact && !(s.known.any fun k => k.fact == r.fact && s.latest < k.turn)
      && !s.failures.any fun x => x.fact == r.fact && s.latest < x.id)

def Run.failed (r : Run) (reason : String) (broke : Bool) : Failure :=
  { id := r.id, fact := r.fact, inputs := r.inputs, roots := r.roots, reason := reason,
    broke := broke, aside := r.aside }

/-- The failure to remember, if application code didn't return a result. -/
def Run.failures (r : Run) (outcome : Outcome) : List Failure :=
  match outcome with
  | .ok _ => []
  | .no reason tell stale free =>
    [{ r.failed reason false with
        free := free, worded := !tell.isEmpty && !r.aside, stale := if r.aside then [] else stale }]
  | .broke reason => [r.failed reason true]

/-- Keeps the result of a what-if until the user has heard it. -/
def setAside (a : Agent) (r : Run) (result : String) (s : State) : State :=
  { s with
    due := true
    asides := (s.asides.filter fun x => !(x.fact == r.fact && x.inputs == r.inputs))
      ++ [{ fact := r.fact, inputs := r.inputs, text := asideLine a (a.spoken s.known) r result }] }

/-- The `unsure` line of an act, for when nobody can tell whether it was done. -/
def unsure (a : Agent) (known : List Known) (r : Run) : List Turn :=
  match ((a.speaking known).find r.fact).bind fun f => f.work with
  | none => []
  | some w =>
    if r.aside || !w.act || w.unsure.isEmpty then []
    else
      let tongue := a.spoken known
      [{ text := fill tongue w.unsure r.inputs, core := fill tongue (gist w.unsure) r.inputs, receipt := true }]

/-- Application code has said no. The user hears the words in `tell`, and the facts in `stale` no longer
count, except for those that the application supplies, which are always up to date. If `tell` is empty, the
model is told the reason, so that it knows why something is gone that was known before. -/
def turnDown (a : Agent) (r : Run) (reason tell : String) (stale : List String) (s : State) : State :=
  let old := stale.filter fun x => !((a.find x).map fun g => g.supplied).getD false
  let s := if tell.isEmpty && !old.isEmpty then setAside a r reason s else s
  { s with
    known := retire s.known old
    runs := s.runs.filter fun x => x.aside || a.isAct x.fact || !old.contains x.fact
    receipts := if tell.isEmpty then s.receipts else s.receipts ++ [{ text := tell, core := tell, receipt := true }] }


/-- Whether this result has something in it that the user hasn't heard. A list tells them nothing if they've
already chosen from it, and neither does a value that is secret or the same as before. -/
def Fact.tells (f : Fact) (a : Agent) (value : Value) (before after : State) : Bool :=
  let picks := a.facts.filter fun g => g.picksFrom f.name
  !f.secret && !(before.known.any fun k => k.fact == f.name && k.value.data == value.data)
    && (picks.isEmpty || value.items.isEmpty || picks.any fun g => (missing a after).contains g.name)

/-- Stores the result of a lookup. The model isn't called for it if it would only ask the same thing again.
`was` is the state in which the lookup was still running. -/
def found (a : Agent) (now : Time) (f : Fact) (r : Run) (value : Value) (was s : State) : State :=
  let same := s.known.find? fun k => k.fact == f.name && k.value.data == value.data
  let next := if current r.inputs s.known then
      { s with
        known := learn s.known
          { fact := f.name, value := value, trust := .verified, inputs := r.inputs, since := now
            turn := (same.map fun k => k.turn).getD s.nextId } }
    else s
  { next with
    news := s.news || (matters a was r && (!theirTurn a next || f.tells a value s next))
    unanswered := s.unanswered || (expected a was r && same.isNone)
    urged := s.urged && !(expected a was r && same.isNone) }

def onRan (a : Agent) (now : Time) (id : Nat) (outcome : Outcome) (s : State) : State :=
  match s.runs.find? fun r => r.id == id with
  | none => s
  | some r =>
    let was := s
    -- The user may not need to hear the result of a lookup, so `found` decides that. They have to hear about
    -- everything else. If they're leaving, the `done` line of an act is enough.
    let looked := match (a.find r.fact), outcome with
      | some f, .ok _ => !r.aside && (!f.acts || (s.leaving && !r.again && f.closes a s))
      | _, _ => false
    let s :=
      { s with
        news := s.news || (matters a s r && !looked)
        unanswered := s.unanswered || (expected a s r && !looked)
        urged := s.urged && !(expected a s r && !looked)
        runs := s.runs.filter fun x => x.id != id
        failures := (s.failures.filter fun x => x.id != id) ++
          r.failures outcome }
    match (a.find r.fact), outcome with
    | some f, .ok value =>
      if r.aside then setAside a r (if f.secret then "known" else value.textIn (a.spoken s.known)) s
      else
        match f.work with
        | none => s
        | some w =>
          if w.act then finish a now f w r value s else found a now f r value was s
    | _, .no reason tell stale _ => if r.aside then setAside a r reason s else turnDown a r reason tell stale s
    | _, _ =>
      if r.aside then setAside a r "it could not be looked up" s
      else if r.late then s else { s with receipts := s.receipts ++ unsure a s.known r }

/-- How many of the user's last turns in a row the model has declined to answer. -/
def declines (s : State) : Nat :=
  ((s.talk.reverse.filter fun t => t.who == .person).takeWhile fun t => s.hidden.contains t.id).length

/-- Whether the conversation is waiting for application code. -/
def pending (a : Agent) (s : State) : Bool :=
  s.runs.any fun r => !r.late && (r.aside || awaited a s r.fact || (s.leaving && a.isAct r.fact))

/-- Whether the user has no more requests, and the last thing they heard was a result. -/
def content (s : State) : Bool :=
  !s.unread && !s.news && !s.due && s.wants.isEmpty
    && (s.talk.getLast?.map fun t => t.receipt).getD false

/-- There is no answer from the model. The agent says so, and nothing is changed until the user has been
understood. If the user had said yes, the engine has already gone ahead, and they don't have to say it again.
If the calls failed, what else the user said may still be missing. If the model declined, the user may not
have heard the result of the act. In these cases the model is called again. -/
def excuse (a : Agent) (final : Bool) (s : State) : State :=
  let first := s.unread
  let s := { s with unread := s.unread && s.agreed.isNone }
  if final && first && s.agreed.isSome then { s with news := s.news || s.due }
  else if s.agreed.isSome && pending a s then s
  else if s.agreed.isSome && s.extra < 2 && final != content s then
    { s with news := true, extra := s.extra + 1 }
  else if content s then s
  else
    let s := { apologize a s with news := false }
    if a.human && (4 ≤ s.lost || 4 ≤ declines s) then handOff "the model does not answer" s else s

/-- How long the engine waits before it calls the model again after two failed calls, once the user has
left. -/
def pause : Time := 5000

/-- The model call failed. It's made once more, unless the model declined to answer. In that case the user's
last words aren't shown to it again. Once the user has left, they can't repeat what they said, so the model is
called again for as long as there is time. -/
def onLost (a : Agent) (now : Time) (call : Nat) (declined : Bool) (s : State) : State :=
  match s.thought with
  | none => s
  | some t =>
    if t.id != call then s
    else
      -- If the call was for a guess, the user hasn't said those words yet.
      let final := declined && t.guess.isNone
      let news := s.news
      if t.mending && s.gone.isNone then { dropThought s with news := news } else
      let s := dropThought s
      let s : State :=
        { s with
          lost := if declined then s.lost else s.lost + 1
          hints := if final then [] else s.hints
          hidden := if !final then s.hidden else
            s.hidden ++ (s.talk.filter fun x => x.who == .person && s.latest ≤ x.id).map fun x => x.id }
      if s.gone.isSome then
        { s with
          news := true
          unread := s.unread || (t.vital && !final)
          quiet := if s.lost < 2 then none else some (now + pause) }
      else if (!final && s.lost < 2) || s.person then { s with news := true }
      else excuse a final { s with news := news }

/-- The application has supplied another value for `f`, or taken it back. If one of the user's requests
depends on it, the model is called. -/
def onMoved (a : Agent) (f : Fact) (same : Bool) (s next : State) : State :=
  if same || !s.wants.any fun w => a.leads a.depth w f.name then next
  else
    { next with
      news := true
      lacked := s.lacked ++ (lacking a s).filter fun x => !s.lacked.contains x }

/-- The application supplies the value of a `given` fact, or takes it back. -/
def onTold (a : Agent) (now : Time) (fact : String) (value : Option Value) (s : State) : State :=
  match a.find fact with
  | none => s
  | some f =>
    match f.how, value with
    | .given, some v =>
      let same := (look s.known f.name).bind fun k => if k.value.data == v.data then some k else none
      onMoved a f same.isSome s
        { s with
          known := learn s.known
            { fact := f.name, value := v, trust := .verified, since := now
              turn := (same.map fun k => k.turn).getD s.nextId } }
    | .given, none =>
      onMoved a f (look s.known f.name).isNone s { s with known := forget s.known [f.name] }
    | _, _ => s

/-- How long the engine works on the user's last words after they've left. -/
def lastWords : Time := 30000

/-- The user has left. Anything that was still on its way to them counts as not heard. If they were talking,
the host still reports what they had said so far. -/
def depart (limit : Time) (s : State) : State :=
  let s := { s with gone := some limit }
  let s := if audible s then withdraw s else s
  { s with news := s.news || (s.unread && s.thought.isNone), quiet := none }

/-- Once the user has left, a model call is only useful for noting what they said, and there is a time limit
for that. The question whether they really want to leave is dropped. -/
def wane (now : Time) (s : State) : State :=
  match s.gone with
  | none => s
  | some limit =>
    if limit ≤ now then { abandon s with over := true }
    else
      let s := { s with refused := s.refused.filter fun why => why != tooEarly }
      if (s.thought.map fun t => t.vital && !(t.noted && t.notes.isNone)).getD true then s else abandon s

def absorb (a : Agent) (now : Time) (e : Event) (s : State) : State :=
  match e with
  | .begin => utter { text := (a.speaking s.known).opening } (calm a now s)
  | .speaking =>
    let s := if s.gone.isSome then s
      else { dropGuesses (dropThought s) with person := true, owed := none, quiet := none }
    if audible s then { s with out := s.out ++ [.hush] } else s
  | .maybe text plain => if s.gone.isSome then s else onMaybe a now text plain s
  | .said text plain seen => onSaid a now text plain seen s
  | .pressed yes turn => onPressed a now yes turn s
  | .heard id => onHeard a now id s
  | .cut id text => onCut a now id text s
  | .spoke call text => onSpoke call text s
  | .read call reading => onRead a now call reading s
  | .noted call notes => onNoted a now call notes s
  | .sensed id found => onSensed a now id found s
  | .thought call => onThought a now call s
  | .lost call declined => onLost a now call declined s
  | .ran id outcome => onRan a now id outcome s
  | .told fact value => onTold a now fact value s
  | .finish text =>
    let s := utter { text := text } (abandon s)
    { s with over := true, out := s.out ++ [.leave] }
  | .gone atOnce =>
    if atOnce then depart now s else if s.gone.isNone then depart (now + lastWords) s else s
  | .resumed =>
    let s := { s with gone := s.gone.map fun _ => now + lastWords }
    let v := dropThought s
    { v with
      runs := v.runs.map fun r => { r with since := now }
      lookouts := v.lookouts.map fun w => { w with since := now }
      news := v.news || s.thought.isSome
      owed := none
      quiet := none }
  | .tick => s

/-! ## Time -/

/-- Removes everything that has expired. -/
def expire (a : Agent) (now : Time) (s : State) : State :=
  { s with
    known := s.known.filter fun k =>
      (((a.find k.fact).bind fun f => f.lasts).map fun d => decide (now ≤ k.since + d)).getD true }

/-- The time at which the engine stops waiting for this run. -/
def Run.due (r : Run) (a : Agent) : Time :=
  r.since + (((a.find r.fact).bind fun f => f.work).bind fun w => w.limit).getD a.pace.limit

/-- Stops waiting for anything that takes too long: application code, checks for `watch` facts, and the
model. -/
def overdue (a : Agent) (now : Time) (s : State) : State :=
  let late := s.runs.filter fun r => !r.late && r.due a ≤ now
  let s := if late.isEmpty then s
    else
      { s with
        runs := s.runs.map fun r => if r.due a ≤ now then { r with late := true } else r
        failures := s.failures ++ late.map fun r => r.failed "it took too long" true
        receipts := s.receipts ++ late.flatMap (unsure a s.known)
        news := s.news || late.any (matters a s)
        unanswered := s.unanswered || late.any (expected a s)
        urged := s.urged && !late.any (expected a s) }
  let s := (late.filter fun r => r.aside).foldl (fun s r => setAside a r "it took too long" s) s
  let slow := s.lookouts.filter fun w => !w.late && w.since + a.pace.watch ≤ now
  let s := if slow.isEmpty then s
    else proceed a now
      { s with
        out := s.out ++ slow.map fun w => .missed w.id
        lookouts := s.lookouts.map fun w =>
          if w.since + a.pace.watch ≤ now then { w with late := true } else w }
  match s.thought with
  | some t => if t.since + a.pace.limit ≤ now then onLost a now t.id false s else s
  | none => s

/-- Whether there are still results to come about what the user said, so that it's too early to answer. -/
def coming (a : Agent) (s : State) : Bool :=
  pending a s || s.runs.any fun r => !r.late && r.about a

/-- Breaks the silence with a `wait` line or a filler. That isn't an answer, so the user still gets one
later. -/
def filler (a : Agent) (s : State) : State :=
  let s := { s with owed := none }
  let untold := s.runs.find? fun r =>
    !r.told && !r.late && !r.aside && awaited a s r.fact
      && !(fill (a.spoken s.known) (((((a.speaking s.known).find r.fact).bind fun f => f.work).map fun w => w.wait).getD [])
        r.inputs).isEmpty
  let next := match untold with
    | some r => tellWait a r s
    | none =>
      let fillers := (a.speaking s.known).fillers
      let text := ((fillers.drop (s.filled % fillers.length)).head?).getD ""
      { utter { text := text } s with fillers := s.fillers + 1, filled := s.filled + 1 }
  { next with unanswered := s.unanswered }

/-- Nobody has said anything for a while, so the model checks in, or says goodbye. -/
def nudge (a : Agent) (now : Time) (s : State) : State :=
  think a now none ""
    { s with
      quiet := none
      lull := true
      nudged := s.nudged + 1
      leaving := a.pace.nudges ≤ s.nudged }

/-- Whether the user is waiting for an answer. They aren't if they asked for a moment or if it's their turn to
answer. -/
def owing (a : Agent) (s : State) : Bool :=
  s.unanswered && !s.patient && !awaiting a s && !theirTurn a s

/-- Nobody is talking, and there's nothing to do. If the user is still waiting for an answer, the agent says
its `fallback` and doesn't hang up yet, because the user may want to continue. If it has no `fallback`,
there's no reason to wait.

When the agent hangs up, something that the user said may still not have been checked for `watch` facts, because
the checks have failed so far. Then the conversation isn't over yet. The host reports `gone`, and there's some
time left to check it. -/
def idle (a : Agent) (now : Time) (s : State) : State :=
  if owing a s && !unheard s && !(a.speaking s.known).fallback.isEmpty then { apologize a s with leaving := false }
  else if s.leaving then { s with over := s.lookouts.isEmpty, out := s.out ++ [.leave] }
  else if a.pace.quiet == 0 then s
  else
    match s.quiet with
    | none =>
      let slow := s.patient || (missing a s).any fun x => ((a.find x).map fun f => f.slow).getD false
      { s with quiet := some (now + (if slow then 4 * a.pace.quiet else a.pace.quiet)) }
    | some due => if due ≤ now then nudge a now s else s

/-- Checks how long it has been silent. While it's the user's turn to say yes or no, the agent doesn't have to
say anything, even if the model call isn't over yet. -/
def watch (a : Agent) (now : Time) (s : State) : State :=
  if s.person || audible s || (s.thought.isSome && asking a s && settled s)
      || (s.thought.map fun t => t.mending).getD false then s
  else if s.thought.isSome
      || (!asking a s && (pending a s || (s.unanswered && coming a s))) then
    match s.owed with
    | none => { s with owed := some (now + a.pace.again * max 1 s.fillers) }
    | some due => if due ≤ now then filler a s else s
  else idle a now { s with owed := none }

/-- The next time at which something has to happen. Times that have already passed are left out: they've been
dealt with, or are waiting for something else. -/
def alarm (a : Agent) (now : Time) (s : State) : Option Time :=
  ((s.owed.toList ++ s.quiet.toList ++ s.gone.toList
    ++ (s.runs.filter fun r => !r.late).map (fun r => r.due a)
    ++ (s.lookouts.filter fun w => !w.late).map (fun w => w.since + a.pace.watch)
    ++ s.thought.toList.map fun t => t.since + a.pace.limit).filter fun t => decide (now < t)).foldl
      (fun soonest t => some (min t (soonest.getD t))) none

/-- Whether it's time to call the model. It isn't called while lookups are still running, unless the user has
said something in the meantime. The number of calls is limited, because every note can lead to more news. -/
def curious (a : Agent) (s : State) : Bool :=
  s.news && s.thought.isNone && !s.person && (s.calls < 8 || !(arrived a s).isEmpty)
    && (s.unread || (!awaiting a s && !coming a s))

/-- Whether the user is waiting for an answer and none is coming: the model has said nothing, and the engine
has nothing to say or do either. -/
def forgotten (a : Agent) (s : State) : Bool :=
  owing a s && !s.urged && !s.news && s.thought.isNone && !s.person && !audible s && !coming a s

/-- The user has left. The model is called for anything that it hasn't noted yet. The conversation is over as
soon as there's nothing left to do about what the user said. -/
def windUp (a : Agent) (now : Time) (s : State) : State :=
  let s := { s with owed := none }
  -- A late act may still return, and something may follow from it.
  let running := s.runs.any fun r => !r.aside && (!r.late || a.isAct r.fact)
  let asks := s.news && s.thought.isNone && s.calls < 8 && untaken a s
  if s.person then s
  else if asks && (s.unread || !running) && (s.quiet.map fun t => decide (t ≤ now)).getD true then
    think a now none "" { s with quiet := none }
  else if asks || running || s.thought.isSome || !s.lookouts.isEmpty then s
  else { s with over := true }

/-- What to do next while the user is still there. -/
def attend (a : Agent) (now : Time) (s : State) : State :=
  let s := if balked a s then { s with unanswered := true } else s
  let s := if forgotten a s then { s with news := true, urged := true } else s
  let s := if curious a s then think a now none "" s else s
  watch a now s

def rest (a : Agent) (now : Time) (s : State) : State :=
  let s := if s.gone.isSome then windUp a now s else attend a now s
  if s.over then s
  else (alarm a now s).map (fun t => { s with out := s.out ++ [.wake t] }) |>.getD s

/-! ## The whole step -/

def step (a : Agent) (now : Time) (e : Event) (s : State) : State :=
  let s := { s with out := [] }
  if s.over then
    match e with
    | .ran id outcome => onRan a now id outcome s
    | _ => s
  else
    let s := wane now (overdue a now (absorb a now e (expire a now s)))
    if s.over then s
    else
      let s := giveUp a s
      rest a now (drive a now (3 * a.facts.length + s.receipts.length + s.wants.length + 4) s)

end Decorum
