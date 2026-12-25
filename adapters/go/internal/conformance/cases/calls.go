// Code generated from core/ by `lake exe render`. DO NOT EDIT.

package cases

import (
	. "github.com/decorumhq/decorum/adapters/go/internal/core"
	"github.com/decorumhq/decorum/adapters/go/internal/place"
)

// Calls has every function that a recording can call. The place is the list of arguments.
var Calls = map[string]func(at place.Place, to *place.Writer){
	"Text.codes": func(at place.Place, to *place.Writer) {
		place.WriteList(place.WriteInt)(to, TextCodes(place.Item(at, 0, place.Text)))
	},
	"Text.wordBlocks":      func(at place.Place, to *place.Writer) { place.WriteText(to, TextWordBlocks) },
	"Text.wordKinds":       func(at place.Place, to *place.Writer) { place.WriteText(to, TextWordKinds) },
	"Text.breakBlocks":     func(at place.Place, to *place.Writer) { place.WriteText(to, TextBreakBlocks) },
	"Text.breakKinds":      func(at place.Place, to *place.Writer) { place.WriteText(to, TextBreakKinds) },
	"Text.decomposedTable": func(at place.Place, to *place.Writer) { place.WriteText(to, TextDecomposedTable) },
	"Text.decomposedParts": func(at place.Place, to *place.Writer) { place.WriteText(to, TextDecomposedParts) },
	"Text.pairedTable":     func(at place.Place, to *place.Writer) { place.WriteText(to, TextPairedTable) },
	"Text.pairedParts":     func(at place.Place, to *place.Writer) { place.WriteText(to, TextPairedParts) },
	"Text.smallTable":      func(at place.Place, to *place.Writer) { place.WriteText(to, TextSmallTable) },
	"Text.orderTable":      func(at place.Place, to *place.Writer) { place.WriteText(to, TextOrderTable) },
	"Text.lower":           func(at place.Place, to *place.Writer) { place.WriteText(to, TextLower(place.Item(at, 0, place.Text))) },
	"Text.strip":           func(at place.Place, to *place.Writer) { place.WriteText(to, TextStrip(place.Item(at, 0, place.Text))) },
	"Text.oneLine": func(at place.Place, to *place.Writer) {
		place.WriteText(to, TextOneLine(place.Item(at, 0, place.Text)))
	},
	"Text.normal": func(at place.Place, to *place.Writer) {
		place.WriteText(to, TextNormalOf(place.Item(at, 0, place.Text)))
	},
	"Text.plain": func(at place.Place, to *place.Writer) { place.WriteText(to, TextPlain(place.Item(at, 0, place.Text))) },
	"Text.characters": func(at place.Place, to *place.Writer) {
		place.WriteList(place.WriteText)(to, TextCharactersOf(place.Item(at, 0, place.Text)))
	},
	"Text.upTo": func(at place.Place, to *place.Writer) {
		place.WriteText(to, TextUpTo(place.Item(at, 0, place.Text), place.Item(at, 1, place.Text)))
	},
	"Text.isName": func(at place.Place, to *place.Writer) { place.WriteFlag(to, TextIsName(place.Item(at, 0, place.Text))) },
	"Text.either": func(at place.Place, to *place.Writer) {
		place.WriteText(to, TextEither(place.Item(at, 0, place.List(place.Text))))
	},
	"Text.spacedOnce": func(at place.Place, to *place.Writer) {
		place.WriteText(to, TextSpacedOnce(place.Item(at, 0, place.Text)))
	},
	"Text.oneWord": func(at place.Place, to *place.Writer) {
		place.WriteText(to, TextOneWord(place.Item(at, 0, place.Text)))
	},
	"digitsOf":    func(at place.Place, to *place.Writer) { place.WriteInt(to, DigitsOf(place.Item(at, 0, place.Text))) },
	"Json.text":   func(at place.Place, to *place.Writer) { place.WriteText(to, JSONText(place.Item(at, 0, DecodeJSON))) },
	"Json.sorted": func(at place.Place, to *place.Writer) { place.WriteText(to, JSONSorted(place.Item(at, 0, DecodeJSON))) },
	"Json.same": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, JSONSame(place.Item(at, 0, DecodeJSON), place.Item(at, 1, DecodeJSON)))
	},
	"Json.fields": func(at place.Place, to *place.Writer) {
		place.WriteList(place.WritePair(place.WriteText, EncodeJSON))(to, JSONFields(place.Item(at, 0, DecodeJSON)))
	},
	"Json.get": func(at place.Place, to *place.Writer) {
		place.WriteOption(EncodeJSON)(to, JSONGet(place.Item(at, 0, DecodeJSON), place.Item(at, 1, place.Text)))
	},
	"Json.items": func(at place.Place, to *place.Writer) {
		place.WriteList(EncodeJSON)(to, JSONItems(place.Item(at, 0, DecodeJSON)))
	},
	"Json.isList": func(at place.Place, to *place.Writer) { place.WriteFlag(to, JSONIsList(place.Item(at, 0, DecodeJSON))) },
	"Json.isObject": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, JSONIsObject(place.Item(at, 0, DecodeJSON)))
	},
	"Json.asText": func(at place.Place, to *place.Writer) {
		place.WriteOption(place.WriteText)(to, JSONAsText(place.Item(at, 0, DecodeJSON)))
	},
	"Json.asBool": func(at place.Place, to *place.Writer) {
		place.WriteOption(place.WriteFlag)(to, JSONAsBool(place.Item(at, 0, DecodeJSON)))
	},
	"Json.fixed": func(at place.Place, to *place.Writer) {
		place.WriteOption(place.WriteInt)(to, JSONFixed(place.Item(at, 0, DecodeJSON)))
	},
	"Json.asInt": func(at place.Place, to *place.Writer) {
		place.WriteOption(place.WriteInt)(to, JSONAsInt(place.Item(at, 0, DecodeJSON)))
	},
	"Json.number": func(at place.Place, to *place.Writer) { place.WriteText(to, JSONNumber(place.Item(at, 0, place.Text))) },
	"Json.ofInt":  func(at place.Place, to *place.Writer) { EncodeJSON(to, JSONOfInt(place.Item(at, 0, place.Int))) },
	"Json.twice": func(at place.Place, to *place.Writer) {
		place.WriteOption(place.WriteText)(to, JSONTwice(place.Item(at, 0, DecodeJSON)))
	},
	"Json.fits": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, JSONFits(place.Item(at, 0, DecodeJSON), place.Item(at, 1, place.Option(DecodeJSON))))
	},
	"Moment.fault": func(at place.Place, to *place.Writer) {
		place.WriteText(to, MomentFault(place.Item(at, 0, place.Text)))
	},
	"Locale.localeTable":  func(at place.Place, to *place.Writer) { place.WriteText(to, LocaleLocaleTable) },
	"Locale.weekdayTable": func(at place.Place, to *place.Writer) { place.WriteText(to, LocaleWeekdayTable) },
	"Locale.monthTable":   func(at place.Place, to *place.Writer) { place.WriteText(to, LocaleMonthTable) },
	"Locale.patternTable": func(at place.Place, to *place.Writer) { place.WriteText(to, LocalePatternTable) },
	"Locale.aliasTable":   func(at place.Place, to *place.Writer) { place.WriteText(to, LocaleAliasTable) },
	"Locale.nameTable":    func(at place.Place, to *place.Writer) { place.WriteText(to, LocaleNameTable) },
	"Locale.usual": func(at place.Place, to *place.Writer) {
		place.WriteOption(place.WriteText)(to, LocaleUsual(place.Item(at, 0, place.Text)))
	},
	"Locale.isKnown": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, LocaleIsKnown(place.Item(at, 0, place.Text)))
	},
	"Locale.placeTable": func(at place.Place, to *place.Writer) { place.WriteText(to, LocalePlaceTable) },
	"languageName": func(at place.Place, to *place.Writer) {
		place.WriteText(to, LanguageName(place.Item(at, 0, place.Text)))
	},
	"among": func(at place.Place, to *place.Writer) {
		place.WriteOption(place.WriteText)(to, Among(place.Item(at, 0, place.List(place.Text)), place.Item(at, 1, place.Text)))
	},
	"Item.textIn": func(at place.Place, to *place.Writer) {
		place.WriteText(to, ItemTextIn(place.Item(at, 0, DecodeItem), place.Item(at, 1, place.Option(place.Text))))
	},
	"Value.textIn": func(at place.Place, to *place.Writer) {
		place.WriteText(to, ValueTextIn(place.Item(at, 0, DecodeValue), place.Item(at, 1, place.Option(place.Text))))
	},
	"Value.nothing": func(at place.Place, to *place.Writer) { EncodeValue(to, ValueNothing(place.Item(at, 0, place.Text))) },
	"Value.isNothing": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, ValueIsNothing(place.Item(at, 0, DecodeValue)))
	},
	"Trust.covers": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, TrustCovers(place.Item(at, 0, DecodeTrust), place.Item(at, 1, DecodeTrust)))
	},
	"Test.passes": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, TestPasses(place.Item(at, 0, DecodeTest), place.Item(at, 1, DecodeValue)))
	},
	"Agent.find": func(at place.Place, to *place.Writer) {
		place.WriteOption(EncodeFact)(to, AgentFind(place.Item(at, 0, DecodeAgent), place.Item(at, 1, place.Text)))
	},
	"Fact.allNeeds": func(at place.Place, to *place.Writer) {
		place.WriteList(place.WriteList(place.WriteList(EncodeNeed)))(to, FactAllNeeds(place.Item(at, 0, DecodeFact)))
	},
	"Fact.needed": func(at place.Place, to *place.Writer) {
		place.WriteList(place.WriteText)(to, FactNeeded(place.Item(at, 0, DecodeFact)))
	},
	"Fact.work": func(at place.Place, to *place.Writer) {
		place.WriteOption(EncodeWork)(to, FactWork(place.Item(at, 0, DecodeFact)))
	},
	"Fact.acts": func(at place.Place, to *place.Writer) { place.WriteFlag(to, FactActs(place.Item(at, 0, DecodeFact))) },
	"Fact.away": func(at place.Place, to *place.Writer) { place.WriteFlag(to, FactAway(place.Item(at, 0, DecodeFact))) },
	"Fact.confirms": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, FactConfirms(place.Item(at, 0, DecodeFact)))
	},
	"Fact.button": func(at place.Place, to *place.Writer) { place.WriteFlag(to, FactButton(place.Item(at, 0, DecodeFact))) },
	"Fact.open":   func(at place.Place, to *place.Writer) { place.WriteFlag(to, FactOpen(place.Item(at, 0, DecodeFact))) },
	"Fact.watched": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, FactWatched(place.Item(at, 0, DecodeFact)))
	},
	"Agent.isAct": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, AgentIsAct(place.Item(at, 0, DecodeAgent), place.Item(at, 1, place.Text)))
	},
	"Agent.isAway": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, AgentIsAway(place.Item(at, 0, DecodeAgent), place.Item(at, 1, place.Text)))
	},
	"Agent.isConfirm": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, AgentIsConfirm(place.Item(at, 0, DecodeAgent), place.Item(at, 1, place.Text)))
	},
	"Agent.wantsButton": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, AgentWantsButton(place.Item(at, 0, DecodeAgent), place.Item(at, 1, place.Text)))
	},
	"Agent.isSecret": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, AgentIsSecret(place.Item(at, 0, DecodeAgent), place.Item(at, 1, place.Text)))
	},
	"Turn.answers": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, TurnAnswers(place.Item(at, 0, DecodeTurn), place.Item(at, 1, place.Nat)))
	},
	"look": func(at place.Place, to *place.Writer) {
		place.WriteOption(EncodeKnown)(to, Look(place.Item(at, 0, place.List(DecodeKnown)), place.Item(at, 1, place.Text)))
	},
	"Agent.spoken": func(at place.Place, to *place.Writer) {
		place.WriteOption(place.WriteText)(to, AgentSpoken(place.Item(at, 0, DecodeAgent), place.Item(at, 1, place.List(DecodeKnown))))
	},
	"current": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, Current(place.Item(at, 0, place.List(DecodeInput)), place.Item(at, 1, place.List(DecodeKnown))))
	},
	"Need.holds": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, NeedHolds(place.Item(at, 0, DecodeNeed), place.Item(at, 1, place.List(DecodeKnown))))
	},
	"Fact.ready": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, FactReady(place.Item(at, 0, DecodeFact), place.Item(at, 1, place.List(DecodeKnown))))
	},
	"Need.metBy": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, NeedMetBy(place.Item(at, 0, DecodeNeed), place.Item(at, 1, place.List(DecodeInput))))
	},
	"fill": func(at place.Place, to *place.Writer) {
		place.WriteText(to, Fill(place.Item(at, 0, place.Option(place.Text)), place.Item(at, 1, place.List(DecodePiece)), place.Item(at, 2, place.List(DecodeInput))))
	},
	"missing": func(at place.Place, to *place.Writer) {
		place.WriteList(place.WriteText)(to, Missing(place.Item(at, 0, DecodeAgent), place.Item(at, 1, DecodeState)))
	},
	"mark": func(at place.Place, to *place.Writer) { place.WriteText(to, Mark) },
	"Agent.system": func(at place.Place, to *place.Writer) {
		place.WriteText(to, AgentSystem(place.Item(at, 0, DecodeAgent)))
	},
	"audible": func(at place.Place, to *place.Writer) { place.WriteFlag(to, Audible(place.Item(at, 0, DecodeState))) },
	"settled": func(at place.Place, to *place.Writer) { place.WriteFlag(to, Settled(place.Item(at, 0, DecodeState))) },
	"unheard": func(at place.Place, to *place.Writer) { place.WriteFlag(to, Unheard(place.Item(at, 0, DecodeState))) },
	"urgent": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, Urgent(place.Item(at, 0, DecodeAgent), place.Item(at, 1, place.Text)))
	},
	"pending": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, Pending(place.Item(at, 0, DecodeAgent), place.Item(at, 1, DecodeState)))
	},
	"pause": func(at place.Place, to *place.Writer) { place.WriteInt(to, Pause) },
	"Run.due": func(at place.Place, to *place.Writer) {
		place.WriteInt(to, RunDue(place.Item(at, 0, DecodeRun), place.Item(at, 1, DecodeAgent)))
	},
	"coming": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, Coming(place.Item(at, 0, DecodeAgent), place.Item(at, 1, DecodeState)))
	},
	"owing": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, Owing(place.Item(at, 0, DecodeAgent), place.Item(at, 1, DecodeState)))
	},
	"step": func(at place.Place, to *place.Writer) {
		EncodeState(to, Step(place.Item(at, 0, DecodeAgent), place.Item(at, 1, place.Nat), place.Item(at, 2, DecodeEvent), place.Item(at, 3, DecodeState)))
	},
	"Agent.problems": func(at place.Place, to *place.Writer) {
		place.WriteList(place.WriteText)(to, AgentProblems(place.Item(at, 0, DecodeAgent)))
	},
	"Agent.allProblems": func(at place.Place, to *place.Writer) {
		place.WriteList(place.WriteText)(to, AgentAllProblems(place.Item(at, 0, DecodeAgent)))
	},
	"Operations.not": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsNot(place.Item(at, 0, place.Flag)))
	},
	"Operations.and": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsAnd(place.Item(at, 0, place.Flag), place.Item(at, 1, place.Flag)))
	},
	"Operations.or": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsOr(place.Item(at, 0, place.Flag), place.Item(at, 1, place.Flag)))
	},
	"Operations.eq": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsEq(place.Item(at, 0, place.Nat), place.Item(at, 1, place.Nat)))
	},
	"Operations.eqInt": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsEqInt(place.Item(at, 0, place.Int), place.Item(at, 1, place.Int)))
	},
	"Operations.eqText": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsEqText(place.Item(at, 0, place.Text), place.Item(at, 1, place.Text)))
	},
	"Operations.eqEnum": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsEqEnum(place.Item(at, 0, DecodeTrust), place.Item(at, 1, DecodeTrust)))
	},
	"Operations.eqOption": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsEqOption(place.Item(at, 0, place.Option(place.Text)), place.Item(at, 1, place.Option(place.Text))))
	},
	"Operations.eqList": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsEqList(place.Item(at, 0, place.List(place.Text)), place.Item(at, 1, place.List(place.Text))))
	},
	"Operations.eqPair": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsEqPair(place.Item(at, 0, place.Pair(place.Text, place.Option(place.Nat))), place.Item(at, 1, place.Pair(place.Text, place.Option(place.Nat)))))
	},
	"Operations.eqUnion": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsEqUnion(place.Item(at, 0, DecodeTest), place.Item(at, 1, DecodeTest)))
	},
	"Operations.eqStructure": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsEqStructure(place.Item(at, 0, DecodeNeed), place.Item(at, 1, DecodeNeed)))
	},
	"Operations.ne": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsNe(place.Item(at, 0, place.Nat), place.Item(at, 1, place.Nat)))
	},
	"Operations.neText": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsNeText(place.Item(at, 0, place.Text), place.Item(at, 1, place.Text)))
	},
	"Operations.neOption": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsNeOption(place.Item(at, 0, place.Option(DecodeNeed)), place.Item(at, 1, place.Option(DecodeNeed))))
	},
	"Operations.neList": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsNeList(place.Item(at, 0, place.List(place.Option(place.Int))), place.Item(at, 1, place.List(place.Option(place.Int)))))
	},
	"Operations.lt": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsLt(place.Item(at, 0, place.Nat), place.Item(at, 1, place.Nat)))
	},
	"Operations.ltInt": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsLtInt(place.Item(at, 0, place.Int), place.Item(at, 1, place.Int)))
	},
	"Operations.le": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsLe(place.Item(at, 0, place.Nat), place.Item(at, 1, place.Nat)))
	},
	"Operations.leInt": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsLeInt(place.Item(at, 0, place.Int), place.Item(at, 1, place.Int)))
	},
	"Operations.add": func(at place.Place, to *place.Writer) {
		place.WriteInt(to, OperationsAdd(place.Item(at, 0, place.Nat), place.Item(at, 1, place.Nat)))
	},
	"Operations.addInt": func(at place.Place, to *place.Writer) {
		place.WriteInt(to, OperationsAddInt(place.Item(at, 0, place.Int), place.Item(at, 1, place.Int)))
	},
	"Operations.mul": func(at place.Place, to *place.Writer) {
		place.WriteInt(to, OperationsMul(place.Item(at, 0, place.Nat), place.Item(at, 1, place.Nat)))
	},
	"Operations.mulInt": func(at place.Place, to *place.Writer) {
		place.WriteInt(to, OperationsMulInt(place.Item(at, 0, place.Int), place.Item(at, 1, place.Int)))
	},
	"Operations.min": func(at place.Place, to *place.Writer) {
		place.WriteInt(to, OperationsMin(place.Item(at, 0, place.Nat), place.Item(at, 1, place.Nat)))
	},
	"Operations.minInt": func(at place.Place, to *place.Writer) {
		place.WriteInt(to, OperationsMinInt(place.Item(at, 0, place.Int), place.Item(at, 1, place.Int)))
	},
	"Operations.max": func(at place.Place, to *place.Writer) {
		place.WriteInt(to, OperationsMax(place.Item(at, 0, place.Nat), place.Item(at, 1, place.Nat)))
	},
	"Operations.maxInt": func(at place.Place, to *place.Writer) {
		place.WriteInt(to, OperationsMaxInt(place.Item(at, 0, place.Int), place.Item(at, 1, place.Int)))
	},
	"Operations.sub": func(at place.Place, to *place.Writer) {
		place.WriteInt(to, OperationsSub(place.Item(at, 0, place.Nat), place.Item(at, 1, place.Nat)))
	},
	"Operations.div": func(at place.Place, to *place.Writer) {
		place.WriteInt(to, OperationsDiv(place.Item(at, 0, place.Nat), place.Item(at, 1, place.Nat)))
	},
	"Operations.mod": func(at place.Place, to *place.Writer) {
		place.WriteInt(to, OperationsMod(place.Item(at, 0, place.Nat), place.Item(at, 1, place.Nat)))
	},
	"Operations.intSub": func(at place.Place, to *place.Writer) {
		place.WriteInt(to, OperationsIntSub(place.Item(at, 0, place.Int), place.Item(at, 1, place.Int)))
	},
	"Operations.intNeg": func(at place.Place, to *place.Writer) {
		place.WriteInt(to, OperationsIntNeg(place.Item(at, 0, place.Int)))
	},
	"Operations.natToInt": func(at place.Place, to *place.Writer) {
		place.WriteInt(to, OperationsNatToInt(place.Item(at, 0, place.Nat), place.Item(at, 1, place.Nat)))
	},
	"Operations.largest": func(at place.Place, to *place.Writer) { place.WriteInt(to, OperationsLargest) },
	"Operations.strAppend": func(at place.Place, to *place.Writer) {
		place.WriteText(to, OperationsStrAppend(place.Item(at, 0, place.Text), place.Item(at, 1, place.Text)))
	},
	"Operations.strIsEmpty": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsStrIsEmpty(place.Item(at, 0, place.Text)))
	},
	"Operations.strJoin": func(at place.Place, to *place.Writer) {
		place.WriteText(to, OperationsStrJoin(place.Item(at, 0, place.List(place.Text)), place.Item(at, 1, place.Text)))
	},
	"Operations.strSplit": func(at place.Place, to *place.Writer) {
		place.WriteList(place.WriteText)(to, OperationsStrSplit(place.Item(at, 0, place.Text), place.Item(at, 1, place.Text)))
	},
	"Operations.strContains": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsStrContains(place.Item(at, 0, place.Text), place.Item(at, 1, place.Text)))
	},
	"Operations.strLower": func(at place.Place, to *place.Writer) {
		place.WriteText(to, OperationsStrLower(place.Item(at, 0, place.Text)))
	},
	"Operations.strTrim": func(at place.Place, to *place.Writer) {
		place.WriteText(to, OperationsStrTrim(place.Item(at, 0, place.Text)))
	},
	"Operations.strChars": func(at place.Place, to *place.Writer) {
		place.WriteList(place.WriteText)(to, OperationsStrChars(place.Item(at, 0, place.Text)))
	},
	"Operations.strCode": func(at place.Place, to *place.Writer) {
		place.WriteInt(to, OperationsStrCode(place.Item(at, 0, place.Text)))
	},
	"Operations.strOfCode": func(at place.Place, to *place.Writer) {
		place.WriteText(to, OperationsStrOfCode(place.Item(at, 0, place.Nat)))
	},
	"Operations.strCodes": func(at place.Place, to *place.Writer) {
		place.WriteText(to, OperationsStrCodes(place.Item(at, 0, place.Text)))
	},
	"Operations.strLength": func(at place.Place, to *place.Writer) {
		place.WriteInt(to, OperationsStrLength(place.Item(at, 0, place.Text)))
	},
	"Operations.strParts": func(at place.Place, to *place.Writer) {
		place.WriteList(place.WritePair(place.WriteText, place.WriteText))(to, OperationsStrParts(place.Item(at, 0, place.Text)))
	},
	"Operations.strPieces": func(at place.Place, to *place.Writer) {
		place.WriteList(place.WriteText)(to, OperationsStrPieces(place.Item(at, 0, place.Text), place.Item(at, 1, place.Text)))
	},
	"Operations.strTokens": func(at place.Place, to *place.Writer) {
		place.WriteList(place.WriteText)(to, OperationsStrTokens(place.Item(at, 0, place.Text)))
	},
	"Operations.strQuote": func(at place.Place, to *place.Writer) {
		place.WriteText(to, OperationsStrQuote(place.Item(at, 0, place.Text)))
	},
	"Operations.strByte": func(at place.Place, to *place.Writer) {
		place.WriteInt(to, OperationsStrByte(place.Item(at, 0, place.Text), place.Item(at, 1, place.Nat)))
	},
	"Operations.strSorted": func(at place.Place, to *place.Writer) {
		place.WriteList(place.WriteText)(to, OperationsStrSorted(place.Item(at, 0, place.List(place.Text))))
	},
	"Operations.strOfNat": func(at place.Place, to *place.Writer) {
		place.WriteText(to, OperationsStrOfNat(place.Item(at, 0, place.Nat)))
	},
	"Operations.strOfInt": func(at place.Place, to *place.Writer) {
		place.WriteText(to, OperationsStrOfInt(place.Item(at, 0, place.Int)))
	},
	"Operations.strange": func(at place.Place, to *place.Writer) { place.WriteText(to, OperationsStrange) },
	"Operations.listAppend": func(at place.Place, to *place.Writer) {
		place.WriteList(place.WriteInt)(to, OperationsListAppend(place.Item(at, 0, place.List(place.Nat)), place.Item(at, 1, place.List(place.Nat))))
	},
	"Operations.listAppends": func(at place.Place, to *place.Writer) {
		place.WriteList(place.WriteInt)(to, OperationsListAppends(place.Item(at, 0, place.List(place.Nat)), place.Item(at, 1, place.List(place.Nat)), place.Item(at, 2, place.Nat)))
	},
	"Operations.listIsEmpty": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsListIsEmpty(place.Item(at, 0, place.List(place.Nat))))
	},
	"Operations.listLength": func(at place.Place, to *place.Writer) {
		place.WriteInt(to, OperationsListLength(place.Item(at, 0, place.List(place.Text))))
	},
	"Operations.listMap": func(at place.Place, to *place.Writer) {
		place.WriteList(place.WriteInt)(to, OperationsListMap(place.Item(at, 0, place.List(place.Text))))
	},
	"Operations.listFilter": func(at place.Place, to *place.Writer) {
		place.WriteList(place.WriteInt)(to, OperationsListFilter(place.Item(at, 0, place.List(place.Nat)), place.Item(at, 1, place.Nat)))
	},
	"Operations.listFilterMap": func(at place.Place, to *place.Writer) {
		place.WriteList(place.WriteInt)(to, OperationsListFilterMap(place.Item(at, 0, place.List(place.Option(place.Nat)))))
	},
	"Operations.listFlatMap": func(at place.Place, to *place.Writer) {
		place.WriteList(place.WriteInt)(to, OperationsListFlatMap(place.Item(at, 0, place.List(place.List(place.Nat)))))
	},
	"Operations.listAny": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsListAny(place.Item(at, 0, place.List(place.Nat)), place.Item(at, 1, place.Nat)))
	},
	"Operations.listAll": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsListAll(place.Item(at, 0, place.List(place.Nat)), place.Item(at, 1, place.Nat)))
	},
	"Operations.listFind": func(at place.Place, to *place.Writer) {
		place.WriteOption(place.WriteInt)(to, OperationsListFind(place.Item(at, 0, place.List(place.Nat)), place.Item(at, 1, place.Nat)))
	},
	"Operations.listFindSome": func(at place.Place, to *place.Writer) {
		place.WriteOption(place.WriteInt)(to, OperationsListFindSome(place.Item(at, 0, place.List(place.Option(place.Nat))), place.Item(at, 1, place.Nat)))
	},
	"Operations.listTakeWhile": func(at place.Place, to *place.Writer) {
		place.WriteList(place.WriteInt)(to, OperationsListTakeWhile(place.Item(at, 0, place.List(place.Nat)), place.Item(at, 1, place.Nat)))
	},
	"Operations.listContains": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsListContains(place.Item(at, 0, place.List(place.Nat)), place.Item(at, 1, place.Nat)))
	},
	"Operations.listContainsText": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsListContainsText(place.Item(at, 0, place.List(place.Text)), place.Item(at, 1, place.Text)))
	},
	"Operations.listContainsStructure": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsListContainsStructure(place.Item(at, 0, place.List(DecodeNeed)), place.Item(at, 1, DecodeNeed)))
	},
	"Operations.listContainsOption": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsListContainsOption(place.Item(at, 0, place.List(place.Option(place.Nat))), place.Item(at, 1, place.Option(place.Nat))))
	},
	"Operations.listFoldl": func(at place.Place, to *place.Writer) {
		place.WriteText(to, OperationsListFoldl(place.Item(at, 0, place.List(place.Text))))
	},
	"Operations.listReverse": func(at place.Place, to *place.Writer) {
		place.WriteList(place.WriteInt)(to, OperationsListReverse(place.Item(at, 0, place.List(place.Nat))))
	},
	"Operations.listHead": func(at place.Place, to *place.Writer) {
		place.WriteOption(place.WriteInt)(to, OperationsListHead(place.Item(at, 0, place.List(place.Nat))))
	},
	"Operations.listLast": func(at place.Place, to *place.Writer) {
		place.WriteOption(place.WriteInt)(to, OperationsListLast(place.Item(at, 0, place.List(place.Nat))))
	},
	"Operations.listTake": func(at place.Place, to *place.Writer) {
		place.WriteList(place.WriteInt)(to, OperationsListTake(place.Item(at, 0, place.List(place.Nat)), place.Item(at, 1, place.Nat)))
	},
	"Operations.listDrop": func(at place.Place, to *place.Writer) {
		place.WriteList(place.WriteInt)(to, OperationsListDrop(place.Item(at, 0, place.List(place.Nat)), place.Item(at, 1, place.Nat)))
	},
	"Operations.listZip": func(at place.Place, to *place.Writer) {
		place.WriteList(place.WritePair(place.WriteInt, place.WriteText))(to, OperationsListZip(place.Item(at, 0, place.List(place.Nat)), place.Item(at, 1, place.List(place.Text))))
	},
	"Operations.eqPart": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsEqPart(place.Item(at, 0, place.List(place.Nat)), place.Item(at, 1, place.Nat)))
	},
	"Operations.optIsSome": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsOptIsSome(place.Item(at, 0, place.Option(place.Nat))))
	},
	"Operations.optIsNone": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsOptIsNone(place.Item(at, 0, place.Option(place.Text))))
	},
	"Operations.optGetD": func(at place.Place, to *place.Writer) {
		place.WriteInt(to, OperationsOptGetD(place.Item(at, 0, place.Option(place.Nat)), place.Item(at, 1, place.Nat)))
	},
	"Operations.optMap": func(at place.Place, to *place.Writer) {
		place.WriteOption(place.WriteFlag)(to, OperationsOptMap(place.Item(at, 0, place.Option(place.Nat))))
	},
	"Operations.optBind": func(at place.Place, to *place.Writer) {
		place.WriteOption(place.WriteText)(to, OperationsOptBind(place.Item(at, 0, place.Option(place.Nat))))
	},
	"Operations.optOr": func(at place.Place, to *place.Writer) {
		place.WriteOption(place.WriteInt)(to, OperationsOptOr(place.Item(at, 0, place.Option(place.Nat)), place.Item(at, 1, place.Option(place.Nat))))
	},
	"Operations.optToList": func(at place.Place, to *place.Writer) {
		place.WriteList(place.WriteText)(to, OperationsOptToList(place.Item(at, 0, place.Option(place.Text))))
	},
	"Operations.fst": func(at place.Place, to *place.Writer) {
		place.WriteText(to, OperationsFst(place.Item(at, 0, place.Pair(place.Text, place.Nat))))
	},
	"Operations.snd": func(at place.Place, to *place.Writer) {
		place.WriteInt(to, OperationsSnd(place.Item(at, 0, place.Pair(place.Text, place.Nat))))
	},
	"Operations.weight": func(at place.Place, to *place.Writer) {
		place.WriteInt(to, OperationsWeight(place.Item(at, 0, place.Nat), place.Item(at, 1, DecodeOperationsTree)))
	},
	"Operations.sameTree": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsSameTree(place.Item(at, 0, DecodeOperationsTree), place.Item(at, 1, DecodeOperationsTree)))
	},
	"Operations.visits": func(at place.Place, to *place.Writer) {
		place.WriteList(place.WriteText)(to, OperationsVisits(place.Item(at, 0, DecodeOperationsBranch), place.Item(at, 1, place.Text)))
	},
	"Operations.sameBranch": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsSameBranch(place.Item(at, 0, DecodeOperationsBranch), place.Item(at, 1, DecodeOperationsBranch)))
	},
	"Operations.dataOf": func(at place.Place, to *place.Writer) {
		place.WriteList(place.WriteText)(to, OperationsDataOf(place.Item(at, 0, DecodeOperationsAnswered)))
	},
	"Operations.places": func(at place.Place, to *place.Writer) {
		place.WriteText(to, OperationsPlaces(place.Item(at, 0, place.List(place.Option(place.Nat)))))
	},
	"Operations.both": func(at place.Place, to *place.Writer) {
		place.WriteText(to, OperationsBoth(place.Item(at, 0, place.Option(DecodeTest)), place.Item(at, 1, place.Pair(DecodeTrust, place.List(place.Text)))))
	},
	"Operations.later": func(at place.Place, to *place.Writer) {
		place.WritePair(place.WriteOption(EncodeTest), place.WriteInt)(to, OperationsLater(place.Item(at, 0, place.Option(DecodeTest)), place.Item(at, 1, place.Nat)))
	},
	"Operations.updates": func(at place.Place, to *place.Writer) {
		place.WriteList(EncodeNeed)(to, OperationsUpdates(place.Item(at, 0, place.List(DecodeNeed)), place.Item(at, 1, place.Text)))
	},
	"Operations.nested": func(at place.Place, to *place.Writer) {
		place.WriteList(place.WriteText)(to, OperationsNested(place.Item(at, 0, place.List(place.Option(place.Nat))), place.Item(at, 1, place.Text)))
	},
	"Operations.words": func(at place.Place, to *place.Writer) {
		place.WriteText(to, OperationsWords(place.Item(at, 0, place.Text), place.Item(at, 1, place.Nat), place.Item(at, 2, place.Option(place.Nat)), place.Item(at, 3, place.List(place.Nat))))
	},
	"Operations.rounds": func(at place.Place, to *place.Writer) {
		place.WriteInt(to, OperationsRounds(place.Item(at, 0, place.Nat)))
	},
	"Operations.fibonacci": func(at place.Place, to *place.Writer) {
		place.WriteList(place.WriteInt)(to, OperationsFibonacci(place.Item(at, 0, place.Nat)))
	},
	"Operations.swap": func(at place.Place, to *place.Writer) {
		place.WriteList(EncodeNeed)(to, OperationsSwap(place.Item(at, 0, place.Nat), place.Item(at, 1, DecodeNeed), place.Item(at, 2, DecodeNeed)))
	},
	"Operations.isRising": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsIsRising(place.Item(at, 0, place.List(place.Nat)), place.Item(at, 1, place.Nat)))
	},
	"Operations.countsTo": func(at place.Place, to *place.Writer) {
		place.WriteFlag(to, OperationsCountsTo(place.Item(at, 0, place.Nat), place.Item(at, 1, place.Nat)))
	},
	"Operations.collected": func(at place.Place, to *place.Writer) {
		place.WriteList(EncodeNeed)(to, OperationsCollected(place.Item(at, 0, DecodeNeed), place.Item(at, 1, place.Nat), place.Item(at, 2, place.List(place.Nat))))
	},
	"Operations.leftmost": func(at place.Place, to *place.Writer) {
		EncodeOperationsTree(to, OperationsLeftmost(place.Item(at, 0, place.Nat), place.Item(at, 1, DecodeOperationsTree)))
	},
	"Operations.texts": func(at place.Place, to *place.Writer) {
		place.WriteList(place.WriteText)(to, OperationsTexts(place.Item(at, 0, DecodeOperationsBranch), place.Item(at, 1, place.Text)))
	},
	"Operations.strLong": func(at place.Place, to *place.Writer) {
		place.WriteList(place.WriteInt)(to, OperationsStrLong(place.Item(at, 0, place.Flag)))
	},
	"Operations.leadsTo": func(at place.Place, to *place.Writer) {
		place.WriteList(place.WriteText)(to, OperationsLeadsTo(place.Item(at, 0, place.Text), place.Item(at, 1, place.Text)))
	},
	"Texts.answer": func(at place.Place, to *place.Writer) {
		place.WriteText(to, TextsAnswer(place.Item(at, 0, place.Text)))
	},
}

// Types has every type that a recording can read, and writes the value again.
var Types = map[string]func(at place.Place, to *place.Writer){
	"Json":                place.Again(DecodeJSON, EncodeJSON),
	"Rendering":           place.Again(DecodeRendering, EncodeRendering),
	"Item":                place.Again(DecodeItem, EncodeItem),
	"Value":               place.Again(DecodeValue, EncodeValue),
	"Trust":               place.Again(DecodeTrust, EncodeTrust),
	"Test":                place.Again(DecodeTest, EncodeTest),
	"Need":                place.Again(DecodeNeed, EncodeNeed),
	"Piece":               place.Again(DecodePiece, EncodePiece),
	"Work":                place.Again(DecodeWork, EncodeWork),
	"How":                 place.Again(DecodeHow, EncodeHow),
	"Fact":                place.Again(DecodeFact, EncodeFact),
	"Pace":                place.Again(DecodePace, EncodePace),
	"Wording":             place.Again(DecodeWording, EncodeWording),
	"Tongue":              place.Again(DecodeTongue, EncodeTongue),
	"Agent":               place.Again(DecodeAgent, EncodeAgent),
	"Input":               place.Again(DecodeInput, EncodeInput),
	"Known":               place.Again(DecodeKnown, EncodeKnown),
	"Run":                 place.Again(DecodeRun, EncodeRun),
	"Failure":             place.Again(DecodeFailure, EncodeFailure),
	"Deed":                place.Again(DecodeDeed, EncodeDeed),
	"Speaker":             place.Again(DecodeSpeaker, EncodeSpeaker),
	"Hearing":             place.Again(DecodeHearing, EncodeHearing),
	"Turn":                place.Again(DecodeTurn, EncodeTurn),
	"Question":            place.Again(DecodeQuestion, EncodeQuestion),
	"Note":                place.Again(DecodeNote, EncodeNote),
	"Reading":             place.Again(DecodeReading, EncodeReading),
	"Omission":            place.Again(DecodeOmission, EncodeOmission),
	"Exchange":            place.Again(DecodeExchange, EncodeExchange),
	"Suppose":             place.Again(DecodeSuppose, EncodeSuppose),
	"Notes":               place.Again(DecodeNotes, EncodeNotes),
	"Thought":             place.Again(DecodeThought, EncodeThought),
	"Lookout":             place.Again(DecodeLookout, EncodeLookout),
	"Message":             place.Again(DecodeMessage, EncodeMessage),
	"Prompt":              place.Again(DecodePrompt, EncodePrompt),
	"Effect":              place.Again(DecodeEffect, EncodeEffect),
	"Aside":               place.Again(DecodeAside, EncodeAside),
	"Admission":           place.Again(DecodeAdmission, EncodeAdmission),
	"Repeat":              place.Again(DecodeRepeat, EncodeRepeat),
	"State":               place.Again(DecodeState, EncodeState),
	"Outcome":             place.Again(DecodeOutcome, EncodeOutcome),
	"Event":               place.Again(DecodeEvent, EncodeEvent),
	"Operations.Tree":     place.Again(DecodeOperationsTree, EncodeOperationsTree),
	"Operations.Branch":   place.Again(DecodeOperationsBranch, EncodeOperationsBranch),
	"Operations.Answered": place.Again(DecodeOperationsAnswered, EncodeOperationsAnswered),
}
