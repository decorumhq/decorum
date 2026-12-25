// Generated from core/ by `lake exe render`. Don't edit it.

//! Reads the types of the core from JSON and writes them. Whatever doesn't fit is an error that says where it is.

use super::*;
use crate::json::{Error, Parsed, Place, Wire, Writer};
use crate::prelude::{List, Str};

impl Wire for Json {
    fn read(at: &Place) -> Result<Self, Error> {
        Ok(match at.value {
            Parsed::Null => Json::Null,
            Parsed::Bool(_) => Json::Bool { value: Wire::read(at)? },
            Parsed::Number(text) => Json::Num { text: json_number(text) },
            Parsed::Text(_) => Json::Str { text: Wire::read(at)? },
            Parsed::List(_) => Json::List { items: Wire::read(at)? },
            Parsed::Object(_) => Json::Obj { fields: at.fields()? },
        })
    }
    fn write(&self, to: &mut Writer) {
        match self {
            Json::Null => to.null(),
            Json::Bool { value: x } => x.write(to),
            Json::Num { text: x } => to.number(x),
            Json::Str { text: x } => x.write(to),
            Json::List { items: x } => x.write(to),
            Json::Obj { fields: x } => to.object(x),
        }
    }
}

impl Wire for Rendering {
    fn read(at: &Place) -> Result<Self, Error> {
        at.only(&["language", "text"])?;
        Ok(Rendering { language: at.field("language")?, text: at.field("text")? })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        to.field("language", &self.language);
        to.field("text", &self.text);
        to.close();
    }
}

impl Wire for Item {
    fn read(at: &Place) -> Result<Self, Error> {
        at.only(&["data", "text", "number", "also"])?;
        let data: Str = at.field("data")?;
        let text: Str = at.field("text")?;
        let number = at.maybe("number")?;
        let also = at.maybe("also")?;
        let other = Item::new(data, text);
        Ok(Item { number: number.unwrap_or(other.number), also: also.unwrap_or(other.also), ..other })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        to.field("data", &self.data);
        to.field("text", &self.text);
        to.field("number", &self.number);
        to.field("also", &self.also);
        to.close();
    }
}

impl Wire for Value {
    fn read(at: &Place) -> Result<Self, Error> {
        at.only(&["data", "text", "number", "items", "note", "also"])?;
        let data: Str = at.field("data")?;
        let text: Str = at.field("text")?;
        let number = at.maybe("number")?;
        let items = at.maybe("items")?;
        let note = at.maybe("note")?;
        let also = at.maybe("also")?;
        let other = Value::new(data, text);
        Ok(Value {
            number: number.unwrap_or(other.number),
            items: items.unwrap_or(other.items),
            note: note.unwrap_or(other.note),
            also: also.unwrap_or(other.also),
            ..other
        })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        to.field("data", &self.data);
        to.field("text", &self.text);
        to.field("number", &self.number);
        to.field("items", &self.items);
        to.field("note", &self.note);
        to.field("also", &self.also);
        to.close();
    }
}

impl Wire for Trust {
    fn read(at: &Place) -> Result<Self, Error> {
        at.one_of(&[("assumed", Trust::Assumed), ("heard", Trust::Heard), ("verified", Trust::Verified)])
    }
    fn write(&self, to: &mut Writer) {
        to.text(match self {
            Trust::Assumed => "assumed",
            Trust::Heard => "heard",
            Trust::Verified => "verified",
        })
    }
}

impl Wire for Test {
    fn read(at: &Place) -> Result<Self, Error> {
        Ok(match at.kind(&["holds", "known", "is", "isNot", "atMost", "atLeast"])? {
            "holds" => {
                at.only(&["kind"])?;
                Test::Holds
            }
            "known" => {
                at.only(&["kind"])?;
                Test::Known
            }
            "is" => {
                at.only(&["kind", "data"])?;
                Test::Is { data: at.field("data")? }
            }
            "isNot" => {
                at.only(&["kind", "data"])?;
                Test::IsNot { data: at.field("data")? }
            }
            "atMost" => {
                at.only(&["kind", "limit"])?;
                Test::AtMost { limit: at.field("limit")? }
            }
            "atLeast" => {
                at.only(&["kind", "limit"])?;
                Test::AtLeast { limit: at.field("limit")? }
            }
            _ => unreachable!(),
        })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        match self {
            Test::Holds => {
                to.kind("holds");
            }
            Test::Known => {
                to.kind("known");
            }
            Test::Is { data } => {
                to.kind("is");
                to.field("data", data);
            }
            Test::IsNot { data } => {
                to.kind("isNot");
                to.field("data", data);
            }
            Test::AtMost { limit } => {
                to.kind("atMost");
                to.field("limit", limit);
            }
            Test::AtLeast { limit } => {
                to.kind("atLeast");
                to.field("limit", limit);
            }
        }
        to.close();
    }
}

impl Wire for Need {
    fn read(at: &Place) -> Result<Self, Error> {
        at.only(&["fact", "trust", "test"])?;
        let fact: Str = at.field("fact")?;
        let trust = at.maybe("trust")?;
        let test = at.maybe("test")?;
        let other = Need::new(fact);
        Ok(Need { trust: trust.unwrap_or(other.trust), test: test.unwrap_or(other.test), ..other })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        to.field("fact", &self.fact);
        to.field("trust", &self.trust);
        to.field("test", &self.test);
        to.close();
    }
}

impl Wire for Piece {
    fn read(at: &Place) -> Result<Self, Error> {
        Ok(match at.kind(&["words", "value"])? {
            "words" => {
                at.only(&["kind", "text"])?;
                Piece::Words { text: at.field("text")? }
            }
            "value" => {
                at.only(&["kind", "facts"])?;
                Piece::Value { facts: at.field("facts")? }
            }
            _ => unreachable!(),
        })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        match self {
            Piece::Words { text } => {
                to.kind("words");
                to.field("text", text);
            }
            Piece::Value { facts } => {
                to.kind("value");
                to.field("facts", facts);
            }
        }
        to.close();
    }
}

impl Wire for Work {
    fn read(at: &Place) -> Result<Self, Error> {
        at.only(&["act", "wait", "done", "unsure", "tries", "changes", "limit", "away", "whatIf"])?;
        let act = at.maybe("act")?;
        let wait = at.maybe("wait")?;
        let done = at.maybe("done")?;
        let unsure = at.maybe("unsure")?;
        let tries = at.maybe("tries")?;
        let changes = at.maybe("changes")?;
        let limit = at.maybe("limit")?;
        let away = at.maybe("away")?;
        let what_if = at.maybe("whatIf")?;
        let other = Work::default();
        Ok(Work {
            act: act.unwrap_or(other.act),
            wait: wait.unwrap_or(other.wait),
            done: done.unwrap_or(other.done),
            unsure: unsure.unwrap_or(other.unsure),
            tries: tries.unwrap_or(other.tries),
            changes: changes.unwrap_or(other.changes),
            limit: limit.unwrap_or(other.limit),
            away: away.unwrap_or(other.away),
            what_if: what_if.unwrap_or(other.what_if),
        })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        to.field("act", &self.act);
        to.field("wait", &self.wait);
        to.field("done", &self.done);
        to.field("unsure", &self.unsure);
        to.field("tries", &self.tries);
        to.field("changes", &self.changes);
        to.field("limit", &self.limit);
        to.field("away", &self.away);
        to.field("whatIf", &self.what_if);
        to.close();
    }
}

impl Wire for How {
    fn read(at: &Place) -> Result<Self, Error> {
        Ok(match at.kind(&["ask", "infer", "pick", "run", "say", "confirm", "know", "given", "watch"])? {
            "ask" => {
                at.only(&["kind"])?;
                How::Ask
            }
            "infer" => {
                at.only(&["kind"])?;
                How::Infer
            }
            "pick" => {
                at.only(&["kind", "list"])?;
                How::Pick { list: at.field("list")? }
            }
            "run" => {
                at.only(&["kind", "work"])?;
                How::Run { work: at.field("work")? }
            }
            "say" => {
                at.only(&["kind", "line"])?;
                How::Say { line: at.field("line")? }
            }
            "confirm" => {
                at.only(&["kind", "line", "button"])?;
                How::Confirm { line: at.field("line")?, button: at.field("button")? }
            }
            "know" => {
                at.only(&["kind", "text"])?;
                How::Know { text: at.field("text")? }
            }
            "given" => {
                at.only(&["kind"])?;
                How::Given
            }
            "watch" => {
                at.only(&["kind"])?;
                How::Watch
            }
            _ => unreachable!(),
        })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        match self {
            How::Ask => {
                to.kind("ask");
            }
            How::Infer => {
                to.kind("infer");
            }
            How::Pick { list } => {
                to.kind("pick");
                to.field("list", list);
            }
            How::Run { work } => {
                to.kind("run");
                to.field("work", work);
            }
            How::Say { line } => {
                to.kind("say");
                to.field("line", line);
            }
            How::Confirm { line, button } => {
                to.kind("confirm");
                to.field("line", line);
                to.field("button", button);
            }
            How::Know { text } => {
                to.kind("know");
                to.field("text", text);
            }
            How::Given => {
                to.kind("given");
            }
            How::Watch => {
                to.kind("watch");
            }
        }
        to.close();
    }
}

impl Wire for Fact {
    fn read(at: &Place) -> Result<Self, Error> {
        at.only(&["name", "about", "how", "needs", "lasts", "secret", "chosen", "optional", "unasked", "slow"])?;
        let name: Str = at.field("name")?;
        let about: Str = at.field("about")?;
        let how = at.field("how")?;
        let needs = at.maybe("needs")?;
        let lasts = at.maybe("lasts")?;
        let secret = at.maybe("secret")?;
        let chosen = at.maybe("chosen")?;
        let optional = at.maybe("optional")?;
        let unasked = at.maybe("unasked")?;
        let slow = at.maybe("slow")?;
        let other = Fact::new(name, about, how);
        Ok(Fact {
            needs: needs.unwrap_or(other.needs),
            lasts: lasts.unwrap_or(other.lasts),
            secret: secret.unwrap_or(other.secret),
            chosen: chosen.unwrap_or(other.chosen),
            optional: optional.unwrap_or(other.optional),
            unasked: unasked.unwrap_or(other.unasked),
            slow: slow.unwrap_or(other.slow),
            ..other
        })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        to.field("name", &self.name);
        to.field("about", &self.about);
        to.field("how", &self.how);
        to.field("needs", &self.needs);
        to.field("lasts", &self.lasts);
        to.field("secret", &self.secret);
        to.field("chosen", &self.chosen);
        to.field("optional", &self.optional);
        to.field("unasked", &self.unasked);
        to.field("slow", &self.slow);
        to.close();
    }
}

impl Wire for Pace {
    fn read(at: &Place) -> Result<Self, Error> {
        at.only(&["first", "again", "limit", "quiet", "nudges", "watch"])?;
        let first = at.maybe("first")?;
        let again = at.maybe("again")?;
        let limit = at.maybe("limit")?;
        let quiet = at.maybe("quiet")?;
        let nudges = at.maybe("nudges")?;
        let watch = at.maybe("watch")?;
        let other = Pace::default();
        Ok(Pace {
            first: first.unwrap_or(other.first),
            again: again.unwrap_or(other.again),
            limit: limit.unwrap_or(other.limit),
            quiet: quiet.unwrap_or(other.quiet),
            nudges: nudges.unwrap_or(other.nudges),
            watch: watch.unwrap_or(other.watch),
        })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        to.field("first", &self.first);
        to.field("again", &self.again);
        to.field("limit", &self.limit);
        to.field("quiet", &self.quiet);
        to.field("nudges", &self.nudges);
        to.field("watch", &self.watch);
        to.close();
    }
}

impl Wire for Wording {
    fn read(at: &Place) -> Result<Self, Error> {
        at.only(&["fact", "line", "wait", "done", "unsure", "blank"])?;
        let fact: Str = at.field("fact")?;
        let line = at.maybe("line")?;
        let wait = at.maybe("wait")?;
        let done = at.maybe("done")?;
        let unsure = at.maybe("unsure")?;
        let blank = at.maybe("blank")?;
        let other = Wording::new(fact);
        Ok(Wording {
            line: line.unwrap_or(other.line),
            wait: wait.unwrap_or(other.wait),
            done: done.unwrap_or(other.done),
            unsure: unsure.unwrap_or(other.unsure),
            blank: blank.unwrap_or(other.blank),
            ..other
        })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        to.field("fact", &self.fact);
        to.field("line", &self.line);
        to.field("wait", &self.wait);
        to.field("done", &self.done);
        to.field("unsure", &self.unsure);
        to.field("blank", &self.blank);
        to.close();
    }
}

impl Wire for Tongue {
    fn read(at: &Place) -> Result<Self, Error> {
        at.only(&["language", "opening", "fillers", "fallback", "lines"])?;
        let language: Str = at.field("language")?;
        let opening = at.maybe("opening")?;
        let fillers = at.maybe("fillers")?;
        let fallback = at.maybe("fallback")?;
        let lines = at.maybe("lines")?;
        let other = Tongue::new(language);
        Ok(Tongue {
            opening: opening.unwrap_or(other.opening),
            fillers: fillers.unwrap_or(other.fillers),
            fallback: fallback.unwrap_or(other.fallback),
            lines: lines.unwrap_or(other.lines),
            ..other
        })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        to.field("language", &self.language);
        to.field("opening", &self.opening);
        to.field("fillers", &self.fillers);
        to.field("fallback", &self.fallback);
        to.field("lines", &self.lines);
        to.close();
    }
}

impl Wire for Agent {
    fn read(at: &Place) -> Result<Self, Error> {
        at.only(&[
            "role", "opening", "facts", "can", "always", "guidance", "human", "bare", "pace", "fillers", "fallback",
            "language", "tongues",
        ])?;
        let role: Str = at.field("role")?;
        let opening = at.maybe("opening")?;
        let facts: List<Fact> = at.field("facts")?;
        let can = at.maybe("can")?;
        let always = at.maybe("always")?;
        let guidance = at.maybe("guidance")?;
        let human = at.maybe("human")?;
        let bare = at.maybe("bare")?;
        let pace = at.maybe("pace")?;
        let fillers = at.maybe("fillers")?;
        let fallback = at.maybe("fallback")?;
        let language = at.maybe("language")?;
        let tongues = at.maybe("tongues")?;
        let other = Agent::new(role, facts);
        Ok(Agent {
            opening: opening.unwrap_or(other.opening),
            can: can.unwrap_or(other.can),
            always: always.unwrap_or(other.always),
            guidance: guidance.unwrap_or(other.guidance),
            human: human.unwrap_or(other.human),
            bare: bare.unwrap_or(other.bare),
            pace: pace.unwrap_or(other.pace),
            fillers: fillers.unwrap_or(other.fillers),
            fallback: fallback.unwrap_or(other.fallback),
            language: language.unwrap_or(other.language),
            tongues: tongues.unwrap_or(other.tongues),
            ..other
        })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        to.field("role", &self.role);
        to.field("opening", &self.opening);
        to.field("facts", &self.facts);
        to.field("can", &self.can);
        to.field("always", &self.always);
        to.field("guidance", &self.guidance);
        to.field("human", &self.human);
        to.field("bare", &self.bare);
        to.field("pace", &self.pace);
        to.field("fillers", &self.fillers);
        to.field("fallback", &self.fallback);
        to.field("language", &self.language);
        to.field("tongues", &self.tongues);
        to.close();
    }
}

impl Wire for Input {
    fn read(at: &Place) -> Result<Self, Error> {
        at.only(&["fact", "value", "trust"])?;
        Ok(Input { fact: at.field("fact")?, value: at.field("value")?, trust: at.field("trust")? })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        to.field("fact", &self.fact);
        to.field("value", &self.value);
        to.field("trust", &self.trust);
        to.close();
    }
}

impl Wire for Known {
    fn read(at: &Place) -> Result<Self, Error> {
        at.only(&["fact", "value", "trust", "inputs", "since", "firm", "spent", "turn"])?;
        let fact: Str = at.field("fact")?;
        let value = at.field("value")?;
        let trust = at.field("trust")?;
        let inputs = at.maybe("inputs")?;
        let since = at.field("since")?;
        let firm = at.maybe("firm")?;
        let spent = at.maybe("spent")?;
        let turn = at.maybe("turn")?;
        let other = Known::new(fact, value, trust, since);
        Ok(Known {
            inputs: inputs.unwrap_or(other.inputs),
            firm: firm.unwrap_or(other.firm),
            spent: spent.unwrap_or(other.spent),
            turn: turn.unwrap_or(other.turn),
            ..other
        })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        to.field("fact", &self.fact);
        to.field("value", &self.value);
        to.field("trust", &self.trust);
        to.field("inputs", &self.inputs);
        to.field("since", &self.since);
        to.field("firm", &self.firm);
        to.field("spent", &self.spent);
        to.field("turn", &self.turn);
        to.close();
    }
}

impl Wire for Run {
    fn read(at: &Place) -> Result<Self, Error> {
        at.only(&["id", "fact", "inputs", "roots", "since", "told", "late", "aside", "again", "past"])?;
        let id = at.field("id")?;
        let fact: Str = at.field("fact")?;
        let inputs: List<Input> = at.field("inputs")?;
        let roots = at.maybe("roots")?;
        let since = at.field("since")?;
        let told = at.maybe("told")?;
        let late = at.maybe("late")?;
        let aside = at.maybe("aside")?;
        let again = at.maybe("again")?;
        let past = at.maybe("past")?;
        let other = Run::new(id, fact, inputs, since);
        Ok(Run {
            roots: roots.unwrap_or(other.roots),
            told: told.unwrap_or(other.told),
            late: late.unwrap_or(other.late),
            aside: aside.unwrap_or(other.aside),
            again: again.unwrap_or(other.again),
            past: past.unwrap_or(other.past),
            ..other
        })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        to.field("id", &self.id);
        to.field("fact", &self.fact);
        to.field("inputs", &self.inputs);
        to.field("roots", &self.roots);
        to.field("since", &self.since);
        to.field("told", &self.told);
        to.field("late", &self.late);
        to.field("aside", &self.aside);
        to.field("again", &self.again);
        to.field("past", &self.past);
        to.close();
    }
}

impl Wire for Failure {
    fn read(at: &Place) -> Result<Self, Error> {
        at.only(&["id", "fact", "inputs", "roots", "reason", "broke", "again", "aside", "free", "worded", "stale"])?;
        let id = at.field("id")?;
        let fact: Str = at.field("fact")?;
        let inputs: List<Input> = at.field("inputs")?;
        let roots = at.maybe("roots")?;
        let reason: Str = at.field("reason")?;
        let broke = at.maybe("broke")?;
        let again = at.maybe("again")?;
        let aside = at.maybe("aside")?;
        let free = at.maybe("free")?;
        let worded = at.maybe("worded")?;
        let stale = at.maybe("stale")?;
        let other = Failure::new(id, fact, inputs, reason);
        Ok(Failure {
            roots: roots.unwrap_or(other.roots),
            broke: broke.unwrap_or(other.broke),
            again: again.unwrap_or(other.again),
            aside: aside.unwrap_or(other.aside),
            free: free.unwrap_or(other.free),
            worded: worded.unwrap_or(other.worded),
            stale: stale.unwrap_or(other.stale),
            ..other
        })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        to.field("id", &self.id);
        to.field("fact", &self.fact);
        to.field("inputs", &self.inputs);
        to.field("roots", &self.roots);
        to.field("reason", &self.reason);
        to.field("broke", &self.broke);
        to.field("again", &self.again);
        to.field("aside", &self.aside);
        to.field("free", &self.free);
        to.field("worded", &self.worded);
        to.field("stale", &self.stale);
        to.close();
    }
}

impl Wire for Deed {
    fn read(at: &Place) -> Result<Self, Error> {
        at.only(&["fact", "inputs", "value", "since"])?;
        Ok(Deed {
            fact: at.field("fact")?,
            inputs: at.field("inputs")?,
            value: at.field("value")?,
            since: at.field("since")?,
        })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        to.field("fact", &self.fact);
        to.field("inputs", &self.inputs);
        to.field("value", &self.value);
        to.field("since", &self.since);
        to.close();
    }
}

impl Wire for Speaker {
    fn read(at: &Place) -> Result<Self, Error> {
        at.one_of(&[("person", Speaker::Person), ("agent", Speaker::Agent)])
    }
    fn write(&self, to: &mut Writer) {
        to.text(match self {
            Speaker::Person => "person",
            Speaker::Agent => "agent",
        })
    }
}

impl Wire for Hearing {
    fn read(at: &Place) -> Result<Self, Error> {
        at.one_of(&[("saying", Hearing::Saying), ("heard", Hearing::Heard), ("cut", Hearing::Cut)])
    }
    fn write(&self, to: &mut Writer) {
        to.text(match self {
            Hearing::Saying => "saying",
            Hearing::Heard => "heard",
            Hearing::Cut => "cut",
        })
    }
}

impl Wire for Turn {
    fn read(at: &Place) -> Result<Self, Error> {
        at.only(&[
            "id", "who", "text", "plain", "hearing", "own", "line", "inputs", "roots", "core", "receipt", "seen",
        ])?;
        let id = at.maybe("id")?;
        let who = at.maybe("who")?;
        let text: Str = at.field("text")?;
        let plain = at.maybe("plain")?;
        let hearing = at.maybe("hearing")?;
        let own = at.maybe("own")?;
        let line = at.maybe("line")?;
        let inputs = at.maybe("inputs")?;
        let roots = at.maybe("roots")?;
        let core = at.maybe("core")?;
        let receipt = at.maybe("receipt")?;
        let seen = at.maybe("seen")?;
        let other = Turn::new(text);
        Ok(Turn {
            id: id.unwrap_or(other.id),
            who: who.unwrap_or(other.who),
            plain: plain.unwrap_or(other.plain),
            hearing: hearing.unwrap_or(other.hearing),
            own: own.unwrap_or(other.own),
            line: line.unwrap_or(other.line),
            inputs: inputs.unwrap_or(other.inputs),
            roots: roots.unwrap_or(other.roots),
            core: core.unwrap_or(other.core),
            receipt: receipt.unwrap_or(other.receipt),
            seen: seen.unwrap_or(other.seen),
            ..other
        })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        to.field("id", &self.id);
        to.field("who", &self.who);
        to.field("text", &self.text);
        to.field("plain", &self.plain);
        to.field("hearing", &self.hearing);
        to.field("own", &self.own);
        to.field("line", &self.line);
        to.field("inputs", &self.inputs);
        to.field("roots", &self.roots);
        to.field("core", &self.core);
        to.field("receipt", &self.receipt);
        to.field("seen", &self.seen);
        to.close();
    }
}

impl Wire for Question {
    fn read(at: &Place) -> Result<Self, Error> {
        at.only(&["turn", "text", "fact", "inputs", "roots"])?;
        let turn = at.field("turn")?;
        let text: Str = at.field("text")?;
        let fact: Str = at.field("fact")?;
        let inputs: List<Input> = at.field("inputs")?;
        let roots = at.maybe("roots")?;
        let other = Question::new(turn, text, fact, inputs);
        Ok(Question { roots: roots.unwrap_or(other.roots), ..other })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        to.field("turn", &self.turn);
        to.field("text", &self.text);
        to.field("fact", &self.fact);
        to.field("inputs", &self.inputs);
        to.field("roots", &self.roots);
        to.close();
    }
}

impl Wire for Note {
    fn read(at: &Place) -> Result<Self, Error> {
        at.only(&["fact", "value", "quote"])?;
        let fact: Str = at.field("fact")?;
        let value = at.field("value")?;
        let quote = at.maybe("quote")?;
        let other = Note::new(fact, value);
        Ok(Note { quote: quote.unwrap_or(other.quote), ..other })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        to.field("fact", &self.fact);
        to.field("value", &self.value);
        to.field("quote", &self.quote);
        to.close();
    }
}

impl Wire for Reading {
    fn read(at: &Place) -> Result<Self, Error> {
        at.one_of(&[("yes", Reading::Yes), ("no", Reading::No), ("other", Reading::Other)])
    }
    fn write(&self, to: &mut Writer) {
        to.text(match self {
            Reading::Yes => "yes",
            Reading::No => "no",
            Reading::Other => "other",
        })
    }
}

impl Wire for Omission {
    fn read(at: &Place) -> Result<Self, Error> {
        at.only(&["fact", "quote"])?;
        let fact: Str = at.field("fact")?;
        let quote = at.maybe("quote")?;
        let other = Omission::new(fact);
        Ok(Omission { quote: quote.unwrap_or(other.quote), ..other })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        to.field("fact", &self.fact);
        to.field("quote", &self.quote);
        to.close();
    }
}

impl Wire for Exchange {
    fn read(at: &Place) -> Result<Self, Error> {
        at.only(&["question", "reply", "without"])?;
        let question: Str = at.field("question")?;
        let reply: Str = at.field("reply")?;
        let without = at.maybe("without")?;
        let other = Exchange::new(question, reply);
        Ok(Exchange { without: without.unwrap_or(other.without), ..other })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        to.field("question", &self.question);
        to.field("reply", &self.reply);
        to.field("without", &self.without);
        to.close();
    }
}

impl Wire for Suppose {
    fn read(at: &Place) -> Result<Self, Error> {
        at.only(&["fact", "given"])?;
        Ok(Suppose { fact: at.field("fact")?, given: at.field("given")? })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        to.field("fact", &self.fact);
        to.field("given", &self.given);
        to.close();
    }
}

impl Wire for Notes {
    fn read(at: &Place) -> Result<Self, Error> {
        at.only(&["facts", "want", "drop", "asked", "without", "suppose", "wait", "human", "bye", "faults"])?;
        Ok(Notes {
            facts: at.field_or_default("facts")?,
            want: at.field_or_default("want")?,
            drop: at.field_or_default("drop")?,
            asked: at.field_or_default("asked")?,
            without: at.field_or_default("without")?,
            suppose: at.field_or_default("suppose")?,
            wait: at.field_or_default("wait")?,
            human: at.field_or_default("human")?,
            bye: at.field_or_default("bye")?,
            faults: at.field_or_default("faults")?,
        })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        to.field("facts", &self.facts);
        to.field("want", &self.want);
        to.field("drop", &self.drop);
        to.field("asked", &self.asked);
        to.field("without", &self.without);
        to.field("suppose", &self.suppose);
        to.field("wait", &self.wait);
        to.field("human", &self.human);
        to.field("bye", &self.bye);
        to.field("faults", &self.faults);
        to.close();
    }
}

impl Wire for Thought {
    fn read(at: &Place) -> Result<Self, Error> {
        at.only(&[
            "id", "since", "guess", "draft", "question", "reading", "words", "muted", "mending", "shown", "asked",
            "wants", "asides", "failed", "due", "parting", "vital", "noted", "notes", "finished",
        ])?;
        let id = at.field("id")?;
        let since = at.field("since")?;
        let guess = at.maybe("guess")?;
        let draft = at.maybe("draft")?;
        let question = at.maybe("question")?;
        let reading = at.maybe("reading")?;
        let words = at.maybe("words")?;
        let muted = at.maybe("muted")?;
        let mending = at.maybe("mending")?;
        let shown = at.maybe("shown")?;
        let asked = at.maybe("asked")?;
        let wants = at.maybe("wants")?;
        let asides = at.maybe("asides")?;
        let failed = at.maybe("failed")?;
        let due = at.maybe("due")?;
        let parting = at.maybe("parting")?;
        let vital = at.maybe("vital")?;
        let noted = at.maybe("noted")?;
        let notes = at.maybe("notes")?;
        let finished = at.maybe("finished")?;
        let other = Thought::new(id, since);
        Ok(Thought {
            guess: guess.unwrap_or(other.guess),
            draft: draft.unwrap_or(other.draft),
            question: question.unwrap_or(other.question),
            reading: reading.unwrap_or(other.reading),
            words: words.unwrap_or(other.words),
            muted: muted.unwrap_or(other.muted),
            mending: mending.unwrap_or(other.mending),
            shown: shown.unwrap_or(other.shown),
            asked: asked.unwrap_or(other.asked),
            wants: wants.unwrap_or(other.wants),
            asides: asides.unwrap_or(other.asides),
            failed: failed.unwrap_or(other.failed),
            due: due.unwrap_or(other.due),
            parting: parting.unwrap_or(other.parting),
            vital: vital.unwrap_or(other.vital),
            noted: noted.unwrap_or(other.noted),
            notes: notes.unwrap_or(other.notes),
            finished: finished.unwrap_or(other.finished),
            ..other
        })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        to.field("id", &self.id);
        to.field("since", &self.since);
        to.field("guess", &self.guess);
        to.field("draft", &self.draft);
        to.field("question", &self.question);
        to.field("reading", &self.reading);
        to.field("words", &self.words);
        to.field("muted", &self.muted);
        to.field("mending", &self.mending);
        to.field("shown", &self.shown);
        to.field("asked", &self.asked);
        to.field("wants", &self.wants);
        to.field("asides", &self.asides);
        to.field("failed", &self.failed);
        to.field("due", &self.due);
        to.field("parting", &self.parting);
        to.field("vital", &self.vital);
        to.field("noted", &self.noted);
        to.field("notes", &self.notes);
        to.field("finished", &self.finished);
        to.close();
    }
}

impl Wire for Lookout {
    fn read(at: &Place) -> Result<Self, Error> {
        at.only(&["id", "since", "guess", "late", "found"])?;
        let id = at.field("id")?;
        let since = at.field("since")?;
        let guess = at.maybe("guess")?;
        let late = at.maybe("late")?;
        let found = at.maybe("found")?;
        let other = Lookout::new(id, since);
        Ok(Lookout {
            guess: guess.unwrap_or(other.guess),
            late: late.unwrap_or(other.late),
            found: found.unwrap_or(other.found),
            ..other
        })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        to.field("id", &self.id);
        to.field("since", &self.since);
        to.field("guess", &self.guess);
        to.field("late", &self.late);
        to.field("found", &self.found);
        to.close();
    }
}

impl Wire for Message {
    fn read(at: &Place) -> Result<Self, Error> {
        at.only(&["who", "text"])?;
        Ok(Message { who: at.field("who")?, text: at.field("text")? })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        to.field("who", &self.who);
        to.field("text", &self.text);
        to.close();
    }
}

impl Wire for Prompt {
    fn read(at: &Place) -> Result<Self, Error> {
        at.only(&["system", "messages", "situation"])?;
        Ok(Prompt { system: at.field("system")?, messages: at.field("messages")?, situation: at.field("situation")? })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        to.field("system", &self.system);
        to.field("messages", &self.messages);
        to.field("situation", &self.situation);
        to.close();
    }
}

impl Wire for Effect {
    fn read(at: &Place) -> Result<Self, Error> {
        Ok(
            match at.kind(&[
                "think", "watch", "missed", "forget", "say", "close", "hush", "run", "wake", "handoff", "leave",
            ])? {
                "think" => {
                    at.only(&["kind", "id", "prompt", "exchange"])?;
                    Effect::Think { id: at.field("id")?, prompt: at.field("prompt")?, exchange: at.field("exchange")? }
                }
                "watch" => {
                    at.only(&["kind", "id", "exchange"])?;
                    Effect::Watch { id: at.field("id")?, exchange: at.field("exchange")? }
                }
                "missed" => {
                    at.only(&["kind", "id"])?;
                    Effect::Missed { id: at.field("id")? }
                }
                "forget" => {
                    at.only(&["kind", "id"])?;
                    Effect::Forget { id: at.field("id")? }
                }
                "say" => {
                    at.only(&["kind", "id", "text"])?;
                    Effect::Say { id: at.field("id")?, text: at.field("text")? }
                }
                "close" => {
                    at.only(&["kind", "id"])?;
                    Effect::Close { id: at.field("id")? }
                }
                "hush" => {
                    at.only(&["kind"])?;
                    Effect::Hush
                }
                "run" => {
                    at.only(&["kind", "id", "fact", "inputs"])?;
                    Effect::Run { id: at.field("id")?, fact: at.field("fact")?, inputs: at.field("inputs")? }
                }
                "wake" => {
                    at.only(&["kind", "time"])?;
                    Effect::Wake { time: at.field("time")? }
                }
                "handoff" => {
                    at.only(&["kind", "reason"])?;
                    Effect::Handoff { reason: at.field("reason")? }
                }
                "leave" => {
                    at.only(&["kind"])?;
                    Effect::Leave
                }
                _ => unreachable!(),
            },
        )
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        match self {
            Effect::Think { id, prompt, exchange } => {
                to.kind("think");
                to.field("id", id);
                to.field("prompt", prompt);
                to.field("exchange", exchange);
            }
            Effect::Watch { id, exchange } => {
                to.kind("watch");
                to.field("id", id);
                to.field("exchange", exchange);
            }
            Effect::Missed { id } => {
                to.kind("missed");
                to.field("id", id);
            }
            Effect::Forget { id } => {
                to.kind("forget");
                to.field("id", id);
            }
            Effect::Say { id, text } => {
                to.kind("say");
                to.field("id", id);
                to.field("text", text);
            }
            Effect::Close { id } => {
                to.kind("close");
                to.field("id", id);
            }
            Effect::Hush => {
                to.kind("hush");
            }
            Effect::Run { id, fact, inputs } => {
                to.kind("run");
                to.field("id", id);
                to.field("fact", fact);
                to.field("inputs", inputs);
            }
            Effect::Wake { time } => {
                to.kind("wake");
                to.field("time", time);
            }
            Effect::Handoff { reason } => {
                to.kind("handoff");
                to.field("reason", reason);
            }
            Effect::Leave => {
                to.kind("leave");
            }
        }
        to.close();
    }
}

impl Wire for Aside {
    fn read(at: &Place) -> Result<Self, Error> {
        at.only(&["fact", "inputs", "text", "turn"])?;
        let fact: Str = at.field("fact")?;
        let inputs: List<Input> = at.field("inputs")?;
        let text: Str = at.field("text")?;
        let turn = at.maybe("turn")?;
        let other = Aside::new(fact, inputs, text);
        Ok(Aside { turn: turn.unwrap_or(other.turn), ..other })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        to.field("fact", &self.fact);
        to.field("inputs", &self.inputs);
        to.field("text", &self.text);
        to.field("turn", &self.turn);
        to.close();
    }
}

impl Wire for Admission {
    fn read(at: &Place) -> Result<Self, Error> {
        at.only(&["run", "turn"])?;
        Ok(Admission { run: at.field("run")?, turn: at.field("turn")? })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        to.field("run", &self.run);
        to.field("turn", &self.turn);
        to.close();
    }
}

impl Wire for Repeat {
    fn read(at: &Place) -> Result<Self, Error> {
        at.only(&["fact", "since"])?;
        Ok(Repeat { fact: at.field("fact")?, since: at.field("since")? })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        to.field("fact", &self.fact);
        to.field("since", &self.since);
        to.close();
    }
}

impl Wire for State {
    fn read(at: &Place) -> Result<Self, Error> {
        at.only(&[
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
        ])?;
        let known = at.maybe("known")?;
        let wants = at.maybe("wants")?;
        let leaning = at.maybe("leaning")?;
        let runs = at.maybe("runs")?;
        let failures = at.maybe("failures")?;
        let admitted = at.maybe("admitted")?;
        let deeds = at.maybe("deeds")?;
        let asides = at.maybe("asides")?;
        let talk = at.maybe("talk")?;
        let hidden = at.maybe("hidden")?;
        let receipts = at.maybe("receipts")?;
        let question = at.maybe("question")?;
        let asked = at.maybe("asked")?;
        let declined = at.maybe("declined")?;
        let thought = at.maybe("thought")?;
        let lookouts = at.maybe("lookouts")?;
        let news = at.maybe("news")?;
        let unread = at.maybe("unread")?;
        let settled = at.maybe("settled")?;
        let offered = at.maybe("offered")?;
        let latest = at.maybe("latest")?;
        let due = at.maybe("due")?;
        let refused = at.maybe("refused")?;
        let extra = at.maybe("extra")?;
        let calls = at.maybe("calls")?;
        let lost = at.maybe("lost")?;
        let person = at.maybe("person")?;
        let owed = at.maybe("owed")?;
        let unanswered = at.maybe("unanswered")?;
        let urged = at.maybe("urged")?;
        let agreed = at.maybe("agreed")?;
        let vain = at.maybe("vain")?;
        let fillers = at.maybe("fillers")?;
        let filled = at.maybe("filled")?;
        let missed = at.maybe("missed")?;
        let quiet = at.maybe("quiet")?;
        let patient = at.maybe("patient")?;
        let recheck = at.maybe("recheck")?;
        let sought = at.maybe("sought")?;
        let begged = at.maybe("begged")?;
        let waived = at.maybe("waived")?;
        let hints = at.maybe("hints")?;
        let repeats = at.maybe("repeats")?;
        let rechecks = at.maybe("rechecks")?;
        let lacked = at.maybe("lacked")?;
        let nudged = at.maybe("nudged")?;
        let lull = at.maybe("lull")?;
        let leaving = at.maybe("leaving")?;
        let gone = at.maybe("gone")?;
        let over = at.maybe("over")?;
        let next_id = at.maybe("nextId")?;
        let out = at.maybe("out")?;
        let other = State::default();
        Ok(State {
            known: known.unwrap_or(other.known),
            wants: wants.unwrap_or(other.wants),
            leaning: leaning.unwrap_or(other.leaning),
            runs: runs.unwrap_or(other.runs),
            failures: failures.unwrap_or(other.failures),
            admitted: admitted.unwrap_or(other.admitted),
            deeds: deeds.unwrap_or(other.deeds),
            asides: asides.unwrap_or(other.asides),
            talk: talk.unwrap_or(other.talk),
            hidden: hidden.unwrap_or(other.hidden),
            receipts: receipts.unwrap_or(other.receipts),
            question: question.unwrap_or(other.question),
            asked: asked.unwrap_or(other.asked),
            declined: declined.unwrap_or(other.declined),
            thought: thought.unwrap_or(other.thought),
            lookouts: lookouts.unwrap_or(other.lookouts),
            news: news.unwrap_or(other.news),
            unread: unread.unwrap_or(other.unread),
            settled: settled.unwrap_or(other.settled),
            offered: offered.unwrap_or(other.offered),
            latest: latest.unwrap_or(other.latest),
            due: due.unwrap_or(other.due),
            refused: refused.unwrap_or(other.refused),
            extra: extra.unwrap_or(other.extra),
            calls: calls.unwrap_or(other.calls),
            lost: lost.unwrap_or(other.lost),
            person: person.unwrap_or(other.person),
            owed: owed.unwrap_or(other.owed),
            unanswered: unanswered.unwrap_or(other.unanswered),
            urged: urged.unwrap_or(other.urged),
            agreed: agreed.unwrap_or(other.agreed),
            vain: vain.unwrap_or(other.vain),
            fillers: fillers.unwrap_or(other.fillers),
            filled: filled.unwrap_or(other.filled),
            missed: missed.unwrap_or(other.missed),
            quiet: quiet.unwrap_or(other.quiet),
            patient: patient.unwrap_or(other.patient),
            recheck: recheck.unwrap_or(other.recheck),
            sought: sought.unwrap_or(other.sought),
            begged: begged.unwrap_or(other.begged),
            waived: waived.unwrap_or(other.waived),
            hints: hints.unwrap_or(other.hints),
            repeats: repeats.unwrap_or(other.repeats),
            rechecks: rechecks.unwrap_or(other.rechecks),
            lacked: lacked.unwrap_or(other.lacked),
            nudged: nudged.unwrap_or(other.nudged),
            lull: lull.unwrap_or(other.lull),
            leaving: leaving.unwrap_or(other.leaving),
            gone: gone.unwrap_or(other.gone),
            over: over.unwrap_or(other.over),
            next_id: next_id.unwrap_or(other.next_id),
            out: out.unwrap_or(other.out),
        })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        to.field("known", &self.known);
        to.field("wants", &self.wants);
        to.field("leaning", &self.leaning);
        to.field("runs", &self.runs);
        to.field("failures", &self.failures);
        to.field("admitted", &self.admitted);
        to.field("deeds", &self.deeds);
        to.field("asides", &self.asides);
        to.field("talk", &self.talk);
        to.field("hidden", &self.hidden);
        to.field("receipts", &self.receipts);
        to.field("question", &self.question);
        to.field("asked", &self.asked);
        to.field("declined", &self.declined);
        to.field("thought", &self.thought);
        to.field("lookouts", &self.lookouts);
        to.field("news", &self.news);
        to.field("unread", &self.unread);
        to.field("settled", &self.settled);
        to.field("offered", &self.offered);
        to.field("latest", &self.latest);
        to.field("due", &self.due);
        to.field("refused", &self.refused);
        to.field("extra", &self.extra);
        to.field("calls", &self.calls);
        to.field("lost", &self.lost);
        to.field("person", &self.person);
        to.field("owed", &self.owed);
        to.field("unanswered", &self.unanswered);
        to.field("urged", &self.urged);
        to.field("agreed", &self.agreed);
        to.field("vain", &self.vain);
        to.field("fillers", &self.fillers);
        to.field("filled", &self.filled);
        to.field("missed", &self.missed);
        to.field("quiet", &self.quiet);
        to.field("patient", &self.patient);
        to.field("recheck", &self.recheck);
        to.field("sought", &self.sought);
        to.field("begged", &self.begged);
        to.field("waived", &self.waived);
        to.field("hints", &self.hints);
        to.field("repeats", &self.repeats);
        to.field("rechecks", &self.rechecks);
        to.field("lacked", &self.lacked);
        to.field("nudged", &self.nudged);
        to.field("lull", &self.lull);
        to.field("leaving", &self.leaving);
        to.field("gone", &self.gone);
        to.field("over", &self.over);
        to.field("nextId", &self.next_id);
        to.field("out", &self.out);
        to.close();
    }
}

impl Wire for Outcome {
    fn read(at: &Place) -> Result<Self, Error> {
        Ok(match at.kind(&["ok", "no", "broke"])? {
            "ok" => {
                at.only(&["kind", "value"])?;
                Outcome::Ok { value: at.field("value")? }
            }
            "no" => {
                at.only(&["kind", "reason", "tell", "stale", "free"])?;
                Outcome::No {
                    reason: at.field("reason")?,
                    tell: at.field("tell")?,
                    stale: at.field("stale")?,
                    free: at.field("free")?,
                }
            }
            "broke" => {
                at.only(&["kind", "reason"])?;
                Outcome::Broke { reason: at.field("reason")? }
            }
            _ => unreachable!(),
        })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        match self {
            Outcome::Ok { value } => {
                to.kind("ok");
                to.field("value", value);
            }
            Outcome::No { reason, tell, stale, free } => {
                to.kind("no");
                to.field("reason", reason);
                to.field("tell", tell);
                to.field("stale", stale);
                to.field("free", free);
            }
            Outcome::Broke { reason } => {
                to.kind("broke");
                to.field("reason", reason);
            }
        }
        to.close();
    }
}

impl Wire for Event {
    fn read(at: &Place) -> Result<Self, Error> {
        Ok(
            match at.kind(&[
                "begin", "speaking", "maybe", "said", "pressed", "heard", "cut", "spoke", "read", "noted", "sensed",
                "thought", "lost", "ran", "told", "finish", "gone", "resumed", "tick",
            ])? {
                "begin" => {
                    at.only(&["kind"])?;
                    Event::Begin
                }
                "speaking" => {
                    at.only(&["kind"])?;
                    Event::Speaking
                }
                "maybe" => {
                    at.only(&["kind", "text", "plain"])?;
                    Event::Maybe { text: at.field("text")?, plain: at.field("plain")? }
                }
                "said" => {
                    at.only(&["kind", "text", "plain", "seen"])?;
                    Event::Said { text: at.field("text")?, plain: at.field("plain")?, seen: at.field("seen")? }
                }
                "pressed" => {
                    at.only(&["kind", "yes", "turn"])?;
                    Event::Pressed { yes: at.field("yes")?, turn: at.field("turn")? }
                }
                "heard" => {
                    at.only(&["kind", "id"])?;
                    Event::Heard { id: at.field("id")? }
                }
                "cut" => {
                    at.only(&["kind", "id", "text"])?;
                    Event::Cut { id: at.field("id")?, text: at.field("text")? }
                }
                "spoke" => {
                    at.only(&["kind", "call", "text"])?;
                    Event::Spoke { call: at.field("call")?, text: at.field("text")? }
                }
                "read" => {
                    at.only(&["kind", "call", "reading"])?;
                    Event::Read { call: at.field("call")?, reading: at.field("reading")? }
                }
                "noted" => {
                    at.only(&["kind", "call", "notes"])?;
                    Event::Noted { call: at.field("call")?, notes: at.field("notes")? }
                }
                "sensed" => {
                    at.only(&["kind", "lookout", "found"])?;
                    Event::Sensed { lookout: at.field("lookout")?, found: at.field("found")? }
                }
                "thought" => {
                    at.only(&["kind", "call"])?;
                    Event::Thought { call: at.field("call")? }
                }
                "lost" => {
                    at.only(&["kind", "call", "declined"])?;
                    Event::Lost { call: at.field("call")?, declined: at.field("declined")? }
                }
                "ran" => {
                    at.only(&["kind", "run", "outcome"])?;
                    Event::Ran { run: at.field("run")?, outcome: at.field("outcome")? }
                }
                "told" => {
                    at.only(&["kind", "fact", "value"])?;
                    Event::Told { fact: at.field("fact")?, value: at.field("value")? }
                }
                "finish" => {
                    at.only(&["kind", "text"])?;
                    Event::Finish { text: at.field("text")? }
                }
                "gone" => {
                    at.only(&["kind", "atOnce"])?;
                    Event::Gone { at_once: at.field("atOnce")? }
                }
                "resumed" => {
                    at.only(&["kind"])?;
                    Event::Resumed
                }
                "tick" => {
                    at.only(&["kind"])?;
                    Event::Tick
                }
                _ => unreachable!(),
            },
        )
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        match self {
            Event::Begin => {
                to.kind("begin");
            }
            Event::Speaking => {
                to.kind("speaking");
            }
            Event::Maybe { text, plain } => {
                to.kind("maybe");
                to.field("text", text);
                to.field("plain", plain);
            }
            Event::Said { text, plain, seen } => {
                to.kind("said");
                to.field("text", text);
                to.field("plain", plain);
                to.field("seen", seen);
            }
            Event::Pressed { yes, turn } => {
                to.kind("pressed");
                to.field("yes", yes);
                to.field("turn", turn);
            }
            Event::Heard { id } => {
                to.kind("heard");
                to.field("id", id);
            }
            Event::Cut { id, text } => {
                to.kind("cut");
                to.field("id", id);
                to.field("text", text);
            }
            Event::Spoke { call, text } => {
                to.kind("spoke");
                to.field("call", call);
                to.field("text", text);
            }
            Event::Read { call, reading } => {
                to.kind("read");
                to.field("call", call);
                to.field("reading", reading);
            }
            Event::Noted { call, notes } => {
                to.kind("noted");
                to.field("call", call);
                to.field("notes", notes);
            }
            Event::Sensed { lookout, found } => {
                to.kind("sensed");
                to.field("lookout", lookout);
                to.field("found", found);
            }
            Event::Thought { call } => {
                to.kind("thought");
                to.field("call", call);
            }
            Event::Lost { call, declined } => {
                to.kind("lost");
                to.field("call", call);
                to.field("declined", declined);
            }
            Event::Ran { run, outcome } => {
                to.kind("ran");
                to.field("run", run);
                to.field("outcome", outcome);
            }
            Event::Told { fact, value } => {
                to.kind("told");
                to.field("fact", fact);
                to.field("value", value);
            }
            Event::Finish { text } => {
                to.kind("finish");
                to.field("text", text);
            }
            Event::Gone { at_once } => {
                to.kind("gone");
                to.field("atOnce", at_once);
            }
            Event::Resumed => {
                to.kind("resumed");
            }
            Event::Tick => {
                to.kind("tick");
            }
        }
        to.close();
    }
}
