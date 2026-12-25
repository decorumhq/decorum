import Render.Language

/-!
# What is rendered

Each module is one line in `modules`: the functions an adapter calls, and the types that it reads from JSON or writes as
JSON. Everything they use comes with them, so a module never lists its other types and functions.
-/

namespace Render
open Lean (Name NameSet)

structure Module where
  entries : List Name
  /-- Everything these are made of is included. -/
  wire : List Name := []
  /-- A type whose values are JSON themselves, and the function that writes the number in a text the way JSON has it. -/
  json : Option (Name × Name) := none

/-- What the code around the engine in TypeScript asks about agents and states. The list gets shorter with every part of that code
that's written in Lean instead. -/
def asked : List Name :=
  [`Decorum.audible, `Decorum.coming, `Decorum.current, `Decorum.fill, `Decorum.look, `Decorum.mark, `Decorum.owing, `Decorum.pause,
   `Decorum.plan, `Decorum.settled, `Decorum.unheard, `Decorum.urgent, `Decorum.Agent.find, `Decorum.Agent.isAct, `Decorum.Agent.isAway,
   `Decorum.Agent.isConfirm, `Decorum.Agent.isSecret, `Decorum.Agent.spoken, `Decorum.Agent.system, `Decorum.Agent.wantsButton,
   `Decorum.Fact.acts, `Decorum.Fact.allNeeds, `Decorum.Fact.away, `Decorum.Fact.button, `Decorum.Fact.confirms, `Decorum.Fact.needed,
   `Decorum.Fact.open, `Decorum.Fact.ready, `Decorum.Fact.watched, `Decorum.Fact.work, `Decorum.Item.textIn, `Decorum.Need.holds,
   `Decorum.Need.metBy, `Decorum.Run.due, `Decorum.Test.passes, `Decorum.Trust.covers, `Decorum.Turn.answers, `Decorum.Value.isNothing,
   `Decorum.Value.nothing, `Decorum.Value.textIn]

/-- The planner. -/
def engine : Module where
  entries := [`Decorum.step, `Decorum.missing, `Decorum.pending, `Decorum.Agent.problems, `Decorum.Agent.allProblems] ++ asked
  wire := [`Decorum.Agent, `Decorum.State, `Decorum.Event, `Decorum.Effect]

/-- What a user or a model has written. -/
def texts : Module where
  entries := [`Decorum.Text.characters, `Decorum.Text.either, `Decorum.Text.isName, `Decorum.Text.lower, `Decorum.Text.normal,
    `Decorum.Text.oneLine, `Decorum.Text.oneWord, `Decorum.Text.plain, `Decorum.Text.slots, `Decorum.Text.spacedOnce, `Decorum.Text.strip,
    `Decorum.Text.upTo, `Decorum.Text.Stream.finish, `Decorum.Text.Stream.push]

def json : Module where
  entries := [`Decorum.Json.asBool, `Decorum.Json.asInt, `Decorum.Json.asText, `Decorum.Json.fields, `Decorum.Json.fits, `Decorum.Json.fixed,
    `Decorum.Json.get, `Decorum.Json.isList, `Decorum.Json.isObject, `Decorum.Json.items, `Decorum.Json.ofInt,
    `Decorum.Json.read, `Decorum.Json.same, `Decorum.Json.sorted, `Decorum.Json.text, `Decorum.Json.twice]
  json := some (`Decorum.Json, `Decorum.Json.number)

def days : Module where
  entries := [`Decorum.Day.read, `Decorum.Day.short, `Decorum.Day.text, `Decorum.Moment.at_, `Decorum.Moment.fault, `Decorum.Moment.read,
    `Decorum.Moment.text, `Decorum.comingDays]

def locales : Module where
  entries := [`Decorum.Locale.dayText, `Decorum.Locale.isKnown, `Decorum.Locale.momentText, `Decorum.Locale.of, `Decorum.Locale.timeText,
    `Decorum.Locale.usual]

def languageNames : Module where
  entries := [`Decorum.Phrase.json, `Decorum.Phrase.ofJson, `Decorum.Phrase.textIn, `Decorum.among, `Decorum.languageName]

/-- What kind of value a fact has, such as a date or a phone number. -/
def kinds : Module where
  entries := [`Decorum.Kind.accepts, `Decorum.Kind.fault, `Decorum.Kind.form, `Decorum.Kind.hint, `Decorum.Kind.json, `Decorum.Kind.locale,
    `Decorum.Kind.ofJson, `Decorum.Kind.read, `Decorum.Read.ofAnswer]

def modules : List Module := [engine, texts, json, days, locales, languageNames, kinds]

/-- The Lean files with these modules, and with the functions that only the tests use. -/
def imports : List Name := [`Decorum, `Conformance.Operations, `Conformance.Texts]

/-- What the tests call to compare the functions about texts, JSON and values. -/
def answer : Name := `Decorum.Texts.answer

/-- The functions in `Conformance.Operations`, which are entry points of the tests, and the types there. -/
def operations : Lean.MetaM (List Name × List Name) := do
  let env ← Lean.getEnv
  let some index := env.getModuleIdx? `Conformance.Operations | return ([], [])
  let mut functions := []
  let mut types := []
  for n in env.header.moduleData[index]!.constNames do
    if n.isInternalDetail || n.getPrefix != `Decorum.Operations || (← Lean.Meta.isInstance n) then continue
    match env.find? n with
    | some (.defnInfo _) => functions := n :: functions
    | some (.inductInfo _) => types := n :: types
    | _ => pure ()
  return (functions, types)

/-- Takes the modules out of Lean. -/
def takeOut : Lean.MetaM Program := do
  let entries := modules.flatMap (·.entries)
  let types := modules.flatMap (·.wire)
  let (testFunctions, testTypes) ← operations
  let testFunctions := testFunctions ++ if (← Lean.getEnv).contains answer then [answer] else []
  let json := (modules.filterMap (·.json)).head?
  let files ← extract `Decorum (types ++ entries ++ json.toList.map (·.2) ++ testTypes ++ testFunctions)
  let program : Program := { root := `Decorum, files, entries, wire := {}, json }
  let called := (files.filter (!·.isCore)).flatMap fun f => f.decls.flatMap (·.refs)
  let tests := files.flatMap fun f => (f.decls.map (·.name)).filter (if f.isCore then called else testFunctions).contains
  return { program with entries := entries ++ tests, wire := reachable program.decls (types ++ testTypes) }

end Render
