# Generated from core/ by `lake exe render`. Don't edit it.

"""Reads the types of the core from JSON and writes them. Whatever doesn't fit is an error that says where it is."""

from __future__ import annotations

from .._place import Place, flag, integer, items, natural, number, option, text
from .._prelude import unreachable
from .data.json import Json, JsonBool, JsonList, JsonNull, JsonNum, JsonObj, JsonStr, json_number
from .agent import (
    Agent,
    Fact,
    How,
    HowAsk,
    HowConfirm,
    HowGiven,
    HowInfer,
    HowKnow,
    HowPick,
    HowRun,
    HowSay,
    HowWatch,
    Item,
    Need,
    Pace,
    Piece,
    PieceValue,
    PieceWords,
    Rendering,
    Test,
    TestAtLeast,
    TestAtMost,
    TestHolds,
    TestIs,
    TestIsNot,
    TestKnown,
    Tongue,
    Trust,
    Value,
    Wording,
    Work,
)
from .state import (
    Admission,
    Aside,
    Deed,
    Effect,
    EffectClose,
    EffectForget,
    EffectHandoff,
    EffectHush,
    EffectLeave,
    EffectMissed,
    EffectRun,
    EffectSay,
    EffectThink,
    EffectWake,
    EffectWatch,
    Exchange,
    Failure,
    Hearing,
    Input,
    Known,
    Lookout,
    Message,
    Note,
    Notes,
    Omission,
    Prompt,
    Question,
    Reading,
    Repeat,
    Run,
    Speaker,
    State,
    Suppose,
    Thought,
    Turn,
)
from .step import (
    Event,
    EventBegin,
    EventCut,
    EventFinish,
    EventGone,
    EventHeard,
    EventLost,
    EventMaybe,
    EventNoted,
    EventPressed,
    EventRan,
    EventRead,
    EventResumed,
    EventSaid,
    EventSensed,
    EventSpeaking,
    EventSpoke,
    EventThought,
    EventTick,
    EventTold,
    Outcome,
    OutcomeBroke,
    OutcomeNo,
    OutcomeOk,
)


def read_json(at: Place) -> Json:
    match at.value:
        case None:
            return JsonNull()
        case bool(value):
            return JsonBool(value=value)
        case int(value) | float(value):
            return JsonNum(text=json_number(str(value)))
        case str():
            return JsonStr(text=text(at))
        case list():
            return JsonList(items=items(read_json)(at))
        case _:
            return JsonObj(fields=at.fields(read_json))


def write_json(value: Json) -> object:
    match value:
        case JsonNull():
            return None
        case JsonBool():
            return value.value
        case JsonNum():
            return number(value.text)
        case JsonStr():
            return value.text
        case JsonList():
            return [write_json(item) for item in value.items]
        case JsonObj():
            return {name: write_json(item) for name, item in value.fields}


def read_rendering(at: Place) -> Rendering:
    at.only("language", "text")
    return Rendering(language=at.field("language", text), text=at.field("text", text))


def write_rendering(value: Rendering) -> dict[str, object]:
    return {"language": value.language, "text": value.text}


def read_item(at: Place) -> Item:
    at.only("data", "text", "number", "also")
    return Item(
        data=at.field("data", text),
        text=at.field("text", text),
        number=at.field_or("number", option(integer), None),
        also=at.field_or("also", items(read_rendering), ()),
    )


def write_item(value: Item) -> dict[str, object]:
    return {
        "data": value.data,
        "text": value.text,
        "number": value.number,
        "also": [write_rendering(x) for x in value.also],
    }


def read_value(at: Place) -> Value:
    at.only("data", "text", "number", "items", "note", "also")
    return Value(
        data=at.field("data", text),
        text=at.field("text", text),
        number=at.field_or("number", option(integer), None),
        items=at.field_or("items", items(read_item), ()),
        note=at.field_or("note", text, ""),
        also=at.field_or("also", items(read_rendering), ()),
    )


def write_value(value: Value) -> dict[str, object]:
    return {
        "data": value.data,
        "text": value.text,
        "number": value.number,
        "items": [write_item(x) for x in value.items],
        "note": value.note,
        "also": [write_rendering(x) for x in value.also],
    }


def read_trust(at: Place) -> Trust:
    return at.one_of("assumed", "heard", "verified")


def read_test(at: Place) -> Test:
    match at.kind("holds", "known", "is", "isNot", "atMost", "atLeast"):
        case "holds":
            at.only("kind")
            return TestHolds()
        case "known":
            at.only("kind")
            return TestKnown()
        case "is":
            at.only("kind", "data")
            return TestIs(data=at.field("data", text))
        case "isNot":
            at.only("kind", "data")
            return TestIsNot(data=at.field("data", text))
        case "atMost":
            at.only("kind", "limit")
            return TestAtMost(limit=at.field("limit", integer))
        case "atLeast":
            at.only("kind", "limit")
            return TestAtLeast(limit=at.field("limit", integer))
    unreachable()


def write_test(value: Test) -> dict[str, object]:
    match value:
        case TestHolds():
            return {"kind": "holds"}
        case TestKnown():
            return {"kind": "known"}
        case TestIs():
            return {"kind": "is", "data": value.data}
        case TestIsNot():
            return {"kind": "isNot", "data": value.data}
        case TestAtMost():
            return {"kind": "atMost", "limit": value.limit}
        case TestAtLeast():
            return {"kind": "atLeast", "limit": value.limit}


def read_need(at: Place) -> Need:
    at.only("fact", "trust", "test")
    return Need(
        fact=at.field("fact", text),
        trust=at.field_or("trust", read_trust, "heard"),
        test=at.field_or("test", read_test, TestHolds()),
    )


def write_need(value: Need) -> dict[str, object]:
    return {"fact": value.fact, "trust": value.trust, "test": write_test(value.test)}


def read_piece(at: Place) -> Piece:
    match at.kind("words", "value"):
        case "words":
            at.only("kind", "text")
            return PieceWords(text=at.field("text", text))
        case "value":
            at.only("kind", "facts")
            return PieceValue(facts=at.field("facts", items(text)))
    unreachable()


def write_piece(value: Piece) -> dict[str, object]:
    match value:
        case PieceWords():
            return {"kind": "words", "text": value.text}
        case PieceValue():
            return {"kind": "value", "facts": list(value.facts)}


def read_work(at: Place) -> Work:
    at.only("act", "wait", "done", "unsure", "tries", "changes", "limit", "away", "whatIf")
    return Work(
        act=at.field_or("act", flag, False),
        wait=at.field_or("wait", items(read_piece), ()),
        done=at.field_or("done", items(read_piece), ()),
        unsure=at.field_or("unsure", items(read_piece), ()),
        tries=at.field_or("tries", option(natural), None),
        changes=at.field_or("changes", option(items(text)), None),
        limit=at.field_or("limit", option(natural), None),
        away=at.field_or("away", flag, False),
        what_if=at.field_or("whatIf", flag, True),
    )


def write_work(value: Work) -> dict[str, object]:
    return {
        "act": value.act,
        "wait": [write_piece(x) for x in value.wait],
        "done": [write_piece(x) for x in value.done],
        "unsure": [write_piece(x) for x in value.unsure],
        "tries": value.tries,
        "changes": None if value.changes is None else list(value.changes),
        "limit": value.limit,
        "away": value.away,
        "whatIf": value.what_if,
    }


def read_how(at: Place) -> How:
    match at.kind("ask", "infer", "pick", "run", "say", "confirm", "know", "given", "watch"):
        case "ask":
            at.only("kind")
            return HowAsk()
        case "infer":
            at.only("kind")
            return HowInfer()
        case "pick":
            at.only("kind", "list")
            return HowPick(list=at.field("list", text))
        case "run":
            at.only("kind", "work")
            return HowRun(work=at.field("work", read_work))
        case "say":
            at.only("kind", "line")
            return HowSay(line=at.field("line", items(read_piece)))
        case "confirm":
            at.only("kind", "line", "button")
            return HowConfirm(
                line=at.field("line", items(read_piece)), button=at.field("button", flag)
            )
        case "know":
            at.only("kind", "text")
            return HowKnow(text=at.field("text", text))
        case "given":
            at.only("kind")
            return HowGiven()
        case "watch":
            at.only("kind")
            return HowWatch()
    unreachable()


def write_how(value: How) -> dict[str, object]:
    match value:
        case HowAsk():
            return {"kind": "ask"}
        case HowInfer():
            return {"kind": "infer"}
        case HowPick():
            return {"kind": "pick", "list": value.list}
        case HowRun():
            return {"kind": "run", "work": write_work(value.work)}
        case HowSay():
            return {"kind": "say", "line": [write_piece(x) for x in value.line]}
        case HowConfirm():
            return {
                "kind": "confirm",
                "line": [write_piece(x) for x in value.line],
                "button": value.button,
            }
        case HowKnow():
            return {"kind": "know", "text": value.text}
        case HowGiven():
            return {"kind": "given"}
        case HowWatch():
            return {"kind": "watch"}


def read_fact(at: Place) -> Fact:
    at.only(
        "name", "about", "how", "needs", "lasts", "secret", "chosen", "optional", "unasked", "slow"
    )
    return Fact(
        name=at.field("name", text),
        about=at.field("about", text),
        how=at.field("how", read_how),
        needs=at.field_or("needs", items(items(items(read_need))), ()),
        lasts=at.field_or("lasts", option(natural), None),
        secret=at.field_or("secret", flag, False),
        chosen=at.field_or("chosen", flag, False),
        optional=at.field_or("optional", option(text), None),
        unasked=at.field_or("unasked", flag, False),
        slow=at.field_or("slow", flag, False),
    )


def write_fact(value: Fact) -> dict[str, object]:
    return {
        "name": value.name,
        "about": value.about,
        "how": write_how(value.how),
        "needs": [[[write_need(x3) for x3 in x2] for x2 in x] for x in value.needs],
        "lasts": value.lasts,
        "secret": value.secret,
        "chosen": value.chosen,
        "optional": value.optional,
        "unasked": value.unasked,
        "slow": value.slow,
    }


def read_pace(at: Place) -> Pace:
    at.only("first", "again", "limit", "quiet", "nudges", "watch")
    return Pace(
        first=at.field_or("first", natural, 800),
        again=at.field_or("again", natural, 6000),
        limit=at.field_or("limit", natural, 15000),
        quiet=at.field_or("quiet", natural, 9000),
        nudges=at.field_or("nudges", natural, 2),
        watch=at.field_or("watch", natural, 1500),
    )


def write_pace(value: Pace) -> dict[str, object]:
    return {
        "first": value.first,
        "again": value.again,
        "limit": value.limit,
        "quiet": value.quiet,
        "nudges": value.nudges,
        "watch": value.watch,
    }


def read_wording(at: Place) -> Wording:
    at.only("fact", "line", "wait", "done", "unsure", "blank")
    return Wording(
        fact=at.field("fact", text),
        line=at.field_or("line", items(read_piece), ()),
        wait=at.field_or("wait", items(read_piece), ()),
        done=at.field_or("done", items(read_piece), ()),
        unsure=at.field_or("unsure", items(read_piece), ()),
        blank=at.field_or("blank", option(text), None),
    )


def write_wording(value: Wording) -> dict[str, object]:
    return {
        "fact": value.fact,
        "line": [write_piece(x) for x in value.line],
        "wait": [write_piece(x) for x in value.wait],
        "done": [write_piece(x) for x in value.done],
        "unsure": [write_piece(x) for x in value.unsure],
        "blank": value.blank,
    }


def read_tongue(at: Place) -> Tongue:
    at.only("language", "opening", "fillers", "fallback", "lines")
    return Tongue(
        language=at.field("language", text),
        opening=at.field_or("opening", text, ""),
        fillers=at.field_or("fillers", items(text), ()),
        fallback=at.field_or("fallback", text, ""),
        lines=at.field_or("lines", items(read_wording), ()),
    )


def write_tongue(value: Tongue) -> dict[str, object]:
    return {
        "language": value.language,
        "opening": value.opening,
        "fillers": list(value.fillers),
        "fallback": value.fallback,
        "lines": [write_wording(x) for x in value.lines],
    }


def read_agent(at: Place) -> Agent:
    at.only(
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
    return Agent(
        role=at.field("role", text),
        opening=at.field_or("opening", text, ""),
        facts=at.field("facts", items(read_fact)),
        can=at.field_or("can", items(text), ()),
        always=at.field_or("always", items(text), ()),
        guidance=at.field_or("guidance", items(text), ()),
        human=at.field_or("human", flag, False),
        bare=at.field_or("bare", flag, False),
        pace=at.field_or("pace", read_pace, Pace()),
        fillers=at.field_or("fillers", items(text), ()),
        fallback=at.field_or("fallback", text, ""),
        language=at.field_or("language", option(text), None),
        tongues=at.field_or("tongues", items(read_tongue), ()),
    )


def write_agent(value: Agent) -> dict[str, object]:
    return {
        "role": value.role,
        "opening": value.opening,
        "facts": [write_fact(x) for x in value.facts],
        "can": list(value.can),
        "always": list(value.always),
        "guidance": list(value.guidance),
        "human": value.human,
        "bare": value.bare,
        "pace": write_pace(value.pace),
        "fillers": list(value.fillers),
        "fallback": value.fallback,
        "language": value.language,
        "tongues": [write_tongue(x) for x in value.tongues],
    }


def read_input(at: Place) -> Input:
    at.only("fact", "value", "trust")
    return Input(
        fact=at.field("fact", text),
        value=at.field("value", read_value),
        trust=at.field("trust", read_trust),
    )


def write_input(value: Input) -> dict[str, object]:
    return {"fact": value.fact, "value": write_value(value.value), "trust": value.trust}


def read_known(at: Place) -> Known:
    at.only("fact", "value", "trust", "inputs", "since", "firm", "spent", "turn")
    return Known(
        fact=at.field("fact", text),
        value=at.field("value", read_value),
        trust=at.field("trust", read_trust),
        inputs=at.field_or("inputs", items(read_input), ()),
        since=at.field("since", natural),
        firm=at.field_or("firm", flag, False),
        spent=at.field_or("spent", flag, False),
        turn=at.field_or("turn", natural, 0),
    )


def write_known(value: Known) -> dict[str, object]:
    return {
        "fact": value.fact,
        "value": write_value(value.value),
        "trust": value.trust,
        "inputs": [write_input(x) for x in value.inputs],
        "since": value.since,
        "firm": value.firm,
        "spent": value.spent,
        "turn": value.turn,
    }


def read_run(at: Place) -> Run:
    at.only("id", "fact", "inputs", "roots", "since", "told", "late", "aside", "again", "past")
    return Run(
        id=at.field("id", natural),
        fact=at.field("fact", text),
        inputs=at.field("inputs", items(read_input)),
        roots=at.field_or("roots", items(read_input), ()),
        since=at.field("since", natural),
        told=at.field_or("told", flag, False),
        late=at.field_or("late", flag, False),
        aside=at.field_or("aside", flag, False),
        again=at.field_or("again", flag, False),
        past=at.field_or("past", flag, False),
    )


def write_run(value: Run) -> dict[str, object]:
    return {
        "id": value.id,
        "fact": value.fact,
        "inputs": [write_input(x) for x in value.inputs],
        "roots": [write_input(x) for x in value.roots],
        "since": value.since,
        "told": value.told,
        "late": value.late,
        "aside": value.aside,
        "again": value.again,
        "past": value.past,
    }


def read_failure(at: Place) -> Failure:
    at.only(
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
    return Failure(
        id=at.field("id", natural),
        fact=at.field("fact", text),
        inputs=at.field("inputs", items(read_input)),
        roots=at.field_or("roots", items(read_input), ()),
        reason=at.field("reason", text),
        broke=at.field_or("broke", flag, False),
        again=at.field_or("again", flag, False),
        aside=at.field_or("aside", flag, False),
        free=at.field_or("free", flag, False),
        worded=at.field_or("worded", flag, False),
        stale=at.field_or("stale", items(text), ()),
    )


def write_failure(value: Failure) -> dict[str, object]:
    return {
        "id": value.id,
        "fact": value.fact,
        "inputs": [write_input(x) for x in value.inputs],
        "roots": [write_input(x) for x in value.roots],
        "reason": value.reason,
        "broke": value.broke,
        "again": value.again,
        "aside": value.aside,
        "free": value.free,
        "worded": value.worded,
        "stale": list(value.stale),
    }


def read_deed(at: Place) -> Deed:
    at.only("fact", "inputs", "value", "since")
    return Deed(
        fact=at.field("fact", text),
        inputs=at.field("inputs", items(read_input)),
        value=at.field("value", read_value),
        since=at.field("since", natural),
    )


def write_deed(value: Deed) -> dict[str, object]:
    return {
        "fact": value.fact,
        "inputs": [write_input(x) for x in value.inputs],
        "value": write_value(value.value),
        "since": value.since,
    }


def read_speaker(at: Place) -> Speaker:
    return at.one_of("person", "agent")


def read_hearing(at: Place) -> Hearing:
    return at.one_of("saying", "heard", "cut")


def read_turn(at: Place) -> Turn:
    at.only(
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
    return Turn(
        id=at.field_or("id", natural, 0),
        who=at.field_or("who", read_speaker, "agent"),
        text=at.field("text", text),
        plain=at.field_or("plain", text, ""),
        hearing=at.field_or("hearing", read_hearing, "heard"),
        own=at.field_or("own", flag, False),
        line=at.field_or("line", option(text), None),
        inputs=at.field_or("inputs", items(read_input), ()),
        roots=at.field_or("roots", items(read_input), ()),
        core=at.field_or("core", text, ""),
        receipt=at.field_or("receipt", flag, False),
        seen=at.field_or("seen", option(natural), None),
    )


def write_turn(value: Turn) -> dict[str, object]:
    return {
        "id": value.id,
        "who": value.who,
        "text": value.text,
        "plain": value.plain,
        "hearing": value.hearing,
        "own": value.own,
        "line": value.line,
        "inputs": [write_input(x) for x in value.inputs],
        "roots": [write_input(x) for x in value.roots],
        "core": value.core,
        "receipt": value.receipt,
        "seen": value.seen,
    }


def read_question(at: Place) -> Question:
    at.only("turn", "text", "fact", "inputs", "roots")
    return Question(
        turn=at.field("turn", natural),
        text=at.field("text", text),
        fact=at.field("fact", text),
        inputs=at.field("inputs", items(read_input)),
        roots=at.field_or("roots", items(read_input), ()),
    )


def write_question(value: Question) -> dict[str, object]:
    return {
        "turn": value.turn,
        "text": value.text,
        "fact": value.fact,
        "inputs": [write_input(x) for x in value.inputs],
        "roots": [write_input(x) for x in value.roots],
    }


def read_note(at: Place) -> Note:
    at.only("fact", "value", "quote")
    return Note(
        fact=at.field("fact", text),
        value=at.field("value", read_value),
        quote=at.field_or("quote", text, ""),
    )


def write_note(value: Note) -> dict[str, object]:
    return {"fact": value.fact, "value": write_value(value.value), "quote": value.quote}


def read_reading(at: Place) -> Reading:
    return at.one_of("yes", "no", "other")


def read_omission(at: Place) -> Omission:
    at.only("fact", "quote")
    return Omission(fact=at.field("fact", text), quote=at.field_or("quote", text, ""))


def write_omission(value: Omission) -> dict[str, object]:
    return {"fact": value.fact, "quote": value.quote}


def read_exchange(at: Place) -> Exchange:
    at.only("question", "reply", "without")
    return Exchange(
        question=at.field("question", text),
        reply=at.field("reply", text),
        without=at.field_or("without", items(text), ()),
    )


def write_exchange(value: Exchange) -> dict[str, object]:
    return {"question": value.question, "reply": value.reply, "without": list(value.without)}


def read_suppose(at: Place) -> Suppose:
    at.only("fact", "given")
    return Suppose(fact=at.field("fact", text), given=at.field("given", items(read_note)))


def write_suppose(value: Suppose) -> dict[str, object]:
    return {"fact": value.fact, "given": [write_note(x) for x in value.given]}


def read_notes(at: Place) -> Notes:
    at.only(
        "facts", "want", "drop", "asked", "without", "suppose", "wait", "human", "bye", "faults"
    )
    return Notes(
        facts=at.field_or("facts", items(read_note), ()),
        want=at.field_or("want", items(text), ()),
        drop=at.field_or("drop", items(text), ()),
        asked=at.field_or("asked", items(text), ()),
        without=at.field_or("without", items(read_omission), ()),
        suppose=at.field_or("suppose", items(read_suppose), ()),
        wait=at.field_or("wait", flag, False),
        human=at.field_or("human", flag, False),
        bye=at.field_or("bye", option(text), None),
        faults=at.field_or("faults", items(text), ()),
    )


def write_notes(value: Notes) -> dict[str, object]:
    return {
        "facts": [write_note(x) for x in value.facts],
        "want": list(value.want),
        "drop": list(value.drop),
        "asked": list(value.asked),
        "without": [write_omission(x) for x in value.without],
        "suppose": [write_suppose(x) for x in value.suppose],
        "wait": value.wait,
        "human": value.human,
        "bye": value.bye,
        "faults": list(value.faults),
    }


def read_thought(at: Place) -> Thought:
    at.only(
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
    return Thought(
        id=at.field("id", natural),
        since=at.field("since", natural),
        guess=at.field_or("guess", option(text), None),
        draft=at.field_or("draft", text, ""),
        question=at.field_or("question", option(read_question), None),
        reading=at.field_or("reading", option(read_reading), None),
        words=at.field_or("words", text, ""),
        muted=at.field_or("muted", flag, False),
        mending=at.field_or("mending", flag, False),
        shown=at.field_or("shown", items(text), ()),
        asked=at.field_or("asked", items(text), ()),
        wants=at.field_or("wants", items(text), ()),
        asides=at.field_or("asides", items(text), ()),
        failed=at.field_or("failed", items(natural), ()),
        due=at.field_or("due", flag, False),
        parting=at.field_or("parting", flag, False),
        vital=at.field_or("vital", flag, False),
        noted=at.field_or("noted", flag, False),
        notes=at.field_or("notes", option(read_notes), None),
        finished=at.field_or("finished", flag, False),
    )


def write_thought(value: Thought) -> dict[str, object]:
    return {
        "id": value.id,
        "since": value.since,
        "guess": value.guess,
        "draft": value.draft,
        "question": None if value.question is None else write_question(value.question),
        "reading": value.reading,
        "words": value.words,
        "muted": value.muted,
        "mending": value.mending,
        "shown": list(value.shown),
        "asked": list(value.asked),
        "wants": list(value.wants),
        "asides": list(value.asides),
        "failed": list(value.failed),
        "due": value.due,
        "parting": value.parting,
        "vital": value.vital,
        "noted": value.noted,
        "notes": None if value.notes is None else write_notes(value.notes),
        "finished": value.finished,
    }


def read_lookout(at: Place) -> Lookout:
    at.only("id", "since", "guess", "late", "found")
    return Lookout(
        id=at.field("id", natural),
        since=at.field("since", natural),
        guess=at.field_or("guess", option(text), None),
        late=at.field_or("late", flag, False),
        found=at.field_or("found", option(items(read_note)), None),
    )


def write_lookout(value: Lookout) -> dict[str, object]:
    return {
        "id": value.id,
        "since": value.since,
        "guess": value.guess,
        "late": value.late,
        "found": None if value.found is None else [write_note(x) for x in value.found],
    }


def read_message(at: Place) -> Message:
    at.only("who", "text")
    return Message(who=at.field("who", read_speaker), text=at.field("text", text))


def write_message(value: Message) -> dict[str, object]:
    return {"who": value.who, "text": value.text}


def read_prompt(at: Place) -> Prompt:
    at.only("system", "messages", "situation")
    return Prompt(
        system=at.field("system", text),
        messages=at.field("messages", items(read_message)),
        situation=at.field("situation", text),
    )


def write_prompt(value: Prompt) -> dict[str, object]:
    return {
        "system": value.system,
        "messages": [write_message(x) for x in value.messages],
        "situation": value.situation,
    }


def read_effect(at: Place) -> Effect:
    match at.kind(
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
    ):
        case "think":
            at.only("kind", "id", "prompt", "exchange")
            return EffectThink(
                id=at.field("id", natural),
                prompt=at.field("prompt", read_prompt),
                exchange=at.field("exchange", option(read_exchange)),
            )
        case "watch":
            at.only("kind", "id", "exchange")
            return EffectWatch(
                id=at.field("id", natural), exchange=at.field("exchange", read_exchange)
            )
        case "missed":
            at.only("kind", "id")
            return EffectMissed(id=at.field("id", natural))
        case "forget":
            at.only("kind", "id")
            return EffectForget(id=at.field("id", natural))
        case "say":
            at.only("kind", "id", "text")
            return EffectSay(id=at.field("id", natural), text=at.field("text", text))
        case "close":
            at.only("kind", "id")
            return EffectClose(id=at.field("id", natural))
        case "hush":
            at.only("kind")
            return EffectHush()
        case "run":
            at.only("kind", "id", "fact", "inputs")
            return EffectRun(
                id=at.field("id", natural),
                fact=at.field("fact", text),
                inputs=at.field("inputs", items(read_input)),
            )
        case "wake":
            at.only("kind", "time")
            return EffectWake(time=at.field("time", natural))
        case "handoff":
            at.only("kind", "reason")
            return EffectHandoff(reason=at.field("reason", text))
        case "leave":
            at.only("kind")
            return EffectLeave()
    unreachable()


def write_effect(value: Effect) -> dict[str, object]:
    match value:
        case EffectThink():
            return {
                "kind": "think",
                "id": value.id,
                "prompt": write_prompt(value.prompt),
                "exchange": None if value.exchange is None else write_exchange(value.exchange),
            }
        case EffectWatch():
            return {"kind": "watch", "id": value.id, "exchange": write_exchange(value.exchange)}
        case EffectMissed():
            return {"kind": "missed", "id": value.id}
        case EffectForget():
            return {"kind": "forget", "id": value.id}
        case EffectSay():
            return {"kind": "say", "id": value.id, "text": value.text}
        case EffectClose():
            return {"kind": "close", "id": value.id}
        case EffectHush():
            return {"kind": "hush"}
        case EffectRun():
            return {
                "kind": "run",
                "id": value.id,
                "fact": value.fact,
                "inputs": [write_input(x) for x in value.inputs],
            }
        case EffectWake():
            return {"kind": "wake", "time": value.time}
        case EffectHandoff():
            return {"kind": "handoff", "reason": value.reason}
        case EffectLeave():
            return {"kind": "leave"}


def read_aside(at: Place) -> Aside:
    at.only("fact", "inputs", "text", "turn")
    return Aside(
        fact=at.field("fact", text),
        inputs=at.field("inputs", items(read_input)),
        text=at.field("text", text),
        turn=at.field_or("turn", option(natural), None),
    )


def write_aside(value: Aside) -> dict[str, object]:
    return {
        "fact": value.fact,
        "inputs": [write_input(x) for x in value.inputs],
        "text": value.text,
        "turn": value.turn,
    }


def read_admission(at: Place) -> Admission:
    at.only("run", "turn")
    return Admission(run=at.field("run", natural), turn=at.field("turn", natural))


def write_admission(value: Admission) -> dict[str, object]:
    return {"run": value.run, "turn": value.turn}


def read_repeat(at: Place) -> Repeat:
    at.only("fact", "since")
    return Repeat(fact=at.field("fact", text), since=at.field("since", natural))


def write_repeat(value: Repeat) -> dict[str, object]:
    return {"fact": value.fact, "since": value.since}


def read_state(at: Place) -> State:
    at.only(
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
    return State(
        known=at.field_or("known", items(read_known), ()),
        wants=at.field_or("wants", items(text), ()),
        leaning=at.field_or("leaning", items(text), ()),
        runs=at.field_or("runs", items(read_run), ()),
        failures=at.field_or("failures", items(read_failure), ()),
        admitted=at.field_or("admitted", items(read_admission), ()),
        deeds=at.field_or("deeds", items(read_deed), ()),
        asides=at.field_or("asides", items(read_aside), ()),
        talk=at.field_or("talk", items(read_turn), ()),
        hidden=at.field_or("hidden", items(natural), ()),
        receipts=at.field_or("receipts", items(read_turn), ()),
        question=at.field_or("question", option(read_question), None),
        asked=at.field_or("asked", items(read_question), ()),
        declined=at.field_or("declined", items(read_question), ()),
        thought=at.field_or("thought", option(read_thought), None),
        lookouts=at.field_or("lookouts", items(read_lookout), ()),
        news=at.field_or("news", flag, False),
        unread=at.field_or("unread", flag, False),
        settled=at.field_or("settled", flag, False),
        offered=at.field_or("offered", items(text), ()),
        latest=at.field_or("latest", natural, 0),
        due=at.field_or("due", flag, False),
        refused=at.field_or("refused", items(text), ()),
        extra=at.field_or("extra", natural, 0),
        calls=at.field_or("calls", natural, 0),
        lost=at.field_or("lost", natural, 0),
        person=at.field_or("person", flag, False),
        owed=at.field_or("owed", option(natural), None),
        unanswered=at.field_or("unanswered", flag, False),
        urged=at.field_or("urged", flag, False),
        agreed=at.field_or("agreed", option(text), None),
        vain=at.field_or("vain", flag, False),
        fillers=at.field_or("fillers", natural, 0),
        filled=at.field_or("filled", natural, 0),
        missed=at.field_or("missed", natural, 0),
        quiet=at.field_or("quiet", option(natural), None),
        patient=at.field_or("patient", flag, False),
        recheck=at.field_or("recheck", items(read_input), ()),
        sought=at.field_or("sought", items(text), ()),
        begged=at.field_or("begged", items(text), ()),
        waived=at.field_or("waived", items(text), ()),
        hints=at.field_or("hints", items(read_note), ()),
        repeats=at.field_or("repeats", items(read_repeat), ()),
        rechecks=at.field_or("rechecks", natural, 0),
        lacked=at.field_or("lacked", items(text), ()),
        nudged=at.field_or("nudged", natural, 0),
        lull=at.field_or("lull", flag, False),
        leaving=at.field_or("leaving", flag, False),
        gone=at.field_or("gone", option(natural), None),
        over=at.field_or("over", flag, False),
        next_id=at.field_or("nextId", natural, 1),
        out=at.field_or("out", items(read_effect), ()),
    )


def write_state(value: State) -> dict[str, object]:
    return {
        "known": [write_known(x) for x in value.known],
        "wants": list(value.wants),
        "leaning": list(value.leaning),
        "runs": [write_run(x) for x in value.runs],
        "failures": [write_failure(x) for x in value.failures],
        "admitted": [write_admission(x) for x in value.admitted],
        "deeds": [write_deed(x) for x in value.deeds],
        "asides": [write_aside(x) for x in value.asides],
        "talk": [write_turn(x) for x in value.talk],
        "hidden": list(value.hidden),
        "receipts": [write_turn(x) for x in value.receipts],
        "question": None if value.question is None else write_question(value.question),
        "asked": [write_question(x) for x in value.asked],
        "declined": [write_question(x) for x in value.declined],
        "thought": None if value.thought is None else write_thought(value.thought),
        "lookouts": [write_lookout(x) for x in value.lookouts],
        "news": value.news,
        "unread": value.unread,
        "settled": value.settled,
        "offered": list(value.offered),
        "latest": value.latest,
        "due": value.due,
        "refused": list(value.refused),
        "extra": value.extra,
        "calls": value.calls,
        "lost": value.lost,
        "person": value.person,
        "owed": value.owed,
        "unanswered": value.unanswered,
        "urged": value.urged,
        "agreed": value.agreed,
        "vain": value.vain,
        "fillers": value.fillers,
        "filled": value.filled,
        "missed": value.missed,
        "quiet": value.quiet,
        "patient": value.patient,
        "recheck": [write_input(x) for x in value.recheck],
        "sought": list(value.sought),
        "begged": list(value.begged),
        "waived": list(value.waived),
        "hints": [write_note(x) for x in value.hints],
        "repeats": [write_repeat(x) for x in value.repeats],
        "rechecks": value.rechecks,
        "lacked": list(value.lacked),
        "nudged": value.nudged,
        "lull": value.lull,
        "leaving": value.leaving,
        "gone": value.gone,
        "over": value.over,
        "nextId": value.next_id,
        "out": [write_effect(x) for x in value.out],
    }


def read_outcome(at: Place) -> Outcome:
    match at.kind("ok", "no", "broke"):
        case "ok":
            at.only("kind", "value")
            return OutcomeOk(value=at.field("value", read_value))
        case "no":
            at.only("kind", "reason", "tell", "stale", "free")
            return OutcomeNo(
                reason=at.field("reason", text),
                tell=at.field("tell", text),
                stale=at.field("stale", items(text)),
                free=at.field("free", flag),
            )
        case "broke":
            at.only("kind", "reason")
            return OutcomeBroke(reason=at.field("reason", text))
    unreachable()


def write_outcome(value: Outcome) -> dict[str, object]:
    match value:
        case OutcomeOk():
            return {"kind": "ok", "value": write_value(value.value)}
        case OutcomeNo():
            return {
                "kind": "no",
                "reason": value.reason,
                "tell": value.tell,
                "stale": list(value.stale),
                "free": value.free,
            }
        case OutcomeBroke():
            return {"kind": "broke", "reason": value.reason}


def read_event(at: Place) -> Event:
    match at.kind(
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
    ):
        case "begin":
            at.only("kind")
            return EventBegin()
        case "speaking":
            at.only("kind")
            return EventSpeaking()
        case "maybe":
            at.only("kind", "text", "plain")
            return EventMaybe(text=at.field("text", text), plain=at.field("plain", text))
        case "said":
            at.only("kind", "text", "plain", "seen")
            return EventSaid(
                text=at.field("text", text),
                plain=at.field("plain", text),
                seen=at.field("seen", option(natural)),
            )
        case "pressed":
            at.only("kind", "yes", "turn")
            return EventPressed(yes=at.field("yes", flag), turn=at.field("turn", natural))
        case "heard":
            at.only("kind", "id")
            return EventHeard(id=at.field("id", natural))
        case "cut":
            at.only("kind", "id", "text")
            return EventCut(id=at.field("id", natural), text=at.field("text", text))
        case "spoke":
            at.only("kind", "call", "text")
            return EventSpoke(call=at.field("call", natural), text=at.field("text", text))
        case "read":
            at.only("kind", "call", "reading")
            return EventRead(
                call=at.field("call", natural), reading=at.field("reading", read_reading)
            )
        case "noted":
            at.only("kind", "call", "notes")
            return EventNoted(call=at.field("call", natural), notes=at.field("notes", read_notes))
        case "sensed":
            at.only("kind", "lookout", "found")
            return EventSensed(
                lookout=at.field("lookout", natural), found=at.field("found", items(read_note))
            )
        case "thought":
            at.only("kind", "call")
            return EventThought(call=at.field("call", natural))
        case "lost":
            at.only("kind", "call", "declined")
            return EventLost(call=at.field("call", natural), declined=at.field("declined", flag))
        case "ran":
            at.only("kind", "run", "outcome")
            return EventRan(run=at.field("run", natural), outcome=at.field("outcome", read_outcome))
        case "told":
            at.only("kind", "fact", "value")
            return EventTold(
                fact=at.field("fact", text), value=at.field("value", option(read_value))
            )
        case "finish":
            at.only("kind", "text")
            return EventFinish(text=at.field("text", text))
        case "gone":
            at.only("kind", "atOnce")
            return EventGone(at_once=at.field("atOnce", flag))
        case "resumed":
            at.only("kind")
            return EventResumed()
        case "tick":
            at.only("kind")
            return EventTick()
    unreachable()


def write_event(value: Event) -> dict[str, object]:
    match value:
        case EventBegin():
            return {"kind": "begin"}
        case EventSpeaking():
            return {"kind": "speaking"}
        case EventMaybe():
            return {"kind": "maybe", "text": value.text, "plain": value.plain}
        case EventSaid():
            return {"kind": "said", "text": value.text, "plain": value.plain, "seen": value.seen}
        case EventPressed():
            return {"kind": "pressed", "yes": value.yes, "turn": value.turn}
        case EventHeard():
            return {"kind": "heard", "id": value.id}
        case EventCut():
            return {"kind": "cut", "id": value.id, "text": value.text}
        case EventSpoke():
            return {"kind": "spoke", "call": value.call, "text": value.text}
        case EventRead():
            return {"kind": "read", "call": value.call, "reading": value.reading}
        case EventNoted():
            return {"kind": "noted", "call": value.call, "notes": write_notes(value.notes)}
        case EventSensed():
            return {
                "kind": "sensed",
                "lookout": value.lookout,
                "found": [write_note(x) for x in value.found],
            }
        case EventThought():
            return {"kind": "thought", "call": value.call}
        case EventLost():
            return {"kind": "lost", "call": value.call, "declined": value.declined}
        case EventRan():
            return {"kind": "ran", "run": value.run, "outcome": write_outcome(value.outcome)}
        case EventTold():
            return {
                "kind": "told",
                "fact": value.fact,
                "value": None if value.value is None else write_value(value.value),
            }
        case EventFinish():
            return {"kind": "finish", "text": value.text}
        case EventGone():
            return {"kind": "gone", "atOnce": value.at_once}
        case EventResumed():
            return {"kind": "resumed"}
        case EventTick():
            return {"kind": "tick"}
