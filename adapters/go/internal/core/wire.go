// Code generated from core/ by `lake exe render`. DO NOT EDIT.

// Package core decides what happens in a conversation. It's written and proved in Lean, and printed from there.
//
// States share what's the same in both, so nothing in them may be changed. Appending to one of their lists would do that, too.
//
// This file reads the types of the core from JSON and writes them. Whatever doesn't fit is an error that says where it is.
package core

import (
	"github.com/decorumhq/decorum/adapters/go/internal/place"
	"github.com/decorumhq/decorum/adapters/go/internal/prelude"
)

func DecodeJSON(at place.Place) JSON {
	switch at.Shape() {
	case place.IsNull:
		return JSONNull{}
	case place.IsFlag:
		return JSONBool{Value: place.Flag(at)}
	case place.IsNumber:
		return JSONNum{Text: JSONNumber(at.Number())}
	case place.IsText:
		return JSONStr{Text: place.Text(at)}
	case place.IsList:
		return JSONList{Items: place.List(DecodeJSON)(at)}
	default:
		var fields []prelude.Pair[string, JSON]
		for name, value := range at.Fields() {
			fields = append(fields, prelude.Pair[string, JSON]{First: name, Second: DecodeJSON(value)})
		}
		return JSONObj{Fields: fields}
	}
}

func EncodeJSON(to *place.Writer, x JSON) {
	switch x := x.(type) {
	case JSONNull:
		to.Null()
	case JSONBool:
		place.WriteFlag(to, x.Value)
	case JSONNum:
		to.Number(x.Text)
	case JSONStr:
		place.WriteText(to, x.Text)
	case JSONList:
		place.WriteList(EncodeJSON)(to, x.Items)
	case JSONObj:
		to.Open()
		for _, field := range x.Fields {
			EncodeJSON(to.Name(field.First), field.Second)
		}
		to.Close()
	}
}

func DecodeRendering(at place.Place) Rendering {
	at.Only("language", "text")
	return Rendering{
		Language: place.Field(at, "language", place.Text),
		Text:     place.Field(at, "text", place.Text),
	}
}

func EncodeRendering(to *place.Writer, x Rendering) {
	to.Open()
	place.WriteText(to.Name("language"), x.Language)
	place.WriteText(to.Name("text"), x.Text)
	to.Close()
}

func DecodeItem(at place.Place) Item {
	at.Only("data", "text", "number", "also")
	other := NewItem("", "")
	return Item{
		Data:   place.Field(at, "data", place.Text),
		Text:   place.Field(at, "text", place.Text),
		Number: place.FieldOr(at, "number", place.Option(place.Int), other.Number),
		Also:   place.FieldOr(at, "also", place.List(DecodeRendering), other.Also),
	}
}

func EncodeItem(to *place.Writer, x Item) {
	to.Open()
	place.WriteText(to.Name("data"), x.Data)
	place.WriteText(to.Name("text"), x.Text)
	place.WriteOption(place.WriteInt)(to.Name("number"), x.Number)
	place.WriteList(EncodeRendering)(to.Name("also"), x.Also)
	to.Close()
}

func DecodeValue(at place.Place) Value {
	at.Only("data", "text", "number", "items", "note", "also")
	other := NewValue("", "")
	return Value{
		Data:   place.Field(at, "data", place.Text),
		Text:   place.Field(at, "text", place.Text),
		Number: place.FieldOr(at, "number", place.Option(place.Int), other.Number),
		Items:  place.FieldOr(at, "items", place.List(DecodeItem), other.Items),
		Note:   place.FieldOr(at, "note", place.Text, other.Note),
		Also:   place.FieldOr(at, "also", place.List(DecodeRendering), other.Also),
	}
}

func EncodeValue(to *place.Writer, x Value) {
	to.Open()
	place.WriteText(to.Name("data"), x.Data)
	place.WriteText(to.Name("text"), x.Text)
	place.WriteOption(place.WriteInt)(to.Name("number"), x.Number)
	place.WriteList(EncodeItem)(to.Name("items"), x.Items)
	place.WriteText(to.Name("note"), x.Note)
	place.WriteList(EncodeRendering)(to.Name("also"), x.Also)
	to.Close()
}

func DecodeTrust(at place.Place) Trust {
	return Trust(at.OneOf("assumed", "heard", "verified"))
}

func EncodeTrust(to *place.Writer, x Trust) {
	place.WriteText(to, string(x))
}

func DecodeTest(at place.Place) Test {
	switch at.Kind("holds", "known", "is", "isNot", "atMost", "atLeast") {
	case "holds":
		at.Only("kind")
		return TestHolds{}
	case "known":
		at.Only("kind")
		return TestKnown{}
	case "is":
		at.Only("kind", "data")
		return TestIs{Data: place.Field(at, "data", place.Text)}
	case "isNot":
		at.Only("kind", "data")
		return TestIsNot{Data: place.Field(at, "data", place.Text)}
	case "atMost":
		at.Only("kind", "limit")
		return TestAtMost{Limit: place.Field(at, "limit", place.Int)}
	case "atLeast":
		at.Only("kind", "limit")
		return TestAtLeast{Limit: place.Field(at, "limit", place.Int)}
	}
	return nil
}

func EncodeTest(to *place.Writer, x Test) {
	to.Open()
	switch x := x.(type) {
	case TestHolds:
		place.WriteText(to.Name("kind"), "holds")
	case TestKnown:
		place.WriteText(to.Name("kind"), "known")
	case TestIs:
		place.WriteText(to.Name("kind"), "is")
		place.WriteText(to.Name("data"), x.Data)
	case TestIsNot:
		place.WriteText(to.Name("kind"), "isNot")
		place.WriteText(to.Name("data"), x.Data)
	case TestAtMost:
		place.WriteText(to.Name("kind"), "atMost")
		place.WriteInt(to.Name("limit"), x.Limit)
	case TestAtLeast:
		place.WriteText(to.Name("kind"), "atLeast")
		place.WriteInt(to.Name("limit"), x.Limit)
	}
	to.Close()
}

func DecodeNeed(at place.Place) Need {
	at.Only("fact", "trust", "test")
	other := NewNeed("")
	return Need{
		Fact:  place.Field(at, "fact", place.Text),
		Trust: place.FieldOr(at, "trust", DecodeTrust, other.Trust),
		Test:  place.FieldOr(at, "test", DecodeTest, other.Test),
	}
}

func EncodeNeed(to *place.Writer, x Need) {
	to.Open()
	place.WriteText(to.Name("fact"), x.Fact)
	EncodeTrust(to.Name("trust"), x.Trust)
	EncodeTest(to.Name("test"), x.Test)
	to.Close()
}

func DecodePiece(at place.Place) Piece {
	switch at.Kind("words", "value") {
	case "words":
		at.Only("kind", "text")
		return PieceWords{Text: place.Field(at, "text", place.Text)}
	case "value":
		at.Only("kind", "facts")
		return PieceValue{Facts: place.Field(at, "facts", place.List(place.Text))}
	}
	return nil
}

func EncodePiece(to *place.Writer, x Piece) {
	to.Open()
	switch x := x.(type) {
	case PieceWords:
		place.WriteText(to.Name("kind"), "words")
		place.WriteText(to.Name("text"), x.Text)
	case PieceValue:
		place.WriteText(to.Name("kind"), "value")
		place.WriteList(place.WriteText)(to.Name("facts"), x.Facts)
	}
	to.Close()
}

func DecodeWork(at place.Place) Work {
	at.Only("act", "wait", "done", "unsure", "tries", "changes", "limit", "away", "whatIf")
	other := NewWork()
	return Work{
		Act:     place.FieldOr(at, "act", place.Flag, other.Act),
		Wait:    place.FieldOr(at, "wait", place.List(DecodePiece), other.Wait),
		Done:    place.FieldOr(at, "done", place.List(DecodePiece), other.Done),
		Unsure:  place.FieldOr(at, "unsure", place.List(DecodePiece), other.Unsure),
		Tries:   place.FieldOr(at, "tries", place.Option(place.Nat), other.Tries),
		Changes: place.FieldOr(at, "changes", place.Option(place.List(place.Text)), other.Changes),
		Limit:   place.FieldOr(at, "limit", place.Option(place.Nat), other.Limit),
		Away:    place.FieldOr(at, "away", place.Flag, other.Away),
		WhatIf:  place.FieldOr(at, "whatIf", place.Flag, other.WhatIf),
	}
}

func EncodeWork(to *place.Writer, x Work) {
	to.Open()
	place.WriteFlag(to.Name("act"), x.Act)
	place.WriteList(EncodePiece)(to.Name("wait"), x.Wait)
	place.WriteList(EncodePiece)(to.Name("done"), x.Done)
	place.WriteList(EncodePiece)(to.Name("unsure"), x.Unsure)
	place.WriteOption(place.WriteInt)(to.Name("tries"), x.Tries)
	place.WriteOption(place.WriteList(place.WriteText))(to.Name("changes"), x.Changes)
	place.WriteOption(place.WriteInt)(to.Name("limit"), x.Limit)
	place.WriteFlag(to.Name("away"), x.Away)
	place.WriteFlag(to.Name("whatIf"), x.WhatIf)
	to.Close()
}

func DecodeHow(at place.Place) How {
	switch at.Kind("ask", "infer", "pick", "run", "say", "confirm", "know", "given", "watch") {
	case "ask":
		at.Only("kind")
		return HowAsk{}
	case "infer":
		at.Only("kind")
		return HowInfer{}
	case "pick":
		at.Only("kind", "list")
		return HowPick{List: place.Field(at, "list", place.Text)}
	case "run":
		at.Only("kind", "work")
		return HowRun{Work: place.Field(at, "work", DecodeWork)}
	case "say":
		at.Only("kind", "line")
		return HowSay{Line: place.Field(at, "line", place.List(DecodePiece))}
	case "confirm":
		at.Only("kind", "line", "button")
		return HowConfirm{
			Line:   place.Field(at, "line", place.List(DecodePiece)),
			Button: place.Field(at, "button", place.Flag),
		}
	case "know":
		at.Only("kind", "text")
		return HowKnow{Text: place.Field(at, "text", place.Text)}
	case "given":
		at.Only("kind")
		return HowGiven{}
	case "watch":
		at.Only("kind")
		return HowWatch{}
	}
	return nil
}

func EncodeHow(to *place.Writer, x How) {
	to.Open()
	switch x := x.(type) {
	case HowAsk:
		place.WriteText(to.Name("kind"), "ask")
	case HowInfer:
		place.WriteText(to.Name("kind"), "infer")
	case HowPick:
		place.WriteText(to.Name("kind"), "pick")
		place.WriteText(to.Name("list"), x.List)
	case HowRun:
		place.WriteText(to.Name("kind"), "run")
		EncodeWork(to.Name("work"), x.Work)
	case HowSay:
		place.WriteText(to.Name("kind"), "say")
		place.WriteList(EncodePiece)(to.Name("line"), x.Line)
	case HowConfirm:
		place.WriteText(to.Name("kind"), "confirm")
		place.WriteList(EncodePiece)(to.Name("line"), x.Line)
		place.WriteFlag(to.Name("button"), x.Button)
	case HowKnow:
		place.WriteText(to.Name("kind"), "know")
		place.WriteText(to.Name("text"), x.Text)
	case HowGiven:
		place.WriteText(to.Name("kind"), "given")
	case HowWatch:
		place.WriteText(to.Name("kind"), "watch")
	}
	to.Close()
}

func DecodeFact(at place.Place) Fact {
	at.Only(
		"name",
		"about",
		"how",
		"needs",
		"lasts",
		"secret",
		"chosen",
		"optional",
		"unasked",
		"slow",
	)
	other := NewFact("", "", nil)
	return Fact{
		Name:     place.Field(at, "name", place.Text),
		About:    place.Field(at, "about", place.Text),
		How:      place.Field(at, "how", DecodeHow),
		Needs:    place.FieldOr(at, "needs", place.List(place.List(place.List(DecodeNeed))), other.Needs),
		Lasts:    place.FieldOr(at, "lasts", place.Option(place.Nat), other.Lasts),
		Secret:   place.FieldOr(at, "secret", place.Flag, other.Secret),
		Chosen:   place.FieldOr(at, "chosen", place.Flag, other.Chosen),
		Optional: place.FieldOr(at, "optional", place.Option(place.Text), other.Optional),
		Unasked:  place.FieldOr(at, "unasked", place.Flag, other.Unasked),
		Slow:     place.FieldOr(at, "slow", place.Flag, other.Slow),
	}
}

func EncodeFact(to *place.Writer, x Fact) {
	to.Open()
	place.WriteText(to.Name("name"), x.Name)
	place.WriteText(to.Name("about"), x.About)
	EncodeHow(to.Name("how"), x.How)
	place.WriteList(place.WriteList(place.WriteList(EncodeNeed)))(to.Name("needs"), x.Needs)
	place.WriteOption(place.WriteInt)(to.Name("lasts"), x.Lasts)
	place.WriteFlag(to.Name("secret"), x.Secret)
	place.WriteFlag(to.Name("chosen"), x.Chosen)
	place.WriteOption(place.WriteText)(to.Name("optional"), x.Optional)
	place.WriteFlag(to.Name("unasked"), x.Unasked)
	place.WriteFlag(to.Name("slow"), x.Slow)
	to.Close()
}

func DecodePace(at place.Place) Pace {
	at.Only("first", "again", "limit", "quiet", "nudges", "watch")
	other := NewPace()
	return Pace{
		First:  place.FieldOr(at, "first", place.Nat, other.First),
		Again:  place.FieldOr(at, "again", place.Nat, other.Again),
		Limit:  place.FieldOr(at, "limit", place.Nat, other.Limit),
		Quiet:  place.FieldOr(at, "quiet", place.Nat, other.Quiet),
		Nudges: place.FieldOr(at, "nudges", place.Nat, other.Nudges),
		Watch:  place.FieldOr(at, "watch", place.Nat, other.Watch),
	}
}

func EncodePace(to *place.Writer, x Pace) {
	to.Open()
	place.WriteInt(to.Name("first"), x.First)
	place.WriteInt(to.Name("again"), x.Again)
	place.WriteInt(to.Name("limit"), x.Limit)
	place.WriteInt(to.Name("quiet"), x.Quiet)
	place.WriteInt(to.Name("nudges"), x.Nudges)
	place.WriteInt(to.Name("watch"), x.Watch)
	to.Close()
}

func DecodeWording(at place.Place) Wording {
	at.Only("fact", "line", "wait", "done", "unsure", "blank")
	other := NewWording("")
	return Wording{
		Fact:   place.Field(at, "fact", place.Text),
		Line:   place.FieldOr(at, "line", place.List(DecodePiece), other.Line),
		Wait:   place.FieldOr(at, "wait", place.List(DecodePiece), other.Wait),
		Done:   place.FieldOr(at, "done", place.List(DecodePiece), other.Done),
		Unsure: place.FieldOr(at, "unsure", place.List(DecodePiece), other.Unsure),
		Blank:  place.FieldOr(at, "blank", place.Option(place.Text), other.Blank),
	}
}

func EncodeWording(to *place.Writer, x Wording) {
	to.Open()
	place.WriteText(to.Name("fact"), x.Fact)
	place.WriteList(EncodePiece)(to.Name("line"), x.Line)
	place.WriteList(EncodePiece)(to.Name("wait"), x.Wait)
	place.WriteList(EncodePiece)(to.Name("done"), x.Done)
	place.WriteList(EncodePiece)(to.Name("unsure"), x.Unsure)
	place.WriteOption(place.WriteText)(to.Name("blank"), x.Blank)
	to.Close()
}

func DecodeTongue(at place.Place) Tongue {
	at.Only("language", "opening", "fillers", "fallback", "lines")
	other := NewTongue("")
	return Tongue{
		Language: place.Field(at, "language", place.Text),
		Opening:  place.FieldOr(at, "opening", place.Text, other.Opening),
		Fillers:  place.FieldOr(at, "fillers", place.List(place.Text), other.Fillers),
		Fallback: place.FieldOr(at, "fallback", place.Text, other.Fallback),
		Lines:    place.FieldOr(at, "lines", place.List(DecodeWording), other.Lines),
	}
}

func EncodeTongue(to *place.Writer, x Tongue) {
	to.Open()
	place.WriteText(to.Name("language"), x.Language)
	place.WriteText(to.Name("opening"), x.Opening)
	place.WriteList(place.WriteText)(to.Name("fillers"), x.Fillers)
	place.WriteText(to.Name("fallback"), x.Fallback)
	place.WriteList(EncodeWording)(to.Name("lines"), x.Lines)
	to.Close()
}

func DecodeAgent(at place.Place) Agent {
	at.Only(
		"role",
		"opening",
		"facts",
		"can",
		"always",
		"guidance",
		"human",
		"bare",
		"pace",
		"fillers",
		"fallback",
		"language",
		"tongues",
	)
	other := NewAgent("", nil)
	return Agent{
		Role:     place.Field(at, "role", place.Text),
		Opening:  place.FieldOr(at, "opening", place.Text, other.Opening),
		Facts:    place.Field(at, "facts", place.List(DecodeFact)),
		Can:      place.FieldOr(at, "can", place.List(place.Text), other.Can),
		Always:   place.FieldOr(at, "always", place.List(place.Text), other.Always),
		Guidance: place.FieldOr(at, "guidance", place.List(place.Text), other.Guidance),
		Human:    place.FieldOr(at, "human", place.Flag, other.Human),
		Bare:     place.FieldOr(at, "bare", place.Flag, other.Bare),
		Pace:     place.FieldOr(at, "pace", DecodePace, other.Pace),
		Fillers:  place.FieldOr(at, "fillers", place.List(place.Text), other.Fillers),
		Fallback: place.FieldOr(at, "fallback", place.Text, other.Fallback),
		Language: place.FieldOr(at, "language", place.Option(place.Text), other.Language),
		Tongues:  place.FieldOr(at, "tongues", place.List(DecodeTongue), other.Tongues),
	}
}

func EncodeAgent(to *place.Writer, x Agent) {
	to.Open()
	place.WriteText(to.Name("role"), x.Role)
	place.WriteText(to.Name("opening"), x.Opening)
	place.WriteList(EncodeFact)(to.Name("facts"), x.Facts)
	place.WriteList(place.WriteText)(to.Name("can"), x.Can)
	place.WriteList(place.WriteText)(to.Name("always"), x.Always)
	place.WriteList(place.WriteText)(to.Name("guidance"), x.Guidance)
	place.WriteFlag(to.Name("human"), x.Human)
	place.WriteFlag(to.Name("bare"), x.Bare)
	EncodePace(to.Name("pace"), x.Pace)
	place.WriteList(place.WriteText)(to.Name("fillers"), x.Fillers)
	place.WriteText(to.Name("fallback"), x.Fallback)
	place.WriteOption(place.WriteText)(to.Name("language"), x.Language)
	place.WriteList(EncodeTongue)(to.Name("tongues"), x.Tongues)
	to.Close()
}

func DecodeInput(at place.Place) Input {
	at.Only("fact", "value", "trust")
	return Input{
		Fact:  place.Field(at, "fact", place.Text),
		Value: place.Field(at, "value", DecodeValue),
		Trust: place.Field(at, "trust", DecodeTrust),
	}
}

func EncodeInput(to *place.Writer, x Input) {
	to.Open()
	place.WriteText(to.Name("fact"), x.Fact)
	EncodeValue(to.Name("value"), x.Value)
	EncodeTrust(to.Name("trust"), x.Trust)
	to.Close()
}

func DecodeKnown(at place.Place) Known {
	at.Only("fact", "value", "trust", "inputs", "since", "firm", "spent", "turn")
	other := NewKnown("", Value{}, "", 0)
	return Known{
		Fact:   place.Field(at, "fact", place.Text),
		Value:  place.Field(at, "value", DecodeValue),
		Trust:  place.Field(at, "trust", DecodeTrust),
		Inputs: place.FieldOr(at, "inputs", place.List(DecodeInput), other.Inputs),
		Since:  place.Field(at, "since", place.Nat),
		Firm:   place.FieldOr(at, "firm", place.Flag, other.Firm),
		Spent:  place.FieldOr(at, "spent", place.Flag, other.Spent),
		Turn:   place.FieldOr(at, "turn", place.Nat, other.Turn),
	}
}

func EncodeKnown(to *place.Writer, x Known) {
	to.Open()
	place.WriteText(to.Name("fact"), x.Fact)
	EncodeValue(to.Name("value"), x.Value)
	EncodeTrust(to.Name("trust"), x.Trust)
	place.WriteList(EncodeInput)(to.Name("inputs"), x.Inputs)
	place.WriteInt(to.Name("since"), x.Since)
	place.WriteFlag(to.Name("firm"), x.Firm)
	place.WriteFlag(to.Name("spent"), x.Spent)
	place.WriteInt(to.Name("turn"), x.Turn)
	to.Close()
}

func DecodeRun(at place.Place) Run {
	at.Only("id", "fact", "inputs", "roots", "since", "told", "late", "aside", "again", "past")
	other := NewRun(0, "", nil, 0)
	return Run{
		ID:     place.Field(at, "id", place.Nat),
		Fact:   place.Field(at, "fact", place.Text),
		Inputs: place.Field(at, "inputs", place.List(DecodeInput)),
		Roots:  place.FieldOr(at, "roots", place.List(DecodeInput), other.Roots),
		Since:  place.Field(at, "since", place.Nat),
		Told:   place.FieldOr(at, "told", place.Flag, other.Told),
		Late:   place.FieldOr(at, "late", place.Flag, other.Late),
		Aside:  place.FieldOr(at, "aside", place.Flag, other.Aside),
		Again:  place.FieldOr(at, "again", place.Flag, other.Again),
		Past:   place.FieldOr(at, "past", place.Flag, other.Past),
	}
}

func EncodeRun(to *place.Writer, x Run) {
	to.Open()
	place.WriteInt(to.Name("id"), x.ID)
	place.WriteText(to.Name("fact"), x.Fact)
	place.WriteList(EncodeInput)(to.Name("inputs"), x.Inputs)
	place.WriteList(EncodeInput)(to.Name("roots"), x.Roots)
	place.WriteInt(to.Name("since"), x.Since)
	place.WriteFlag(to.Name("told"), x.Told)
	place.WriteFlag(to.Name("late"), x.Late)
	place.WriteFlag(to.Name("aside"), x.Aside)
	place.WriteFlag(to.Name("again"), x.Again)
	place.WriteFlag(to.Name("past"), x.Past)
	to.Close()
}

func DecodeFailure(at place.Place) Failure {
	at.Only(
		"id",
		"fact",
		"inputs",
		"roots",
		"reason",
		"broke",
		"again",
		"aside",
		"free",
		"worded",
		"stale",
	)
	other := NewFailure(0, "", nil, "")
	return Failure{
		ID:     place.Field(at, "id", place.Nat),
		Fact:   place.Field(at, "fact", place.Text),
		Inputs: place.Field(at, "inputs", place.List(DecodeInput)),
		Roots:  place.FieldOr(at, "roots", place.List(DecodeInput), other.Roots),
		Reason: place.Field(at, "reason", place.Text),
		Broke:  place.FieldOr(at, "broke", place.Flag, other.Broke),
		Again:  place.FieldOr(at, "again", place.Flag, other.Again),
		Aside:  place.FieldOr(at, "aside", place.Flag, other.Aside),
		Free:   place.FieldOr(at, "free", place.Flag, other.Free),
		Worded: place.FieldOr(at, "worded", place.Flag, other.Worded),
		Stale:  place.FieldOr(at, "stale", place.List(place.Text), other.Stale),
	}
}

func EncodeFailure(to *place.Writer, x Failure) {
	to.Open()
	place.WriteInt(to.Name("id"), x.ID)
	place.WriteText(to.Name("fact"), x.Fact)
	place.WriteList(EncodeInput)(to.Name("inputs"), x.Inputs)
	place.WriteList(EncodeInput)(to.Name("roots"), x.Roots)
	place.WriteText(to.Name("reason"), x.Reason)
	place.WriteFlag(to.Name("broke"), x.Broke)
	place.WriteFlag(to.Name("again"), x.Again)
	place.WriteFlag(to.Name("aside"), x.Aside)
	place.WriteFlag(to.Name("free"), x.Free)
	place.WriteFlag(to.Name("worded"), x.Worded)
	place.WriteList(place.WriteText)(to.Name("stale"), x.Stale)
	to.Close()
}

func DecodeDeed(at place.Place) Deed {
	at.Only("fact", "inputs", "value", "since")
	return Deed{
		Fact:   place.Field(at, "fact", place.Text),
		Inputs: place.Field(at, "inputs", place.List(DecodeInput)),
		Value:  place.Field(at, "value", DecodeValue),
		Since:  place.Field(at, "since", place.Nat),
	}
}

func EncodeDeed(to *place.Writer, x Deed) {
	to.Open()
	place.WriteText(to.Name("fact"), x.Fact)
	place.WriteList(EncodeInput)(to.Name("inputs"), x.Inputs)
	EncodeValue(to.Name("value"), x.Value)
	place.WriteInt(to.Name("since"), x.Since)
	to.Close()
}

func DecodeSpeaker(at place.Place) Speaker {
	return Speaker(at.OneOf("person", "agent"))
}

func EncodeSpeaker(to *place.Writer, x Speaker) {
	place.WriteText(to, string(x))
}

func DecodeHearing(at place.Place) Hearing {
	return Hearing(at.OneOf("saying", "heard", "cut"))
}

func EncodeHearing(to *place.Writer, x Hearing) {
	place.WriteText(to, string(x))
}

func DecodeTurn(at place.Place) Turn {
	at.Only(
		"id",
		"who",
		"text",
		"plain",
		"hearing",
		"own",
		"line",
		"inputs",
		"roots",
		"core",
		"receipt",
		"seen",
	)
	other := NewTurn("")
	return Turn{
		ID:      place.FieldOr(at, "id", place.Nat, other.ID),
		Who:     place.FieldOr(at, "who", DecodeSpeaker, other.Who),
		Text:    place.Field(at, "text", place.Text),
		Plain:   place.FieldOr(at, "plain", place.Text, other.Plain),
		Hearing: place.FieldOr(at, "hearing", DecodeHearing, other.Hearing),
		Own:     place.FieldOr(at, "own", place.Flag, other.Own),
		Line:    place.FieldOr(at, "line", place.Option(place.Text), other.Line),
		Inputs:  place.FieldOr(at, "inputs", place.List(DecodeInput), other.Inputs),
		Roots:   place.FieldOr(at, "roots", place.List(DecodeInput), other.Roots),
		Core:    place.FieldOr(at, "core", place.Text, other.Core),
		Receipt: place.FieldOr(at, "receipt", place.Flag, other.Receipt),
		Seen:    place.FieldOr(at, "seen", place.Option(place.Nat), other.Seen),
	}
}

func EncodeTurn(to *place.Writer, x Turn) {
	to.Open()
	place.WriteInt(to.Name("id"), x.ID)
	EncodeSpeaker(to.Name("who"), x.Who)
	place.WriteText(to.Name("text"), x.Text)
	place.WriteText(to.Name("plain"), x.Plain)
	EncodeHearing(to.Name("hearing"), x.Hearing)
	place.WriteFlag(to.Name("own"), x.Own)
	place.WriteOption(place.WriteText)(to.Name("line"), x.Line)
	place.WriteList(EncodeInput)(to.Name("inputs"), x.Inputs)
	place.WriteList(EncodeInput)(to.Name("roots"), x.Roots)
	place.WriteText(to.Name("core"), x.Core)
	place.WriteFlag(to.Name("receipt"), x.Receipt)
	place.WriteOption(place.WriteInt)(to.Name("seen"), x.Seen)
	to.Close()
}

func DecodeQuestion(at place.Place) Question {
	at.Only("turn", "text", "fact", "inputs", "roots")
	other := NewQuestion(0, "", "", nil)
	return Question{
		Turn:   place.Field(at, "turn", place.Nat),
		Text:   place.Field(at, "text", place.Text),
		Fact:   place.Field(at, "fact", place.Text),
		Inputs: place.Field(at, "inputs", place.List(DecodeInput)),
		Roots:  place.FieldOr(at, "roots", place.List(DecodeInput), other.Roots),
	}
}

func EncodeQuestion(to *place.Writer, x Question) {
	to.Open()
	place.WriteInt(to.Name("turn"), x.Turn)
	place.WriteText(to.Name("text"), x.Text)
	place.WriteText(to.Name("fact"), x.Fact)
	place.WriteList(EncodeInput)(to.Name("inputs"), x.Inputs)
	place.WriteList(EncodeInput)(to.Name("roots"), x.Roots)
	to.Close()
}

func DecodeNote(at place.Place) Note {
	at.Only("fact", "value", "quote")
	other := NewNote("", Value{})
	return Note{
		Fact:  place.Field(at, "fact", place.Text),
		Value: place.Field(at, "value", DecodeValue),
		Quote: place.FieldOr(at, "quote", place.Text, other.Quote),
	}
}

func EncodeNote(to *place.Writer, x Note) {
	to.Open()
	place.WriteText(to.Name("fact"), x.Fact)
	EncodeValue(to.Name("value"), x.Value)
	place.WriteText(to.Name("quote"), x.Quote)
	to.Close()
}

func DecodeReading(at place.Place) Reading {
	return Reading(at.OneOf("yes", "no", "other"))
}

func EncodeReading(to *place.Writer, x Reading) {
	place.WriteText(to, string(x))
}

func DecodeOmission(at place.Place) Omission {
	at.Only("fact", "quote")
	other := NewOmission("")
	return Omission{
		Fact:  place.Field(at, "fact", place.Text),
		Quote: place.FieldOr(at, "quote", place.Text, other.Quote),
	}
}

func EncodeOmission(to *place.Writer, x Omission) {
	to.Open()
	place.WriteText(to.Name("fact"), x.Fact)
	place.WriteText(to.Name("quote"), x.Quote)
	to.Close()
}

func DecodeExchange(at place.Place) Exchange {
	at.Only("question", "reply", "without")
	other := NewExchange("", "")
	return Exchange{
		Question: place.Field(at, "question", place.Text),
		Reply:    place.Field(at, "reply", place.Text),
		Without:  place.FieldOr(at, "without", place.List(place.Text), other.Without),
	}
}

func EncodeExchange(to *place.Writer, x Exchange) {
	to.Open()
	place.WriteText(to.Name("question"), x.Question)
	place.WriteText(to.Name("reply"), x.Reply)
	place.WriteList(place.WriteText)(to.Name("without"), x.Without)
	to.Close()
}

func DecodeSuppose(at place.Place) Suppose {
	at.Only("fact", "given")
	return Suppose{
		Fact:  place.Field(at, "fact", place.Text),
		Given: place.Field(at, "given", place.List(DecodeNote)),
	}
}

func EncodeSuppose(to *place.Writer, x Suppose) {
	to.Open()
	place.WriteText(to.Name("fact"), x.Fact)
	place.WriteList(EncodeNote)(to.Name("given"), x.Given)
	to.Close()
}

func DecodeNotes(at place.Place) Notes {
	at.Only("facts", "want", "drop", "asked", "without", "suppose", "wait", "human", "bye", "faults")
	other := NewNotes()
	return Notes{
		Facts:   place.FieldOr(at, "facts", place.List(DecodeNote), other.Facts),
		Want:    place.FieldOr(at, "want", place.List(place.Text), other.Want),
		Drop:    place.FieldOr(at, "drop", place.List(place.Text), other.Drop),
		Asked:   place.FieldOr(at, "asked", place.List(place.Text), other.Asked),
		Without: place.FieldOr(at, "without", place.List(DecodeOmission), other.Without),
		Suppose: place.FieldOr(at, "suppose", place.List(DecodeSuppose), other.Suppose),
		Wait:    place.FieldOr(at, "wait", place.Flag, other.Wait),
		Human:   place.FieldOr(at, "human", place.Flag, other.Human),
		Bye:     place.FieldOr(at, "bye", place.Option(place.Text), other.Bye),
		Faults:  place.FieldOr(at, "faults", place.List(place.Text), other.Faults),
	}
}

func EncodeNotes(to *place.Writer, x Notes) {
	to.Open()
	place.WriteList(EncodeNote)(to.Name("facts"), x.Facts)
	place.WriteList(place.WriteText)(to.Name("want"), x.Want)
	place.WriteList(place.WriteText)(to.Name("drop"), x.Drop)
	place.WriteList(place.WriteText)(to.Name("asked"), x.Asked)
	place.WriteList(EncodeOmission)(to.Name("without"), x.Without)
	place.WriteList(EncodeSuppose)(to.Name("suppose"), x.Suppose)
	place.WriteFlag(to.Name("wait"), x.Wait)
	place.WriteFlag(to.Name("human"), x.Human)
	place.WriteOption(place.WriteText)(to.Name("bye"), x.Bye)
	place.WriteList(place.WriteText)(to.Name("faults"), x.Faults)
	to.Close()
}

func DecodeThought(at place.Place) Thought {
	at.Only(
		"id",
		"since",
		"guess",
		"draft",
		"question",
		"reading",
		"words",
		"muted",
		"mending",
		"shown",
		"asked",
		"wants",
		"asides",
		"failed",
		"due",
		"parting",
		"vital",
		"noted",
		"notes",
		"finished",
	)
	other := NewThought(0, 0)
	return Thought{
		ID:       place.Field(at, "id", place.Nat),
		Since:    place.Field(at, "since", place.Nat),
		Guess:    place.FieldOr(at, "guess", place.Option(place.Text), other.Guess),
		Draft:    place.FieldOr(at, "draft", place.Text, other.Draft),
		Question: place.FieldOr(at, "question", place.Option(DecodeQuestion), other.Question),
		Reading:  place.FieldOr(at, "reading", place.Option(DecodeReading), other.Reading),
		Words:    place.FieldOr(at, "words", place.Text, other.Words),
		Muted:    place.FieldOr(at, "muted", place.Flag, other.Muted),
		Mending:  place.FieldOr(at, "mending", place.Flag, other.Mending),
		Shown:    place.FieldOr(at, "shown", place.List(place.Text), other.Shown),
		Asked:    place.FieldOr(at, "asked", place.List(place.Text), other.Asked),
		Wants:    place.FieldOr(at, "wants", place.List(place.Text), other.Wants),
		Asides:   place.FieldOr(at, "asides", place.List(place.Text), other.Asides),
		Failed:   place.FieldOr(at, "failed", place.List(place.Nat), other.Failed),
		Due:      place.FieldOr(at, "due", place.Flag, other.Due),
		Parting:  place.FieldOr(at, "parting", place.Flag, other.Parting),
		Vital:    place.FieldOr(at, "vital", place.Flag, other.Vital),
		Noted:    place.FieldOr(at, "noted", place.Flag, other.Noted),
		Notes:    place.FieldOr(at, "notes", place.Option(DecodeNotes), other.Notes),
		Finished: place.FieldOr(at, "finished", place.Flag, other.Finished),
	}
}

func EncodeThought(to *place.Writer, x Thought) {
	to.Open()
	place.WriteInt(to.Name("id"), x.ID)
	place.WriteInt(to.Name("since"), x.Since)
	place.WriteOption(place.WriteText)(to.Name("guess"), x.Guess)
	place.WriteText(to.Name("draft"), x.Draft)
	place.WriteOption(EncodeQuestion)(to.Name("question"), x.Question)
	place.WriteOption(EncodeReading)(to.Name("reading"), x.Reading)
	place.WriteText(to.Name("words"), x.Words)
	place.WriteFlag(to.Name("muted"), x.Muted)
	place.WriteFlag(to.Name("mending"), x.Mending)
	place.WriteList(place.WriteText)(to.Name("shown"), x.Shown)
	place.WriteList(place.WriteText)(to.Name("asked"), x.Asked)
	place.WriteList(place.WriteText)(to.Name("wants"), x.Wants)
	place.WriteList(place.WriteText)(to.Name("asides"), x.Asides)
	place.WriteList(place.WriteInt)(to.Name("failed"), x.Failed)
	place.WriteFlag(to.Name("due"), x.Due)
	place.WriteFlag(to.Name("parting"), x.Parting)
	place.WriteFlag(to.Name("vital"), x.Vital)
	place.WriteFlag(to.Name("noted"), x.Noted)
	place.WriteOption(EncodeNotes)(to.Name("notes"), x.Notes)
	place.WriteFlag(to.Name("finished"), x.Finished)
	to.Close()
}

func DecodeLookout(at place.Place) Lookout {
	at.Only("id", "since", "guess", "late", "found")
	other := NewLookout(0, 0)
	return Lookout{
		ID:    place.Field(at, "id", place.Nat),
		Since: place.Field(at, "since", place.Nat),
		Guess: place.FieldOr(at, "guess", place.Option(place.Text), other.Guess),
		Late:  place.FieldOr(at, "late", place.Flag, other.Late),
		Found: place.FieldOr(at, "found", place.Option(place.List(DecodeNote)), other.Found),
	}
}

func EncodeLookout(to *place.Writer, x Lookout) {
	to.Open()
	place.WriteInt(to.Name("id"), x.ID)
	place.WriteInt(to.Name("since"), x.Since)
	place.WriteOption(place.WriteText)(to.Name("guess"), x.Guess)
	place.WriteFlag(to.Name("late"), x.Late)
	place.WriteOption(place.WriteList(EncodeNote))(to.Name("found"), x.Found)
	to.Close()
}

func DecodeMessage(at place.Place) Message {
	at.Only("who", "text")
	return Message{
		Who:  place.Field(at, "who", DecodeSpeaker),
		Text: place.Field(at, "text", place.Text),
	}
}

func EncodeMessage(to *place.Writer, x Message) {
	to.Open()
	EncodeSpeaker(to.Name("who"), x.Who)
	place.WriteText(to.Name("text"), x.Text)
	to.Close()
}

func DecodePrompt(at place.Place) Prompt {
	at.Only("system", "messages", "situation")
	return Prompt{
		System:    place.Field(at, "system", place.Text),
		Messages:  place.Field(at, "messages", place.List(DecodeMessage)),
		Situation: place.Field(at, "situation", place.Text),
	}
}

func EncodePrompt(to *place.Writer, x Prompt) {
	to.Open()
	place.WriteText(to.Name("system"), x.System)
	place.WriteList(EncodeMessage)(to.Name("messages"), x.Messages)
	place.WriteText(to.Name("situation"), x.Situation)
	to.Close()
}

func DecodeEffect(at place.Place) Effect {
	switch at.Kind(
		"think",
		"watch",
		"missed",
		"forget",
		"say",
		"close",
		"hush",
		"run",
		"wake",
		"handoff",
		"leave",
	) {
	case "think":
		at.Only("kind", "id", "prompt", "exchange")
		return EffectThink{
			ID:       place.Field(at, "id", place.Nat),
			Prompt:   place.Field(at, "prompt", DecodePrompt),
			Exchange: place.Field(at, "exchange", place.Option(DecodeExchange)),
		}
	case "watch":
		at.Only("kind", "id", "exchange")
		return EffectWatch{
			ID:       place.Field(at, "id", place.Nat),
			Exchange: place.Field(at, "exchange", DecodeExchange),
		}
	case "missed":
		at.Only("kind", "id")
		return EffectMissed{ID: place.Field(at, "id", place.Nat)}
	case "forget":
		at.Only("kind", "id")
		return EffectForget{ID: place.Field(at, "id", place.Nat)}
	case "say":
		at.Only("kind", "id", "text")
		return EffectSay{
			ID:   place.Field(at, "id", place.Nat),
			Text: place.Field(at, "text", place.Text),
		}
	case "close":
		at.Only("kind", "id")
		return EffectClose{ID: place.Field(at, "id", place.Nat)}
	case "hush":
		at.Only("kind")
		return EffectHush{}
	case "run":
		at.Only("kind", "id", "fact", "inputs")
		return EffectRun{
			ID:     place.Field(at, "id", place.Nat),
			Fact:   place.Field(at, "fact", place.Text),
			Inputs: place.Field(at, "inputs", place.List(DecodeInput)),
		}
	case "wake":
		at.Only("kind", "time")
		return EffectWake{Time: place.Field(at, "time", place.Nat)}
	case "handoff":
		at.Only("kind", "reason")
		return EffectHandoff{Reason: place.Field(at, "reason", place.Text)}
	case "leave":
		at.Only("kind")
		return EffectLeave{}
	}
	return nil
}

func EncodeEffect(to *place.Writer, x Effect) {
	to.Open()
	switch x := x.(type) {
	case EffectThink:
		place.WriteText(to.Name("kind"), "think")
		place.WriteInt(to.Name("id"), x.ID)
		EncodePrompt(to.Name("prompt"), x.Prompt)
		place.WriteOption(EncodeExchange)(to.Name("exchange"), x.Exchange)
	case EffectWatch:
		place.WriteText(to.Name("kind"), "watch")
		place.WriteInt(to.Name("id"), x.ID)
		EncodeExchange(to.Name("exchange"), x.Exchange)
	case EffectMissed:
		place.WriteText(to.Name("kind"), "missed")
		place.WriteInt(to.Name("id"), x.ID)
	case EffectForget:
		place.WriteText(to.Name("kind"), "forget")
		place.WriteInt(to.Name("id"), x.ID)
	case EffectSay:
		place.WriteText(to.Name("kind"), "say")
		place.WriteInt(to.Name("id"), x.ID)
		place.WriteText(to.Name("text"), x.Text)
	case EffectClose:
		place.WriteText(to.Name("kind"), "close")
		place.WriteInt(to.Name("id"), x.ID)
	case EffectHush:
		place.WriteText(to.Name("kind"), "hush")
	case EffectRun:
		place.WriteText(to.Name("kind"), "run")
		place.WriteInt(to.Name("id"), x.ID)
		place.WriteText(to.Name("fact"), x.Fact)
		place.WriteList(EncodeInput)(to.Name("inputs"), x.Inputs)
	case EffectWake:
		place.WriteText(to.Name("kind"), "wake")
		place.WriteInt(to.Name("time"), x.Time)
	case EffectHandoff:
		place.WriteText(to.Name("kind"), "handoff")
		place.WriteText(to.Name("reason"), x.Reason)
	case EffectLeave:
		place.WriteText(to.Name("kind"), "leave")
	}
	to.Close()
}

func DecodeAside(at place.Place) Aside {
	at.Only("fact", "inputs", "text", "turn")
	other := NewAside("", nil, "")
	return Aside{
		Fact:   place.Field(at, "fact", place.Text),
		Inputs: place.Field(at, "inputs", place.List(DecodeInput)),
		Text:   place.Field(at, "text", place.Text),
		Turn:   place.FieldOr(at, "turn", place.Option(place.Nat), other.Turn),
	}
}

func EncodeAside(to *place.Writer, x Aside) {
	to.Open()
	place.WriteText(to.Name("fact"), x.Fact)
	place.WriteList(EncodeInput)(to.Name("inputs"), x.Inputs)
	place.WriteText(to.Name("text"), x.Text)
	place.WriteOption(place.WriteInt)(to.Name("turn"), x.Turn)
	to.Close()
}

func DecodeAdmission(at place.Place) Admission {
	at.Only("run", "turn")
	return Admission{
		Run:  place.Field(at, "run", place.Nat),
		Turn: place.Field(at, "turn", place.Nat),
	}
}

func EncodeAdmission(to *place.Writer, x Admission) {
	to.Open()
	place.WriteInt(to.Name("run"), x.Run)
	place.WriteInt(to.Name("turn"), x.Turn)
	to.Close()
}

func DecodeRepeat(at place.Place) Repeat {
	at.Only("fact", "since")
	return Repeat{
		Fact:  place.Field(at, "fact", place.Text),
		Since: place.Field(at, "since", place.Nat),
	}
}

func EncodeRepeat(to *place.Writer, x Repeat) {
	to.Open()
	place.WriteText(to.Name("fact"), x.Fact)
	place.WriteInt(to.Name("since"), x.Since)
	to.Close()
}

func DecodeState(at place.Place) State {
	at.Only(
		"known",
		"wants",
		"leaning",
		"runs",
		"failures",
		"admitted",
		"deeds",
		"asides",
		"talk",
		"hidden",
		"receipts",
		"question",
		"asked",
		"declined",
		"thought",
		"lookouts",
		"news",
		"unread",
		"settled",
		"offered",
		"latest",
		"due",
		"refused",
		"extra",
		"calls",
		"lost",
		"person",
		"owed",
		"unanswered",
		"urged",
		"agreed",
		"vain",
		"fillers",
		"filled",
		"missed",
		"quiet",
		"patient",
		"recheck",
		"sought",
		"begged",
		"waived",
		"hints",
		"repeats",
		"rechecks",
		"lacked",
		"nudged",
		"lull",
		"leaving",
		"gone",
		"over",
		"nextId",
		"out",
	)
	other := NewState()
	return State{
		Known:      place.FieldOr(at, "known", place.List(DecodeKnown), other.Known),
		Wants:      place.FieldOr(at, "wants", place.List(place.Text), other.Wants),
		Leaning:    place.FieldOr(at, "leaning", place.List(place.Text), other.Leaning),
		Runs:       place.FieldOr(at, "runs", place.List(DecodeRun), other.Runs),
		Failures:   place.FieldOr(at, "failures", place.List(DecodeFailure), other.Failures),
		Admitted:   place.FieldOr(at, "admitted", place.List(DecodeAdmission), other.Admitted),
		Deeds:      place.FieldOr(at, "deeds", place.List(DecodeDeed), other.Deeds),
		Asides:     place.FieldOr(at, "asides", place.List(DecodeAside), other.Asides),
		Talk:       place.FieldOr(at, "talk", place.List(DecodeTurn), other.Talk),
		Hidden:     place.FieldOr(at, "hidden", place.List(place.Nat), other.Hidden),
		Receipts:   place.FieldOr(at, "receipts", place.List(DecodeTurn), other.Receipts),
		Question:   place.FieldOr(at, "question", place.Option(DecodeQuestion), other.Question),
		Asked:      place.FieldOr(at, "asked", place.List(DecodeQuestion), other.Asked),
		Declined:   place.FieldOr(at, "declined", place.List(DecodeQuestion), other.Declined),
		Thought:    place.FieldOr(at, "thought", place.Option(DecodeThought), other.Thought),
		Lookouts:   place.FieldOr(at, "lookouts", place.List(DecodeLookout), other.Lookouts),
		News:       place.FieldOr(at, "news", place.Flag, other.News),
		Unread:     place.FieldOr(at, "unread", place.Flag, other.Unread),
		Settled:    place.FieldOr(at, "settled", place.Flag, other.Settled),
		Offered:    place.FieldOr(at, "offered", place.List(place.Text), other.Offered),
		Latest:     place.FieldOr(at, "latest", place.Nat, other.Latest),
		Due:        place.FieldOr(at, "due", place.Flag, other.Due),
		Refused:    place.FieldOr(at, "refused", place.List(place.Text), other.Refused),
		Extra:      place.FieldOr(at, "extra", place.Nat, other.Extra),
		Calls:      place.FieldOr(at, "calls", place.Nat, other.Calls),
		Lost:       place.FieldOr(at, "lost", place.Nat, other.Lost),
		Person:     place.FieldOr(at, "person", place.Flag, other.Person),
		Owed:       place.FieldOr(at, "owed", place.Option(place.Nat), other.Owed),
		Unanswered: place.FieldOr(at, "unanswered", place.Flag, other.Unanswered),
		Urged:      place.FieldOr(at, "urged", place.Flag, other.Urged),
		Agreed:     place.FieldOr(at, "agreed", place.Option(place.Text), other.Agreed),
		Vain:       place.FieldOr(at, "vain", place.Flag, other.Vain),
		Fillers:    place.FieldOr(at, "fillers", place.Nat, other.Fillers),
		Filled:     place.FieldOr(at, "filled", place.Nat, other.Filled),
		Missed:     place.FieldOr(at, "missed", place.Nat, other.Missed),
		Quiet:      place.FieldOr(at, "quiet", place.Option(place.Nat), other.Quiet),
		Patient:    place.FieldOr(at, "patient", place.Flag, other.Patient),
		Recheck:    place.FieldOr(at, "recheck", place.List(DecodeInput), other.Recheck),
		Sought:     place.FieldOr(at, "sought", place.List(place.Text), other.Sought),
		Begged:     place.FieldOr(at, "begged", place.List(place.Text), other.Begged),
		Waived:     place.FieldOr(at, "waived", place.List(place.Text), other.Waived),
		Hints:      place.FieldOr(at, "hints", place.List(DecodeNote), other.Hints),
		Repeats:    place.FieldOr(at, "repeats", place.List(DecodeRepeat), other.Repeats),
		Rechecks:   place.FieldOr(at, "rechecks", place.Nat, other.Rechecks),
		Lacked:     place.FieldOr(at, "lacked", place.List(place.Text), other.Lacked),
		Nudged:     place.FieldOr(at, "nudged", place.Nat, other.Nudged),
		Lull:       place.FieldOr(at, "lull", place.Flag, other.Lull),
		Leaving:    place.FieldOr(at, "leaving", place.Flag, other.Leaving),
		Gone:       place.FieldOr(at, "gone", place.Option(place.Nat), other.Gone),
		Over:       place.FieldOr(at, "over", place.Flag, other.Over),
		NextID:     place.FieldOr(at, "nextId", place.Nat, other.NextID),
		Out:        place.FieldOr(at, "out", place.List(DecodeEffect), other.Out),
	}
}

func EncodeState(to *place.Writer, x State) {
	to.Open()
	place.WriteList(EncodeKnown)(to.Name("known"), x.Known)
	place.WriteList(place.WriteText)(to.Name("wants"), x.Wants)
	place.WriteList(place.WriteText)(to.Name("leaning"), x.Leaning)
	place.WriteList(EncodeRun)(to.Name("runs"), x.Runs)
	place.WriteList(EncodeFailure)(to.Name("failures"), x.Failures)
	place.WriteList(EncodeAdmission)(to.Name("admitted"), x.Admitted)
	place.WriteList(EncodeDeed)(to.Name("deeds"), x.Deeds)
	place.WriteList(EncodeAside)(to.Name("asides"), x.Asides)
	place.WriteList(EncodeTurn)(to.Name("talk"), x.Talk)
	place.WriteList(place.WriteInt)(to.Name("hidden"), x.Hidden)
	place.WriteList(EncodeTurn)(to.Name("receipts"), x.Receipts)
	place.WriteOption(EncodeQuestion)(to.Name("question"), x.Question)
	place.WriteList(EncodeQuestion)(to.Name("asked"), x.Asked)
	place.WriteList(EncodeQuestion)(to.Name("declined"), x.Declined)
	place.WriteOption(EncodeThought)(to.Name("thought"), x.Thought)
	place.WriteList(EncodeLookout)(to.Name("lookouts"), x.Lookouts)
	place.WriteFlag(to.Name("news"), x.News)
	place.WriteFlag(to.Name("unread"), x.Unread)
	place.WriteFlag(to.Name("settled"), x.Settled)
	place.WriteList(place.WriteText)(to.Name("offered"), x.Offered)
	place.WriteInt(to.Name("latest"), x.Latest)
	place.WriteFlag(to.Name("due"), x.Due)
	place.WriteList(place.WriteText)(to.Name("refused"), x.Refused)
	place.WriteInt(to.Name("extra"), x.Extra)
	place.WriteInt(to.Name("calls"), x.Calls)
	place.WriteInt(to.Name("lost"), x.Lost)
	place.WriteFlag(to.Name("person"), x.Person)
	place.WriteOption(place.WriteInt)(to.Name("owed"), x.Owed)
	place.WriteFlag(to.Name("unanswered"), x.Unanswered)
	place.WriteFlag(to.Name("urged"), x.Urged)
	place.WriteOption(place.WriteText)(to.Name("agreed"), x.Agreed)
	place.WriteFlag(to.Name("vain"), x.Vain)
	place.WriteInt(to.Name("fillers"), x.Fillers)
	place.WriteInt(to.Name("filled"), x.Filled)
	place.WriteInt(to.Name("missed"), x.Missed)
	place.WriteOption(place.WriteInt)(to.Name("quiet"), x.Quiet)
	place.WriteFlag(to.Name("patient"), x.Patient)
	place.WriteList(EncodeInput)(to.Name("recheck"), x.Recheck)
	place.WriteList(place.WriteText)(to.Name("sought"), x.Sought)
	place.WriteList(place.WriteText)(to.Name("begged"), x.Begged)
	place.WriteList(place.WriteText)(to.Name("waived"), x.Waived)
	place.WriteList(EncodeNote)(to.Name("hints"), x.Hints)
	place.WriteList(EncodeRepeat)(to.Name("repeats"), x.Repeats)
	place.WriteInt(to.Name("rechecks"), x.Rechecks)
	place.WriteList(place.WriteText)(to.Name("lacked"), x.Lacked)
	place.WriteInt(to.Name("nudged"), x.Nudged)
	place.WriteFlag(to.Name("lull"), x.Lull)
	place.WriteFlag(to.Name("leaving"), x.Leaving)
	place.WriteOption(place.WriteInt)(to.Name("gone"), x.Gone)
	place.WriteFlag(to.Name("over"), x.Over)
	place.WriteInt(to.Name("nextId"), x.NextID)
	place.WriteList(EncodeEffect)(to.Name("out"), x.Out)
	to.Close()
}

func DecodeOutcome(at place.Place) Outcome {
	switch at.Kind("ok", "no", "broke") {
	case "ok":
		at.Only("kind", "value")
		return OutcomeOk{Value: place.Field(at, "value", DecodeValue)}
	case "no":
		at.Only("kind", "reason", "tell", "stale", "free")
		return OutcomeNo{
			Reason: place.Field(at, "reason", place.Text),
			Tell:   place.Field(at, "tell", place.Text),
			Stale:  place.Field(at, "stale", place.List(place.Text)),
			Free:   place.Field(at, "free", place.Flag),
		}
	case "broke":
		at.Only("kind", "reason")
		return OutcomeBroke{Reason: place.Field(at, "reason", place.Text)}
	}
	return nil
}

func EncodeOutcome(to *place.Writer, x Outcome) {
	to.Open()
	switch x := x.(type) {
	case OutcomeOk:
		place.WriteText(to.Name("kind"), "ok")
		EncodeValue(to.Name("value"), x.Value)
	case OutcomeNo:
		place.WriteText(to.Name("kind"), "no")
		place.WriteText(to.Name("reason"), x.Reason)
		place.WriteText(to.Name("tell"), x.Tell)
		place.WriteList(place.WriteText)(to.Name("stale"), x.Stale)
		place.WriteFlag(to.Name("free"), x.Free)
	case OutcomeBroke:
		place.WriteText(to.Name("kind"), "broke")
		place.WriteText(to.Name("reason"), x.Reason)
	}
	to.Close()
}

func DecodeEvent(at place.Place) Event {
	switch at.Kind(
		"begin",
		"speaking",
		"maybe",
		"said",
		"pressed",
		"heard",
		"cut",
		"spoke",
		"read",
		"noted",
		"sensed",
		"thought",
		"lost",
		"ran",
		"told",
		"finish",
		"gone",
		"resumed",
		"tick",
	) {
	case "begin":
		at.Only("kind")
		return EventBegin{}
	case "speaking":
		at.Only("kind")
		return EventSpeaking{}
	case "maybe":
		at.Only("kind", "text", "plain")
		return EventMaybe{
			Text:  place.Field(at, "text", place.Text),
			Plain: place.Field(at, "plain", place.Text),
		}
	case "said":
		at.Only("kind", "text", "plain", "seen")
		return EventSaid{
			Text:  place.Field(at, "text", place.Text),
			Plain: place.Field(at, "plain", place.Text),
			Seen:  place.Field(at, "seen", place.Option(place.Nat)),
		}
	case "pressed":
		at.Only("kind", "yes", "turn")
		return EventPressed{
			Yes:  place.Field(at, "yes", place.Flag),
			Turn: place.Field(at, "turn", place.Nat),
		}
	case "heard":
		at.Only("kind", "id")
		return EventHeard{ID: place.Field(at, "id", place.Nat)}
	case "cut":
		at.Only("kind", "id", "text")
		return EventCut{
			ID:   place.Field(at, "id", place.Nat),
			Text: place.Field(at, "text", place.Text),
		}
	case "spoke":
		at.Only("kind", "call", "text")
		return EventSpoke{
			Call: place.Field(at, "call", place.Nat),
			Text: place.Field(at, "text", place.Text),
		}
	case "read":
		at.Only("kind", "call", "reading")
		return EventRead{
			Call:    place.Field(at, "call", place.Nat),
			Reading: place.Field(at, "reading", DecodeReading),
		}
	case "noted":
		at.Only("kind", "call", "notes")
		return EventNoted{
			Call:  place.Field(at, "call", place.Nat),
			Notes: place.Field(at, "notes", DecodeNotes),
		}
	case "sensed":
		at.Only("kind", "lookout", "found")
		return EventSensed{
			Lookout: place.Field(at, "lookout", place.Nat),
			Found:   place.Field(at, "found", place.List(DecodeNote)),
		}
	case "thought":
		at.Only("kind", "call")
		return EventThought{Call: place.Field(at, "call", place.Nat)}
	case "lost":
		at.Only("kind", "call", "declined")
		return EventLost{
			Call:     place.Field(at, "call", place.Nat),
			Declined: place.Field(at, "declined", place.Flag),
		}
	case "ran":
		at.Only("kind", "run", "outcome")
		return EventRan{
			Run:     place.Field(at, "run", place.Nat),
			Outcome: place.Field(at, "outcome", DecodeOutcome),
		}
	case "told":
		at.Only("kind", "fact", "value")
		return EventTold{
			Fact:  place.Field(at, "fact", place.Text),
			Value: place.Field(at, "value", place.Option(DecodeValue)),
		}
	case "finish":
		at.Only("kind", "text")
		return EventFinish{Text: place.Field(at, "text", place.Text)}
	case "gone":
		at.Only("kind", "atOnce")
		return EventGone{AtOnce: place.Field(at, "atOnce", place.Flag)}
	case "resumed":
		at.Only("kind")
		return EventResumed{}
	case "tick":
		at.Only("kind")
		return EventTick{}
	}
	return nil
}

func EncodeEvent(to *place.Writer, x Event) {
	to.Open()
	switch x := x.(type) {
	case EventBegin:
		place.WriteText(to.Name("kind"), "begin")
	case EventSpeaking:
		place.WriteText(to.Name("kind"), "speaking")
	case EventMaybe:
		place.WriteText(to.Name("kind"), "maybe")
		place.WriteText(to.Name("text"), x.Text)
		place.WriteText(to.Name("plain"), x.Plain)
	case EventSaid:
		place.WriteText(to.Name("kind"), "said")
		place.WriteText(to.Name("text"), x.Text)
		place.WriteText(to.Name("plain"), x.Plain)
		place.WriteOption(place.WriteInt)(to.Name("seen"), x.Seen)
	case EventPressed:
		place.WriteText(to.Name("kind"), "pressed")
		place.WriteFlag(to.Name("yes"), x.Yes)
		place.WriteInt(to.Name("turn"), x.Turn)
	case EventHeard:
		place.WriteText(to.Name("kind"), "heard")
		place.WriteInt(to.Name("id"), x.ID)
	case EventCut:
		place.WriteText(to.Name("kind"), "cut")
		place.WriteInt(to.Name("id"), x.ID)
		place.WriteText(to.Name("text"), x.Text)
	case EventSpoke:
		place.WriteText(to.Name("kind"), "spoke")
		place.WriteInt(to.Name("call"), x.Call)
		place.WriteText(to.Name("text"), x.Text)
	case EventRead:
		place.WriteText(to.Name("kind"), "read")
		place.WriteInt(to.Name("call"), x.Call)
		EncodeReading(to.Name("reading"), x.Reading)
	case EventNoted:
		place.WriteText(to.Name("kind"), "noted")
		place.WriteInt(to.Name("call"), x.Call)
		EncodeNotes(to.Name("notes"), x.Notes)
	case EventSensed:
		place.WriteText(to.Name("kind"), "sensed")
		place.WriteInt(to.Name("lookout"), x.Lookout)
		place.WriteList(EncodeNote)(to.Name("found"), x.Found)
	case EventThought:
		place.WriteText(to.Name("kind"), "thought")
		place.WriteInt(to.Name("call"), x.Call)
	case EventLost:
		place.WriteText(to.Name("kind"), "lost")
		place.WriteInt(to.Name("call"), x.Call)
		place.WriteFlag(to.Name("declined"), x.Declined)
	case EventRan:
		place.WriteText(to.Name("kind"), "ran")
		place.WriteInt(to.Name("run"), x.Run)
		EncodeOutcome(to.Name("outcome"), x.Outcome)
	case EventTold:
		place.WriteText(to.Name("kind"), "told")
		place.WriteText(to.Name("fact"), x.Fact)
		place.WriteOption(EncodeValue)(to.Name("value"), x.Value)
	case EventFinish:
		place.WriteText(to.Name("kind"), "finish")
		place.WriteText(to.Name("text"), x.Text)
	case EventGone:
		place.WriteText(to.Name("kind"), "gone")
		place.WriteFlag(to.Name("atOnce"), x.AtOnce)
	case EventResumed:
		place.WriteText(to.Name("kind"), "resumed")
	case EventTick:
		place.WriteText(to.Name("kind"), "tick")
	}
	to.Close()
}
