// Code generated from core/ by `lake exe render`. DO NOT EDIT.

// # The engine
//
// `step` takes the agent, the time, an event and the state, and returns the next state. The `Out` field of that
// state lists what the host has to do. The host is the code around the core, such as
// `adapters/typescript/src/conversation.ts`. It plays the words, calls the models, runs the application code, and reports
// the results as more events. `step` itself is a pure function.
//
// Every step has three parts:
//
// 1. `absorb` writes down what has happened: what was said, heard, noted or returned.
// 2. `drive` does everything that doesn't need a model.
// 3. `rest` calls the model if there is still something to say, or waits.
//
// Application code is only started in `launch`, exact words are only said in `utter`, and the words of the model
// are only passed on in `voice`. That makes it possible to prove something about them.

package core

import (
	"slices"
	"strings"

	"github.com/decorumhq/decorum/adapters/go/internal/prelude"
)

// What application code returned.
type Outcome interface {
	isOutcome()
}

type OutcomeOk struct {
	Value Value
}

// A clear no: not found, not allowed, not available. The user is told `Tell` in exactly these words,
// unless it's empty. The facts in `Stale` are out of date, like the list of free tables when one was just
// taken. With `Free`, this doesn't count as an attempt.
type OutcomeNo struct {
	Reason string
	Tell   string
	Stale  []string
	Free   bool
}

// It threw an error, or never returned.
type OutcomeBroke struct {
	Reason string
}

func (OutcomeOk) isOutcome()    {}
func (OutcomeNo) isOutcome()    {}
func (OutcomeBroke) isOutcome() {}

type Event interface {
	isEvent()
}

type EventBegin struct{}

// The user started to talk.
type EventSpeaking struct{}

// The user has probably finished. This is what they've said so far.
type EventMaybe struct {
	Text  string
	Plain string
}

// The user has finished. `Plain` is `Text` in lower case and without punctuation. It's empty if there was
// only noise. `Seen` is the last turn that the user had seen when they started, if the host knows.
type EventSaid struct {
	Text  string
	Plain string
	Seen  prelude.Option[int64]
}

// The user pressed a button to answer the question in turn `Turn`.
type EventPressed struct {
	Yes  bool
	Turn int64
}

// Everything that there is of this turn so far has been played or shown.
type EventHeard struct {
	ID int64
}

// This turn was interrupted. `Text` is what the user heard of it.
type EventCut struct {
	ID   int64
	Text string
}

// The next words of the model.
type EventSpoke struct {
	Call int64
	Text string
}

// How the reply to the question of this call was read.
type EventRead struct {
	Call    int64
	Reading Reading
}

type EventNoted struct {
	Call  int64
	Notes Notes
}

// The check for `watch` facts is done, and this is what it found.
type EventSensed struct {
	Lookout int64
	Found   []Note
}

// The model call is over.
type EventThought struct {
	Call int64
}

// The model call failed. If the model `Declined` to answer, there is no point in asking the same thing
// again.
type EventLost struct {
	Call     int64
	Declined bool
}

type EventRan struct {
	Run     int64
	Outcome Outcome
}

// The application supplies the value of a `Given` fact, or takes it back.
type EventTold struct {
	Fact  string
	Value prelude.Option[Value]
}

// The application ends the conversation with these words.
type EventFinish struct {
	Text string
}

// The user has left. Nothing more is said, but the engine still works on what they said last, for up to 30
// seconds. With `AtOnce` it stops right away, and only application code that is already running may finish.
type EventGone struct {
	AtOnce bool
}

// The conversation continues after the engine wasn't running for a while. The time limits of everything
// that was running start again, and the model is called again.
type EventResumed struct{}

type EventTick struct{}

func (EventBegin) isEvent()    {}
func (EventSpeaking) isEvent() {}
func (EventMaybe) isEvent()    {}
func (EventSaid) isEvent()     {}
func (EventPressed) isEvent()  {}
func (EventHeard) isEvent()    {}
func (EventCut) isEvent()      {}
func (EventSpoke) isEvent()    {}
func (EventRead) isEvent()     {}
func (EventNoted) isEvent()    {}
func (EventSensed) isEvent()   {}
func (EventThought) isEvent()  {}
func (EventLost) isEvent()     {}
func (EventRan) isEvent()      {}
func (EventTold) isEvent()     {}
func (EventFinish) isEvent()   {}
func (EventGone) isEvent()     {}
func (EventResumed) isEvent()  {}
func (EventTick) isEvent()     {}

// Whether something the agent says is still being played.
func Audible(s State) bool {
	return slices.ContainsFunc(s.Talk, func(t Turn) bool { return t.Hearing == HearingSaying })
}

// Whether a question that needs a yes is open or is being said right now. If a value in it has changed, it no longer
// counts, and the engine asks again without waiting for an answer.
func asking(a Agent, s State) bool {
	return s.Question.OK && !questionOutdated(a, s.Question.Value, s.Known) ||
		slices.ContainsFunc(s.Talk, func(t Turn) bool {
			return t.Hearing == HearingSaying && t.Line.OK && AgentIsConfirm(a, t.Line.Value)
		})
}

// Whether it's the user's turn to say yes or no. If they've said something else instead, for example because
// the question needs a button, it's the agent's turn.
func awaiting(a Agent, s State) bool {
	return asking(a, s) && !(s.Question.OK && questionReplied(s.Question.Value, s))
}

// Says exact words. Does nothing while the user is talking or after they've left. An open question is
// closed, because a "yes" could now be meant for these words.
func utter(t Turn, s State) State {
	if stateHushed(s) || t.Text == "" {
		return s
	}
	next := t
	next.ID = s.NextID
	next.Who = SpeakerAgent
	next.Hearing = HearingSaying
	next2 := s
	next2.Talk = slices.Concat(s.Talk, []Turn{next})
	next2.Question = prelude.Option[Question]{}
	next2.Owed = prelude.Option[Time]{}
	next2.Unanswered = false
	next2.Quiet = prelude.Option[Time]{}
	next2.NextID = s.NextID + 1
	next2.Out = slices.Concat(s.Out, []Effect{EffectSay{ID: s.NextID, Text: t.Text}, EffectClose{ID: s.NextID}})
	return next2
}

// Says the `Fallback`, so that the user isn't left in silence when there is no answer.
func apologize(a Agent, s State) State {
	src := utter(
		Turn{
			Who:     SpeakerAgent,
			Text:    agentSpeaking(a, s.Known).Fallback,
			Hearing: HearingHeard,
		},
		s,
	)
	next := src
	next.Unanswered = false
	next.Vain = false
	return next
}

// Passes on words of the model. Does nothing while the user is talking or after they've left. If the engine
// has said something since the model's last words, such as a filler, the model's turn moves behind that, because
// `Talk` is in the order in which things are played.
func voice(id int64, text string, s State) State {
	if stateHushed(s) || text == "" {
		return s
	}
	before := prelude.MapOption(
		prelude.Find(s.Talk, func(t Turn) bool { return turnIsOf(t, id) }),
		func(t Turn) string { return t.Text },
	).Or("")
	next := s
	next.Talk = slices.Concat(prelude.Filter(s.Talk, func(t Turn) bool { return !turnIsOf(t, id) }), []Turn{
		{
			ID:      id,
			Who:     SpeakerAgent,
			Text:    before + text,
			Hearing: HearingSaying,
			Own:     true,
		},
	})
	next.Question = prelude.Option[Question]{}
	next.Owed = prelude.Option[Time]{}
	next.Unanswered = false
	next.Vain = false
	next.Quiet = prelude.Option[Time]{}
	next.Out = slices.Concat(s.Out, []Effect{EffectSay{ID: id, Text: text}})
	return next
}

// Whether the user's words are still being checked for `watch` facts, and the check hasn't taken too long
// yet. While this is true, no answer goes out.
func watching(s State) bool {
	return slices.ContainsFunc(s.Lookouts, func(w Lookout) bool { return !w.Late })
}

// Cancels the model call. `News` is set, so that the model is called again, if the call hadn't written its note
// yet, if the note is still held back, or if the model was told something that the user has to hear.
func abandon(s State) State {
	if !s.Thought.OK {
		return s
	}
	t := s.Thought.Value
	next := s
	next.Thought = prelude.Option[Thought]{}
	next.News = s.News || !t.Mending && (!t.Noted || thoughtHeld(t) || watching(s)) || t.Due
	next.Due = s.Due || t.Due
	next.Out = slices.Concat(s.Out, []Effect{EffectForget{ID: t.ID}})
	return next
}

// If the reply to a question is still being read, opens that question again, even if something else has been
// said since.
func reopen(s State) State {
	value := prelude.Then(s.Thought, func(t Thought) prelude.Option[Question] { return t.Question })
	if !value.OK {
		return s
	}
	q := value.Value
	next := s
	next.Question = prelude.Some(q)
	return next
}

// Cancels the model call and restores what it was meant to deal with: the user's words still need an answer,
// and the question that they may have answered is open again. If the call asked whether the user really wants to
// leave, the next one asks that again.
func dropThought(s State) State {
	left := s.Thought.OK && s.Thought.Value.Parting &&
		(!s.Thought.Value.Noted || thoughtHeld(s.Thought.Value) || watching(s))
	s2 := abandon(reopen(s))
	if left {
		next := s2
		next.Refused = slices.Concat(s2.Refused, []string{tooEarly})
		return next
	}
	return s2
}

// Hands the conversation over to a person, unless the user has already left.
func handOff(reason string, s State) State {
	if s.Gone.OK {
		return s
	}
	s2 := abandon(s)
	next := s2
	next.Over = true
	next.Out = slices.Concat(s2.Out, []Effect{EffectHandoff{Reason: reason}})
	return next
}

func refuse(why string, s State) State {
	next := s
	next.Refused = slices.Concat(s.Refused, []string{why})
	return next
}

// The user agreed to exactly the values in `Q`. If one of them has another value now, the yes doesn't count
// and the engine asks again. If one is only out of date, it's looked up again first, and the yes counts if the
// result is the same.
func grant(a Agent, now Time, trust Trust, q Question, s State) State {
	s2 := s
	s2.Question = prelude.Option[Question]{}
	s2.Asked = prelude.Filter(s.Asked, func(x Question) bool { return x.Fact != q.Fact })
	s2.Agreed = prelude.Some(q.Fact)
	s2.Vain = true
	value := AgentFind(a, q.Fact)
	if !value.OK {
		return s2
	}
	f := value.Value
	if FactConfirms(f) && undisturbed(q.Inputs, s2.Known) {
		next := s2
		next.Known = learn(s2.Known, Known{
			Fact:   f.Name,
			Value:  Value{Data: "true", Text: "yes"},
			Trust:  trust,
			Inputs: q.Inputs,
			Since:  now,
		})
		return next
	}
	return s2
}

// Drops the requests that the user won't say yes to for now. They're taken up again when the user asks for
// them.
func shelve(a Agent, s State) State {
	next := s
	next.Wants = prelude.Filter(s.Wants, func(w string) bool { return len(refused(a, s, w)) == 0 })
	return next
}

// Calls `shelve` once the user's last words have been understood. Before that it's too early: the words may
// contain the yes, or other values that make it a new question.
func giveUp(a Agent, s State) State {
	if s.Unread {
		return s
	}
	return shelve(a, s)
}

func decline(q Question, s State) State {
	next := s
	next.Question = prelude.Option[Question]{}
	next.Declined = slices.Concat(s.Declined, []Question{q})
	return next
}

// Acts on how the reply was read. If it was neither yes nor no, the question is closed for now and asked
// again later.
func judge(a Agent, now Time, q Question, reading Reading, s State) State {
	switch reading {
	case ReadingYes:
		return grant(a, now, TrustHeard, q, s)
	case ReadingNo:
		return decline(q, s)
	case ReadingOther:
		next := s
		next.Question = prelude.Option[Question]{}
		return next
	default:
		panic(prelude.Unreachable)
	}
}

// The user gave the same value again after something had failed with it, so it may be tried once more. It's
// not enough if the model notes the same value again by itself, because that could go on forever.
func insist(fact string, s State) State {
	next := s
	next.Failures = prelude.Map(s.Failures, func(x Failure) Failure {
		if x.ID < s.Latest && slices.ContainsFunc(x.Inputs, func(i Input) bool { return i.Fact == fact }) {
			next2 := x
			next2.Again = true
			return next2
		}
		return x
	})
	return next
}

// Application code had rejected the value of `Fact`, and the user has given one again. It's tried again even
// if the value is the same, because only the application can tell whether it's enough now. This doesn't apply to
// values that the model worked out by itself.
func offer(fact string, trust Trust, s State) State {
	next := s
	next.Failures = prelude.Map(s.Failures, func(x Failure) Failure {
		if trust == TrustHeard && slices.Contains(x.Stale, fact) {
			next2 := x
			next2.Again = true
			return next2
		}
		return x
	})
	return next
}

// The user has given another value for `Fact`, so the questions about the old one are forgotten, including a
// no to them. If the user goes back to the old value, they're asked again.
func reconsider(fact string, s State) State {
	next := s
	next.Asked = prelude.Filter(s.Asked, func(q Question) bool { return !questionIsAbout(q, fact) })
	next.Declined = prelude.Filter(s.Declined, func(q Question) bool { return !questionIsAbout(q, fact) })
	return next
}

// The user has just named something else for `F`, but it's too early to note that. The old value is marked
// as out of date, so that it doesn't count again later, even if everything it was based on comes back the
// same.
func supplant(f Fact, text string, s State) State {
	if slices.ContainsFunc(s.Known, func(k Known) bool {
		return k.Fact == f.Name &&
			!valueReads(k.Value, text)
	}) {
		next := s
		next.Known = retire(s.Known, []string{f.Name})
		return next
	}
	return s
}

// The user wants this tried once more with the same values.
func retry(a Agent, want string, s State) State {
	stopped := prelude.FilterMap(Plan(a, s, want), func(t Todo) prelude.Option[string] {
		switch it := t.(type) {
		case TodoFix:
			fact := it.Fact
			return prelude.Some(fact)
		default:
			return prelude.Option[string]{}
		}
	})
	next := s
	next.Failures = prelude.Map(s.Failures, func(x2 Failure) Failure {
		if x2.ID < s.Latest && slices.Contains(stopped, x2.Fact) {
			next2 := x2
			next2.Again = true
			return next2
		}
		return x2
	})
	return next
}

// Stores what the model noted. Only `Fresh` words can change something that is already known.
func keep(now Time, f Fact, value Value, trust Trust, fresh bool, s State) State {
	old := stated(s.Known, f.Name)
	if old.OK && old.Value.Value.Data == value.Data {
		if fresh {
			return insist(f.Name, s)
		}
		return s
	}
	if old.OK && !fresh {
		return refuse(
			"That is too old to change "+f.Name+". Quote what they have said since, or ask them.",
			s,
		)
	}
	if FactReady(f, s.Known) {
		s2 := s
		s2.Known = learn(s.Known, Known{
			Fact:   f.Name,
			Value:  value,
			Trust:  trust,
			Inputs: factGather(f, s.Known),
			Since:  now,
			Turn:   s.NextID,
		})
		if fresh {
			return reconsider(f.Name, offer(f.Name, trust, s2))
		}
		return s2
	}
	s2 := s
	if fresh {
		s2 = supplant(f, value.Text, s)
	}
	return refuse("It is too early for "+f.Name+".", s2)
}

// The first turn whose words can count for `Value`. This is normally the user's latest turn. If the value
// replaces another one, it can be any turn after the old one was noted, because the model often asks back before
// it notes a correction.
func freshFrom(f Fact, value Value, s State) int64 {
	value2 := stated(s.Known, f.Name)
	if value2.OK {
		k := value2.Value
		if k.Value.Data == value.Data {
			return s.Latest
		}
		return min(s.Latest, k.Turn)
	}
	return s.Latest
}

// Checks the quote for something the user said, and stores the value. The quote has to be in the turns from
// `freshFrom` on, or in any turn if `Old` words are accepted. If the value is already known, a wrong quote is
// ignored.
func keepSaid(now Time, f Fact, value Value, quote string, old bool, s State) State {
	fresh := quoted(s.Talk, freshFrom(f, value, s), quote)
	if stateSaidBefore(s, f.Name, value, quote) {
		return refuse("\""+quote+"\" is too old for "+f.Name+". They have to say it again.", s)
	}
	if fresh || old && quoted(s.Talk, 0, quote) {
		return keep(now, f, value, TrustHeard, fresh, s)
	}
	if prelude.MapOption(Look(s.Known, f.Name), func(k Known) bool {
		return k.Value.Data ==
			value.Data
	}).Or(false) {
		return s
	}
	if quoted(s.Talk, 0, quote) {
		return refuse("\""+quote+"\" is too old for "+f.Name+". They have to say it again.", s)
	}
	if quote == "" {
		return refuse("The quote for "+f.Name+" is missing. Copy what they said for it.", s)
	}
	return refuse("They did not say \""+quote+"\" for "+f.Name+".", s)
}

// Whether older words can count for `Value`. They can't if the fact expires, if the value has been used
// already, or if the last answer belonged to something that has changed: another problem needs another
// solution.
func oldWillDo(f Fact, value Value, s State) bool {
	return !f.Lasts.OK && !factLapsed(f, s.Known) && !factUsed(f, value, s)
}

func takeNote(now Time, f Fact, n Note, s State) State {
	switch it := f.How.(type) {
	case HowInfer:
		src := n.Value
		next := src
		next.Items = []Item{}
		return keep(now, f, next, TrustAssumed, true, s)
	case HowAsk:
		src := n.Value
		next := src
		next.Items = []Item{}
		return keepSaid(now, f, next, n.Quote, oldWillDo(f, n.Value, s), s)
	case HowPick:
		list := it.List
		value := Look(s.Known, list)
		if !value.OK {
			first := prelude.MapOption(
				prelude.Find(s.Known, func(k Known) bool { return k.Fact == f.Name }),
				func(k Known) int64 { return min(s.Latest, k.Turn) },
			).Or(s.Latest)
			if quoted(s.Talk, first, n.Quote) {
				return supplant(f, n.Value.Text, s)
			}
			return s
		}
		k := value.Value
		found := prelude.Find(k.Value.Items, func(i Item) bool { return i.Text == n.Value.Text })
		if !found.OK {
			return refuse(
				n.Value.Text+" is not how a choice for "+f.Name+
					" is written. If they mean one of the choices, note it as it is listed, and say nothing about this. If not, do not note it again, but tell them that there is no such choice, and which there are.",
				s,
			)
		}
		item := found.Value
		return keepSaid(now, f, itemValue(item), n.Quote, oldWillDo(f, itemValue(item), s), s)
	default:
		return refuse("You cannot note "+f.Name+".", s)
	}
}

// Takes one of the notes. If it's rejected, but the model has `Asked` the user for the same fact in this
// answer, the mistake isn't reported. The user is about to say it, and another model call would only ask them a
// second time.
func takeOne(now Time, asked []string, f Fact, n Note, s State) State {
	next := takeNote(now, f, n, s)
	if slices.Contains(asked, f.Name) {
		next2 := next
		next2.Refused = s.Refused
		return next2
	}
	return next
}

// Takes all notes in the order of the configuration, so it doesn't matter in which order the model wrote
// them.
func takeAll(a Agent, now Time, notes []Note, asked []string, s State) State {
	return prelude.Fold(
		a.Facts,
		func(s2 State, f Fact) State {
			found := prelude.Find(notes, func(n Note) bool { return n.Fact == f.Name })
			if found.OK {
				n := found.Value
				return takeOne(now, asked, f, n, s2)
			}
			return s2
		},
		s,
	)
}

// Stores a blank value for something that the user leaves out. If they say it after all, the new value
// replaces the blank, and whatever was made without it is out of date.
func skip(a Agent, now Time, f Fact, s State) State {
	value := agentBlank(a, f)
	if !value.OK {
		return s
	}
	value2 := value.Value
	if !FactReady(f, s.Known) {
		return s
	}
	next := s
	next.Known = learn(s.Known, Known{
		Fact:   f.Name,
		Value:  value2,
		Trust:  TrustHeard,
		Inputs: factGather(f, s.Known),
		Since:  now,
	})
	return next
}

// Starts application code. This is the only place that does. The inputs have to meet every need by
// themselves. Acts with `Away` aren't started once the user has left.
func launch(a Agent, now Time, f Fact, known []Known, aside bool, s State) State {
	inputs := agreed(a, known, factGather(f, known))
	if !factMetBy(f, inputs) || FactAway(f) && s.Gone.OK {
		return s
	}
	known2 := s.Known
	if FactActs(f) {
		known2 = forget(s.Known, prelude.Map(
			prelude.Filter(inputs, func(i Input) bool { return AgentIsConfirm(a, i.Fact) }),
			func(i Input) string { return i.Fact },
		))
	}
	next := s
	next.Known = known2
	next.Runs = slices.Concat(s.Runs, []Run{
		{
			ID:     s.NextID,
			Fact:   f.Name,
			Inputs: inputs,
			Roots:  rootsOf(a, known, agentDepth(a), inputs),
			Since:  now,
			Aside:  aside,
		},
	})
	next.News = s.News && (!FactActs(f) || slices.Contains(a.Always, f.Name))
	next.Vain = s.Vain &&
		!(FactActs(f) && slices.ContainsFunc(inputs, func(i Input) bool { return AgentIsConfirm(a, i.Fact) }))
	next.NextID = s.NextID + 1
	next.Out = slices.Concat(s.Out, []Effect{EffectRun{ID: s.NextID, Fact: f.Name, Inputs: inputs}})
	return next
}

// Says the `Wait` line of this run.
func tellWait(a Agent, r Run, s State) State {
	value := prelude.Then(
		AgentFind(agentSpeaking(a, s.Known), r.Fact),
		func(f Fact) prelude.Option[Work] { return FactWork(f) },
	)
	if !value.OK {
		return s
	}
	w := value.Value
	s2 := utter(
		Turn{
			Who:     SpeakerAgent,
			Text:    Fill(AgentSpoken(a, s.Known), w.Wait, r.Inputs),
			Hearing: HearingHeard,
		},
		s,
	)
	next := s2
	next.Runs = prelude.Map(s2.Runs, func(x Run) Run {
		if x.ID == r.ID {
			next2 := x
			next2.Told = true
			return next2
		}
		return x
	})
	return next
}

// Whether nothing has been said since the user spoke.
func silent(s State) bool {
	t := prelude.Last(s.Talk)
	return t.OK && t.Value.Who == SpeakerPerson
}

// Starts application code. For an act, the `Wait` line is said right away if nothing else has been said
// since the user spoke, because they have just told the agent to do it. An act with `Away` is always announced,
// so that nobody is taken out of the conversation without a word.
func start(a Agent, now Time, f Fact, s State) State {
	s2 := launch(a, now, f, s.Known, false, s)
	value := prelude.Last(s2.Runs)
	if value.OK {
		r := value.Value
		if FactActs(f) && (silent(s2) || FactAway(f)) && r.Fact == f.Name {
			return tellWait(a, r, s2)
		}
		return s2
	}
	return s2
}

// Whether the same what-if has been tried since the user last spoke, or is running right now.
func tried(f Fact, inputs []Input, s State) bool {
	return slices.ContainsFunc(s.Asides, func(x Aside) bool {
		return x.Fact == f.Name && slices.EqualFunc(x.Inputs, inputs, Input.Equal)
	}) ||
		slices.ContainsFunc(s.Runs, func(r Run) bool {
			return r.Aside && !r.Late && r.Fact == f.Name && slices.EqualFunc(r.Inputs, inputs, Input.Equal)
		})
}

// Skips what the user leaves out for `Name`, so that a what-if about it can do without it too.
func skipAll(a Agent, now Time, name string, s State) State {
	return prelude.Fold(
		Plan(a, s, name),
		func(s2 State, t Todo) State {
			switch it := t.(type) {
			case TodoSkip:
				fact := it.Fact
				return prelude.MapOption(AgentFind(a, fact), func(f Fact) State { return skip(a, now, f, s2) }).Or(s2)
			default:
				return s2
			}
		},
		s,
	)
}

// Starts a lookup with other values. This doesn't change anything that is known, so the quotes can come from
// anything the user has said. A secret lookup can't be tried out, because it would already give too much away if
// the model knew whether it works.
func suppose(a Agent, now Time, s State, x Suppose) State {
	value := AgentFind(a, x.Fact)
	if !value.OK {
		return refuse("There is no "+x.Fact+".", s)
	}
	f := value.Value
	value2 := FactWork(f)
	if !value2.OK {
		return refuse("Only a lookup can be tried out, not "+f.Name+".", s)
	}
	w := value2.Value
	s2 := skipAll(a, now, f.Name, s)
	if w.Act || f.Secret || !w.WhatIf {
		return refuse(f.Name+" cannot be tried out.", s2)
	}
	if workLimitOfTries(w) <= attempts(f, w, true, s2) {
		return refuse(f.Name+" has been tried too often.", s2)
	}
	next := s2
	next.Latest = 0
	next.Refused = []string{}
	supposed := takeAll(a, now, x.Given, []string{}, next)
	other := supposed.Known
	if !(len(supposed.Refused) == 0) {
		next2 := s2
		next2.Refused = slices.Concat(s2.Refused, supposed.Refused)
		return next2
	}
	if tried(f, agreed(a, other, factGather(f, other)), s2) {
		return s2
	}
	if FactReady(f, other) {
		return launch(a, now, f, other, true, s2)
	}
	return refuse("There is not enough to look up "+f.Name+" yet.", s2)
}

type Move interface {
	isMove()
}

type MoveStart struct {
	Fact string
}

type MoveTell struct {
	Fact string
}

// Continue without this fact.
type MoveSkip struct {
	Fact string
}

// Tell the user about a result.
type MoveReport struct {
	News Turn
}

// Remove this request, because it's done.
type MoveClose struct {
	Want string
}

func (MoveStart) isMove()  {}
func (MoveTell) isMove()   {}
func (MoveSkip) isMove()   {}
func (MoveReport) isMove() {}
func (MoveClose) isMove()  {}

// Whether the model isn't in the middle of an answer: no words are held back, and no more are coming.
func Settled(s State) bool {
	return !watching(s) &&
		(!s.Thought.OK || !thoughtHeld(s.Thought.Value) && (s.Thought.Value.Noted || s.Thought.Value.Muted))
}

// Whether the agent was cut off three times in a row although the user said nothing. Repeating it doesn't
// help then, so the engine waits until the user says something.
func Unheard(s State) bool {
	return 3 <= s.Missed
}

// Whether the engine can say something or start an act now. Once the user has left, it only has to wait
// until the model is done and their reply to a question has been read.
func free(a Agent, s State) bool {
	holds := false
	if !s.Person && Settled(s) {
		var value bool
		if s.Gone.OK {
			value = !answered(a, s).OK
		} else {
			value = !asking(a, s) && !Unheard(s)
		}
		holds = value
	}
	return holds
}

// Whether this is the wrong moment to ask for a yes. That's the case if the user is waiting for an answer,
// wants a moment, is about to leave, or has just been asked about something else. Users who hear two questions
// at once tend to answer only one.
func untimely(s State) bool {
	return s.Due || s.Thought.OK && s.Thought.Value.Due || s.Patient || s.Leaving ||
		slices.ContainsFunc(s.Recheck, func(i Input) bool { return Current([]Input{i}, s.Known) }) ||
		slices.ContainsFunc(s.Sought, func(x string) bool { return !Look(s.Known, x).OK }) ||
		slices.ContainsFunc(s.Runs, func(r Run) bool { return r.Aside && !r.Late })
}

// Whether an act is running that will put out of date what this question is about. The question has to wait
// for it. The engine doesn't wait for acts that have a longer `Limit` than usual.
func unsettled(a Agent, fact string, s State) bool {
	return slices.ContainsFunc(s.Runs, func(r Run) bool {
		return !r.Late && !slices.Contains(a.Always, r.Fact) &&
			prelude.MapOption(prelude.Then(AgentFind(a, r.Fact), func(f Fact) prelude.Option[Work] { return FactWork(f) }), func(w Work) bool {
				return w.Act && w.Limit.Or(a.Pace.Limit) <= a.Pace.Limit &&
					slices.ContainsFunc(workOutdates(w, a), func(x string) bool { return agentLeads(a, agentDepth(a), fact, x) })
			}).Or(false)
	})
}

// Whether the user has agreed to this act with their last words. A yes no longer counts once they say
// something else.
func agreedTo(a Agent, fact string, s State) bool {
	f := AgentFind(a, fact)
	return f.OK &&
		slices.ContainsFunc(factGather(f.Value, s.Known), func(i Input) bool { return AgentIsConfirm(a, i.Fact) })
}

// Whether this is in `Always`, depends on a `watch` fact and needs nothing from the user. It then doesn't
// have to wait until the rest of what the user said has been understood.
func Urgent(a Agent, fact string) bool {
	return slices.Contains(agentAlerts(a), fact) && len(agentTakes(a, fact)) == 0
}

// Turns the next step into a move, if it can be done now. While the user's last words haven't been
// understood, the engine doesn't ask for a yes, and it starts no acts except those that the user has just agreed
// to and those that are `Urgent`. Once the user has left, nothing is said to them, and no act with `Away` is
// started.
func todoMove(a Agent, s State, t Todo) prelude.Option[Move] {
	switch it := t.(type) {
	case TodoStart:
		fact := it.Fact
		if AgentIsAway(a, fact) && s.Gone.OK {
			return prelude.Option[Move]{}
		}
		if !AgentIsAct(a, fact) || Urgent(a, fact) || free(a, s) && (!s.Unread || agreedTo(a, fact, s)) {
			return prelude.Some[Move](MoveStart{Fact: fact})
		}
		return prelude.Option[Move]{}
	case TodoTell:
		fact := it.Fact
		if !s.Gone.OK && free(a, s) &&
			!(AgentIsConfirm(a, fact) && (s.Unread || untimely(s) || unsettled(a, fact, s))) {
			return prelude.Some[Move](MoveTell{Fact: fact})
		}
		return prelude.Option[Move]{}
	case TodoSkip:
		fact := it.Fact
		return prelude.Some[Move](MoveSkip{Fact: fact})
	default:
		return prelude.Option[Move]{}
	}
}

// Everything the engine should work on: first what's in `Always`, then the request it's working on, then
// whatever can already be done for the other requests.
func agenda(a Agent, s State) []Todo {
	plans := prelude.Map(s.Wants, func(w string) []Todo { return Plan(a, s, w) })
	return slices.Concat(
		prelude.FlatMap(a.Always, func(w string) []Todo { return Plan(a, s, w) }),
		prelude.Find(plans, func(way []Todo) bool { return !slices.ContainsFunc(way, todoIsStuck) }).Or([]Todo{}),
		prelude.Filter(prelude.FlatMap(plans, func(way []Todo) []Todo { return way }), todoIsReady),
	)
}

// The steps for everything in `Always` that depends on a `watch` fact. They come before everything else,
// even before results that the user hasn't been told yet.
func pressing(a Agent, s State) []Todo {
	return prelude.FlatMap(agentAlerts(a), func(w string) []Todo { return Plan(a, s, w) })
}

func nextMove(a Agent, s State) prelude.Option[Move] {
	value := prelude.FindSome(pressing(a, s), func(t Todo) prelude.Option[Move] { return todoMove(a, s, t) })
	if value.OK {
		move := value.Value
		return prelude.Some[Move](move)
	}
	found := prelude.Find(s.Wants, func(w string) bool {
		return prelude.MapOption(AgentFind(a, w), func(f Fact) bool { return factHolds(f, s) }).Or(true)
	})
	if found.OK {
		w := found.Value
		return prelude.Some[Move](MoveClose{Want: w})
	}
	value2 := prelude.Option[Turn]{}
	if free(a, s) && !s.Gone.OK {
		value2 = prelude.First(s.Receipts)
	}
	if value2.OK {
		news := value2.Value
		return prelude.Some[Move](MoveReport{News: news})
	}
	return prelude.FindSome(agenda(a, s), func(t Todo) prelude.Option[Move] { return todoMove(a, s, t) })
}

// Says a line of the configuration.
func tell(a Agent, f Fact, line Line, s State) State {
	if !FactReady(f, s.Known) {
		return s
	}
	inputs := factGather(f, s.Known)
	tongue := AgentSpoken(a, s.Known)
	s2 := utter(
		Turn{
			Who:     SpeakerAgent,
			Text:    Fill(tongue, line, inputs),
			Hearing: HearingHeard,
			Line:    prelude.Some(f.Name),
			Inputs:  inputs,
			Roots:   rootsOf(a, s.Known, agentDepth(a), inputs),
			Core:    Fill(tongue, gist(line), inputs),
		},
		s,
	)
	if FactConfirms(f) {
		next := s2
		next.News = false
		next.Vain = false
		return next
	}
	return s2
}

func perform(a Agent, now Time, m Move, s State) State {
	switch it := m.(type) {
	case MoveStart:
		fact := it.Fact
		return prelude.MapOption(AgentFind(a, fact), func(f Fact) State { return start(a, now, f, s) }).Or(s)
	case MoveSkip:
		fact := it.Fact
		return prelude.MapOption(AgentFind(a, fact), func(f Fact) State { return skip(a, now, f, s) }).Or(s)
	case MoveTell:
		fact := it.Fact
		value := AgentFind(agentSpeaking(a, s.Known), fact)
		if !value.OK {
			return s
		}
		f := value.Value
		switch it := f.How.(type) {
		case HowSay:
			line := it.Line
			return tell(a, f, line, s)
		case HowConfirm:
			line := it.Line
			return tell(a, f, line, s)
		default:
			return s
		}
	case MoveReport:
		news := it.News
		next := news
		next.ID = 0
		next.Who = SpeakerAgent
		next.Plain = ""
		next.Hearing = HearingHeard
		next.Own = false
		next.Line = prelude.Option[string]{}
		next.Inputs = []Input{}
		next.Roots = []Input{}
		next.Receipt = true
		next.Seen = prelude.Option[int64]{}
		src := utter(next, s)
		next2 := src
		next2.Receipts = prelude.Drop(s.Receipts, 1)
		return next2
	case MoveClose:
		want := it.Want
		next := s
		next.Wants = prelude.Filter(s.Wants, func(w string) bool { return w != want })
		next.News = true
		next.Due = true
		return next
	default:
		panic(prelude.Unreachable)
	}
}

// Does everything that can be done without a model.
func drive(a Agent, now Time, n int64, s State) State {
	for {
		if n == 0 {
			return s
		}
		fuel := n - 1
		value := nextMove(a, s)
		if value.OK {
			m := value.Value
			n, s = fuel, perform(a, now, m, s)
			continue
		}
		return s
	}
}

// The user asks again for something that is still in `Wants`: they want it done first, tried again, or want
// to be asked again. If it's running right now, they may want it once more, and the model is asked about that when
// it's done. If it needs no yes, it isn't repeated, because there is only the model's word for it.
func urge(a Agent, f Fact, s State) State {
	if FactActs(f) && running(f, s) {
		if slices.ContainsFunc(FactNeeded(f), func(fact string) bool { return AgentIsConfirm(a, fact) }) {
			next := s
			next.Runs = prelude.Map(s.Runs, func(r Run) Run {
				if r.Fact == f.Name {
					next2 := r
					next2.Again = true
					return next2
				}
				return r
			})
			return next
		}
		return refuse(f.Name+" is being done already.", s)
	}
	left := refused(a, s, f.Name)
	next := s
	next.Wants = slices.Concat([]string{f.Name}, prelude.Filter(s.Wants, func(x string) bool {
		return x !=
			f.Name
	}))
	next.Asked = prelude.Filter(s.Asked, func(q Question) bool { return !slices.Contains(left, q.Fact) })
	return retry(a, f.Name, next)
}

// Whether the last time this was done was with the values that are known now. Also true if it was never
// done.
func factRepeats(f Fact, s State) bool {
	found := prelude.Find(prelude.Reverse(s.Deeds), func(d Deed) bool { return d.Fact == f.Name })
	if found.OK {
		d := found.Value
		return undisturbed(d.Inputs, s.Known)
	}
	return true
}

// Whether this is known or done with values that haven't changed. If an act has used up a choice, that alone
// isn't a change. Otherwise the user would be asked for a second yes when the model notes the request once more
// after the act. If the user has named another choice, that is a change, even if it's too early to note it.
func doneAsIs(w string, s State) bool {
	value := Look(s.Known, w)
	if !value.OK {
		return false
	}
	k := value.Value
	return undisturbed(k.Inputs, s.Known) &&
		!slices.ContainsFunc(s.Hints, func(h Note) bool {
			return slices.ContainsFunc(k.Inputs, func(i Input) bool {
				return i.Fact == h.Fact && !valueReads(i.Value, h.Value.Text)
			})
		})
}

// The user may want it once more, or may only have asked about the one that has just been done. The next model call
// sees that it's done, so it can tell.
func doubt(w string, s State) State {
	next := s
	next.Repeats = slices.Concat(
		[]Repeat{{Fact: w, Since: s.NextID}},
		prelude.Filter(s.Repeats, func(r Repeat) bool { return r.Fact != w }),
	)
	return refuse(
		w+
			" has been done by now. If they have asked for one more, or for a change that it can make, note want for it again. If they were only talking about this one, leave it.",
		next,
	)
}

// The user asks for something. If the engine had given up on it, it's taken up again. If it's done, they
// want it done once more. If the user has said nothing `New`, there is only the model's word for it, and a
// request that the model was already told about (`Shown`) is ignored. If it was done while the model was writing,
// the model is asked again. The same goes for an act that the user has already said yes to with the same values: "Am
// I all set?" is often noted as a request, and the user would be asked for another yes. If the model notes it once
// more after that, it is `Sure`.
func want(a Agent, shown []string, new bool, sure bool, w string, s State) State {
	value := prelude.Option[Fact]{}
	if slices.Contains(a.Can, w) {
		value = AgentFind(a, w)
	}
	if !value.OK {
		return refuse("They cannot ask for "+w+".", s)
	}
	f := value.Value
	if !new && (slices.Contains(shown, w) || s.Leaving && doneAsIs(w, s)) {
		return s
	}
	if slices.Contains(shown, w) && slices.Contains(s.Wants, w) {
		return urge(a, f, s)
	}
	if factHolds(f, s) && !FactActs(f) {
		return s
	}
	if !new && !(len(refused(a, s, w)) == 0) {
		return s
	}
	if doneAsIs(w, s) &&
		(slices.Contains(shown, w) ||
			new && !sure &&
				slices.ContainsFunc(FactNeeded(f), func(fact string) bool { return AgentIsConfirm(a, fact) })) {
		return doubt(w, s)
	}
	if !new && doneAsIs(w, s) {
		return refuse(
			w+
				" is done already. Leave it, and do not offer to do it once more. Only if they have asked for another one as well, note want again, together with what is different about that one, with their words for it as the quote.",
			s,
		)
	}
	if factHolds(f, s) &&
		!slices.ContainsFunc(FactNeeded(f), func(fact string) bool { return AgentIsConfirm(a, fact) }) &&
		factRepeats(f, s) {
		return refuse(w+" is done already, with the same values.", s)
	}
	s2 := s
	s2.Known = forget(s.Known, []string{w})
	s2.Wants = slices.Concat([]string{w}, prelude.Filter(s.Wants, func(x string) bool { return x != w }))
	left := slices.Concat(refused(a, s2, w), FactNeeded(f))
	next := s2
	next.Asked = prelude.Filter(s2.Asked, func(q Question) bool { return !slices.Contains(left, q.Fact) })
	next.Declined = prelude.Filter(s2.Declined, func(q Question) bool { return !slices.Contains(left, q.Fact) })
	return retry(a, w, next)
}

// Whether this request is an act without a `confirm` line that is only the model's idea, because the user has
// said nothing since their requests were noted. Nothing would ask the user for a yes before it's done, so they
// have to ask for it themselves first.
func idea(a Agent, shown []string, w string, s State) bool {
	return s.Settled && !slices.Contains(shown, w) && !slices.Contains(s.Wants, w) && !doneAsIs(w, s) &&
		prelude.MapOption(AgentFind(a, w), func(f Fact) bool {
			return slices.Contains(a.Can, w) && FactActs(f) &&
				!slices.ContainsFunc(FactNeeded(f), func(fact string) bool { return AgentIsConfirm(a, fact) })
		}).Or(false)
}

// Takes one of the noted requests. If it's only the model's idea, it counts as an offer, but only if the
// user hears what the model says with it.
func wish(a Agent, t Thought, new bool, w string, s State) State {
	if !idea(a, t.Wants, w, s) {
		sure := slices.ContainsFunc(s.Repeats, func(r Repeat) bool { return r.Fact == w && r.Since <= t.ID })
		return want(a, t.Wants, new || sure, sure, w, s)
	}
	if t.Muted {
		return s
	}
	if slices.ContainsFunc(s.Talk, func(x Turn) bool { return x.ID == t.ID }) {
		next := s
		next.Offered = slices.Concat([]string{w}, prelude.Filter(s.Offered, func(x string) bool {
			return x !=
				w
		}))
		return next
	}
	return refuse(
		"They have not asked for "+w+", so it is not done. Offer it to them, and note want when they accept.",
		s,
	)
}

// Starts the act that the user has just agreed to, if there is one. This happens before the rest of the note
// is taken, because the note can change values or hand the conversation over to a person.
func honour(a Agent, now Time, s State) State {
	return prelude.FindSome(agenda(a, s), func(t Todo) prelude.Option[State] {
		switch it := t.(type) {
		case TodoStart:
			fact := it.Fact
			if agreedTo(a, fact, s) {
				return prelude.Some(perform(a, now, MoveStart{Fact: fact}, s))
			}
			return prelude.Option[State]{}
		default:
			return prelude.Option[State]{}
		}
	}).Or(s)
}

// The values that the model asks back about, as they were before its note. This only counts if the model has
// said something to the user. Facts that the application supplies are left out, because the user can't confirm
// them with a yes or no.
func askedBack(a Agent, before []Known, asked []string, s State) []Input {
	if !spoke(s) {
		return []Input{}
	}
	return prelude.FilterMap(asked, func(fact string) prelude.Option[Input] {
		if prelude.MapOption(AgentFind(a, fact), func(f Fact) bool { return factSupplied(f) }).Or(true) {
			return prelude.Option[Input]{}
		}
		return prelude.MapOption(
			Look(before, fact),
			func(k Known) Input { return Input{Fact: fact, Value: k.Value, Trust: k.Trust} },
		)
	})
}

// Remembers what the model asks back about, which delays the engine's own question. This works three times
// in a row. As long as the user says nothing `New`, it counts as the same time.
func hold(new bool, back []Input, s State) State {
	if len(back) == 0 {
		rechecks := s.Rechecks
		if new {
			rechecks = 0
		}
		next := s
		next.Rechecks = rechecks
		return next
	}
	if !new && !(len(s.Recheck) == 0) {
		next := s
		next.Recheck = back
		return next
	}
	if s.Rechecks < 3 {
		next := s
		next.Recheck = back
		next.Rechecks = s.Rechecks + 1
		return next
	}
	return s
}

// Remembers what the model has asked for that is still missing. This doesn't need a limit, because the
// engine can't continue without it anyway.
func seek(a Agent, asked []string, s State) State {
	if spoke(s) {
		next := s
		next.Sought = prelude.Filter(Missing(a, s), func(x string) bool {
			return slices.Contains(asked, x) || slices.Contains(s.Sought, x)
		})
		return next
	}
	return s
}

// Whether this is picked from a list that isn't there yet.
func early(a Agent, s State, fact string) bool {
	value := AgentFind(a, fact)
	if !value.OK {
		return false
	}
	f := value.Value
	switch it := f.How.(type) {
	case HowPick:
		list := it.List
		return !Look(s.Known, list).OK && !f.Secret
	default:
		return false
	}
}

// Whether the text that was noted for a choice names this item, in full or in part.
func itemIsNamed(i Item, text string) bool {
	return slices.ContainsFunc(
		slices.Concat([]string{i.Text}, prelude.Map(i.Also, func(r Rendering) string { return r.Text })),
		func(name string) bool { return prelude.Has(name, text) || prelude.Has(text, name) },
	)
}

// Whether this note is about the second of two things that the user asked for at once, when only the first
// is done. Older words can count for the second one, but it has to be on the list that they chose from.
// Otherwise the model might repeat something that was about the first one, like "as soon as possible".
func another(a Agent, n Note, s State) bool {
	used := prelude.FlatMap(s.Deeds, func(d Deed) []Input {
		return prelude.Filter(d.Inputs, func(i Input) bool { return i.Fact == n.Fact })
	})
	list := prelude.MapOption(
		prelude.Then(prelude.Then(AgentFind(a, n.Fact), factList), func(l string) prelude.Option[Known] {
			return prelude.Find(s.Known, func(k Known) bool { return k.Fact == l })
		}),
		func(k Known) []Item { return k.Value.Items },
	)
	named := prelude.Filter(list.Or([]Item{}), func(i Item) bool { return itemIsNamed(i, n.Value.Text) })
	return !(len(used) == 0) && !(len(named) == 0) &&
		!slices.ContainsFunc(named, func(i Item) bool {
			return slices.ContainsFunc(used, func(u Input) bool { return u.Value.Data == i.Data })
		}) &&
		quoted(s.Talk, 0, n.Quote)
}

// The hints after this note. A hint is dropped once the choice is known.
func hinted(a Agent, notes []Note, s State) []Note {
	new := prelude.Filter(notes, func(n Note) bool {
		return early(a, s, n.Fact) && (quoted(s.Talk, s.Latest, n.Quote) || another(a, n, s))
	})
	return slices.Concat(
		prelude.Filter(s.Hints, func(h Note) bool {
			return !Look(s.Known, h.Fact).OK &&
				!slices.ContainsFunc(new, func(n Note) bool { return n.Fact == h.Fact })
		}),
		new,
	)
}

// Whether the user has just said yes to a question about this request, and the model already knew about the
// request. If something about it didn't work out, noting it again means more than that yes.
func consented(a Agent, shown []string, s State, w string) bool {
	return slices.Contains(shown, w) && s.Agreed.OK && agentLeads(a, agentDepth(a), w, s.Agreed.Value) &&
		!slices.ContainsFunc(Plan(a, s, w), func(t Todo) bool { return todoIsFix(t) })
}

// The user asks for something else while application code is running. New values are then taken to be for
// the new request.
func passOn(wants []string, s State) State {
	if len(wants) == 0 {
		return s
	}
	next := s
	next.Runs = prelude.Map(s.Runs, func(r Run) Run {
		if slices.Contains(wants, r.Fact) {
			return r
		}
		next2 := r
		next2.Past = true
		return next2
	})
	return next
}

// The facts in a note that show which way the user wants to go, clearest first. If the model asks for
// something that it wasn't told is missing, that must be because of what the user has just said, so it comes
// first. What it was told is missing comes last, because the model asks for that in any case.
func notesNamed(notes Notes, t Thought) []string {
	return slices.Concat(
		prelude.Filter(notes.Asked, func(x string) bool { return !slices.Contains(t.Shown, x) }),
		prelude.Map(notes.Facts, func(n Note) string { return n.Fact }),
		prelude.Filter(notes.Asked, func(x string) bool { return slices.Contains(t.Shown, x) }),
	)
}

// Whether the user has been asked this question with the values that are known now, even if they interrupted
// it.
func wasPut(a Agent, s State, fact string) bool {
	return slices.ContainsFunc(s.Asked, func(q Question) bool {
		return q.Fact == fact && Current(lasting(a, q.Roots), s.Known)
	}) ||
		slices.ContainsFunc(s.Talk, func(t Turn) bool {
			return t.Line == prelude.Some(fact) && t.Hearing == HearingCut && Current(lasting(a, t.Roots), s.Known)
		})
}

// Whether the current request only needs a yes that the user hasn't been asked for yet.
func ahead(a Agent, s State) bool {
	way := focus(a, s)
	next := prelude.Then(
		prelude.Find(s.Wants, func(w string) bool { return !slices.ContainsFunc(Plan(a, s, w), todoIsStuck) }),
		func(w string) prelude.Option[Fact] { return AgentFind(a, w) },
	)
	return next.OK &&
		slices.ContainsFunc(FactNeeded(next.Value), func(fact string) bool { return AgentIsConfirm(a, fact) }) &&
		!slices.ContainsFunc(way, func(t Todo) bool {
			return prelude.Is[TodoAsk](t) || prelude.Is[TodoOutside](t) || prelude.Is[TodoFix](t)
		}) &&
		slices.ContainsFunc(way, func(t Todo) bool {
			switch it := t.(type) {
			case TodoTell:
				fact := it.Fact
				return !wasPut(a, s, fact)
			case TodoSkip:
				return true
			case TodoStart:
				fact := it.Fact
				return !AgentIsAct(a, fact)
			case TodoBusy:
				fact := it.Fact
				return !AgentIsAct(a, fact) && !AgentIsConfirm(a, fact)
			default:
				return false
			}
		})
}

// Whether this request is waiting for the user, or for something that they may have to do.
func waits(a Agent, s State, w string) bool {
	return slices.ContainsFunc(Plan(a, s, w), func(t Todo) bool {
		switch it := t.(type) {
		case TodoAsk, TodoOutside:
			return true
		case TodoFix:
			fact3 := it.Fact
			reason := it.Reason
			return !stateKnows(s, fact3, reason, false)
		case TodoTell:
			fact4 := it.Fact
			return AgentIsConfirm(a, fact4)
		case TodoBusy:
			fact5 := it.Fact
			return AgentIsConfirm(a, fact5)
		default:
			return false
		}
	})
}

// The model says that the user is leaving. This only counts if the user has said something `New`, or if the
// model was `Asked` about it. The quote has to be in what they said last, because models like to say goodbye first
// and then take their own words for the user's. The model may also think that something is done when it isn't. So the
// engine doesn't hang up while it's about to ask a question that the user has never heard. If they've already heard
// it, or if anything else is missing, the model is asked once whether the user really wants to go.
func part(a Agent, notes Notes, new bool, asked bool, s State) State {
	if !notes.Bye.OK {
		return s
	}
	words := notes.Bye.Value
	if !(new || asked) || ahead(a, s) {
		return s
	}
	if !asked && !quoted(s.Talk, s.Latest, words) {
		return refuse(notTheirs(words), s)
	}
	if new && slices.ContainsFunc(s.Wants, func(w string) bool { return waits(a, s, w) }) {
		return refuse(tooEarly, s)
	}
	next := s
	next.Leaving = true
	return next
}

// What the model is told when it leaves something out and the user hasn't said so.
func notLeftOut(fact string) string {
	return "They have not said that they leave out " + fact +
		". Ask them for it, or quote the words in which they said so."
}

// What the model is told when it leaves out something that can't be left out.
func notWithout(fact string) string {
	return "It does not go without " + fact + ". If they do not want to give it, tell them so."
}

// Whether the user can leave this out.
func agentSpares(a Agent, fact string) bool {
	return prelude.Then(AgentFind(a, fact), factBlank).OK
}

func waiveOne(s State, x Omission) State {
	known := s.Known
	if stated(s.Known, x.Fact).OK {
		known = retire(s.Known, []string{x.Fact})
	}
	var waived []string
	if slices.Contains(s.Waived, x.Fact) {
		waived = s.Waived
	} else {
		waived = slices.Concat(s.Waived, []string{x.Fact})
	}
	next := s
	next.Known = known
	next.Waived = waived
	return next
}

// Stores what the user doesn't have or doesn't want to say. A value that they gave before no longer counts.
// The quote has to be from what they said last. Otherwise the model could skip something that nobody has asked
// the user for.
func waive(a Agent, without []Omission, s State) State {
	return prelude.Fold(
		prelude.Filter(without, func(x Omission) bool {
			return agentSpares(a, x.Fact) && quoted(s.Talk, s.Latest, x.Quote)
		}),
		waiveOne,
		s,
	)
}

// Tells the model that something doesn't count as left out, but only while it's missing. Models note the
// same omission again and again with the old quote. If they were called again for that, they would ask for
// something that is already settled. There's also nothing to correct if the model has `Asked` the user for it in
// the same answer. Once the user has left, they can't be asked or told anything.
func dispute(a Agent, without []Omission, asked []string, s State) State {
	var gaps []string
	if s.Gone.OK {
		gaps = []string{}
	} else {
		gaps = Missing(a, s)
	}
	next := s
	next.Refused = slices.Concat(s.Refused, prelude.Map(
		prelude.Filter(without, func(x Omission) bool {
			return slices.Contains(gaps, x.Fact) && !slices.Contains(asked, x.Fact)
		}),
		func(x Omission) string {
			if agentSpares(a, x.Fact) {
				return notLeftOut(x.Fact)
			}
			return notWithout(x.Fact)
		},
	))
	return next
}

// The part of a note that still counts once the user has left. They can't be asked, waited for or handed
// over to a person any more, and nobody needs the answer to a what-if.
func notesLast(notes Notes) Notes {
	next := notes
	next.Asked = []string{}
	next.Suppose = []Suppose{}
	next.Wait = false
	next.Human = false
	next.Bye = prelude.Option[string]{}
	return next
}

// Clears the mistakes and outdated hints once the user has left. They won't say anything again, so the
// engine continues with what it has.
func contented(a Agent, s State) State {
	next := s
	next.Refused = []string{}
	next.Hints = prelude.Filter(s.Hints, func(h Note) bool { return early(a, s, h.Fact) })
	return next
}

// If the model has said anything, the user counts as told about the failures that the model was shown.
func admit(t Thought, s State) State {
	var value []Admission
	if t.Muted || !slices.ContainsFunc(s.Talk, func(x Turn) bool { return x.ID == t.ID }) {
		value = []Admission{}
	} else {
		value = prelude.Map(t.Failed, func(run int64) Admission { return Admission{Run: run, Turn: t.ID} })
	}
	next := s
	next.Admitted = slices.Concat(s.Admitted, value)
	return next
}

func takeNotes(a Agent, now Time, t Thought, notes Notes, s State) State {
	notes2 := notes
	if s.Gone.OK {
		notes2 = notesLast(notes)
	}
	new := s.Unread
	before := s.Known
	asked := notes2.Asked
	if t.Muted {
		asked = []string{}
	}
	named := notesNamed(notes2, t)
	offered := []string{}
	if s.Settled {
		offered = s.Offered
	}
	s2 := s
	s2.Leaning = slices.Concat(
		named,
		prelude.Filter(s.Leaning, func(x string) bool { return !slices.Contains(named, x) }),
	)
	s2.Unread = false
	s2.Offered = offered
	s2.Refused = slices.Concat(s.Refused, notes2.Faults)
	s2.Hints = hinted(a, notes2.Facts, s)
	s2.Lacked = arrived(a, s)
	agreed := prelude.Filter(notes2.Want, func(w string) bool { return consented(a, t.Wants, s2, w) })
	var s3 State
	if !s2.Agreed.OK {
		s3 = s2
	} else {
		s3 = honour(a, now, s2)
	}
	s4 := takeAll(a, now, notes2.Facts, asked, waive(a, notes2.Without, s3))
	more := slices.ContainsFunc(notes2.Want, func(w string) bool { return !slices.Contains(t.Wants, w) })
	s5 := prelude.Fold(
		prelude.Reverse(prelude.Filter(notes2.Want, func(w string) bool {
			return !(slices.Contains(agreed, w) || more && slices.Contains(t.Wants, w))
		})),
		func(s6 State, w string) State { return wish(a, t, new, w, s6) },
		s4,
	)
	s6 := passOn(notes2.Want, s5)
	s7 := prelude.Fold(notes2.Suppose, func(s8 State, x Suppose) State { return suppose(a, now, s8, x) }, s6)
	s8 := hold(new, askedBack(a, before, asked, s7), s7)
	s9 := dispute(a, notes2.Without, asked, seek(a, asked, s8))
	s10 := s9
	s10.Wants = prelude.Filter(s9.Wants, func(w string) bool {
		return !(slices.Contains(notes2.Drop, w) && !slices.Contains(notes2.Want, w))
	})
	s10.Settled = s9.Settled || len(s9.Refused) == 0
	s10.Patient = s9.Patient || notes2.Wait
	s10.Hints = hinted(a, notes2.Facts, s9)
	s11 := part(a, notes2, new, t.Parting, s10)
	if notes2.Human && a.Human {
		return handOff("they need a person", s11)
	}
	if !(len(s11.Refused) == 0) && s11.Extra < 2 {
		next := s11
		next.News = true
		next.Due = s11.Due || !theirTurn(a, admit(t, s11))
		next.Extra = s11.Extra + 1
		return next
	}
	if s11.Gone.OK {
		return contented(a, s11)
	}
	return s11
}

// The words of the model are complete, and what the user said has been dealt with. The user now counts as
// told about the what-ifs that the model was shown, except for those that another turn is telling them right
// now. If the model's words were cut off or dropped, nothing counts as told.
func endThought(t Thought, s State) State {
	spoke := slices.ContainsFunc(s.Talk, func(x Turn) bool { return x.ID == t.ID })
	src := admit(t, s)
	out := s.Out
	if spoke {
		out = slices.Concat(s.Out, []Effect{EffectClose{ID: t.ID}})
	}
	next := src
	next.Asides = prelude.Map(s.Asides, func(x Aside) Aside {
		if !t.Muted && slices.Contains(t.Asides, x.Text) && !asideTelling(x, s) {
			next2 := x
			next2.Turn = prelude.Some[int64](t.ID)
			return next2
		}
		return x
	})
	next.Thought = prelude.Option[Thought]{}
	next.News = s.News || t.Muted && t.Due
	next.Unread = false
	next.Due = s.Due || t.Muted && t.Due
	next.Lost = 0
	next.Repeats = prelude.Filter(s.Repeats, func(r Repeat) bool { return t.ID < r.Since })
	next.Out = out
	return next
}

// The model call is over. The model gets another turn if something is missing that it didn't ask for, either
// because it couldn't know about it or because it answered without a note. It also gets one if the user has a
// new request that can't be done, because it couldn't know that either. Once the user has left, only a missing
// note counts.
func wrapUp(a Agent, t Thought, s State) State {
	forgetful := s.Unread && !t.Noted
	s2 := endThought(t, s)
	gaps := Missing(a, s2)
	hanging := !(len(gaps) == 0) && !s2.Patient && !s2.Leaving && !t.Muted &&
		!slices.ContainsFunc(gaps, func(x string) bool { return slices.Contains(t.Asked, x) }) &&
		(forgetful || !slices.ContainsFunc(gaps, func(x string) bool { return slices.Contains(t.Shown, x) }))
	vain := slices.ContainsFunc(s2.Wants, func(w string) bool {
		return !slices.Contains(t.Wants, w) && slices.ContainsFunc(Plan(a, s2, w), todoIsStuck)
	})
	var s3 State
	if s2.Gone.OK {
		if t.Noted {
			s3 = s2
		} else if hanging && forgetful && s2.Extra < 2 {
			next := s2
			next.News = true
			next.Unread = true
			next.Extra = s2.Extra + 1
			s3 = next
		} else {
			s3 = contented(a, s2)
		}
	} else if (hanging || vain) && !s2.News && s2.Extra < 2 {
		next := s2
		next.News = true
		next.Extra = s2.Extra + 1
		s3 = next
	} else {
		s3 = s2
	}
	next := s3
	next.Urged = s3.Urged || s3.News && s3.Unanswered && !t.Muted
	return next
}

// These turns weren't heard, so the user doesn't know what was in them. A model call that is already running
// was shown them as if they were being said. If it doesn't mention the results in them, that doesn't mean that
// the user knows.
func untold(turns []int64, s State) State {
	lost := prelude.Filter(s.Asides, func(x Aside) bool {
		return slices.ContainsFunc(turns, func(id int64) bool { return x.Turn == prelude.Some[int64](id) })
	})
	next := s
	next.Admitted = prelude.Filter(s.Admitted, func(x Admission) bool { return !slices.Contains(turns, x.Turn) })
	next.Asides = prelude.Map(s.Asides, func(x Aside) Aside {
		if slices.ContainsFunc(turns, func(id int64) bool { return x.Turn == prelude.Some[int64](id) }) {
			next2 := x
			next2.Turn = prelude.Option[int64]{}
			return next2
		}
		return x
	})
	next.Thought = prelude.MapOption(s.Thought, func(r Thought) Thought {
		next2 := r
		next2.Asides = prelude.Filter(r.Asides, func(text string) bool {
			return !slices.ContainsFunc(lost, func(x Aside) bool { return x.Text == text })
		})
		return next2
	})
	return next
}

// Takes back everything that is waiting to be said, and drops the rest of a model answer that is part of it.
// The engine says it again later if it's still needed. It's recorded as not heard right away, without waiting
// for the output to report it, because the model would otherwise think that the user has heard it.
func withdraw(s State) State {
	left := prelude.Filter(s.Talk, func(t Turn) bool { return t.Hearing == HearingSaying })
	next := s
	next.Talk = prelude.Filter(s.Talk, func(t Turn) bool { return t.Hearing != HearingSaying })
	next.Receipts = slices.Concat(s.Receipts, prelude.Filter(left, func(t Turn) bool { return t.Receipt }))
	next.Thought = prelude.MapOption(s.Thought, func(r Thought) Thought {
		next2 := r
		next2.Muted = r.Muted || slices.ContainsFunc(left, func(t Turn) bool { return turnIsOf(t, r.ID) })
		return next2
	})
	next.Out = slices.Concat(s.Out, []Effect{EffectHush{}})
	return untold(prelude.Map(left, func(t Turn) int64 { return t.ID }), next)
}

// Whether something in `Always` that depends on this fact can start or be said now.
func calls(a Agent, s State, fact string) bool {
	return slices.ContainsFunc(a.Always, func(w string) bool {
		return agentLeads(a, agentDepth(a), w, fact) &&
			slices.ContainsFunc(
				Plan(a, s, w),
				func(t Todo) bool { return prelude.Is[TodoStart](t) || prelude.Is[TodoTell](t) },
			)
	})
}

// Takes back the answer and everything that is still waiting to be said, because it was made without knowing
// what the check has found. An open question would be in the way, so it's closed and asked again later.
func alert(s State) State {
	s2 := dropThought(s)
	s3 := s2
	if Audible(s2) && !s2.Person {
		s3 = withdraw(s2)
	}
	next := s3
	next.Question = prelude.Option[Question]{}
	next.News = true
	next.Due = true
	return next
}

// Whether something in `Always` that a `watch` fact calls for could happen now if there were no answer on its
// way. That's the case if the check found it while the user was still talking.
func summoned(a Agent, s State) bool {
	after := alert(s)
	return !s.Person && !s.Gone.OK &&
		slices.ContainsFunc(a.Facts, func(f Fact) bool {
			return FactWatched(f) &&
				prelude.MapOption(Look(s.Known, f.Name), func(k Known) bool {
					return k.Value.Data !=
						"false"
				}).Or(false) &&
				slices.ContainsFunc(a.Always, func(w string) bool {
					return agentLeads(a, agentDepth(a), w, f.Name) &&
						slices.ContainsFunc(Plan(a, after, w), func(t Todo) bool {
							switch t.(type) {
							case TodoStart, TodoTell:
								return todoMove(a, after, t).OK
							default:
								return false
							}
						})
				})
		})
}

// Continues with a model call once nothing holds it back any more: first with how the reply was read, then
// with its words, then with its note. After a yes the engine goes ahead and the words aren't said, because "All
// done!" would come too early. If a `watch` fact calls for something else first, and nothing of the answer has been said
// yet, the answer is dropped.
func proceed(a Agent, now Time, s State) State {
	if !s.Thought.OK {
		return s
	}
	t := s.Thought.Value
	if !watching(s) && !slices.ContainsFunc(s.Talk, func(x Turn) bool { return turnIsOf(x, t.ID) }) &&
		summoned(a, s) {
		return alert(s)
	}
	if thoughtHeld(t) || watching(s) {
		return s
	}
	s2 := prelude.MapOption(
		t.Question,
		func(q Question) State { return judge(a, now, q, t.Reading.Or(ReadingOther), s) },
	).Or(s)
	next := t
	next.Question = prelude.Option[Question]{}
	next.Words = ""
	next.Muted = t.Muted || t.Reading == prelude.Some(ReadingYes)
	s3 := s2
	s3.Thought = prelude.Some(next)
	var s4 State
	if next.Muted {
		s4 = s3
	} else {
		s4 = voice(next.ID, t.Words, s3)
	}
	s5 := prelude.MapOption(t.Notes, func(notes Notes) State { return takeNotes(a, now, next, notes, s4) }).Or(s4)
	s6 := s5
	s6.Thought = prelude.MapOption(s5.Thought, func(t2 Thought) Thought {
		next2 := t2
		next2.Notes = prelude.Option[Notes]{}
		return next2
	})
	if next.Finished && s6.Thought.OK {
		return wrapUp(a, next, s6)
	}
	return s6
}

func onSpoke(call int64, text string, s State) State {
	if !s.Thought.OK {
		return s
	}
	t := s.Thought.Value
	if t.ID != call || t.Noted || t.Muted {
		return s
	}
	if thoughtHeld(t) || watching(s) {
		next := t
		next.Words = t.Words + text
		next2 := s
		next2.Thought = prelude.Some(next)
		return next2
	}
	return voice(t.ID, text, s)
}

func onRead(a Agent, now Time, call int64, reading Reading, s State) State {
	if !s.Thought.OK {
		return s
	}
	t := s.Thought.Value
	if t.ID != call || !t.Question.OK || t.Reading.OK {
		return s
	}
	next := t
	next.Reading = prelude.Some(reading)
	next2 := s
	next2.Thought = prelude.Some(next)
	return proceed(a, now, next2)
}

func onNoted(a Agent, now Time, call int64, notes Notes, s State) State {
	if !s.Thought.OK {
		return s
	}
	t := s.Thought.Value
	if t.ID != call || t.Noted {
		return s
	}
	next := t
	next.Asked = notes.Asked
	next.Noted = true
	next.Notes = prelude.Some(notes)
	next2 := s
	next2.Thought = prelude.Some(next)
	return proceed(a, now, next2)
}

func onThought(a Agent, now Time, call int64, s State) State {
	if !s.Thought.OK {
		return s
	}
	t := s.Thought.Value
	if t.ID != call {
		return s
	}
	next := t
	next.Finished = true
	next2 := s
	next2.Thought = prelude.Some(next)
	return proceed(a, now, next2)
}

// Whether the user has said something that no model call has noted yet, that was noted with a mistake, or
// that couldn't be noted until now. Words that the model has declined to answer don't count, because it wouldn't
// help to show them again.
func untaken(a Agent, s State) bool {
	return s.Unread &&
		slices.ContainsFunc(s.Talk, func(t Turn) bool {
			return t.Who == SpeakerPerson && s.Latest <= t.ID && !(t.Plain == "") && !slices.Contains(s.Hidden, t.ID)
		}) ||
		slices.ContainsFunc(s.Refused, func(why string) bool { return why != tooEarly }) ||
		slices.ContainsFunc(s.Hints, func(h Note) bool { return !Look(s.Known, h.Fact).OK && !early(a, s, h.Fact) })
}

// The failed runs that the model is told about now and that the user doesn't know about yet.
func untoldFailures(a Agent, s State) []int64 {
	return prelude.Map(
		prelude.Filter(s.Failures, func(x Failure) bool {
			return !stateKnows(s, x.Fact, x.Reason, false) &&
				slices.ContainsFunc(s.Wants, func(w string) bool {
					return slices.ContainsFunc(Plan(a, s, w), func(t Todo) bool {
						return t ==
							TodoFix{Fact: x.Fact, Reason: x.Reason}
					})
				})
		}),
		func(x Failure) int64 { return x.ID },
	)
}

// Calls the model. If the user's words may be the reply to a question, a separate call reads that. Requests
// that the user has said no to aren't shown as something they want, so that the model can note them if the user
// wants them after all. If the application has supplied something that was missing, that may be what the user
// asked for a moment for, or was asked back about. So this call has to say again whether that is still open.
func think(a Agent, now Time, guess prelude.Option[string], draft string, s State) State {
	question := answered(a, s)
	shown := shelve(a, s)
	mending := mends(a, shown)
	come := arrived(a, s)
	var extra int64 = 0
	if len(come) == 0 {
		extra = s.Extra
	}
	var calls int64 = 1
	if len(come) == 0 {
		calls = s.Calls + 1
	}
	next := s
	next.Thought = prelude.Some(Thought{
		ID:       s.NextID,
		Since:    now,
		Guess:    guess,
		Draft:    draft,
		Question: question,
		Muted:    mending,
		Mending:  mending,
		Shown:    Missing(a, shown),
		Wants:    shown.Wants,
		Asides: prelude.Map(
			prelude.Filter(s.Asides, func(x Aside) bool { return !asideTold(x, s) }),
			func(x Aside) string { return x.Text },
		),
		Failed:  untoldFailures(a, shown),
		Due:     s.Due,
		Parting: slices.Contains(s.Refused, tooEarly),
		Vital:   untaken(a, s),
	})
	next.News = false
	next.Due = false
	next.Refused = []string{}
	next.Extra = extra
	next.Calls = calls
	next.Patient = s.Patient && len(come) == 0
	next.Recheck = prelude.Filter(s.Recheck, func(i Input) bool {
		return !slices.ContainsFunc(s.Wants, func(w string) bool {
			return agentLeads(a, agentDepth(a), w, i.Fact) &&
				slices.ContainsFunc(come, func(a2 string) bool { return agentLeads(a, agentDepth(a), w, a2) })
		})
	})
	next.Lacked = []string{}
	next.Lull = false
	next.NextID = s.NextID + 1
	next.Out = slices.Concat(s.Out, []Effect{
		EffectThink{
			ID:       s.NextID,
			Prompt:   brief(a, shown),
			Exchange: prelude.MapOption(question, func(q Question) Exchange { return questionExchange(q, a, s) }),
		},
	})
	return next
}

// Whether the agent has said nothing after this turn.
func isLast(turn int64, s State) bool {
	x := prelude.Last(prelude.Filter(s.Talk, func(x2 Turn) bool { return x2.Who == SpeakerAgent }))
	return x.OK && x.Value.ID == turn
}

// Adds the user's words to the conversation. If they hadn't seen the question when they started, or have
// heard something else since, their words aren't an answer to it.
func hear(text string, plain string, seen prelude.Option[int64], s State) State {
	latest := s.NextID
	if s.Unread {
		latest = s.Latest
	}
	next := s
	next.Talk = slices.Concat(s.Talk, []Turn{
		{
			ID:      s.NextID,
			Who:     SpeakerPerson,
			Text:    text,
			Plain:   plain,
			Hearing: HearingHeard,
			Seen:    seen,
		},
	})
	next.Question = prelude.Then(s.Question, func(q Question) prelude.Option[Question] {
		if q.Turn <= seen.Or(q.Turn) && isLast(q.Turn, s) {
			return prelude.Some(q)
		}
		return prelude.Option[Question]{}
	})
	next.Unread = true
	next.Settled = false
	next.Latest = latest
	next.Hints = []Note{}
	next.NextID = s.NextID + 1
	return next
}

// Resets the counts when the user says something. A yes that hasn't been used by then no longer counts.
func fresh(a Agent, now Time, s State) State {
	next := s
	next.Known = prelude.Filter(s.Known, func(k Known) bool { return !AgentIsConfirm(a, k.Fact) })
	next.Asides = prelude.Filter(s.Asides, func(x Aside) bool { return !asideTold(x, s) })
	next.Refused = []string{}
	next.Extra = 0
	next.Calls = 0
	next.Person = false
	next.Owed = prelude.Some[Time](now + a.Pace.First)
	next.Unanswered = true
	next.Urged = false
	next.Agreed = prelude.Option[string]{}
	next.Vain = false
	next.Fillers = 0
	next.Missed = 0
	next.Quiet = prelude.Option[Time]{}
	next.Patient = false
	next.Recheck = []Input{}
	next.Sought = []string{}
	next.Begged = slices.Concat(s.Begged, s.Sought)
	next.Repeats = []Repeat{}
	next.Lacked = []string{}
	next.Nudged = 0
	next.Lull = false
	next.Leaving = false
	return next
}

// What the agent said last, as context for the check for `watch` facts. The words of a `confirm` question
// are left out. They only repeat what the user has already said, and a yes to "The furnace smelled of gas last
// week. Shall I book it?" must not be taken for an alarm.
func backdrop(a Agent, s State) string {
	value := prelude.Last(prelude.Filter(s.Talk, func(t Turn) bool { return t.Who == SpeakerAgent }))
	if !value.OK {
		return ""
	}
	t := value.Value
	if t.Line.OK && AgentIsConfirm(a, t.Line.Value) {
		return "(reads back what it is about to do, and asks whether that is right)"
	}
	return t.Text
}

// Starts a check for `watch` facts, on everything in `Heard` that the user has said and that hasn't been
// understood yet.
func lookOut(a Agent, now Time, guess prelude.Option[string], heard State, s State) State {
	if !slices.ContainsFunc(a.Facts, FactWatched) {
		return s
	}
	next := s
	next.Lookouts = slices.Concat(s.Lookouts, []Lookout{{ID: s.NextID, Since: now, Guess: guess}})
	next.NextID = s.NextID + 1
	next.Out = slices.Concat(s.Out, []Effect{
		EffectWatch{
			ID: s.NextID,
			Exchange: Exchange{
				Question: backdrop(a, heard),
				Reply: strings.Join(
					prelude.Map(
						prelude.Filter(heard.Talk, func(t Turn) bool {
							return t.Who == SpeakerPerson && heard.Latest <= t.ID && !(t.Plain == "")
						}),
						func(t Turn) string { return t.Text },
					),
					" ",
				),
			},
		},
	})
	return next
}

// Sets every `watch` fact that isn't known yet to `false`.
func calm(a Agent, now Time, s State) State {
	return prelude.Fold(
		a.Facts,
		func(s2 State, f Fact) State {
			if !FactWatched(f) || Look(s2.Known, f.Name).OK {
				return s2
			}
			next := s2
			next.Known = learn(s2.Known, Known{
				Fact:  f.Name,
				Value: valueUnseen,
				Trust: TrustAssumed,
				Since: now,
			})
			return next
		},
		s,
	)
}

// Cancels the checks that were started on a guess, because the user didn't say that after all.
func dropGuesses(s State) State {
	next := s
	next.Lookouts = prelude.Filter(s.Lookouts, func(w Lookout) bool { return !w.Guess.OK })
	next.Out = slices.Concat(s.Out, prelude.Map(
		prelude.Filter(s.Lookouts, func(w Lookout) bool { return w.Guess.OK }),
		func(w Lookout) Effect { return EffectForget{ID: w.ID} },
	))
	return next
}

// Stores one of the `watch` facts that a check has found.
func sign(a Agent, now Time, s State, n Note) State {
	value := AgentFind(a, n.Fact)
	if !value.OK {
		return s
	}
	f := value.Value
	if !FactWatched(f) ||
		prelude.MapOption(Look(s.Known, f.Name), func(k Known) bool {
			return k.Value.Data ==
				n.Value.Data
		}).Or(false) {
		return s
	}
	src := n.Value
	next := src
	next.Items = []Item{}
	next2 := s
	next2.Known = learn(s.Known, Known{
		Fact:  f.Name,
		Value: next,
		Trust: TrustAssumed,
		Since: now,
	})
	return next2
}

// A `watch` fact no longer applies. An answer that was made before this was known would only confuse the
// user, so the model makes a new one. If the user is already hearing the old one, the new one comes after it.
func allClear(s State) State {
	r := s.Thought
	heard := r.OK && slices.ContainsFunc(s.Talk, func(t Turn) bool { return turnIsOf(t, r.Value.ID) })
	var src State
	if heard {
		src = s
	} else {
		src = dropThought(s)
	}
	next := src
	next.News = true
	next.Due = true
	return next
}

// Stores the result of a check as soon as it's certain that the user has said those words. If something in
// `Always` can now be done, it comes before any answer. Once the user has left, there is no answer that could be
// in its way.
func heed(a Agent, now Time, s State) State {
	found := prelude.Find(s.Lookouts, func(w Lookout) bool { return !w.Guess.OK && w.Found.OK })
	if !found.OK {
		return s
	}
	w := found.Value
	notes := w.Found.Or([]Note{})
	before := s.Known
	s2 := prelude.Fold(notes, func(s3 State, n Note) State { return sign(a, now, s3, n) }, s)
	s3 := s2
	s3.Lookouts = prelude.Filter(s2.Lookouts, func(x Lookout) bool { return x.ID != w.ID })
	new := prelude.Filter(notes, func(n Note) bool {
		return prelude.MapOption(Look(before, n.Fact), func(k Known) string { return k.Value.Data }) !=
			prelude.MapOption(Look(s3.Known, n.Fact), func(k Known) string { return k.Value.Data })
	})
	if s3.Gone.OK {
		return s3
	}
	if slices.ContainsFunc(new, func(n Note) bool {
		return n.Value.Data != "false" &&
			calls(a, s3, n.Fact)
	}) {
		return alert(s3)
	}
	if slices.ContainsFunc(new, func(n Note) bool { return n.Value.Data == "false" }) {
		return allClear(s3)
	}
	return s3
}

func onSensed(a Agent, now Time, id int64, found []Note, s State) State {
	next := s
	next.Lookouts = prelude.Map(s.Lookouts, func(w Lookout) Lookout {
		if w.ID == id && !w.Found.OK {
			next2 := w
			next2.Found = prelude.Some(found)
			return next2
		}
		return w
	})
	return proceed(a, now, heed(a, now, next))
}

// The agent was cut off in turn `T`, but the user didn't want to say anything, so the model continues from
// there. If these were the model's own words, the engine doesn't ask for a yes before that, and takes back what
// is still waiting to be said after them. The user may not have heard what the model asked for, so it has to ask
// again.
func resume(a Agent, now Time, t prelude.Option[Turn], s State) State {
	own := t.OK && t.Value.Own
	s2 := s
	if own {
		next := s
		next.Sought = []string{}
		s2 = next
	}
	if t.OK && (s2.News || s2.Extra < 2) {
		s3 := s2
		if own && Audible(s2) {
			s3 = withdraw(s2)
		}
		var extra int64
		if s3.News {
			extra = s3.Extra
		} else {
			extra = s3.Extra + 1
		}
		next := s3
		next.News = true
		next.Due = s3.Due || own
		next.Extra = extra
		next.Owed = prelude.Some[Time](now + a.Pace.First)
		return next
	}
	if s2.News {
		next := s2
		next.Owed = prelude.Some[Time](now + a.Pace.First)
		return next
	}
	return s2
}

// What sounded like the user was only noise.
func onNoise(a Agent, now Time, s State) State {
	guessed := s.Thought.OK && s.Thought.Value.Guess.OK
	s2 := s
	if guessed {
		s2 = dropThought(s)
	}
	s3 := dropGuesses(s2)
	last := prelude.Then(prelude.Last(s3.Talk), func(t2 Turn) prelude.Option[Turn] {
		if t2.Who == SpeakerAgent && t2.Hearing == HearingCut {
			return prelude.Some(t2)
		}
		return prelude.Option[Turn]{}
	})
	next := s3
	next.Person = false
	return resume(a, now, last, next)
}

// Whether the answer that was prepared for a guess can be used for what the user said in the end. If the
// words may be the reply to a question, they have to be exactly the same, including the punctuation.
func thoughtFits(t Thought, text string, plain string, question prelude.Option[Question]) bool {
	return t.Guess == prelude.Some(plain) &&
		prelude.MapOption(t.Question, func(q Question) int64 { return q.Turn }) ==
			prelude.MapOption(question, func(q Question) int64 { return q.Turn }) &&
		(!t.Question.OK || t.Draft == text)
}

// The user has finished. If they said what was guessed, the prepared answer is used. Otherwise it's thrown
// away.
func onSaid(a Agent, now Time, text string, plain string, seen prelude.Option[int64], s State) State {
	if plain == "" {
		return onNoise(a, now, s)
	}
	next := hear(text, plain, seen, fresh(a, now, s))
	var next2 State
	if slices.ContainsFunc(next.Lookouts, func(w Lookout) bool { return w.Guess == prelude.Some(plain) }) {
		next3 := next
		next3.Lookouts = prelude.Map(next.Lookouts, func(w Lookout) Lookout {
			if w.Guess == prelude.Some(plain) {
				next4 := w
				next4.Guess = prelude.Option[string]{}
				return next4
			}
			return w
		})
		next2 = next3
	} else {
		next2 = lookOut(a, now, prelude.Option[string]{}, next, dropGuesses(next))
	}
	var next3 State
	if s.Thought.OK {
		t := s.Thought.Value
		if thoughtFits(t, text, plain, answered(a, next2)) && !s.News {
			next4 := t
			next4.Guess = prelude.Option[string]{}
			next5 := next2
			next5.Thought = prelude.Some(next4)
			next3 = next5
		} else {
			src := abandon(next2)
			next4 := src
			next4.News = true
			next3 = next4
		}
	} else {
		next4 := next2
		next4.News = true
		next3 = next4
	}
	return proceed(a, now, heed(a, now, next3))
}

// Prepares an answer before it's certain that the user has finished. Its words and its note are held back
// until then.
func onMaybe(a Agent, now Time, text string, plain string, s State) State {
	s2 := s
	s2.Person = true
	heard := hear(text, plain, prelude.Option[int64]{}, s2)
	if plain == "" || s2.Thought.OK && thoughtFits(s2.Thought.Value, text, plain, answered(a, heard)) {
		return s2
	}
	s3 := dropGuesses(dropThought(s2))
	s4 := lookOut(a, now, prelude.Some(plain), hear(text, plain, prelude.Option[int64]{}, s3), s3)
	next := think(a, now, prelude.Some(plain), text, hear(text, plain, prelude.Option[int64]{}, s4))
	next2 := next
	next2.Talk = s4.Talk
	next2.Question = s4.Question
	next2.Unread = s4.Unread
	next2.Latest = s4.Latest
	next2.Hints = s4.Hints
	return next2
}

// The user has pressed a button, so no model has to read the reply. But if they've also written something that
// hasn't been read yet, such as "make it three o'clock", a yes to the old question could be wrong. Then the words
// decide: they're read first, and if they weren't a yes, the question is asked again.
func onPressed(a Agent, now Time, yes bool, turn int64, s State) State {
	value := prelude.Then(s.Question, func(q Question) prelude.Option[Question] {
		if q.Turn == turn {
			return prelude.Some(q)
		}
		return prelude.Option[Question]{}
	})
	if !value.OK {
		return s
	}
	q := value.Value
	written := s.Unread && questionReplied(q, s)
	text := "[no]"
	if yes {
		text = "[yes]"
	}
	s2 := abandon(hear(text, "", prelude.Option[int64]{}, fresh(a, now, s)))
	if yes && written {
		next := s2
		next.News = true
		return next
	}
	if yes {
		src := grant(a, now, TrustVerified, q, s2)
		next := src
		next.News = s2.Due
		next.Unread = false
		return next
	}
	src := shelve(a, decline(q, s2))
	next := src
	next.News = true
	return next
}

// The user has heard a question. If they've already answered while the agent was still talking, that answer
// is read now.
func ask(t Turn, f Fact, s State) State {
	q := Question{
		Turn:   t.ID,
		Text:   t.Text,
		Fact:   f.Name,
		Inputs: t.Inputs,
		Roots:  t.Roots,
	}
	s2 := s
	s2.Asked = slices.Concat(s.Asked, []Question{q})
	if !isLast(t.ID, s2) {
		return s2
	}
	if questionReplied(q, s2) {
		src := abandon(s2)
		next := src
		next.Question = prelude.Some(q)
		next.News = true
		next.Unread = true
		return next
	}
	next := s2
	next.Question = prelude.Some(q)
	return next
}

// The user has heard all of a line or, if `All` isn't set, the part up to its last value. The text of `T` is
// what they heard.
func reached(a Agent, now Time, t Turn, all bool, s State) State {
	value := prelude.Then(t.Line, func(name string) prelude.Option[Fact] { return AgentFind(a, name) })
	if !value.OK {
		return s
	}
	f := value.Value
	switch f.How.(type) {
	case HowConfirm:
		return ask(t, f, s)
	case HowSay:
		if all && Current(t.Inputs, s.Known) {
			next := s
			next.Known = learn(s.Known, Known{
				Fact:   f.Name,
				Value:  Value{Data: "true", Text: "told"},
				Trust:  TrustVerified,
				Inputs: t.Inputs,
				Since:  now,
			})
			return next
		}
		return s
	default:
		return s
	}
}

// The user has heard this turn. Turns never overlap, so everything before it has been played as well.
func onHeard(a Agent, now Time, id int64, s State) State {
	found := prelude.Find(s.Talk, func(t Turn) bool { return t.ID == id && t.Hearing == HearingSaying })
	if !found.OK {
		return s
	}
	t := found.Value
	before := prelude.TakeWhile(s.Talk, func(x Turn) bool { return x.ID != id })
	next := s
	next.Talk = prelude.Map(s.Talk, func(x Turn) Turn {
		if x.Hearing == HearingSaying &&
			(x.ID == id || slices.ContainsFunc(before, func(y Turn) bool { return y.ID == x.ID })) {
			next2 := x
			next2.Hearing = HearingHeard
			return next2
		}
		return x
	})
	next.Missed = 0
	return reached(a, now, t, true, next)
}

// If the user has heard none of the model's words, they haven't been asked anything either.
func unasked(t Turn, text string, s State) State {
	if t.Own && text == "" {
		next := s
		next.Recheck = []Input{}
		next.Sought = []string{}
		return next
	}
	return s
}

// The agent was cut off, by the user or by something else. If the user said nothing, this is counted,
// because the agent might otherwise repeat the same thing forever. The rest of a reply that was cut off isn't
// said, because there would be a gap in it.
func onCut(a Agent, now Time, id int64, text string, s State) State {
	found := prelude.Find(s.Talk, func(t Turn) bool { return t.ID == id && t.Hearing == HearingSaying })
	if !found.OK {
		return s
	}
	t := found.Value
	through := prelude.Has(text, t.Core)
	theirs := slices.ContainsFunc(
		prelude.TakeWhile(prelude.Reverse(s.Talk), func(x Turn) bool { return x.ID != id }),
		func(x Turn) bool { return x.Who == SpeakerPerson },
	)
	var talk []Turn
	if text == "" {
		talk = prelude.Filter(s.Talk, func(x Turn) bool { return !(x.ID == id && x.Hearing == HearingSaying) })
	} else {
		talk = prelude.Map(s.Talk, func(x Turn) Turn {
			if x.ID == id && x.Hearing == HearingSaying {
				next := x
				next.Text = text
				next.Hearing = HearingCut
				return next
			}
			return x
		})
	}
	receipts := s.Receipts
	if t.Receipt && !through {
		receipts = slices.Concat(s.Receipts, []Turn{t})
	}
	s2 := s
	s2.Talk = talk
	s2.Receipts = receipts
	s2.Unanswered = s.Unanswered || text == ""
	s3 := s2
	if through {
		next := t
		next.Text = text
		s3 = reached(a, now, next, false, s2)
	}
	s4 := untold([]int64{id}, s3)
	s5 := unasked(t, text, s4)
	if s5.Person {
		if t.Own && text == "" {
			next := s5
			next.News = true
			next.Due = true
			return next
		}
		return s5
	}
	broke := s5.Thought.OK && turnIsOf(t, s5.Thought.Value.ID)
	s6 := s5
	s6.Thought = prelude.MapOption(s5.Thought, func(r2 Thought) Thought {
		if broke {
			next := r2
			next.Muted = true
			return next
		}
		return r2
	})
	s6.Missed = s5.Missed + 1
	if theirs {
		return s6
	}
	if s6.Unread && !broke {
		if t.Own {
			src := dropThought(s6)
			next := src
			next.News = true
			next.Due = true
			return next
		}
		return s6
	}
	return resume(a, now, prelude.Some(t), s6)
}

// An act is done. It stays done until the user gives or chooses other values for it. If a lookup or the
// application now says something else, it isn't done again, because the act itself may have caused that. The
// request stays open only if the user gave other values that weren't for something else. If they seem to have asked
// for it once more while it was running, the model is asked whether they did. The list that they chose from is out of
// date, and so is their choice, unless they've chosen something else by now.
func finish(a Agent, now Time, f Fact, w Work, r Run, value Value, s State) State {
	theirs := prelude.Filter(lasting(a, r.Roots), func(i Input) bool {
		return !prelude.MapOption(AgentFind(a, i.Fact), func(g Fact) bool { return factGuessed(g) }).Or(false)
	})
	same := undisturbed(theirs, s.Known)
	over := same || r.Past && !r.Again
	known := s.Known
	if same {
		known = learn(s.Known, Known{
			Fact:   f.Name,
			Value:  value,
			Trust:  TrustVerified,
			Inputs: theirs,
			Since:  now,
			Firm:   true,
		})
	}
	done := prelude.MapOption(
		prelude.Then(
			AgentFind(agentSpeaking(a, s.Known), f.Name),
			func(g Fact) prelude.Option[Work] { return FactWork(g) },
		),
		func(w2 Work) Line { return w2.Done },
	).Or(w.Done)
	tongue := AgentSpoken(a, s.Known)
	old := workOutdates(w, a)
	chosen := prelude.Map(
		prelude.Filter(a.Facts, func(g Fact) bool {
			return slices.ContainsFunc(old, func(fact string) bool { return factPicksFrom(g, fact) }) &&
				slices.ContainsFunc(r.Inputs, func(i Input) bool {
					return i.Fact == g.Name &&
						slices.ContainsFunc(s.Known, func(k Known) bool {
							return k.Fact == g.Name &&
								k.Value.Data == i.Value.Data
						})
				})
		}),
		func(g Fact) string { return g.Name },
	)
	all := slices.Concat(r.Inputs, []Input{{Fact: f.Name, Value: value, Trust: TrustVerified}})
	stale := prelude.Filter(old, func(x string) bool {
		return !prelude.MapOption(AgentFind(a, x), func(g Fact) bool { return factSupplied(g) }).Or(false)
	})
	wants := s.Wants
	if over {
		wants = prelude.Filter(s.Wants, func(w2 string) bool { return w2 != f.Name })
	}
	var receipts []Turn
	if len(done) == 0 {
		receipts = s.Receipts
	} else {
		receipts = slices.Concat(s.Receipts, []Turn{
			{
				Who:     SpeakerAgent,
				Text:    Fill(tongue, done, all),
				Hearing: HearingHeard,
				Core:    Fill(tongue, gist(done), all),
				Receipt: true,
			},
		})
	}
	s2 := s
	s2.Known = retire(known, slices.Concat(stale, chosen))
	s2.Wants = wants
	s2.Runs = prelude.Filter(s.Runs, func(x Run) bool {
		return x.Aside || AgentIsAct(a, x.Fact) || !slices.Contains(old, x.Fact)
	})
	s2.Deeds = slices.Concat(s.Deeds, []Deed{
		{
			Fact:   f.Name,
			Inputs: r.Inputs,
			Value:  value,
			Since:  now,
		},
	})
	s2.Receipts = receipts
	if same && r.Again {
		src := doubt(f.Name, s2)
		next := src
		next.News = true
		next.Due = true
		return next
	}
	return s2
}

// The result of a what-if, as the model is told.
func asideLine(a Agent, tongue prelude.Option[string], r Run, result string) string {
	return r.Fact + " with " +
		strings.Join(
			prelude.Map(
				prelude.Filter(r.Inputs, func(i Input) bool {
					return !AgentIsSecret(a, i.Fact) && !AgentIsConfirm(a, i.Fact)
				}),
				func(i Input) string { return ValueTextIn(i.Value, tongue) },
			),
			", ",
		) +
		": " +
		result
}

// Whether this is a lookup for something the user said, and isn't only there for an act in `Always` that
// runs in the background.
func runAbout(r Run, a Agent) bool {
	return !AgentIsAct(a, r.Fact) && !agentQuiet(a, r.Fact) &&
		slices.ContainsFunc(r.Inputs, func(i Input) bool { return i.Trust == TrustHeard })
}

// Whether the act has a `Done` line in the language of the conversation.
func factCloses(f Fact, a Agent, s State) bool {
	w := prelude.Then(
		AgentFind(agentSpeaking(a, s.Known), f.Name),
		func(g Fact) prelude.Option[Work] { return FactWork(g) },
	)
	return w.OK && !(len(w.Value.Done) == 0)
}

// Whether the conversation was waiting for this, or the user should be told about it. The model isn't called
// for work that runs in the background.
func matters(a Agent, s State, r Run) bool {
	return r.Aside || awaited(a, s, r.Fact) || runAbout(r, a) ||
		AgentIsAct(a, r.Fact) && !slices.Contains(a.Always, r.Fact)
}

// Whether the user is waiting for this result. If it was already looked up since they last spoke, it's only
// looked up again because something has changed in the application, and the user doesn't know about that.
func expected(a Agent, s State, r Run) bool {
	return r.Aside || AgentIsAct(a, r.Fact) && !slices.Contains(a.Always, r.Fact) ||
		awaited(a, s, r.Fact) &&
			!slices.ContainsFunc(s.Known, func(k Known) bool { return k.Fact == r.Fact && s.Latest < k.Turn }) &&
			!slices.ContainsFunc(s.Failures, func(x Failure) bool { return x.Fact == r.Fact && s.Latest < x.ID })
}

func runFailed(r Run, reason string, broke bool) Failure {
	return Failure{
		ID:     r.ID,
		Fact:   r.Fact,
		Inputs: r.Inputs,
		Roots:  r.Roots,
		Reason: reason,
		Broke:  broke,
		Aside:  r.Aside,
	}
}

// The failure to remember, if application code didn't return a result.
func runFailures(r Run, outcome Outcome) []Failure {
	switch it := outcome.(type) {
	case OutcomeOk:
		return []Failure{}
	case OutcomeNo:
		reason := it.Reason
		tell := it.Tell
		stale := it.Stale
		free := it.Free
		src := runFailed(r, reason, false)
		stale2 := stale
		if r.Aside {
			stale2 = []string{}
		}
		next := src
		next.Free = free
		next.Worded = !(tell == "") && !r.Aside
		next.Stale = stale2
		return []Failure{next}
	case OutcomeBroke:
		reason := it.Reason
		return []Failure{runFailed(r, reason, true)}
	default:
		panic(prelude.Unreachable)
	}
}

// Keeps the result of a what-if until the user has heard it.
func setAside(a Agent, r Run, result string, s State) State {
	next := s
	next.Asides = slices.Concat(
		prelude.Filter(s.Asides, func(x Aside) bool {
			return !(x.Fact == r.Fact && slices.EqualFunc(x.Inputs, r.Inputs, Input.Equal))
		}),
		[]Aside{
			{
				Fact:   r.Fact,
				Inputs: r.Inputs,
				Text:   asideLine(a, AgentSpoken(a, s.Known), r, result),
			},
		},
	)
	next.Due = true
	return next
}

// The `unsure` line of an act, for when nobody can tell whether it was done.
func unsure(a Agent, known []Known, r Run) []Turn {
	value := prelude.Then(
		AgentFind(agentSpeaking(a, known), r.Fact),
		func(f Fact) prelude.Option[Work] { return FactWork(f) },
	)
	if !value.OK {
		return []Turn{}
	}
	w := value.Value
	if r.Aside || !w.Act || len(w.Unsure) == 0 {
		return []Turn{}
	}
	tongue := AgentSpoken(a, known)
	return []Turn{
		{
			Who:     SpeakerAgent,
			Text:    Fill(tongue, w.Unsure, r.Inputs),
			Hearing: HearingHeard,
			Core:    Fill(tongue, gist(w.Unsure), r.Inputs),
			Receipt: true,
		},
	}
}

// Application code has said no. The user hears the words in `Tell`, and the facts in `Stale` no longer
// count, except for those that the application supplies, which are always up to date. If `Tell` is empty, the
// model is told the reason, so that it knows why something is gone that was known before.
func turnDown(a Agent, r Run, reason string, tell string, stale []string, s State) State {
	old := prelude.Filter(stale, func(x string) bool {
		return !prelude.MapOption(AgentFind(a, x), func(g Fact) bool { return factSupplied(g) }).Or(false)
	})
	s2 := s
	if tell == "" && !(len(old) == 0) {
		s2 = setAside(a, r, reason, s)
	}
	var receipts []Turn
	if tell == "" {
		receipts = s2.Receipts
	} else {
		receipts = slices.Concat(s2.Receipts, []Turn{
			{
				Who:     SpeakerAgent,
				Text:    tell,
				Hearing: HearingHeard,
				Core:    tell,
				Receipt: true,
			},
		})
	}
	next := s2
	next.Known = retire(s2.Known, old)
	next.Runs = prelude.Filter(s2.Runs, func(x Run) bool {
		return x.Aside || AgentIsAct(a, x.Fact) || !slices.Contains(old, x.Fact)
	})
	next.Receipts = receipts
	return next
}

// Whether this result has something in it that the user hasn't heard. A list tells them nothing if they've
// already chosen from it, and neither does a value that is secret or the same as before.
func factTells(f Fact, a Agent, value Value, before State, after State) bool {
	picks := prelude.Filter(a.Facts, func(g Fact) bool { return factPicksFrom(g, f.Name) })
	return !f.Secret &&
		!slices.ContainsFunc(
			before.Known,
			func(k Known) bool { return k.Fact == f.Name && k.Value.Data == value.Data },
		) &&
		(len(picks) == 0 || len(value.Items) == 0 ||
			slices.ContainsFunc(picks, func(g Fact) bool { return slices.Contains(Missing(a, after), g.Name) }))
}

// Stores the result of a lookup. The model isn't called for it if it would only ask the same thing again.
// `Was` is the state in which the lookup was still running.
func found(a Agent, now Time, f Fact, r Run, value Value, was State, s State) State {
	same := prelude.Find(s.Known, func(k Known) bool { return k.Fact == f.Name && k.Value.Data == value.Data })
	next := s
	if Current(r.Inputs, s.Known) {
		next2 := s
		next2.Known = learn(s.Known, Known{
			Fact:   f.Name,
			Value:  value,
			Trust:  TrustVerified,
			Inputs: r.Inputs,
			Since:  now,
			Turn:   prelude.MapOption(same, func(k Known) int64 { return k.Turn }).Or(s.NextID),
		})
		next = next2
	}
	next2 := next
	next2.News = s.News || matters(a, was, r) && (!theirTurn(a, next) || factTells(f, a, value, s, next))
	next2.Unanswered = s.Unanswered || expected(a, was, r) && !same.OK
	next2.Urged = s.Urged && !(expected(a, was, r) && !same.OK)
	return next2
}

func onRan(a Agent, now Time, id int64, outcome Outcome, s State) State {
	found2 := prelude.Find(s.Runs, func(r Run) bool { return r.ID == id })
	if !found2.OK {
		return s
	}
	r := found2.Value
	value := AgentFind(a, r.Fact)
	looked := false
	if value.OK && prelude.Is[OutcomeOk](outcome) {
		f := value.Value
		looked = !r.Aside && (!FactActs(f) || s.Leaving && !r.Again && factCloses(f, a, s))
	}
	s2 := s
	s2.Runs = prelude.Filter(s.Runs, func(x3 Run) bool { return x3.ID != id })
	s2.Failures = slices.Concat(
		prelude.Filter(s.Failures, func(x4 Failure) bool { return x4.ID != id }),
		runFailures(r, outcome),
	)
	s2.News = s.News || matters(a, s, r) && !looked
	s2.Unanswered = s.Unanswered || expected(a, s, r) && !looked
	s2.Urged = s.Urged && !(expected(a, s, r) && !looked)
	value2 := AgentFind(a, r.Fact)
	if value2.OK && prelude.Is[OutcomeOk](outcome) {
		f := value2.Value
		value3 := outcome.(OutcomeOk).Value
		if r.Aside {
			var result string
			if f.Secret {
				result = "known"
			} else {
				result = ValueTextIn(value3, AgentSpoken(a, s2.Known))
			}
			return setAside(a, r, result, s2)
		}
		value4 := FactWork(f)
		if !value4.OK {
			return s2
		}
		w := value4.Value
		if w.Act {
			return finish(a, now, f, w, r, value3, s2)
		}
		return found(a, now, f, r, value3, s, s2)
	}
	if prelude.Is[OutcomeNo](outcome) {
		reason := outcome.(OutcomeNo).Reason
		tell := outcome.(OutcomeNo).Tell
		stale := outcome.(OutcomeNo).Stale
		if r.Aside {
			return setAside(a, r, reason, s2)
		}
		return turnDown(a, r, reason, tell, stale, s2)
	}
	if r.Aside {
		return setAside(a, r, "it could not be looked up", s2)
	}
	if r.Late {
		return s2
	}
	next := s2
	next.Receipts = slices.Concat(s2.Receipts, unsure(a, s2.Known, r))
	return next
}

// How many of the user's last turns in a row the model has declined to answer.
func declines(s State) int64 {
	return int64(len(prelude.TakeWhile(
		prelude.Filter(prelude.Reverse(s.Talk), func(t Turn) bool { return t.Who == SpeakerPerson }),
		func(t Turn) bool { return slices.Contains(s.Hidden, t.ID) },
	)))
}

// Whether the conversation is waiting for application code.
func Pending(a Agent, s State) bool {
	return slices.ContainsFunc(s.Runs, func(r Run) bool {
		return !r.Late && (r.Aside || awaited(a, s, r.Fact) || s.Leaving && AgentIsAct(a, r.Fact))
	})
}

// Whether the user has no more requests, and the last thing they heard was a result.
func content(s State) bool {
	return !s.Unread && !s.News && !s.Due && len(s.Wants) == 0 &&
		prelude.MapOption(prelude.Last(s.Talk), func(t Turn) bool { return t.Receipt }).Or(false)
}

// There is no answer from the model. The agent says so, and nothing is changed until the user has been
// understood. If the user had said yes, the engine has already gone ahead, and they don't have to say it again.
// If the calls failed, what else the user said may still be missing. If the model declined, the user may not
// have heard the result of the act. In these cases the model is called again.
func excuse(a Agent, final bool, s State) State {
	first := s.Unread
	s2 := s
	s2.Unread = s.Unread && !s.Agreed.OK
	if final && first && s2.Agreed.OK {
		next := s2
		next.News = s2.News || s2.Due
		return next
	}
	if s2.Agreed.OK && Pending(a, s2) {
		return s2
	}
	if s2.Agreed.OK && s2.Extra < 2 && final != content(s2) {
		next := s2
		next.News = true
		next.Extra = s2.Extra + 1
		return next
	}
	if content(s2) {
		return s2
	}
	src := apologize(a, s2)
	s3 := src
	s3.News = false
	if a.Human && (4 <= s3.Lost || 4 <= declines(s3)) {
		return handOff("the model does not answer", s3)
	}
	return s3
}

// How long the engine waits before it calls the model again after two failed calls, once the user has
// left.
var Pause Time = 5000

// The model call failed. It's made once more, unless the model declined to answer. In that case the user's
// last words aren't shown to it again. Once the user has left, they can't repeat what they said, so the model is
// called again for as long as there is time.
func onLost(a Agent, now Time, call int64, declined bool, s State) State {
	if !s.Thought.OK {
		return s
	}
	t := s.Thought.Value
	if t.ID != call {
		return s
	}
	final := declined && !t.Guess.OK
	news := s.News
	if t.Mending && !s.Gone.OK {
		src := dropThought(s)
		next := src
		next.News = news
		return next
	}
	s2 := dropThought(s)
	var hidden []int64
	if !final {
		hidden = s2.Hidden
	} else {
		hidden = slices.Concat(s2.Hidden, prelude.Map(
			prelude.Filter(s2.Talk, func(x Turn) bool { return x.Who == SpeakerPerson && s2.Latest <= x.ID }),
			func(x Turn) int64 { return x.ID },
		))
	}
	var lost int64
	if declined {
		lost = s2.Lost
	} else {
		lost = s2.Lost + 1
	}
	hints := s2.Hints
	if final {
		hints = []Note{}
	}
	s3 := s2
	s3.Hidden = hidden
	s3.Lost = lost
	s3.Hints = hints
	if s3.Gone.OK {
		var quiet prelude.Option[Time]
		if s3.Lost < 2 {
			quiet = prelude.Option[Time]{}
		} else {
			quiet = prelude.Some[Time](now + Pause)
		}
		next := s3
		next.News = true
		next.Unread = s3.Unread || t.Vital && !final
		next.Quiet = quiet
		return next
	}
	if !final && s3.Lost < 2 || s3.Person {
		next := s3
		next.News = true
		return next
	}
	next := s3
	next.News = news
	return excuse(a, final, next)
}

// The application has supplied another value for `F`, or taken it back. If one of the user's requests
// depends on it, the model is called.
func onMoved(a Agent, f Fact, same bool, s State, next State) State {
	if same ||
		!slices.ContainsFunc(s.Wants, func(w string) bool { return agentLeads(a, agentDepth(a), w, f.Name) }) {
		return next
	}
	next2 := next
	next2.News = true
	next2.Lacked = slices.Concat(
		s.Lacked,
		prelude.Filter(lacking(a, s), func(x string) bool { return !slices.Contains(s.Lacked, x) }),
	)
	return next2
}

// The application supplies the value of a `Given` fact, or takes it back.
func onTold(a Agent, now Time, fact string, value prelude.Option[Value], s State) State {
	value2 := AgentFind(a, fact)
	if !value2.OK {
		return s
	}
	f := value2.Value
	if prelude.Is[HowGiven](f.How) && value.OK {
		v := value.Value
		same := prelude.Then(Look(s.Known, f.Name), func(k Known) prelude.Option[Known] {
			if k.Value.Data == v.Data {
				return prelude.Some(k)
			}
			return prelude.Option[Known]{}
		})
		next := s
		next.Known = learn(s.Known, Known{
			Fact:  f.Name,
			Value: v,
			Trust: TrustVerified,
			Since: now,
			Turn:  prelude.MapOption(same, func(k Known) int64 { return k.Turn }).Or(s.NextID),
		})
		return onMoved(a, f, same.OK, s, next)
	}
	if prelude.Is[HowGiven](f.How) && !value.OK {
		next := s
		next.Known = forget(s.Known, []string{f.Name})
		return onMoved(a, f, !Look(s.Known, f.Name).OK, s, next)
	}
	return s
}

// How long the engine works on the user's last words after they've left.
var lastWords Time = 30000

// The user has left. Anything that was still on its way to them counts as not heard. If they were talking,
// the host still reports what they had said so far.
func depart(limit Time, s State) State {
	s2 := s
	s2.Gone = prelude.Some[Time](limit)
	s3 := s2
	if Audible(s2) {
		s3 = withdraw(s2)
	}
	next := s3
	next.News = s3.News || s3.Unread && !s3.Thought.OK
	next.Quiet = prelude.Option[Time]{}
	return next
}

// Once the user has left, a model call is only useful for noting what they said, and there is a time limit
// for that. The question whether they really want to leave is dropped.
func wane(now Time, s State) State {
	if !s.Gone.OK {
		return s
	}
	limit := s.Gone.Value
	if limit <= now {
		src := abandon(s)
		next := src
		next.Over = true
		return next
	}
	s2 := s
	s2.Refused = prelude.Filter(s.Refused, func(why string) bool { return why != tooEarly })
	if !s2.Thought.OK || s2.Thought.Value.Vital && !(s2.Thought.Value.Noted && !s2.Thought.Value.Notes.OK) {
		return s2
	}
	return abandon(s2)
}

func absorb(a Agent, now Time, e Event, s State) State {
	switch it := e.(type) {
	case EventBegin:
		return utter(
			Turn{
				Who:     SpeakerAgent,
				Text:    agentSpeaking(a, s.Known).Opening,
				Hearing: HearingHeard,
			},
			calm(a, now, s),
		)
	case EventSpeaking:
		var s2 State
		if s.Gone.OK {
			s2 = s
		} else {
			src := dropGuesses(dropThought(s))
			next := src
			next.Person = true
			next.Owed = prelude.Option[Time]{}
			next.Quiet = prelude.Option[Time]{}
			s2 = next
		}
		if Audible(s2) {
			next := s2
			next.Out = slices.Concat(s2.Out, []Effect{EffectHush{}})
			return next
		}
		return s2
	case EventMaybe:
		text := it.Text
		plain := it.Plain
		if s.Gone.OK {
			return s
		}
		return onMaybe(a, now, text, plain, s)
	case EventSaid:
		text := it.Text
		plain := it.Plain
		seen := it.Seen
		return onSaid(a, now, text, plain, seen, s)
	case EventPressed:
		yes := it.Yes
		turn := it.Turn
		return onPressed(a, now, yes, turn, s)
	case EventHeard:
		id := it.ID
		return onHeard(a, now, id, s)
	case EventCut:
		id := it.ID
		text := it.Text
		return onCut(a, now, id, text, s)
	case EventSpoke:
		call := it.Call
		text := it.Text
		return onSpoke(call, text, s)
	case EventRead:
		call := it.Call
		reading := it.Reading
		return onRead(a, now, call, reading, s)
	case EventNoted:
		call := it.Call
		notes := it.Notes
		return onNoted(a, now, call, notes, s)
	case EventSensed:
		id := it.Lookout
		found := it.Found
		return onSensed(a, now, id, found, s)
	case EventThought:
		call := it.Call
		return onThought(a, now, call, s)
	case EventLost:
		call := it.Call
		declined := it.Declined
		return onLost(a, now, call, declined, s)
	case EventRan:
		id := it.Run
		outcome := it.Outcome
		return onRan(a, now, id, outcome, s)
	case EventTold:
		fact := it.Fact
		value := it.Value
		return onTold(a, now, fact, value, s)
	case EventFinish:
		text := it.Text
		s2 := utter(Turn{Who: SpeakerAgent, Text: text, Hearing: HearingHeard}, abandon(s))
		next := s2
		next.Over = true
		next.Out = slices.Concat(s2.Out, []Effect{EffectLeave{}})
		return next
	case EventGone:
		atOnce := it.AtOnce
		if atOnce {
			return depart(now, s)
		}
		if !s.Gone.OK {
			return depart(now+lastWords, s)
		}
		return s
	case EventResumed:
		s2 := s
		s2.Gone = prelude.MapOption(s.Gone, func(x Time) Time { return now + lastWords })
		v := dropThought(s2)
		next := v
		next.Runs = prelude.Map(v.Runs, func(r Run) Run {
			next2 := r
			next2.Since = now
			return next2
		})
		next.Lookouts = prelude.Map(v.Lookouts, func(w Lookout) Lookout {
			next2 := w
			next2.Since = now
			return next2
		})
		next.News = v.News || s2.Thought.OK
		next.Owed = prelude.Option[Time]{}
		next.Quiet = prelude.Option[Time]{}
		return next
	case EventTick:
		return s
	default:
		panic(prelude.Unreachable)
	}
}

// Removes everything that has expired.
func expire(a Agent, now Time, s State) State {
	next := s
	next.Known = prelude.Filter(s.Known, func(k Known) bool {
		return prelude.MapOption(
			prelude.Then(AgentFind(a, k.Fact), func(f Fact) prelude.Option[Time] { return f.Lasts }),
			func(d Time) bool { return now <= k.Since+d },
		).Or(true)
	})
	return next
}

// The time at which the engine stops waiting for this run.
func RunDue(r Run, a Agent) Time {
	return r.Since +
		prelude.Then(
			prelude.Then(AgentFind(a, r.Fact), func(f Fact) prelude.Option[Work] { return FactWork(f) }),
			func(w Work) prelude.Option[Time] { return w.Limit },
		).Or(a.Pace.Limit)
}

// Stops waiting for anything that takes too long: application code, checks for `watch` facts, and the
// model.
func overdue(a Agent, now Time, s State) State {
	late := prelude.Filter(s.Runs, func(r Run) bool { return !r.Late && RunDue(r, a) <= now })
	var s2 State
	if len(late) == 0 {
		s2 = s
	} else {
		next := s
		next.Runs = prelude.Map(s.Runs, func(r Run) Run {
			if RunDue(r, a) <= now {
				next2 := r
				next2.Late = true
				return next2
			}
			return r
		})
		next.Failures = slices.Concat(
			s.Failures,
			prelude.Map(late, func(r Run) Failure { return runFailed(r, "it took too long", true) }),
		)
		next.Receipts = slices.Concat(s.Receipts, prelude.FlatMap(late, func(r Run) []Turn { return unsure(a, s.Known, r) }))
		next.News = s.News || slices.ContainsFunc(late, func(r Run) bool { return matters(a, s, r) })
		next.Unanswered = s.Unanswered || slices.ContainsFunc(late, func(r Run) bool { return expected(a, s, r) })
		next.Urged = s.Urged && !slices.ContainsFunc(late, func(r Run) bool { return expected(a, s, r) })
		s2 = next
	}
	s3 := prelude.Fold(
		prelude.Filter(late, func(r Run) bool { return r.Aside }),
		func(s4 State, r Run) State { return setAside(a, r, "it took too long", s4) },
		s2,
	)
	slow := prelude.Filter(s3.Lookouts, func(w Lookout) bool {
		return !w.Late &&
			w.Since+a.Pace.Watch <= now
	})
	var s4 State
	if len(slow) == 0 {
		s4 = s3
	} else {
		next := s3
		next.Lookouts = prelude.Map(s3.Lookouts, func(w Lookout) Lookout {
			if w.Since+a.Pace.Watch <= now {
				next2 := w
				next2.Late = true
				return next2
			}
			return w
		})
		next.Out = slices.Concat(s3.Out, prelude.Map(slow, func(w Lookout) Effect { return EffectMissed{ID: w.ID} }))
		s4 = proceed(a, now, next)
	}
	if s4.Thought.OK {
		t := s4.Thought.Value
		if t.Since+a.Pace.Limit <= now {
			return onLost(a, now, t.ID, false, s4)
		}
		return s4
	}
	return s4
}

// Whether there are still results to come about what the user said, so that it's too early to answer.
func Coming(a Agent, s State) bool {
	return Pending(a, s) || slices.ContainsFunc(s.Runs, func(r Run) bool { return !r.Late && runAbout(r, a) })
}

// Breaks the silence with a `Wait` line or a filler. That isn't an answer, so the user still gets one
// later.
func filler(a Agent, s State) State {
	s2 := s
	s2.Owed = prelude.Option[Time]{}
	untold := prelude.Find(s2.Runs, func(r Run) bool {
		return !r.Told && !r.Late && !r.Aside && awaited(a, s2, r.Fact) &&
			!(Fill(
				AgentSpoken(a, s2.Known),
				prelude.MapOption(
					prelude.Then(
						AgentFind(agentSpeaking(a, s2.Known), r.Fact),
						func(f Fact) prelude.Option[Work] { return FactWork(f) },
					),
					func(w Work) Line { return w.Wait },
				).Or([]Piece{}),
				r.Inputs,
			) == "")
	})
	var next State
	if untold.OK {
		r := untold.Value
		next = tellWait(a, r, s2)
	} else {
		fillers := agentSpeaking(a, s2.Known).Fillers
		text := prelude.First(prelude.Drop(fillers, prelude.Mod(s2.Filled, int64(len(fillers))))).Or("")
		src := utter(Turn{Who: SpeakerAgent, Text: text, Hearing: HearingHeard}, s2)
		next2 := src
		next2.Fillers = s2.Fillers + 1
		next2.Filled = s2.Filled + 1
		next = next2
	}
	next2 := next
	next2.Unanswered = s2.Unanswered
	return next2
}

// Nobody has said anything for a while, so the model checks in, or says goodbye.
func nudge(a Agent, now Time, s State) State {
	next := s
	next.Quiet = prelude.Option[Time]{}
	next.Nudged = s.Nudged + 1
	next.Lull = true
	next.Leaving = a.Pace.Nudges <= s.Nudged
	return think(a, now, prelude.Option[string]{}, "", next)
}

// Whether the user is waiting for an answer. They aren't if they asked for a moment or if it's their turn to
// answer.
func Owing(a Agent, s State) bool {
	return s.Unanswered && !s.Patient && !awaiting(a, s) && !theirTurn(a, s)
}

// Nobody is talking, and there's nothing to do. If the user is still waiting for an answer, the agent says
// its `Fallback` and doesn't hang up yet, because the user may want to continue. If it has no `Fallback`,
// there's no reason to wait.
//
// When the agent hangs up, something that the user said may still not have been checked for `watch` facts, because
// the checks have failed so far. Then the conversation isn't over yet. The host reports `Gone`, and there's some
// time left to check it.
func idle(a Agent, now Time, s State) State {
	if Owing(a, s) && !Unheard(s) && !(agentSpeaking(a, s.Known).Fallback == "") {
		src := apologize(a, s)
		next := src
		next.Leaving = false
		return next
	}
	if s.Leaving {
		next := s
		next.Over = len(s.Lookouts) == 0
		next.Out = slices.Concat(s.Out, []Effect{EffectLeave{}})
		return next
	}
	if a.Pace.Quiet == 0 {
		return s
	}
	if !s.Quiet.OK {
		slow := s.Patient ||
			slices.ContainsFunc(Missing(a, s), func(x string) bool {
				return prelude.MapOption(AgentFind(a, x), func(f Fact) bool { return f.Slow }).Or(false)
			})
		value := a.Pace.Quiet
		if slow {
			value = 4 * a.Pace.Quiet
		}
		next := s
		next.Quiet = prelude.Some[Time](now + value)
		return next
	}
	due := s.Quiet.Value
	if due <= now {
		return nudge(a, now, s)
	}
	return s
}

// Checks how long it has been silent. While it's the user's turn to say yes or no, the agent doesn't have to
// say anything, even if the model call isn't over yet.
func watch(a Agent, now Time, s State) State {
	if s.Person || Audible(s) || s.Thought.OK && asking(a, s) && Settled(s) ||
		s.Thought.OK && s.Thought.Value.Mending {
		return s
	}
	if s.Thought.OK || !asking(a, s) && (Pending(a, s) || s.Unanswered && Coming(a, s)) {
		if !s.Owed.OK {
			next := s
			next.Owed = prelude.Some[Time](now + a.Pace.Again*max(1, s.Fillers))
			return next
		}
		due := s.Owed.Value
		if due <= now {
			return filler(a, s)
		}
		return s
	}
	next := s
	next.Owed = prelude.Option[Time]{}
	return idle(a, now, next)
}

// The next time at which something has to happen. Times that have already passed are left out: they've been
// dealt with, or are waiting for something else.
func alarm(a Agent, now Time, s State) prelude.Option[Time] {
	return prelude.Fold(
		prelude.Filter(
			slices.Concat(
				s.Owed.List(),
				s.Quiet.List(),
				s.Gone.List(),
				prelude.Map(
					prelude.Filter(s.Runs, func(r Run) bool { return !r.Late }),
					func(r Run) Time { return RunDue(r, a) },
				),
				prelude.Map(
					prelude.Filter(s.Lookouts, func(w Lookout) bool { return !w.Late }),
					func(w Lookout) Time { return w.Since + a.Pace.Watch },
				),
				prelude.Map(s.Thought.List(), func(t Thought) Time { return t.Since + a.Pace.Limit }),
			),
			func(t Time) bool { return now < t },
		),
		func(soonest prelude.Option[Time], t Time) prelude.Option[Time] {
			return prelude.Some[Time](min(t, soonest.Or(t)))
		},
		prelude.Option[Time]{},
	)
}

// Whether it's time to call the model. It isn't called while lookups are still running, unless the user has
// said something in the meantime. The number of calls is limited, because every note can lead to more news.
func curious(a Agent, s State) bool {
	return s.News && !s.Thought.OK && !s.Person && (s.Calls < 8 || !(len(arrived(a, s)) == 0)) &&
		(s.Unread || !awaiting(a, s) && !Coming(a, s))
}

// Whether the user is waiting for an answer and none is coming: the model has said nothing, and the engine
// has nothing to say or do either.
func forgotten(a Agent, s State) bool {
	return Owing(a, s) && !s.Urged && !s.News && !s.Thought.OK && !s.Person && !Audible(s) && !Coming(a, s)
}

// The user has left. The model is called for anything that it hasn't noted yet. The conversation is over as
// soon as there's nothing left to do about what the user said.
func windUp(a Agent, now Time, s State) State {
	s2 := s
	s2.Owed = prelude.Option[Time]{}
	running := slices.ContainsFunc(s2.Runs, func(r Run) bool {
		return !r.Aside &&
			(!r.Late || AgentIsAct(a, r.Fact))
	})
	asks := s2.News && !s2.Thought.OK && s2.Calls < 8 && untaken(a, s2)
	if s2.Person {
		return s2
	}
	if asks && (s2.Unread || !running) && (!s2.Quiet.OK || s2.Quiet.Value <= now) {
		next := s2
		next.Quiet = prelude.Option[Time]{}
		return think(a, now, prelude.Option[string]{}, "", next)
	}
	if asks || running || s2.Thought.OK || !(len(s2.Lookouts) == 0) {
		return s2
	}
	next := s2
	next.Over = true
	return next
}

// What to do next while the user is still there.
func attend(a Agent, now Time, s State) State {
	s2 := s
	if balked(a, s) {
		next := s
		next.Unanswered = true
		s2 = next
	}
	s3 := s2
	if forgotten(a, s2) {
		next := s2
		next.News = true
		next.Urged = true
		s3 = next
	}
	s4 := s3
	if curious(a, s3) {
		s4 = think(a, now, prelude.Option[string]{}, "", s3)
	}
	return watch(a, now, s4)
}

func rest(a Agent, now Time, s State) State {
	var s2 State
	if s.Gone.OK {
		s2 = windUp(a, now, s)
	} else {
		s2 = attend(a, now, s)
	}
	if s2.Over {
		return s2
	}
	return prelude.MapOption(alarm(a, now, s2), func(t Time) State {
		next := s2
		next.Out = slices.Concat(s2.Out, []Effect{EffectWake{Time: t}})
		return next
	}).Or(s2)
}

func Step(a Agent, now Time, e Event, s State) State {
	s2 := s
	s2.Out = []Effect{}
	if s2.Over {
		switch it := e.(type) {
		case EventRan:
			id := it.Run
			outcome := it.Outcome
			return onRan(a, now, id, outcome, s2)
		default:
			return s2
		}
	}
	s3 := wane(now, overdue(a, now, absorb(a, now, e, expire(a, now, s2))))
	if s3.Over {
		return s3
	}
	s4 := giveUp(a, s3)
	return rest(
		a,
		now,
		drive(a, now, 3*int64(len(a.Facts))+int64(len(s4.Receipts))+int64(len(s4.Wants))+4, s4),
	)
}
