//! Replays what Lean has recorded, and stops at the first difference. conformance/README.steps.md describes the lines.
//!
//! ```sh
//! lake exe traces 7 400 80 | cargo test --test replay -- -
//! ```
//!
//! Without the `-`, it replays the recordings in the repository.

mod generated;

use decorum::core::{Agent, Event, State, missing, pending, step};
use decorum::json::{Error, Parsed, Place, Wire, to_text};
use decorum::prelude::{List, Str};
use generated::{CALLS, Call, TYPES};
use std::io::{self, BufRead, BufReader};
use std::process::{Command, ExitCode, Stdio};
use std::thread;

/// An agent is used by all conversations at once, and a conversation can move to another thread.
const _: () = {
    const fn shared<T: Send + Sync>() {}
    shared::<Agent>();
    shared::<State>();
};

#[derive(Debug, Default)]
struct Tally {
    steps: usize,
    calls: usize,
    reads: usize,
}

fn main() -> ExitCode {
    let result = match std::env::args().nth(1).as_deref() {
        Some("-") => replay(io::stdin().lock()).map(|done| vec![done]),
        // Everything has to work with 256 KB of the stack. One of the operations is a step with 2,000 moves.
        _ => thread::Builder::new().stack_size(256 << 10).spawn(stored).expect("a thread").join().expect("no panic"),
    };
    match result {
        Ok(all) => {
            for done in all {
                println!("{} steps, {} calls and {} readings, all the same", done.steps, done.calls, done.reads);
            }
            ExitCode::SUCCESS
        }
        Err(Error(why)) => {
            eprintln!("{why}");
            ExitCode::FAILURE
        }
    }
}

/// The recordings in the repository. One with a mistake has to be noticed, or else the others would be worth nothing.
fn stored() -> Result<Vec<Tally>, Error> {
    let traces = unpacked("traces")?;
    let operations = unpacked("operations")?;
    let texts = unpacked("texts")?;
    let mistakes = [
        (&traces, r#""pending":false"#, r#""pending":true"#, "pending"),
        (&traces, r#""missing":[]"#, r#""missing":["day"]"#, "missing"),
        (&traces, r#""problems":[]"#, r#""problems":["a problem"]"#, "problems"),
        (&traces, r#""over":false"#, r#""over":true"#, "state.over"),
        (&operations, r#""value":true"#, r#""value":false"#, "value"),
        (&operations, r#"is missing""#, r#"is there""#, "the error"),
    ];
    for (text, right, wrong, place) in mistakes {
        assert!(text.contains(right), "the recording doesn't have {right}");
        match replay(text.replacen(right, wrong, 1).as_bytes()) {
            Err(Error(why)) if why.contains(place) => {}
            other => return Err(Error(format!("{wrong}: expected an error about {place}, got {other:?}"))),
        }
    }
    let all = vec![replay(traces.as_bytes())?, replay(operations.as_bytes())?, replay(texts.as_bytes())?];
    let enough = all[0].steps > 1000 && all[1].calls > 5000 && all[1].reads > 5000 && all[2].calls > 5000;
    assert!(enough, "the recordings are too short: {all:?}");
    Ok(all)
}

fn unpacked(name: &str) -> Result<String, Error> {
    let path = format!("{}/../../conformance/{name}.jsonl.gz", env!("CARGO_MANIFEST_DIR"));
    let out = Command::new("gzip").args(["-dc", &path]).stderr(Stdio::inherit()).output();
    let out = out.map_err(|why| Error(format!("gzip: {why}")))?;
    String::from_utf8(out.stdout).map_err(|why| Error(format!("{path}: {why}")))
}

fn replay(from: impl io::Read) -> Result<Tally, Error> {
    let mut done = Tally::default();
    let mut now = None;
    for (i, line) in BufReader::new(from).split(b'\n').enumerate() {
        let line = line.map_err(|why| Error(why.to_string()))?;
        let line = String::from_utf8(line).map_err(|why| Error(why.to_string()))?;
        if !line.is_empty() {
            check(&line, &mut now, &mut done)
                .map_err(|Error(why)| Error(format!("line {}: {why}\nin {:.3000}", i + 1, line)))?;
        }
    }
    if done.steps + done.calls + done.reads == 0 {
        return Err(Error("the input is empty".into()));
    }
    Ok(done)
}

fn check(line: &str, now: &mut Option<(Agent, State)>, done: &mut Tally) -> Result<(), Error> {
    let entry = Parsed::parse(line)?;
    match text(&entry, "kind")? {
        "call" => {
            done.calls += 1;
            let name = text(&entry, "name")?;
            let call = named(CALLS, name)?;
            same(&entry, "value", &call(&Place::new(field(&entry, "args")?, name))?)
        }
        "read" => {
            done.reads += 1;
            reading(&entry)
        }
        "broken" => {
            done.reads += 1;
            match Parsed::parse(text(&entry, "json")?) {
                Err(_) => Ok(()),
                Ok(_) => Err(Error("this isn't JSON, but it was read".into())),
            }
        }
        "agent" => {
            let agent: Agent = part(&entry, "agent")?;
            same(&entry, "problems", &to_text(&agent_problems(&agent)))?;
            *now = Some((agent, State::default()));
            Ok(())
        }
        "resume" => {
            let state = now.take().map(|(_, state)| state).unwrap_or_default();
            *now = Some((part(&entry, "agent")?, state));
            Ok(())
        }
        "step" => {
            done.steps += 1;
            let (agent, before) = now.take().ok_or_else(|| Error("there's no agent yet".into()))?;
            let event: Event = part(&entry, "event")?;
            let state = step(&agent, part(&entry, "now")?, &event, before);
            same(&entry, "state", &to_text(&state))?;
            same(&entry, "missing", &to_text(&missing(&agent, &state)))?;
            same(&entry, "pending", &to_text(&pending(&agent, &state)))?;
            // Reading a state and writing it again changes nothing.
            if part::<State>(&entry, "state")? != state {
                return Err(Error("the state isn't the same after reading it".into()));
            }
            *now = Some((agent, state));
            Ok(())
        }
        other => Err(Error(format!("the kind {other} is unknown"))),
    }
}

fn agent_problems(agent: &Agent) -> List<Str> {
    decorum::core::agent_all_problems(agent)
}

/// Reads a value and writes it again. Whatever Lean refuses has to be refused with the same words.
fn reading(entry: &Parsed) -> Result<(), Error> {
    let name = text(entry, "type")?;
    let again = named(TYPES, name)?;
    let value = Parsed::parse(text(entry, "json")?)?;
    match (again(&Place::new(&value, name)), entry.get("error")) {
        (Ok(ours), None) => same(entry, "value", &ours),
        (Err(Error(ours)), Some(Parsed::Text(lean))) if ours == *lean => Ok(()),
        (ours, lean) => {
            let lean = lean.map_or("none".to_string(), Parsed::to_string);
            Err(Error(format!("the error\n    Lean: {lean}\n    Rust: {ours:?}")))
        }
    }
}

fn named(table: &[(&str, Call)], name: &str) -> Result<Call, Error> {
    let found = table.iter().find(|(other, _)| *other == name);
    found.map(|(_, call)| *call).ok_or_else(|| Error(format!("there is no {name}")))
}

fn field<'a>(entry: &'a Parsed, name: &str) -> Result<&'a Parsed, Error> {
    entry.get(name).ok_or_else(|| Error(format!("the field {name} is missing")))
}

fn text<'a>(entry: &'a Parsed, name: &str) -> Result<&'a str, Error> {
    match field(entry, name)? {
        Parsed::Text(text) => Ok(text),
        _ => Err(Error(format!("{name} isn't a text"))),
    }
}

fn part<T: Wire>(entry: &Parsed, name: &str) -> Result<T, Error> {
    T::read(&Place::new(field(entry, name)?, name))
}

/// Compares a field of the line with what Rust gives.
fn same(entry: &Parsed, name: &str, ours: &str) -> Result<(), Error> {
    match difference(field(entry, name)?, &Parsed::parse(ours)?, name) {
        Some((place, lean, ours)) => Err(Error(format!("{place}\n    Lean: {lean}\n    Rust: {ours}"))),
        None => Ok(()),
    }
}

/// The first place where two values differ, and what is there. The order of fields doesn't matter.
fn difference(a: &Parsed, b: &Parsed, path: &str) -> Option<(String, String, String)> {
    match (a, b) {
        (Parsed::List(x), Parsed::List(y)) if x.len() == y.len() => {
            x.iter().zip(y).enumerate().find_map(|(i, (x, y))| difference(x, y, &format!("{path}[{i}]")))
        }
        (Parsed::Object(x), Parsed::Object(y)) if x.len() == y.len() => {
            x.iter().find_map(|(name, x)| match b.get(name) {
                Some(y) => difference(x, y, &format!("{path}.{name}")),
                None => Some((format!("{path}.{name}"), x.to_string(), "nothing".into())),
            })
        }
        (Parsed::Number(x), Parsed::Number(y)) if x.parse::<f64>() == y.parse::<f64>() => None,
        _ if a == b => None,
        _ => Some((path.into(), a.to_string(), b.to_string())),
    }
}
