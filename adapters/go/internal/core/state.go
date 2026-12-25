// Code generated from core/ by `lake exe render`. DO NOT EDIT.

// # What the engine remembers
//
// The state is a plain value. Together with the agent it determines everything the engine does next, so a
// conversation can be stored, resumed, replayed and tested without a model or a microphone.

package core

import (
	"slices"
	"strings"

	"github.com/decorumhq/decorum/adapters/go/internal/prelude"
)

// A value that something else was made from.
type Input struct {
	Fact  string
	Value Value
	Trust Trust
}

func (a Input) Equal(b Input) bool {
	return a.Fact == b.Fact &&
		a.Value.Equal(b.Value) &&
		a.Trust == b.Trust
}

// An entry in the notebook: the value of a fact and everything it was made from. It only counts while all of
// its inputs still count and have the same values; see `Look`.
type Known struct {
	Fact   string
	Value  Value
	Trust  Trust
	Inputs []Input
	Since  Time
	// Whether this is a finished act. Its `Inputs` are what the user gave for it. It stays done when one of
	// them is forgotten, but it no longer counts when one of them gets another value.
	Firm bool
	// Whether this no longer counts: an act or a "no" has made it out of date, or the user has left it out
	// since, or has named another value that couldn't be noted yet.
	Spent bool
	// What the user says from this turn on was said after this was noted, so it can correct this value. For
	// something that was looked up or supplied, `Turn` tells whether the value is new since the model last
	// spoke.
	Turn int64
}

// NewKnown returns a value with the defaults of the core for all other fields.
func NewKnown(fact string, value Value, trust Trust, since Time) Known {
	return Known{
		Fact:  fact,
		Value: value,
		Trust: trust,
		Since: since,
	}
}

// Application code that has been started and hasn't returned yet.
type Run struct {
	ID     int64
	Fact   string
	Inputs []Input
	// What the user, the application and the model gave for it, traced back through any lookups in between.
	Roots []Input
	Since Time
	// Whether the user has been told to wait for this.
	Told bool
	// Whether it took too long. The engine no longer waits for it, but a late result still counts.
	Late bool
	// Whether this is a what-if. Its result is told to the model and doesn't change anything that is known.
	Aside bool
	// Whether the user asked for it once more while it was running.
	Again bool
	// Whether the user asked for something else while it was running. New values are then taken to be for that
	// other request.
	Past bool
}

// NewRun returns a value with the defaults of the core for all other fields.
func NewRun(id int64, fact string, inputs []Input, since Time) Run {
	return Run{
		ID:     id,
		Fact:   fact,
		Inputs: inputs,
		Since:  since,
	}
}

type Failure struct {
	// The id of the run that failed.
	ID     int64
	Fact   string
	Inputs []Input
	Roots  []Input
	Reason string
	// Whether this was an error or a timeout, as opposed to a "no". For an act this means that it's unclear
	// whether it was done.
	Broke bool
	// Whether the user wants it tried again with the same values. It still counts as an attempt.
	Again bool
	// Whether this was a what-if.
	Aside bool
	// Whether this doesn't count as an attempt.
	Free bool
	// Whether the application code gave the exact words in which the user is told about this.
	Worded bool
	// The facts that application code declared out of date with this "no".
	Stale []string
}

// NewFailure returns a value with the defaults of the core for all other fields.
func NewFailure(id int64, fact string, inputs []Input, reason string) Failure {
	return Failure{
		ID:     id,
		Fact:   fact,
		Inputs: inputs,
		Reason: reason,
	}
}

// An act that is done.
type Deed struct {
	Fact   string
	Inputs []Input
	Value  Value
	Since  Time
}

type Speaker string

const (
	SpeakerPerson Speaker = "person"
	SpeakerAgent  Speaker = "agent"
)

type Hearing string

const (
	// It's being played or shown.
	HearingSaying Hearing = "saying"
	HearingHeard  Hearing = "heard"
	// It was interrupted. `Text` is only the part that the user heard.
	HearingCut Hearing = "cut"
)

// One turn of the conversation: something that the user or the agent said.
type Turn struct {
	ID   int64
	Who  Speaker
	Text string
	// The user's words in lower case and without punctuation. Quotes are looked up in this.
	Plain   string
	Hearing Hearing
	// Whether these are the model's own words.
	Own bool
	// The fact that this line belongs to, if it's a line of the configuration.
	Line   prelude.Option[string]
	Inputs []Input
	// What the user, the application and the model gave for the values in this line.
	Roots []Input
	// The part that the user has to hear even if they interrupt the rest: everything up to the last value.
	Core string
	// Whether this tells the user the result of an act or a lookup. If the user doesn't hear it, it's said
	// again.
	Receipt bool
	// The last turn of the agent that the user had seen when they started to say this, if the host knows.
	Seen prelude.Option[int64]
}

// NewTurn returns a value with the defaults of the core for all other fields.
func NewTurn(text string) Turn {
	return Turn{Who: SpeakerAgent, Text: text, Hearing: HearingHeard}
}

// Whether this can be an answer to turn `Turn`: the user said it after that turn, and they had already seen
// that turn when they started. Pressing a button doesn't count as words.
func TurnAnswers(t Turn, turn int64) bool {
	return t.Who == SpeakerPerson && !(t.Plain == "") && turn < t.ID && turn <= t.Seen.Or(turn)
}

// Whether these are the model's own words from this call.
func turnIsOf(t Turn, call int64) bool {
	return t.ID == call && t.Own
}

// A `confirm` line that the user has heard, with the values in it. New words only count as an answer while
// this is the last thing the agent said, because a later "yes" may be meant for something else.
type Question struct {
	// The turn in which it was asked.
	Turn int64
	// The part that the user heard.
	Text   string
	Fact   string
	Inputs []Input
	// What the user, the application and the model gave for the values in the question.
	Roots []Input
}

// NewQuestion returns a value with the defaults of the core for all other fields.
func NewQuestion(turn int64, text string, fact string, inputs []Input) Question {
	return Question{
		Turn:   turn,
		Text:   text,
		Fact:   fact,
		Inputs: inputs,
	}
}

// Whether the question contains a value of `Fact`, or one that was made from it.
func questionIsAbout(q Question, fact string) bool {
	return slices.ContainsFunc(slices.Concat(q.Inputs, q.Roots), func(i Input) bool { return i.Fact == fact })
}

// A value that the model noted for a fact.
type Note struct {
	Fact  string
	Value Value
	// The user's own words for it, in the same normalized form as `Turn.Plain`.
	Quote string
}

// NewNote returns a value with the defaults of the core for all other fields.
func NewNote(fact string, value Value) Note {
	return Note{Fact: fact, Value: value}
}

// How the reply to a `confirm` question was read.
type Reading string

const (
	// A clear yes to exactly this question.
	ReadingYes Reading = "yes"
	ReadingNo  Reading = "no"
	// Anything else, such as a question, a condition, a correction, or something unrelated.
	ReadingOther Reading = "other"
)

// A fact that the user leaves out, because they don't have it or don't want to say.
type Omission struct {
	Fact string
	// The words in which the user said so, in the same normalized form as `Turn.Plain`.
	Quote string
}

// NewOmission returns a value with the defaults of the core for all other fields.
func NewOmission(fact string) Omission {
	return Omission{Fact: fact}
}

// A question and the reply to it. A separate model call reads them without the rest of the conversation, so
// that nothing said earlier can influence the result.
type Exchange struct {
	Question string
	Reply    string
	// Descriptions of the facts that the user had left out when the question was asked. If the reply now gives
	// one of them, it isn't a yes to exactly this question.
	Without []string
}

// NewExchange returns a value with the defaults of the core for all other fields.
func NewExchange(question string, reply string) Exchange {
	return Exchange{Question: question, Reply: reply}
}

// A lookup with other values than the ones that are known, for a question like "and what would it be for
// fifty?"
type Suppose struct {
	Fact  string
	Given []Note
}

// Everything that a model can pass to the engine in one note, apart from the words to say.
type Notes struct {
	Facts []Note
	// What the user asks for. The first one is what they want most.
	Want []string
	Drop []string
	// The facts that the model has just asked the user for.
	Asked []string
	// What the user leaves out.
	Without []Omission
	Suppose []Suppose
	// Whether the user asked for a moment.
	Wait bool
	// Whether the user asked for a person, or needs one.
	Human bool
	// The words with which the user says goodbye, or that they need nothing more.
	Bye prelude.Option[string]
	// What the host couldn't parse, such as a date that isn't one. The model is told about it.
	Faults []string
}

// NewNotes returns a value with the defaults of the core for all other fields.
func NewNotes() Notes {
	return Notes{}
}

// A model call in progress.
type Thought struct {
	ID    int64
	Since Time
	// The user's words so far in their normalized form, if the call was started before it was certain that the
	// user had finished. `Draft` has the same words as they were written.
	Guess prelude.Option[string]
	Draft string
	// The question that the user may have just answered. A separate call reads whether the reply was a yes.
	Question prelude.Option[Question]
	Reading  prelude.Option[Reading]
	// Words of the model that are held back until `thoughtHeld` is false and the check for `watch` facts is done.
	Words string
	// Whether the rest of the model's words are dropped. This is the case when the user said yes and the
	// engine goes ahead, when the answer was cut off and the rest would leave a gap, or when `Mending` is set.
	Muted bool
	// Whether the model has already asked the user something and is only called again to correct its note. Its
	// words aren't said, because it would ask the same question again.
	Mending bool
	// The facts that the model was told are missing, and in `Asked` the ones that it says it asked for.
	Shown []string
	Asked []string
	// The requests that the model was told about. If it notes one of them again, that isn't a new request.
	Wants []string
	// The results of what-ifs that the model was told.
	Asides []string
	// The runs that the model was told have failed.
	Failed []int64
	// Whether the model was told something that the user has to hear before the engine may ask for a yes.
	Due bool
	// Whether the model was asked if the user really wants to leave.
	Parting bool
	// Whether the model still has to note something that the user said. Such a call goes on even after the
	// user has left.
	Vital bool
	// Whether the model has written its note. Any words that come after it are ignored.
	Noted bool
	// The note, while it's held back together with the words.
	Notes    prelude.Option[Notes]
	Finished bool
}

// NewThought returns a value with the defaults of the core for all other fields.
func NewThought(id int64, since Time) Thought {
	return Thought{ID: id, Since: since}
}

// Whether the words and the note have to be held back: it isn't certain yet that the user had finished, or
// their reply to a question is still being read.
func thoughtHeld(t Thought) bool {
	return t.Guess.OK || t.Question.OK && !t.Reading.OK
}

// A separate model call that checks the user's words for the `watch` facts.
type Lookout struct {
	ID    int64
	Since Time
	// The user's words, if the call was started before it was certain that the user had finished.
	Guess prelude.Option[string]
	// Whether it took too long. The reply no longer waits for it, but the result still counts when it
	// arrives.
	Late bool
	// The result, while it isn't certain yet that the user has said these words.
	Found prelude.Option[[]Note]
}

// NewLookout returns a value with the defaults of the core for all other fields.
func NewLookout(id int64, since Time) Lookout {
	return Lookout{ID: id, Since: since}
}

// One message of the conversation, as the model sees it.
type Message struct {
	Who  Speaker
	Text string
}

type Prompt struct {
	// The instructions. They stay the same for the whole conversation, so providers can cache them.
	System string
	// The conversation so far. It only grows, so providers can cache this too.
	Messages []Message
	// The current situation. It comes last.
	Situation string
}

// Something that the host has to do.
type Effect interface {
	isEffect()
}

// Call the model, and stream back `spoke`, `Noted` and `Thought` with this id. If there is an `Exchange`,
// also make a separate call at the same time that reads whether the reply is a yes, and report `read`.
type EffectThink struct {
	ID       int64
	Prompt   Prompt
	Exchange prelude.Option[Exchange]
}

// Make a separate model call that checks this reply for the agent's `EffectWatch` facts. Run it at the same time
// as everything else, and report `sensed`.
type EffectWatch struct {
	ID       int64
	Exchange Exchange
}

// The check with this id takes too long, so the reply goes out without it. Its result still counts when it
// arrives.
type EffectMissed struct {
	ID int64
}

// Cancel this model call. Nothing more follows under its id.
type EffectForget struct {
	ID int64
}

// Say this next. More text may follow under the same id.
type EffectSay struct {
	ID   int64
	Text string
}

// Nothing more follows under this id.
type EffectClose struct {
	ID int64
}

// Stop talking at once, and report `cut` for what was playing.
type EffectHush struct{}

// Run the application code of this fact, and report `ran`.
type EffectRun struct {
	ID     int64
	Fact   string
	Inputs []Input
}

// Send `tick` at this time. This replaces the previous alarm.
type EffectWake struct {
	Time Time
}

// Hand the conversation over to a person.
type EffectHandoff struct {
	Reason string
}

// End the conversation once everything has been played. If it isn't over yet, there's still something to
// check, so report `Gone`.
type EffectLeave struct{}

func (EffectThink) isEffect()   {}
func (EffectWatch) isEffect()   {}
func (EffectMissed) isEffect()  {}
func (EffectForget) isEffect()  {}
func (EffectSay) isEffect()     {}
func (EffectClose) isEffect()   {}
func (EffectHush) isEffect()    {}
func (EffectRun) isEffect()     {}
func (EffectWake) isEffect()    {}
func (EffectHandoff) isEffect() {}
func (EffectLeave) isEffect()   {}

// The result of a what-if.
type Aside struct {
	Fact   string
	Inputs []Input
	// The result as the model is told.
	Text string
	// The turn in which the model told the user about this. They may not have heard it yet.
	Turn prelude.Option[int64]
}

// NewAside returns a value with the defaults of the core for all other fields.
func NewAside(fact string, inputs []Input, text string) Aside {
	return Aside{Fact: fact, Inputs: inputs, Text: text}
}

// A record that the user has been told about a failed run.
type Admission struct {
	Run int64
	// The turn in which the model told the user about this. They may not have heard it yet.
	Turn int64
}

// The model noted a request for an act that was already done or running, and it couldn't know that when it was called. The
// note may only have been about the act that the user was waiting for.
type Repeat struct {
	Fact string
	// The number of the first model call that can know it. That call decides whether the user wants it once more.
	Since int64
}

type State struct {
	// The notebook. Use `Look` to read it, because not every entry in it still counts.
	Known []Known
	// What the user has asked for, latest first. When the latest request is done, the engine goes back to the
	// one before.
	Wants []string
	// The facts that the user has given or was asked for, latest first. This decides which way the engine
	// continues with if there are several.
	Leaning  []string
	Runs     []Run
	Failures []Failure
	Admitted []Admission
	Deeds    []Deed
	// The results of what-ifs.
	Asides []Aside
	// Everything that was said, oldest first.
	Talk []Turn
	// The ids of the user's turns that the model has declined to answer. It isn't shown them again, because it
	// would decline every time.
	Hidden []int64
	// Lines about results that haven't been said yet: a `Done` or `unsure` line, or the words that came with a
	// "no".
	Receipts []Turn
	// The question that the user has heard and that is waiting for a yes.
	Question prelude.Option[Question]
	// The questions that the user has heard so far. This is how the engine knows when to stop asking the same
	// thing.
	Asked []Question
	// The questions that the user said no to.
	Declined []Question
	Thought  prelude.Option[Thought]
	// The running checks for `watch` facts.
	Lookouts []Lookout
	// Whether something happened that the model should respond to.
	News bool
	// Whether the user has said something that no model call has noted yet. Until then, the engine doesn't ask
	// for a yes, and it starts no acts except those that the user has just agreed to and those that are
	// `Urgent`.
	Unread bool
	// Whether the user's last words have been noted without anything left to correct. A new request in a later
	// note is then the model's own idea, until the user speaks again.
	Settled bool
	// What the model has offered the user, and they haven't answered yet. It isn't done until they accept.
	Offered []string
	// The first turn of what the user said last. Quotes from this turn on can change what is known.
	Latest int64
	// Whether there is something that the model hasn't been told yet, and that the user has to hear before the
	// engine may ask for a yes.
	Due bool
	// The mistakes in the model's last note, for the model to correct.
	Refused []string
	// The number of extra model calls to correct something, since the user last spoke or the application
	// supplied something that was missing.
	Extra int64
	// The number of all model calls since then. Each call can lead to more work and that to the next call, so
	// there is a limit.
	Calls int64
	// The number of model calls that have failed in a row.
	Lost int64
	// Whether the user is talking right now.
	Person bool
	// The time by which the user has to hear something, if they're waiting.
	Owed prelude.Option[Time]
	// Whether the user has said something or is waiting for a result, and hasn't had an answer since. A filler
	// doesn't count as an answer.
	Unanswered bool
	// Whether the model was called again because it had said nothing to the user.
	Urged bool
	// The question that the user said yes to with their last words.
	Agreed prelude.Option[string]
	// Whether nothing has been done after that yes so far, and the user doesn't know it.
	Vain    bool
	Fillers int64
	// The number of fillers said in the whole conversation. This is used to take turns between them.
	Filled int64
	// How many times in a row the agent was cut off although nobody interrupted it.
	Missed int64
	// The time to check in, if nobody is talking.
	Quiet prelude.Option[Time]
	// Whether the user asked for a moment. The engine then waits longer before it checks in.
	Patient bool
	// The values that the model has asked the user back about. Until the user has answered or the value has
	// changed, the engine doesn't ask for a yes, because their answer could be taken for one.
	Recheck []Input
	// What the model has asked the user for since they last spoke. While that is missing, the engine doesn't
	// ask a question of its own, and the model is told not to ask again.
	Sought []string
	// What the model has asked the user for so far. A fact is in here once for each time the user said
	// something after being asked for it.
	Begged []string
	// The facts that the user leaves out, because they don't have them or don't want to say.
	Waived []string
	// What the user has said for a choice before the list was there, as the model noted it. The model is
	// reminded of it as soon as the list is there. This is cleared when the user says something else, because they
	// may have changed their mind.
	Hints []Note
	// Requests that only count if the model notes them again.
	Repeats []Repeat
	// In how many of the user's turns in a row the model has asked back. This is limited, so that a model that
	// always lists something can't keep the engine from asking for a yes.
	Rechecks int64
	// The facts that were missing when the application last supplied something that the model hasn't seen
	// yet.
	Lacked []string
	Nudged int64
	// Whether the user has been silent for so long that the agent should check in.
	Lull bool
	// Whether the conversation ends once the current work is done.
	Leaving bool
	// Set once the user has left. Nothing is said any more, and the engine works on their last words until
	// this time.
	Gone   prelude.Option[Time]
	Over   bool
	NextID int64
	// The effects of the current step, in order.
	Out []Effect
}

// NewState returns a value with the defaults of the core for all other fields.
func NewState() State {
	return State{NextID: 1}
}

// Whether the agent has to be silent, because the user is talking or has left.
func stateHushed(s State) bool {
	return s.Person || s.Gone.OK
}

// Whether the user has said something since the question was asked. A model decides whether that was a
// yes.
func questionReplied(q Question, s State) bool {
	return slices.ContainsFunc(s.Talk, func(t Turn) bool { return TurnAnswers(t, q.Turn) })
}

// Whether the turn that tells the user about this is still being played.
func asideTelling(x Aside, s State) bool {
	id := x.Turn
	return id.OK &&
		slices.ContainsFunc(s.Talk, func(t Turn) bool { return t.ID == id.Value && t.Hearing == HearingSaying })
}

// Whether this is dealt with: the user has heard it, or the model chose not to mention it.
func asideTold(x Aside, s State) bool {
	return x.Turn.OK && !asideTelling(x, s)
}

// Whether the user has been told that `Fact` failed for this `Reason`. With `Telling`, it's enough that it's
// being said right now.
func stateKnows(s State, fact string, reason string, telling bool) bool {
	x := prelude.Find(
		prelude.Reverse(s.Failures),
		func(x2 Failure) bool { return x2.Fact == fact && x2.Reason == reason },
	)
	return x.OK &&
		slices.ContainsFunc(s.Admitted, func(y Admission) bool {
			return y.Run == x.Value.ID &&
				(telling ||
					!slices.ContainsFunc(s.Talk, func(t Turn) bool { return t.ID == y.Turn && t.Hearing == HearingSaying }))
		})
}

// Whether the application code gave the exact words in which the user is told about this failure.
func stateWorded(s State, fact string, reason string) bool {
	x := prelude.Find(
		prelude.Reverse(s.Failures),
		func(x2 Failure) bool { return x2.Fact == fact && x2.Reason == reason },
	)
	return x.OK && x.Value.Worded
}

// The failure with which application code rejected the value of `Fact`, unless a new value has been noted
// since.
func stateTurnedDown(s State, fact string) prelude.Option[Failure] {
	found := prelude.Find(s.Known, func(k Known) bool { return k.Fact == fact })
	if !found.OK {
		return prelude.Option[Failure]{}
	}
	k := found.Value
	if !k.Spent {
		return prelude.Option[Failure]{}
	}
	return prelude.Find(
		prelude.Reverse(s.Failures),
		func(x Failure) bool { return slices.Contains(x.Stale, fact) && k.Turn <= x.ID },
	)
}

// What is known about `Fact` now. An entry stops counting when one of its inputs changes, and counts again
// when the old value comes back.
func Look(known []Known, fact string) prelude.Option[Known] {
	found := prelude.Find(known, func(k Known) bool { return k.Fact == fact })
	if !found.OK {
		return prelude.Option[Known]{}
	}
	k := found.Value
	if len(k.Inputs) == 0 {
		if k.Spent {
			return prelude.Option[Known]{}
		}
		return prelude.Some(k)
	}
	return prelude.Find(counting(known), func(x Known) bool { return x.Fact == fact })
}

// Whether an entry counts, if `Live` has everything that counts among its inputs.
func knownCounts(k Known, live []Known) bool {
	return !k.Spent &&
		prelude.All(k.Inputs, func(i Input) bool {
			found := prelude.Find(live, func(x Known) bool { return x.Fact == i.Fact })
			if found.OK {
				x := found.Value
				return x.Value.Data == i.Value.Data
			}
			return k.Firm
		})
}

// The facts in the notebook, and which others in it each of them was made from. The oldest come first.
func origins(known []Known) []Links {
	return prelude.Map(prelude.Reverse(known), func(k Known) Links {
		inputs := prelude.MapOption(
			prelude.Find(known, func(x Known) bool { return x.Fact == k.Fact }),
			func(x Known) []Input { return x.Inputs },
		).Or([]Input{})
		return Links{
			Name: k.Fact,
			Needs: prelude.Filter(prelude.Map(inputs, func(i Input) string { return i.Fact }), func(fact string) bool {
				return slices.ContainsFunc(known, func(x Known) bool { return x.Fact == fact })
			}),
		}
	})
}

// Adds the entry for `Fact` to `Live` if it counts.
func addLive(known []Known, live []Known, fact string) []Known {
	found := prelude.Find(known, func(k Known) bool { return k.Fact == fact })
	if found.OK {
		k := found.Value
		if knownCounts(k, live) {
			return slices.Concat([]Known{k}, live)
		}
		return live
	}
	return live
}

// Checks all entries, given the ones that counted so far.
func recount(known []Known, live []Known) []Known {
	return prelude.Filter(
		prelude.FilterMap(known, func(k Known) prelude.Option[Known] {
			return prelude.Find(known, func(x Known) bool { return x.Fact == k.Fact })
		}),
		func(k Known) bool { return knownCounts(k, live) },
	)
}

// All entries that count. If entries were made from each other in a circle, there is no order, and they're
// checked as often as `alive` would do it.
func counting(known []Known) []Known {
	order := webOrder(origins(known))
	if len(order.Left) == 0 {
		return prelude.Fold(
			order.Names,
			func(live []Known, fact string) []Known { return addLive(known, live, fact) },
			[]Known{},
		)
	}
	return recount(
		known,
		prelude.Fold(known, func(live []Known, x Known) []Known { return recount(known, live) }, []Known{}),
	)
}

// What is known about `Fact`, or `none` if the user has left it out.
func stated(known []Known, fact string) prelude.Option[Known] {
	value := Look(known, fact)
	if value.OK {
		k := value.Value
		if ValueIsNothing(k.Value) {
			return prelude.Option[Known]{}
		}
		return prelude.Some(k)
	}
	return prelude.Option[Known]{}
}

// The language that the user speaks, or `none` if that's the agent's first language.
func agentTongue(a Agent, known []Known) prelude.Option[Tongue] {
	return prelude.Then(prelude.Then(a.Language, func(l string) prelude.Option[Known] { return Look(known, l) }), func(k Known) prelude.Option[Tongue] {
		return prelude.Find(a.Tongues, func(t Tongue) bool { return t.Language == k.Value.Data })
	})
}

// That language as `renderingPick` expects it.
func AgentSpoken(a Agent, known []Known) prelude.Option[string] {
	return prelude.MapOption(agentTongue(a, known), func(t Tongue) string { return t.Language })
}

// The agent in the language that the user speaks.
func agentSpeaking(a Agent, known []Known) Agent {
	value := agentTongue(a, known)
	if value.OK {
		t := value.Value
		return agentInTongue(a, t)
	}
	return a
}

// Stores an entry and removes the old one for the same fact.
func learn(known []Known, k Known) []Known {
	return slices.Concat(
		[]Known{k},
		prelude.Filter(known, func(other Known) bool { return other.Fact != k.Fact }),
	)
}

func forget(known []Known, facts []string) []Known {
	return prelude.Filter(known, func(k Known) bool { return !slices.Contains(facts, k.Fact) })
}

// Marks these facts as out of date. The entries stay in the notebook, so the engine still knows what they
// were based on.
func retire(known []Known, facts []string) []Known {
	return prelude.Map(known, func(k Known) Known {
		if slices.Contains(facts, k.Fact) {
			next := k
			next.Spent = true
			return next
		}
		return k
	})
}

// Whether all inputs are still known with the same values.
func Current(inputs []Input, known []Known) bool {
	if len(inputs) == 0 {
		return true
	}
	live := counting(known)
	return prelude.All(inputs, func(i Input) bool {
		found := prelude.Find(live, func(k Known) bool { return k.Fact == i.Fact })
		if found.OK {
			k := found.Value
			return k.Value.Data == i.Value.Data
		}
		return false
	})
}

// Whether none of the inputs has another value now. Inputs that are no longer known don't matter.
func undisturbed(inputs []Input, known []Known) bool {
	return prelude.All(inputs, func(i Input) bool {
		value := Look(known, i.Fact)
		if value.OK {
			k := value.Value
			return k.Value.Data == i.Value.Data
		}
		return true
	})
}

// The facts whose values a line mentions.
func lineFacts(line Line) []string {
	return prelude.FlatMap(line, func(p Piece) []string {
		switch it := p.(type) {
		case PieceValue:
			facts := it.Facts
			return facts
		case PieceWords:
			return []string{}
		default:
			panic(prelude.Unreachable)
		}
	})
}

// The facts whose values are mentioned in the question of a `confirm` fact.
func factNamed(f Fact) []string {
	switch it := f.How.(type) {
	case HowConfirm:
		line := it.Line
		return lineFacts(line)
	default:
		return []string{}
	}
}

// Whether a value that the question mentions has changed since, so that a yes to it no longer counts.
func questionOutdated(a Agent, q Question, known []Known) bool {
	named := prelude.MapOption(AgentFind(a, q.Fact), func(f Fact) []string { return factNamed(f) }).Or([]string{})
	return !undisturbed(
		prelude.Filter(q.Inputs, func(i Input) bool { return slices.Contains(named, i.Fact) }),
		known,
	)
}

// Whether something that the known value depends on has changed, so that the user has to give an answer
// again. The list of a `pick` doesn't matter here: if it's looked up again, what the user said may still fit an
// item on it.
func factLapsed(f Fact, known []Known) bool {
	found := prelude.Find(known, func(k Known) bool { return k.Fact == f.Name })
	if !found.OK {
		return false
	}
	k := found.Value
	return !Current(prelude.Filter(k.Inputs, func(i Input) bool { return !factPicksFrom(f, i.Fact) }), known)
}

// Whether an act has already used this value, or the value is out of date because of an act. If the user
// asked for two things at once, their words still count for the other one.
func factUsed(f Fact, value Value, s State) bool {
	return slices.ContainsFunc(s.Deeds, func(d Deed) bool {
		return slices.ContainsFunc(d.Inputs, func(i Input) bool {
			return i.Fact == f.Name &&
				i.Value.Data == value.Data
		})
	}) ||
		slices.ContainsFunc(s.Known, func(k Known) bool {
			return k.Fact == f.Name && k.Spent && k.Value.Data == value.Data
		})
}

// Whether anything the user has said so far can count for `Fact`, and not only their last words. Older words
// don't count if an act has been done with a value for it, because they may have been about that act. They also
// don't count if the old value expires or no longer counts, because `keepSaid` wouldn't accept them.
func recalls(a Agent, s State, fact string) bool {
	return prelude.MapOption(AgentFind(a, fact), func(f Fact) bool {
		return !f.Lasts.OK &&
			!factLapsed(f, s.Known)
	}).Or(false) &&
		!slices.ContainsFunc(s.Deeds, func(d Deed) bool { return agentLeads(a, agentDepth(a), d.Fact, fact) }) &&
		!slices.ContainsFunc(s.Known, func(k Known) bool { return k.Fact == fact && k.Spent })
}

func NeedHolds(n Need, known []Known) bool {
	value := Look(known, n.Fact)
	if value.OK {
		k := value.Value
		return TrustCovers(k.Trust, n.Trust) && TestPasses(n.Test, k.Value)
	}
	return false
}

// Whether everything `F` needs is known, trusted enough, and passes its tests.
func FactReady(f Fact, known []Known) bool {
	if len(FactAllNeeds(f)) == 0 {
		return true
	}
	live := counting(known)
	return prelude.All(FactAllNeeds(f), func(group []Way) bool {
		return slices.ContainsFunc(group, func(way Way) bool {
			return prelude.All(way, func(n Need) bool { return needHoldsIn(n, live) })
		})
	})
}

// `NeedHolds`, if `Live` has everything that is known now.
func needHoldsIn(n Need, live []Known) bool {
	found := prelude.Find(live, func(k Known) bool { return k.Fact == n.Fact })
	if found.OK {
		k := found.Value
		return TrustCovers(k.Trust, n.Trust) && TestPasses(n.Test, k.Value)
	}
	return false
}

// Removes repeated facts and keeps the first of each.
func distinct(inputs []Input) []Input {
	return prelude.Fold(
		inputs,
		func(all []Input, i Input) []Input {
			if slices.ContainsFunc(all, func(x Input) bool { return x.Fact == i.Fact }) {
				return all
			}
			return slices.Concat(all, []Input{i})
		},
		[]Input{},
	)
}

// The values that meet the needs of `F`. This is what the value of `F` will be made from. Ways that aren't
// met as a whole are left out.
func factGather(f Fact, known []Known) []Input {
	if len(FactAllNeeds(f)) == 0 {
		return []Input{}
	}
	live := counting(known)
	return distinct(prelude.FlatMap(FactAllNeeds(f), func(group []Way) []Input {
		return prelude.FlatMap(
			prelude.Filter(group, func(way Way) bool {
				return prelude.All(way, func(n Need) bool { return needHoldsIn(n, live) })
			}),
			func(way Way) []Input {
				return prelude.FilterMap(way, func(n Need) prelude.Option[Input] {
					return prelude.MapOption(
						prelude.Find(live, func(k Known) bool { return k.Fact == n.Fact }),
						func(k Known) Input { return Input{Fact: k.Fact, Value: k.Value, Trust: k.Trust} },
					)
				})
			},
		)
	}))
}

// Whether `Inputs` alone meet this need.
func NeedMetBy(n Need, inputs []Input) bool {
	return slices.ContainsFunc(inputs, func(i Input) bool {
		return i.Fact == n.Fact && TrustCovers(i.Trust, n.Trust) && TestPasses(n.Test, i.Value)
	})
}

// Whether `Inputs` alone meet everything `F` needs.
func factMetBy(f Fact, inputs []Input) bool {
	return prelude.All(FactAllNeeds(f), func(group []Way) bool {
		return slices.ContainsFunc(group, func(way Way) bool {
			return prelude.All(way, func(n Need) bool { return NeedMetBy(n, inputs) })
		})
	})
}

// If there is a yes among the inputs, this removes everything that the yes doesn't cover. Another way to
// meet a need may have been met since the question was asked.
func agreed(a Agent, known []Known, inputs []Input) []Input {
	yeses := prelude.Filter(inputs, func(i Input) bool { return AgentIsConfirm(a, i.Fact) })
	return prelude.Filter(inputs, func(i Input) bool {
		return prelude.All(yeses, func(yes Input) bool {
			return yes.Fact == i.Fact ||
				slices.ContainsFunc(
					prelude.MapOption(Look(known, yes.Fact), func(k Known) []Input { return k.Inputs }).Or([]Input{}),
					func(x Input) bool { return x.Fact == i.Fact },
				)
		})
	})
}

// Traces `Inputs` back to what the user, the application or the model gave. `Fuel` limits the depth.
func rootsOf(a Agent, known []Known, fuel int64, inputs []Input) []Input {
	if fuel == 0 {
		return []Input{}
	}
	order := webOrder(origins(known))
	live := counting(known)
	if len(order.Left) == 0 && int64(len(order.Names)) < fuel {
		return rootsAmong(
			a,
			prelude.Fold(
				order.Names,
				func(found []prelude.Pair[string, []Input], fact string) []prelude.Pair[string, []Input] {
					return addRoots(a, live, found, fact)
				},
				[]prelude.Pair[string, []Input]{},
			),
			inputs,
		)
	}
	return rootsAmong(a, rootsWithin(a, live, max(0, fuel-1)), inputs)
}

// What `rootsOf` gives for these inputs if `Found` has what it gives for the inputs of each of them.
func rootsAmong(a Agent, found []prelude.Pair[string, []Input], inputs []Input) []Input {
	return distinct(prelude.FlatMap(inputs, func(i Input) []Input {
		value := []Input{}
		if prelude.MapOption(AgentFind(a, i.Fact), func(f Fact) bool {
			return FactOpen(f) ||
				factSupplied(f)
		}).Or(false) {
			value = []Input{i}
		}
		return slices.Concat(value, prelude.MapOption(
			prelude.Find(found, func(x prelude.Pair[string, []Input]) bool { return x.First == i.Fact }),
			func(x prelude.Pair[string, []Input]) []Input { return x.Second },
		).Or([]Input{}))
	}))
}

func addRoots(a Agent, live []Known, found []prelude.Pair[string, []Input], fact string) []prelude.Pair[string, []Input] {
	return slices.Concat(
		[]prelude.Pair[string, []Input]{
			{
				First: fact,
				Second: rootsAmong(a, found, prelude.MapOption(
					prelude.Find(live, func(k Known) bool { return k.Fact == fact }),
					func(k Known) []Input { return k.Inputs },
				).Or([]Input{})),
			},
		},
		found,
	)
}

// The roots of everything in `Live`, if entries were made from each other in a circle.
func rootsWithin(a Agent, live []Known, n int64) []prelude.Pair[string, []Input] {
	if n == 0 {
		return []prelude.Pair[string, []Input]{}
	}
	fuel := n - 1
	found := rootsWithin(a, live, fuel)
	return prelude.Map(live, func(k Known) prelude.Pair[string, []Input] {
		return prelude.Pair[string, []Input]{
			First:  k.Fact,
			Second: rootsAmong(a, found, k.Inputs),
		}
	})
}

func pieceFill(p Piece, tongue prelude.Option[string], inputs []Input) string {
	switch it := p.(type) {
	case PieceWords:
		text := it.Text
		return text
	case PieceValue:
		facts := it.Facts
		texts := prelude.FilterMap(facts, func(fact string) prelude.Option[string] {
			return prelude.MapOption(
				prelude.Find(inputs, func(i Input) bool { return i.Fact == fact }),
				func(i Input) string { return ValueTextIn(i.Value, tongue) },
			)
		})
		if len(texts) == 0 {
			return "…"
		}
		return strings.Join(texts, ", ")
	default:
		panic(prelude.Unreachable)
	}
}

// The text of a line with its values filled in. `Tongue` is the language of the line.
func Fill(tongue prelude.Option[string], line Line, inputs []Input) string {
	return prelude.Fold(
		line,
		func(text string, piece Piece) string { return text + pieceFill(piece, tongue, inputs) },
		"",
	)
}

type Split struct {
	Seen Line
	Kept Line
}

// NewSplit returns a value with the defaults of the core for all other fields.
func NewSplit() Split {
	return Split{}
}

// The line up to and including its last value, or the whole line if it has none. People often start to
// answer before the rest of the line is over.
func gist(line Line) Line {
	split := prelude.Fold(
		line,
		func(s Split, piece Piece) Split {
			seen := slices.Concat(s.Seen, []Piece{piece})
			switch piece.(type) {
			case PieceWords:
				next := s
				next.Seen = seen
				return next
			case PieceValue:
				return Split{Seen: seen, Kept: seen}
			default:
				panic(prelude.Unreachable)
			}
		},
		Split{},
	)
	if len(split.Kept) == 0 {
		return line
	}
	return split.Kept
}

// Whether the user has said these words, in this order, since turn `First`. The words may be spread over
// several of their turns. This is how the engine checks the quotes in the model's notes.
func quoted(talk []Turn, first int64, quote string) bool {
	theirs := prelude.Filter(talk, func(t Turn) bool {
		return t.Who == SpeakerPerson && first <= t.ID && !(t.Plain == "")
	})
	return !(quote == "") &&
		prelude.Has(
			" "+strings.Join(prelude.Map(theirs, func(t Turn) string { return t.Plain }), " ")+" ",
			" "+quote+" ",
		)
}

// Whether the user said this for `Fact` only before application code rejected the same value.
func stateSaidBefore(s State, fact string, value Value, quote string) bool {
	value2 := stateTurnedDown(s, fact)
	if value2.OK {
		x := value2.Value
		return slices.ContainsFunc(s.Known, func(k Known) bool {
			return k.Fact == fact &&
				k.Value.Data == value.Data
		}) &&
			quoted(s.Talk, 0, quote) &&
			!quoted(s.Talk, x.ID, quote)
	}
	return false
}
