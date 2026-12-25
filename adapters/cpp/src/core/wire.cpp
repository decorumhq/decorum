// Generated from core/ by `lake exe render`. Don't edit it.

#include "core/wire.hpp"

#include "core/data_json.hpp"
#include "core/agent.hpp"
#include "core/state.hpp"
#include "core/step.hpp"

namespace decorum::core {

Json_ read_json(const Place& at) {
  switch (at.value().kind) {
  case Json::Kind::none:
    return Json_{Json_::Null{}};
  case Json::Kind::flag:
    return Json_{Json_::Bool{.value = read::flag(at)}};
  case Json::Kind::number:
    return Json_{Json_::Num{.text = json_number(at.value().text)}};
  case Json::Kind::text:
    return Json_{Json_::Str{.text = read::text(at)}};
  case Json::Kind::items:
    return Json_{Json_::List{.items = read::list(read_json)(at)}};
  case Json::Kind::fields:
    return Json_{Json_::Obj{.fields = at.fields(read_json)}};
  default:
    prelude::unreachable();
  }
}

void write_json(Writer& to, const Json_& x) {
  if (const auto* it = prelude::get<Json_::Bool>(x)) {
    return write::flag(to, it->value);
  }
  if (const auto* it = prelude::get<Json_::Num>(x)) {
    return write::raw(to, it->text);
  }
  if (const auto* it = prelude::get<Json_::Str>(x)) {
    return write::text(to, it->text);
  }
  if (const auto* it = prelude::get<Json_::List>(x)) {
    return write::list(write_json)(to, it->items);
  }
  if (const auto* it = prelude::get<Json_::Obj>(x)) {
    return write::fields(write_json)(to, it->fields);
  }
  to.raw("null");
}

Rendering read_rendering(const Place& at) {
  at.only({"language", "text"});
  return Rendering{.language = at.field("language", read::text), .text = at.field("text", read::text)};
}

void write_rendering(Writer& to, const Rendering& x) {
  to.open();
  to.field("language", x.language, write::text);
  to.field("text", x.text, write::text);
  to.close();
}

Item read_item(const Place& at) {
  at.only({"data", "text", "number", "also"});
  const Item other{};
  return Item{
    .data = at.field("data", read::text),
    .text = at.field("text", read::text),
    .number = at.field_or("number", read::option(read::integer), other.number),
    .also = at.field_or("also", read::list(read_rendering), other.also)
  };
}

void write_item(Writer& to, const Item& x) {
  to.open();
  to.field("data", x.data, write::text);
  to.field("text", x.text, write::text);
  to.field("number", x.number, write::option(write::number));
  to.field("also", x.also, write::list(write_rendering));
  to.close();
}

Value read_value(const Place& at) {
  at.only({"data", "text", "number", "items", "note", "also"});
  const Value other{};
  return Value{
    .data = at.field("data", read::text),
    .text = at.field("text", read::text),
    .number = at.field_or("number", read::option(read::integer), other.number),
    .items = at.field_or("items", read::list(read_item), other.items),
    .note = at.field_or("note", read::text, other.note),
    .also = at.field_or("also", read::list(read_rendering), other.also)
  };
}

void write_value(Writer& to, const Value& x) {
  to.open();
  to.field("data", x.data, write::text);
  to.field("text", x.text, write::text);
  to.field("number", x.number, write::option(write::number));
  to.field("items", x.items, write::list(write_item));
  to.field("note", x.note, write::text);
  to.field("also", x.also, write::list(write_rendering));
  to.close();
}

Trust read_trust(const Place& at) {
  const std::string& name = at.one_of({"assumed", "heard", "verified"});
  if (name == "assumed") return Trust::assumed;
  if (name == "heard") return Trust::heard;
  if (name == "verified") return Trust::verified;
  prelude::unreachable();
}

void write_trust(Writer& to, Trust x) {
  switch (x) {
  case Trust::assumed:
    return to.text("assumed");
  case Trust::heard:
    return to.text("heard");
  case Trust::verified:
    return to.text("verified");
  }
}

Test read_test(const Place& at) {
  const std::string& kind = at.kind({"holds", "known", "is", "isNot", "atMost", "atLeast"});
  if (kind == "holds") {
    at.only({"kind"});
    return Test{Test::Holds{}};
  }
  if (kind == "known") {
    at.only({"kind"});
    return Test{Test::Known{}};
  }
  if (kind == "is") {
    at.only({"kind", "data"});
    return Test{Test::Is{.data = at.field("data", read::text)}};
  }
  if (kind == "isNot") {
    at.only({"kind", "data"});
    return Test{Test::IsNot{.data = at.field("data", read::text)}};
  }
  if (kind == "atMost") {
    at.only({"kind", "limit"});
    return Test{Test::AtMost{.limit = at.field("limit", read::integer)}};
  }
  if (kind == "atLeast") {
    at.only({"kind", "limit"});
    return Test{Test::AtLeast{.limit = at.field("limit", read::integer)}};
  }
  prelude::unreachable();
}

void write_test(Writer& to, const Test& x) {
  to.open();
  if (prelude::is<Test::Holds>(x)) {
    to.kind("holds");
  } else if (prelude::is<Test::Known>(x)) {
    to.kind("known");
  } else if (const auto* it = prelude::get<Test::Is>(x)) {
    to.kind("is");
    to.field("data", it->data, write::text);
  } else if (const auto* it = prelude::get<Test::IsNot>(x)) {
    to.kind("isNot");
    to.field("data", it->data, write::text);
  } else if (const auto* it = prelude::get<Test::AtMost>(x)) {
    to.kind("atMost");
    to.field("limit", it->limit, write::number);
  } else if (const auto* it = prelude::get<Test::AtLeast>(x)) {
    to.kind("atLeast");
    to.field("limit", it->limit, write::number);
  }
  to.close();
}

Need read_need(const Place& at) {
  at.only({"fact", "trust", "test"});
  const Need other{};
  return Need{
    .fact = at.field("fact", read::text),
    .trust = at.field_or("trust", read_trust, other.trust),
    .test = at.field_or("test", read_test, other.test)
  };
}

void write_need(Writer& to, const Need& x) {
  to.open();
  to.field("fact", x.fact, write::text);
  to.field("trust", x.trust, write_trust);
  to.field("test", x.test, write_test);
  to.close();
}

Piece read_piece(const Place& at) {
  const std::string& kind = at.kind({"words", "value"});
  if (kind == "words") {
    at.only({"kind", "text"});
    return Piece{Piece::Words{.text = at.field("text", read::text)}};
  }
  if (kind == "value") {
    at.only({"kind", "facts"});
    return Piece{Piece::Value{.facts = at.field("facts", read::list(read::text))}};
  }
  prelude::unreachable();
}

void write_piece(Writer& to, const Piece& x) {
  to.open();
  if (const auto* it = prelude::get<Piece::Words>(x)) {
    to.kind("words");
    to.field("text", it->text, write::text);
  } else if (const auto* it = prelude::get<Piece::Value>(x)) {
    to.kind("value");
    to.field("facts", it->facts, write::list(write::text));
  }
  to.close();
}

Work read_work(const Place& at) {
  at.only({"act", "wait", "done", "unsure", "tries", "changes", "limit", "away", "whatIf"});
  const Work other{};
  return Work{
    .act = at.field_or("act", read::flag, other.act),
    .wait = at.field_or("wait", read::list(read_piece), other.wait),
    .done = at.field_or("done", read::list(read_piece), other.done),
    .unsure = at.field_or("unsure", read::list(read_piece), other.unsure),
    .tries = at.field_or("tries", read::option(read::nat), other.tries),
    .changes = at.field_or("changes", read::option(read::list(read::text)), other.changes),
    .limit = at.field_or("limit", read::option(read::nat), other.limit),
    .away = at.field_or("away", read::flag, other.away),
    .what_if = at.field_or("whatIf", read::flag, other.what_if)
  };
}

void write_work(Writer& to, const Work& x) {
  to.open();
  to.field("act", x.act, write::flag);
  to.field("wait", x.wait, write::list(write_piece));
  to.field("done", x.done, write::list(write_piece));
  to.field("unsure", x.unsure, write::list(write_piece));
  to.field("tries", x.tries, write::option(write::number));
  to.field("changes", x.changes, write::option(write::list(write::text)));
  to.field("limit", x.limit, write::option(write::number));
  to.field("away", x.away, write::flag);
  to.field("whatIf", x.what_if, write::flag);
  to.close();
}

How read_how(const Place& at) {
  const std::string& kind = at.kind({
    "ask",
    "infer",
    "pick",
    "run",
    "say",
    "confirm",
    "know",
    "given",
    "watch"
  });
  if (kind == "ask") {
    at.only({"kind"});
    return How{How::Ask{}};
  }
  if (kind == "infer") {
    at.only({"kind"});
    return How{How::Infer{}};
  }
  if (kind == "pick") {
    at.only({"kind", "list"});
    return How{How::Pick{.list = at.field("list", read::text)}};
  }
  if (kind == "run") {
    at.only({"kind", "work"});
    return How{How::Run{.work = at.field("work", read_work)}};
  }
  if (kind == "say") {
    at.only({"kind", "line"});
    return How{How::Say{.line = at.field("line", read::list(read_piece))}};
  }
  if (kind == "confirm") {
    at.only({"kind", "line", "button"});
    return How{How::Confirm{
      .line = at.field("line", read::list(read_piece)),
      .button = at.field("button", read::flag)
    }};
  }
  if (kind == "know") {
    at.only({"kind", "text"});
    return How{How::Know{.text = at.field("text", read::text)}};
  }
  if (kind == "given") {
    at.only({"kind"});
    return How{How::Given{}};
  }
  if (kind == "watch") {
    at.only({"kind"});
    return How{How::Watch{}};
  }
  prelude::unreachable();
}

void write_how(Writer& to, const How& x) {
  to.open();
  if (prelude::is<How::Ask>(x)) {
    to.kind("ask");
  } else if (prelude::is<How::Infer>(x)) {
    to.kind("infer");
  } else if (const auto* it = prelude::get<How::Pick>(x)) {
    to.kind("pick");
    to.field("list", it->list, write::text);
  } else if (const auto* it = prelude::get<How::Run>(x)) {
    to.kind("run");
    to.field("work", it->work, write_work);
  } else if (const auto* it = prelude::get<How::Say>(x)) {
    to.kind("say");
    to.field("line", it->line, write::list(write_piece));
  } else if (const auto* it = prelude::get<How::Confirm>(x)) {
    to.kind("confirm");
    to.field("line", it->line, write::list(write_piece));
    to.field("button", it->button, write::flag);
  } else if (const auto* it = prelude::get<How::Know>(x)) {
    to.kind("know");
    to.field("text", it->text, write::text);
  } else if (prelude::is<How::Given>(x)) {
    to.kind("given");
  } else if (prelude::is<How::Watch>(x)) {
    to.kind("watch");
  }
  to.close();
}

Fact read_fact(const Place& at) {
  at.only({"name", "about", "how", "needs", "lasts", "secret", "chosen", "optional", "unasked", "slow"});
  const Fact other{};
  return Fact{
    .name = at.field("name", read::text),
    .about = at.field("about", read::text),
    .how = at.field("how", read_how),
    .needs = at.field_or("needs", read::list(read::list(read::list(read_need))), other.needs),
    .lasts = at.field_or("lasts", read::option(read::nat), other.lasts),
    .secret = at.field_or("secret", read::flag, other.secret),
    .chosen = at.field_or("chosen", read::flag, other.chosen),
    .optional = at.field_or("optional", read::option(read::text), other.optional),
    .unasked = at.field_or("unasked", read::flag, other.unasked),
    .slow = at.field_or("slow", read::flag, other.slow)
  };
}

void write_fact(Writer& to, const Fact& x) {
  to.open();
  to.field("name", x.name, write::text);
  to.field("about", x.about, write::text);
  to.field("how", x.how, write_how);
  to.field("needs", x.needs, write::list(write::list(write::list(write_need))));
  to.field("lasts", x.lasts, write::option(write::number));
  to.field("secret", x.secret, write::flag);
  to.field("chosen", x.chosen, write::flag);
  to.field("optional", x.optional, write::option(write::text));
  to.field("unasked", x.unasked, write::flag);
  to.field("slow", x.slow, write::flag);
  to.close();
}

Pace read_pace(const Place& at) {
  at.only({"first", "again", "limit", "quiet", "nudges", "watch"});
  const Pace other{};
  return Pace{
    .first = at.field_or("first", read::nat, other.first),
    .again = at.field_or("again", read::nat, other.again),
    .limit = at.field_or("limit", read::nat, other.limit),
    .quiet = at.field_or("quiet", read::nat, other.quiet),
    .nudges = at.field_or("nudges", read::nat, other.nudges),
    .watch = at.field_or("watch", read::nat, other.watch)
  };
}

void write_pace(Writer& to, const Pace& x) {
  to.open();
  to.field("first", x.first, write::number);
  to.field("again", x.again, write::number);
  to.field("limit", x.limit, write::number);
  to.field("quiet", x.quiet, write::number);
  to.field("nudges", x.nudges, write::number);
  to.field("watch", x.watch, write::number);
  to.close();
}

Wording read_wording(const Place& at) {
  at.only({"fact", "line", "wait", "done", "unsure", "blank"});
  const Wording other{};
  return Wording{
    .fact = at.field("fact", read::text),
    .line = at.field_or("line", read::list(read_piece), other.line),
    .wait = at.field_or("wait", read::list(read_piece), other.wait),
    .done = at.field_or("done", read::list(read_piece), other.done),
    .unsure = at.field_or("unsure", read::list(read_piece), other.unsure),
    .blank = at.field_or("blank", read::option(read::text), other.blank)
  };
}

void write_wording(Writer& to, const Wording& x) {
  to.open();
  to.field("fact", x.fact, write::text);
  to.field("line", x.line, write::list(write_piece));
  to.field("wait", x.wait, write::list(write_piece));
  to.field("done", x.done, write::list(write_piece));
  to.field("unsure", x.unsure, write::list(write_piece));
  to.field("blank", x.blank, write::option(write::text));
  to.close();
}

Tongue read_tongue(const Place& at) {
  at.only({"language", "opening", "fillers", "fallback", "lines"});
  const Tongue other{};
  return Tongue{
    .language = at.field("language", read::text),
    .opening = at.field_or("opening", read::text, other.opening),
    .fillers = at.field_or("fillers", read::list(read::text), other.fillers),
    .fallback = at.field_or("fallback", read::text, other.fallback),
    .lines = at.field_or("lines", read::list(read_wording), other.lines)
  };
}

void write_tongue(Writer& to, const Tongue& x) {
  to.open();
  to.field("language", x.language, write::text);
  to.field("opening", x.opening, write::text);
  to.field("fillers", x.fillers, write::list(write::text));
  to.field("fallback", x.fallback, write::text);
  to.field("lines", x.lines, write::list(write_wording));
  to.close();
}

Agent read_agent(const Place& at) {
  at.only({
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
    "tongues"
  });
  const Agent other{};
  return Agent{
    .role = at.field("role", read::text),
    .opening = at.field_or("opening", read::text, other.opening),
    .facts = at.field("facts", read::list(read_fact)),
    .can = at.field_or("can", read::list(read::text), other.can),
    .always = at.field_or("always", read::list(read::text), other.always),
    .guidance = at.field_or("guidance", read::list(read::text), other.guidance),
    .human = at.field_or("human", read::flag, other.human),
    .bare = at.field_or("bare", read::flag, other.bare),
    .pace = at.field_or("pace", read_pace, other.pace),
    .fillers = at.field_or("fillers", read::list(read::text), other.fillers),
    .fallback = at.field_or("fallback", read::text, other.fallback),
    .language = at.field_or("language", read::option(read::text), other.language),
    .tongues = at.field_or("tongues", read::list(read_tongue), other.tongues)
  };
}

void write_agent(Writer& to, const Agent& x) {
  to.open();
  to.field("role", x.role, write::text);
  to.field("opening", x.opening, write::text);
  to.field("facts", x.facts, write::list(write_fact));
  to.field("can", x.can, write::list(write::text));
  to.field("always", x.always, write::list(write::text));
  to.field("guidance", x.guidance, write::list(write::text));
  to.field("human", x.human, write::flag);
  to.field("bare", x.bare, write::flag);
  to.field("pace", x.pace, write_pace);
  to.field("fillers", x.fillers, write::list(write::text));
  to.field("fallback", x.fallback, write::text);
  to.field("language", x.language, write::option(write::text));
  to.field("tongues", x.tongues, write::list(write_tongue));
  to.close();
}

Input read_input(const Place& at) {
  at.only({"fact", "value", "trust"});
  return Input{
    .fact = at.field("fact", read::text),
    .value = at.field("value", read_value),
    .trust = at.field("trust", read_trust)
  };
}

void write_input(Writer& to, const Input& x) {
  to.open();
  to.field("fact", x.fact, write::text);
  to.field("value", x.value, write_value);
  to.field("trust", x.trust, write_trust);
  to.close();
}

Known read_known(const Place& at) {
  at.only({"fact", "value", "trust", "inputs", "since", "firm", "spent", "turn"});
  const Known other{};
  return Known{
    .fact = at.field("fact", read::text),
    .value = at.field("value", read_value),
    .trust = at.field("trust", read_trust),
    .inputs = at.field_or("inputs", read::list(read_input), other.inputs),
    .since = at.field("since", read::nat),
    .firm = at.field_or("firm", read::flag, other.firm),
    .spent = at.field_or("spent", read::flag, other.spent),
    .turn = at.field_or("turn", read::nat, other.turn)
  };
}

void write_known(Writer& to, const Known& x) {
  to.open();
  to.field("fact", x.fact, write::text);
  to.field("value", x.value, write_value);
  to.field("trust", x.trust, write_trust);
  to.field("inputs", x.inputs, write::list(write_input));
  to.field("since", x.since, write::number);
  to.field("firm", x.firm, write::flag);
  to.field("spent", x.spent, write::flag);
  to.field("turn", x.turn, write::number);
  to.close();
}

Run read_run(const Place& at) {
  at.only({"id", "fact", "inputs", "roots", "since", "told", "late", "aside", "again", "past"});
  const Run other{};
  return Run{
    .id = at.field("id", read::nat),
    .fact = at.field("fact", read::text),
    .inputs = at.field("inputs", read::list(read_input)),
    .roots = at.field_or("roots", read::list(read_input), other.roots),
    .since = at.field("since", read::nat),
    .told = at.field_or("told", read::flag, other.told),
    .late = at.field_or("late", read::flag, other.late),
    .aside = at.field_or("aside", read::flag, other.aside),
    .again = at.field_or("again", read::flag, other.again),
    .past = at.field_or("past", read::flag, other.past)
  };
}

void write_run(Writer& to, const Run& x) {
  to.open();
  to.field("id", x.id, write::number);
  to.field("fact", x.fact, write::text);
  to.field("inputs", x.inputs, write::list(write_input));
  to.field("roots", x.roots, write::list(write_input));
  to.field("since", x.since, write::number);
  to.field("told", x.told, write::flag);
  to.field("late", x.late, write::flag);
  to.field("aside", x.aside, write::flag);
  to.field("again", x.again, write::flag);
  to.field("past", x.past, write::flag);
  to.close();
}

Failure read_failure(const Place& at) {
  at.only({"id", "fact", "inputs", "roots", "reason", "broke", "again", "aside", "free", "worded", "stale"});
  const Failure other{};
  return Failure{
    .id = at.field("id", read::nat),
    .fact = at.field("fact", read::text),
    .inputs = at.field("inputs", read::list(read_input)),
    .roots = at.field_or("roots", read::list(read_input), other.roots),
    .reason = at.field("reason", read::text),
    .broke = at.field_or("broke", read::flag, other.broke),
    .again = at.field_or("again", read::flag, other.again),
    .aside = at.field_or("aside", read::flag, other.aside),
    .free = at.field_or("free", read::flag, other.free),
    .worded = at.field_or("worded", read::flag, other.worded),
    .stale = at.field_or("stale", read::list(read::text), other.stale)
  };
}

void write_failure(Writer& to, const Failure& x) {
  to.open();
  to.field("id", x.id, write::number);
  to.field("fact", x.fact, write::text);
  to.field("inputs", x.inputs, write::list(write_input));
  to.field("roots", x.roots, write::list(write_input));
  to.field("reason", x.reason, write::text);
  to.field("broke", x.broke, write::flag);
  to.field("again", x.again, write::flag);
  to.field("aside", x.aside, write::flag);
  to.field("free", x.free, write::flag);
  to.field("worded", x.worded, write::flag);
  to.field("stale", x.stale, write::list(write::text));
  to.close();
}

Deed read_deed(const Place& at) {
  at.only({"fact", "inputs", "value", "since"});
  return Deed{
    .fact = at.field("fact", read::text),
    .inputs = at.field("inputs", read::list(read_input)),
    .value = at.field("value", read_value),
    .since = at.field("since", read::nat)
  };
}

void write_deed(Writer& to, const Deed& x) {
  to.open();
  to.field("fact", x.fact, write::text);
  to.field("inputs", x.inputs, write::list(write_input));
  to.field("value", x.value, write_value);
  to.field("since", x.since, write::number);
  to.close();
}

Speaker read_speaker(const Place& at) {
  const std::string& name = at.one_of({"person", "agent"});
  if (name == "person") return Speaker::person;
  if (name == "agent") return Speaker::agent;
  prelude::unreachable();
}

void write_speaker(Writer& to, Speaker x) {
  switch (x) {
  case Speaker::person:
    return to.text("person");
  case Speaker::agent:
    return to.text("agent");
  }
}

Hearing read_hearing(const Place& at) {
  const std::string& name = at.one_of({"saying", "heard", "cut"});
  if (name == "saying") return Hearing::saying;
  if (name == "heard") return Hearing::heard;
  if (name == "cut") return Hearing::cut;
  prelude::unreachable();
}

void write_hearing(Writer& to, Hearing x) {
  switch (x) {
  case Hearing::saying:
    return to.text("saying");
  case Hearing::heard:
    return to.text("heard");
  case Hearing::cut:
    return to.text("cut");
  }
}

Turn read_turn(const Place& at) {
  at.only({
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
    "seen"
  });
  const Turn other{};
  return Turn{
    .id = at.field_or("id", read::nat, other.id),
    .who = at.field_or("who", read_speaker, other.who),
    .text = at.field("text", read::text),
    .plain = at.field_or("plain", read::text, other.plain),
    .hearing = at.field_or("hearing", read_hearing, other.hearing),
    .own = at.field_or("own", read::flag, other.own),
    .line = at.field_or("line", read::option(read::text), other.line),
    .inputs = at.field_or("inputs", read::list(read_input), other.inputs),
    .roots = at.field_or("roots", read::list(read_input), other.roots),
    .core = at.field_or("core", read::text, other.core),
    .receipt = at.field_or("receipt", read::flag, other.receipt),
    .seen = at.field_or("seen", read::option(read::nat), other.seen)
  };
}

void write_turn(Writer& to, const Turn& x) {
  to.open();
  to.field("id", x.id, write::number);
  to.field("who", x.who, write_speaker);
  to.field("text", x.text, write::text);
  to.field("plain", x.plain, write::text);
  to.field("hearing", x.hearing, write_hearing);
  to.field("own", x.own, write::flag);
  to.field("line", x.line, write::option(write::text));
  to.field("inputs", x.inputs, write::list(write_input));
  to.field("roots", x.roots, write::list(write_input));
  to.field("core", x.core, write::text);
  to.field("receipt", x.receipt, write::flag);
  to.field("seen", x.seen, write::option(write::number));
  to.close();
}

Question read_question(const Place& at) {
  at.only({"turn", "text", "fact", "inputs", "roots"});
  const Question other{};
  return Question{
    .turn = at.field("turn", read::nat),
    .text = at.field("text", read::text),
    .fact = at.field("fact", read::text),
    .inputs = at.field("inputs", read::list(read_input)),
    .roots = at.field_or("roots", read::list(read_input), other.roots)
  };
}

void write_question(Writer& to, const Question& x) {
  to.open();
  to.field("turn", x.turn, write::number);
  to.field("text", x.text, write::text);
  to.field("fact", x.fact, write::text);
  to.field("inputs", x.inputs, write::list(write_input));
  to.field("roots", x.roots, write::list(write_input));
  to.close();
}

Note read_note(const Place& at) {
  at.only({"fact", "value", "quote"});
  const Note other{};
  return Note{
    .fact = at.field("fact", read::text),
    .value = at.field("value", read_value),
    .quote = at.field_or("quote", read::text, other.quote)
  };
}

void write_note(Writer& to, const Note& x) {
  to.open();
  to.field("fact", x.fact, write::text);
  to.field("value", x.value, write_value);
  to.field("quote", x.quote, write::text);
  to.close();
}

Reading read_reading(const Place& at) {
  const std::string& name = at.one_of({"yes", "no", "other"});
  if (name == "yes") return Reading::yes;
  if (name == "no") return Reading::no;
  if (name == "other") return Reading::other;
  prelude::unreachable();
}

void write_reading(Writer& to, Reading x) {
  switch (x) {
  case Reading::yes:
    return to.text("yes");
  case Reading::no:
    return to.text("no");
  case Reading::other:
    return to.text("other");
  }
}

Omission read_omission(const Place& at) {
  at.only({"fact", "quote"});
  const Omission other{};
  return Omission{
    .fact = at.field("fact", read::text),
    .quote = at.field_or("quote", read::text, other.quote)
  };
}

void write_omission(Writer& to, const Omission& x) {
  to.open();
  to.field("fact", x.fact, write::text);
  to.field("quote", x.quote, write::text);
  to.close();
}

Exchange read_exchange(const Place& at) {
  at.only({"question", "reply", "without"});
  const Exchange other{};
  return Exchange{
    .question = at.field("question", read::text),
    .reply = at.field("reply", read::text),
    .without = at.field_or("without", read::list(read::text), other.without)
  };
}

void write_exchange(Writer& to, const Exchange& x) {
  to.open();
  to.field("question", x.question, write::text);
  to.field("reply", x.reply, write::text);
  to.field("without", x.without, write::list(write::text));
  to.close();
}

Suppose read_suppose(const Place& at) {
  at.only({"fact", "given"});
  return Suppose{.fact = at.field("fact", read::text), .given = at.field("given", read::list(read_note))};
}

void write_suppose(Writer& to, const Suppose& x) {
  to.open();
  to.field("fact", x.fact, write::text);
  to.field("given", x.given, write::list(write_note));
  to.close();
}

Notes read_notes(const Place& at) {
  at.only({"facts", "want", "drop", "asked", "without", "suppose", "wait", "human", "bye", "faults"});
  const Notes other{};
  return Notes{
    .facts = at.field_or("facts", read::list(read_note), other.facts),
    .want = at.field_or("want", read::list(read::text), other.want),
    .drop = at.field_or("drop", read::list(read::text), other.drop),
    .asked = at.field_or("asked", read::list(read::text), other.asked),
    .without = at.field_or("without", read::list(read_omission), other.without),
    .suppose = at.field_or("suppose", read::list(read_suppose), other.suppose),
    .wait = at.field_or("wait", read::flag, other.wait),
    .human = at.field_or("human", read::flag, other.human),
    .bye = at.field_or("bye", read::option(read::text), other.bye),
    .faults = at.field_or("faults", read::list(read::text), other.faults)
  };
}

void write_notes(Writer& to, const Notes& x) {
  to.open();
  to.field("facts", x.facts, write::list(write_note));
  to.field("want", x.want, write::list(write::text));
  to.field("drop", x.drop, write::list(write::text));
  to.field("asked", x.asked, write::list(write::text));
  to.field("without", x.without, write::list(write_omission));
  to.field("suppose", x.suppose, write::list(write_suppose));
  to.field("wait", x.wait, write::flag);
  to.field("human", x.human, write::flag);
  to.field("bye", x.bye, write::option(write::text));
  to.field("faults", x.faults, write::list(write::text));
  to.close();
}

Thought read_thought(const Place& at) {
  at.only({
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
    "finished"
  });
  const Thought other{};
  return Thought{
    .id = at.field("id", read::nat),
    .since = at.field("since", read::nat),
    .guess = at.field_or("guess", read::option(read::text), other.guess),
    .draft = at.field_or("draft", read::text, other.draft),
    .question = at.field_or("question", read::option(read_question), other.question),
    .reading = at.field_or("reading", read::option(read_reading), other.reading),
    .words = at.field_or("words", read::text, other.words),
    .muted = at.field_or("muted", read::flag, other.muted),
    .mending = at.field_or("mending", read::flag, other.mending),
    .shown = at.field_or("shown", read::list(read::text), other.shown),
    .asked = at.field_or("asked", read::list(read::text), other.asked),
    .wants = at.field_or("wants", read::list(read::text), other.wants),
    .asides = at.field_or("asides", read::list(read::text), other.asides),
    .failed = at.field_or("failed", read::list(read::nat), other.failed),
    .due = at.field_or("due", read::flag, other.due),
    .parting = at.field_or("parting", read::flag, other.parting),
    .vital = at.field_or("vital", read::flag, other.vital),
    .noted = at.field_or("noted", read::flag, other.noted),
    .notes = at.field_or("notes", read::option(read_notes), other.notes),
    .finished = at.field_or("finished", read::flag, other.finished)
  };
}

void write_thought(Writer& to, const Thought& x) {
  to.open();
  to.field("id", x.id, write::number);
  to.field("since", x.since, write::number);
  to.field("guess", x.guess, write::option(write::text));
  to.field("draft", x.draft, write::text);
  to.field("question", x.question, write::option(write_question));
  to.field("reading", x.reading, write::option(write_reading));
  to.field("words", x.words, write::text);
  to.field("muted", x.muted, write::flag);
  to.field("mending", x.mending, write::flag);
  to.field("shown", x.shown, write::list(write::text));
  to.field("asked", x.asked, write::list(write::text));
  to.field("wants", x.wants, write::list(write::text));
  to.field("asides", x.asides, write::list(write::text));
  to.field("failed", x.failed, write::list(write::number));
  to.field("due", x.due, write::flag);
  to.field("parting", x.parting, write::flag);
  to.field("vital", x.vital, write::flag);
  to.field("noted", x.noted, write::flag);
  to.field("notes", x.notes, write::option(write_notes));
  to.field("finished", x.finished, write::flag);
  to.close();
}

Lookout read_lookout(const Place& at) {
  at.only({"id", "since", "guess", "late", "found"});
  const Lookout other{};
  return Lookout{
    .id = at.field("id", read::nat),
    .since = at.field("since", read::nat),
    .guess = at.field_or("guess", read::option(read::text), other.guess),
    .late = at.field_or("late", read::flag, other.late),
    .found = at.field_or("found", read::option(read::list(read_note)), other.found)
  };
}

void write_lookout(Writer& to, const Lookout& x) {
  to.open();
  to.field("id", x.id, write::number);
  to.field("since", x.since, write::number);
  to.field("guess", x.guess, write::option(write::text));
  to.field("late", x.late, write::flag);
  to.field("found", x.found, write::option(write::list(write_note)));
  to.close();
}

Message read_message(const Place& at) {
  at.only({"who", "text"});
  return Message{.who = at.field("who", read_speaker), .text = at.field("text", read::text)};
}

void write_message(Writer& to, const Message& x) {
  to.open();
  to.field("who", x.who, write_speaker);
  to.field("text", x.text, write::text);
  to.close();
}

Prompt read_prompt(const Place& at) {
  at.only({"system", "messages", "situation"});
  return Prompt{
    .system = at.field("system", read::text),
    .messages = at.field("messages", read::list(read_message)),
    .situation = at.field("situation", read::text)
  };
}

void write_prompt(Writer& to, const Prompt& x) {
  to.open();
  to.field("system", x.system, write::text);
  to.field("messages", x.messages, write::list(write_message));
  to.field("situation", x.situation, write::text);
  to.close();
}

Effect read_effect(const Place& at) {
  const std::string& kind = at.kind({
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
    "leave"
  });
  if (kind == "think") {
    at.only({"kind", "id", "prompt", "exchange"});
    return Effect{Effect::Think{
      .id = at.field("id", read::nat),
      .prompt = at.field("prompt", read_prompt),
      .exchange = at.field("exchange", read::option(read_exchange))
    }};
  }
  if (kind == "watch") {
    at.only({"kind", "id", "exchange"});
    return Effect{Effect::Watch{
      .id = at.field("id", read::nat),
      .exchange = at.field("exchange", read_exchange)
    }};
  }
  if (kind == "missed") {
    at.only({"kind", "id"});
    return Effect{Effect::Missed{.id = at.field("id", read::nat)}};
  }
  if (kind == "forget") {
    at.only({"kind", "id"});
    return Effect{Effect::Forget{.id = at.field("id", read::nat)}};
  }
  if (kind == "say") {
    at.only({"kind", "id", "text"});
    return Effect{Effect::Say{.id = at.field("id", read::nat), .text = at.field("text", read::text)}};
  }
  if (kind == "close") {
    at.only({"kind", "id"});
    return Effect{Effect::Close{.id = at.field("id", read::nat)}};
  }
  if (kind == "hush") {
    at.only({"kind"});
    return Effect{Effect::Hush{}};
  }
  if (kind == "run") {
    at.only({"kind", "id", "fact", "inputs"});
    return Effect{Effect::Run{
      .id = at.field("id", read::nat),
      .fact = at.field("fact", read::text),
      .inputs = at.field("inputs", read::list(read_input))
    }};
  }
  if (kind == "wake") {
    at.only({"kind", "time"});
    return Effect{Effect::Wake{.time = at.field("time", read::nat)}};
  }
  if (kind == "handoff") {
    at.only({"kind", "reason"});
    return Effect{Effect::Handoff{.reason = at.field("reason", read::text)}};
  }
  if (kind == "leave") {
    at.only({"kind"});
    return Effect{Effect::Leave{}};
  }
  prelude::unreachable();
}

void write_effect(Writer& to, const Effect& x) {
  to.open();
  if (const auto* it = prelude::get<Effect::Think>(x)) {
    to.kind("think");
    to.field("id", it->id, write::number);
    to.field("prompt", it->prompt, write_prompt);
    to.field("exchange", it->exchange, write::option(write_exchange));
  } else if (const auto* it = prelude::get<Effect::Watch>(x)) {
    to.kind("watch");
    to.field("id", it->id, write::number);
    to.field("exchange", it->exchange, write_exchange);
  } else if (const auto* it = prelude::get<Effect::Missed>(x)) {
    to.kind("missed");
    to.field("id", it->id, write::number);
  } else if (const auto* it = prelude::get<Effect::Forget>(x)) {
    to.kind("forget");
    to.field("id", it->id, write::number);
  } else if (const auto* it = prelude::get<Effect::Say>(x)) {
    to.kind("say");
    to.field("id", it->id, write::number);
    to.field("text", it->text, write::text);
  } else if (const auto* it = prelude::get<Effect::Close>(x)) {
    to.kind("close");
    to.field("id", it->id, write::number);
  } else if (prelude::is<Effect::Hush>(x)) {
    to.kind("hush");
  } else if (const auto* it = prelude::get<Effect::Run>(x)) {
    to.kind("run");
    to.field("id", it->id, write::number);
    to.field("fact", it->fact, write::text);
    to.field("inputs", it->inputs, write::list(write_input));
  } else if (const auto* it = prelude::get<Effect::Wake>(x)) {
    to.kind("wake");
    to.field("time", it->time, write::number);
  } else if (const auto* it = prelude::get<Effect::Handoff>(x)) {
    to.kind("handoff");
    to.field("reason", it->reason, write::text);
  } else if (prelude::is<Effect::Leave>(x)) {
    to.kind("leave");
  }
  to.close();
}

Aside read_aside(const Place& at) {
  at.only({"fact", "inputs", "text", "turn"});
  const Aside other{};
  return Aside{
    .fact = at.field("fact", read::text),
    .inputs = at.field("inputs", read::list(read_input)),
    .text = at.field("text", read::text),
    .turn = at.field_or("turn", read::option(read::nat), other.turn)
  };
}

void write_aside(Writer& to, const Aside& x) {
  to.open();
  to.field("fact", x.fact, write::text);
  to.field("inputs", x.inputs, write::list(write_input));
  to.field("text", x.text, write::text);
  to.field("turn", x.turn, write::option(write::number));
  to.close();
}

Admission read_admission(const Place& at) {
  at.only({"run", "turn"});
  return Admission{.run = at.field("run", read::nat), .turn = at.field("turn", read::nat)};
}

void write_admission(Writer& to, const Admission& x) {
  to.open();
  to.field("run", x.run, write::number);
  to.field("turn", x.turn, write::number);
  to.close();
}

Repeat read_repeat(const Place& at) {
  at.only({"fact", "since"});
  return Repeat{.fact = at.field("fact", read::text), .since = at.field("since", read::nat)};
}

void write_repeat(Writer& to, const Repeat& x) {
  to.open();
  to.field("fact", x.fact, write::text);
  to.field("since", x.since, write::number);
  to.close();
}

State read_state(const Place& at) {
  at.only({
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
    "out"
  });
  const State other{};
  return State{
    .known = at.field_or("known", read::list(read_known), other.known),
    .wants = at.field_or("wants", read::list(read::text), other.wants),
    .leaning = at.field_or("leaning", read::list(read::text), other.leaning),
    .runs = at.field_or("runs", read::list(read_run), other.runs),
    .failures = at.field_or("failures", read::list(read_failure), other.failures),
    .admitted = at.field_or("admitted", read::list(read_admission), other.admitted),
    .deeds = at.field_or("deeds", read::list(read_deed), other.deeds),
    .asides = at.field_or("asides", read::list(read_aside), other.asides),
    .talk = at.field_or("talk", read::list(read_turn), other.talk),
    .hidden = at.field_or("hidden", read::list(read::nat), other.hidden),
    .receipts = at.field_or("receipts", read::list(read_turn), other.receipts),
    .question = at.field_or("question", read::option(read_question), other.question),
    .asked = at.field_or("asked", read::list(read_question), other.asked),
    .declined = at.field_or("declined", read::list(read_question), other.declined),
    .thought = at.field_or("thought", read::option(read_thought), other.thought),
    .lookouts = at.field_or("lookouts", read::list(read_lookout), other.lookouts),
    .news = at.field_or("news", read::flag, other.news),
    .unread = at.field_or("unread", read::flag, other.unread),
    .settled = at.field_or("settled", read::flag, other.settled),
    .offered = at.field_or("offered", read::list(read::text), other.offered),
    .latest = at.field_or("latest", read::nat, other.latest),
    .due = at.field_or("due", read::flag, other.due),
    .refused = at.field_or("refused", read::list(read::text), other.refused),
    .extra = at.field_or("extra", read::nat, other.extra),
    .calls = at.field_or("calls", read::nat, other.calls),
    .lost = at.field_or("lost", read::nat, other.lost),
    .person = at.field_or("person", read::flag, other.person),
    .owed = at.field_or("owed", read::option(read::nat), other.owed),
    .unanswered = at.field_or("unanswered", read::flag, other.unanswered),
    .urged = at.field_or("urged", read::flag, other.urged),
    .agreed = at.field_or("agreed", read::option(read::text), other.agreed),
    .vain = at.field_or("vain", read::flag, other.vain),
    .fillers = at.field_or("fillers", read::nat, other.fillers),
    .filled = at.field_or("filled", read::nat, other.filled),
    .missed = at.field_or("missed", read::nat, other.missed),
    .quiet = at.field_or("quiet", read::option(read::nat), other.quiet),
    .patient = at.field_or("patient", read::flag, other.patient),
    .recheck = at.field_or("recheck", read::list(read_input), other.recheck),
    .sought = at.field_or("sought", read::list(read::text), other.sought),
    .begged = at.field_or("begged", read::list(read::text), other.begged),
    .waived = at.field_or("waived", read::list(read::text), other.waived),
    .hints = at.field_or("hints", read::list(read_note), other.hints),
    .repeats = at.field_or("repeats", read::list(read_repeat), other.repeats),
    .rechecks = at.field_or("rechecks", read::nat, other.rechecks),
    .lacked = at.field_or("lacked", read::list(read::text), other.lacked),
    .nudged = at.field_or("nudged", read::nat, other.nudged),
    .lull = at.field_or("lull", read::flag, other.lull),
    .leaving = at.field_or("leaving", read::flag, other.leaving),
    .gone = at.field_or("gone", read::option(read::nat), other.gone),
    .over = at.field_or("over", read::flag, other.over),
    .next_id = at.field_or("nextId", read::nat, other.next_id),
    .out = at.field_or("out", read::list(read_effect), other.out)
  };
}

void write_state(Writer& to, const State& x) {
  to.open();
  to.field("known", x.known, write::list(write_known));
  to.field("wants", x.wants, write::list(write::text));
  to.field("leaning", x.leaning, write::list(write::text));
  to.field("runs", x.runs, write::list(write_run));
  to.field("failures", x.failures, write::list(write_failure));
  to.field("admitted", x.admitted, write::list(write_admission));
  to.field("deeds", x.deeds, write::list(write_deed));
  to.field("asides", x.asides, write::list(write_aside));
  to.field("talk", x.talk, write::list(write_turn));
  to.field("hidden", x.hidden, write::list(write::number));
  to.field("receipts", x.receipts, write::list(write_turn));
  to.field("question", x.question, write::option(write_question));
  to.field("asked", x.asked, write::list(write_question));
  to.field("declined", x.declined, write::list(write_question));
  to.field("thought", x.thought, write::option(write_thought));
  to.field("lookouts", x.lookouts, write::list(write_lookout));
  to.field("news", x.news, write::flag);
  to.field("unread", x.unread, write::flag);
  to.field("settled", x.settled, write::flag);
  to.field("offered", x.offered, write::list(write::text));
  to.field("latest", x.latest, write::number);
  to.field("due", x.due, write::flag);
  to.field("refused", x.refused, write::list(write::text));
  to.field("extra", x.extra, write::number);
  to.field("calls", x.calls, write::number);
  to.field("lost", x.lost, write::number);
  to.field("person", x.person, write::flag);
  to.field("owed", x.owed, write::option(write::number));
  to.field("unanswered", x.unanswered, write::flag);
  to.field("urged", x.urged, write::flag);
  to.field("agreed", x.agreed, write::option(write::text));
  to.field("vain", x.vain, write::flag);
  to.field("fillers", x.fillers, write::number);
  to.field("filled", x.filled, write::number);
  to.field("missed", x.missed, write::number);
  to.field("quiet", x.quiet, write::option(write::number));
  to.field("patient", x.patient, write::flag);
  to.field("recheck", x.recheck, write::list(write_input));
  to.field("sought", x.sought, write::list(write::text));
  to.field("begged", x.begged, write::list(write::text));
  to.field("waived", x.waived, write::list(write::text));
  to.field("hints", x.hints, write::list(write_note));
  to.field("repeats", x.repeats, write::list(write_repeat));
  to.field("rechecks", x.rechecks, write::number);
  to.field("lacked", x.lacked, write::list(write::text));
  to.field("nudged", x.nudged, write::number);
  to.field("lull", x.lull, write::flag);
  to.field("leaving", x.leaving, write::flag);
  to.field("gone", x.gone, write::option(write::number));
  to.field("over", x.over, write::flag);
  to.field("nextId", x.next_id, write::number);
  to.field("out", x.out, write::list(write_effect));
  to.close();
}

Outcome read_outcome(const Place& at) {
  const std::string& kind = at.kind({"ok", "no", "broke"});
  if (kind == "ok") {
    at.only({"kind", "value"});
    return Outcome{Outcome::Ok{.value = at.field("value", read_value)}};
  }
  if (kind == "no") {
    at.only({"kind", "reason", "tell", "stale", "free"});
    return Outcome{Outcome::No{
      .reason = at.field("reason", read::text),
      .tell = at.field("tell", read::text),
      .stale = at.field("stale", read::list(read::text)),
      .free = at.field("free", read::flag)
    }};
  }
  if (kind == "broke") {
    at.only({"kind", "reason"});
    return Outcome{Outcome::Broke{.reason = at.field("reason", read::text)}};
  }
  prelude::unreachable();
}

void write_outcome(Writer& to, const Outcome& x) {
  to.open();
  if (const auto* it = prelude::get<Outcome::Ok>(x)) {
    to.kind("ok");
    to.field("value", it->value, write_value);
  } else if (const auto* it = prelude::get<Outcome::No>(x)) {
    to.kind("no");
    to.field("reason", it->reason, write::text);
    to.field("tell", it->tell, write::text);
    to.field("stale", it->stale, write::list(write::text));
    to.field("free", it->free, write::flag);
  } else if (const auto* it = prelude::get<Outcome::Broke>(x)) {
    to.kind("broke");
    to.field("reason", it->reason, write::text);
  }
  to.close();
}

Event read_event(const Place& at) {
  const std::string& kind = at.kind({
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
    "tick"
  });
  if (kind == "begin") {
    at.only({"kind"});
    return Event{Event::Begin{}};
  }
  if (kind == "speaking") {
    at.only({"kind"});
    return Event{Event::Speaking{}};
  }
  if (kind == "maybe") {
    at.only({"kind", "text", "plain"});
    return Event{Event::Maybe{.text = at.field("text", read::text), .plain = at.field("plain", read::text)}};
  }
  if (kind == "said") {
    at.only({"kind", "text", "plain", "seen"});
    return Event{Event::Said{
      .text = at.field("text", read::text),
      .plain = at.field("plain", read::text),
      .seen = at.field("seen", read::option(read::nat))
    }};
  }
  if (kind == "pressed") {
    at.only({"kind", "yes", "turn"});
    return Event{Event::Pressed{.yes = at.field("yes", read::flag), .turn = at.field("turn", read::nat)}};
  }
  if (kind == "heard") {
    at.only({"kind", "id"});
    return Event{Event::Heard{.id = at.field("id", read::nat)}};
  }
  if (kind == "cut") {
    at.only({"kind", "id", "text"});
    return Event{Event::Cut{.id = at.field("id", read::nat), .text = at.field("text", read::text)}};
  }
  if (kind == "spoke") {
    at.only({"kind", "call", "text"});
    return Event{Event::Spoke{.call = at.field("call", read::nat), .text = at.field("text", read::text)}};
  }
  if (kind == "read") {
    at.only({"kind", "call", "reading"});
    return Event{Event::Read{
      .call = at.field("call", read::nat),
      .reading = at.field("reading", read_reading)
    }};
  }
  if (kind == "noted") {
    at.only({"kind", "call", "notes"});
    return Event{Event::Noted{.call = at.field("call", read::nat), .notes = at.field("notes", read_notes)}};
  }
  if (kind == "sensed") {
    at.only({"kind", "lookout", "found"});
    return Event{Event::Sensed{
      .lookout = at.field("lookout", read::nat),
      .found = at.field("found", read::list(read_note))
    }};
  }
  if (kind == "thought") {
    at.only({"kind", "call"});
    return Event{Event::Thought{.call = at.field("call", read::nat)}};
  }
  if (kind == "lost") {
    at.only({"kind", "call", "declined"});
    return Event{Event::Lost{
      .call = at.field("call", read::nat),
      .declined = at.field("declined", read::flag)
    }};
  }
  if (kind == "ran") {
    at.only({"kind", "run", "outcome"});
    return Event{Event::Ran{.run = at.field("run", read::nat), .outcome = at.field("outcome", read_outcome)}};
  }
  if (kind == "told") {
    at.only({"kind", "fact", "value"});
    return Event{Event::Told{
      .fact = at.field("fact", read::text),
      .value = at.field("value", read::option(read_value))
    }};
  }
  if (kind == "finish") {
    at.only({"kind", "text"});
    return Event{Event::Finish{.text = at.field("text", read::text)}};
  }
  if (kind == "gone") {
    at.only({"kind", "atOnce"});
    return Event{Event::Gone{.at_once = at.field("atOnce", read::flag)}};
  }
  if (kind == "resumed") {
    at.only({"kind"});
    return Event{Event::Resumed{}};
  }
  if (kind == "tick") {
    at.only({"kind"});
    return Event{Event::Tick{}};
  }
  prelude::unreachable();
}

void write_event(Writer& to, const Event& x) {
  to.open();
  if (prelude::is<Event::Begin>(x)) {
    to.kind("begin");
  } else if (prelude::is<Event::Speaking>(x)) {
    to.kind("speaking");
  } else if (const auto* it = prelude::get<Event::Maybe>(x)) {
    to.kind("maybe");
    to.field("text", it->text, write::text);
    to.field("plain", it->plain, write::text);
  } else if (const auto* it = prelude::get<Event::Said>(x)) {
    to.kind("said");
    to.field("text", it->text, write::text);
    to.field("plain", it->plain, write::text);
    to.field("seen", it->seen, write::option(write::number));
  } else if (const auto* it = prelude::get<Event::Pressed>(x)) {
    to.kind("pressed");
    to.field("yes", it->yes, write::flag);
    to.field("turn", it->turn, write::number);
  } else if (const auto* it = prelude::get<Event::Heard>(x)) {
    to.kind("heard");
    to.field("id", it->id, write::number);
  } else if (const auto* it = prelude::get<Event::Cut>(x)) {
    to.kind("cut");
    to.field("id", it->id, write::number);
    to.field("text", it->text, write::text);
  } else if (const auto* it = prelude::get<Event::Spoke>(x)) {
    to.kind("spoke");
    to.field("call", it->call, write::number);
    to.field("text", it->text, write::text);
  } else if (const auto* it = prelude::get<Event::Read>(x)) {
    to.kind("read");
    to.field("call", it->call, write::number);
    to.field("reading", it->reading, write_reading);
  } else if (const auto* it = prelude::get<Event::Noted>(x)) {
    to.kind("noted");
    to.field("call", it->call, write::number);
    to.field("notes", it->notes, write_notes);
  } else if (const auto* it = prelude::get<Event::Sensed>(x)) {
    to.kind("sensed");
    to.field("lookout", it->lookout, write::number);
    to.field("found", it->found, write::list(write_note));
  } else if (const auto* it = prelude::get<Event::Thought>(x)) {
    to.kind("thought");
    to.field("call", it->call, write::number);
  } else if (const auto* it = prelude::get<Event::Lost>(x)) {
    to.kind("lost");
    to.field("call", it->call, write::number);
    to.field("declined", it->declined, write::flag);
  } else if (const auto* it = prelude::get<Event::Ran>(x)) {
    to.kind("ran");
    to.field("run", it->run, write::number);
    to.field("outcome", it->outcome, write_outcome);
  } else if (const auto* it = prelude::get<Event::Told>(x)) {
    to.kind("told");
    to.field("fact", it->fact, write::text);
    to.field("value", it->value, write::option(write_value));
  } else if (const auto* it = prelude::get<Event::Finish>(x)) {
    to.kind("finish");
    to.field("text", it->text, write::text);
  } else if (const auto* it = prelude::get<Event::Gone>(x)) {
    to.kind("gone");
    to.field("atOnce", it->at_once, write::flag);
  } else if (prelude::is<Event::Resumed>(x)) {
    to.kind("resumed");
  } else if (prelude::is<Event::Tick>(x)) {
    to.kind("tick");
  }
  to.close();
}

}  // namespace decorum::core
