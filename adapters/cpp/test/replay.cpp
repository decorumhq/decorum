// Replays what Lean has recorded, and stops at the first difference. conformance/README.steps.md describes the lines.
//
//     lake exe traces 7 400 80 | build/replay
//
// With `--stored` and the folder, it replays the recordings there, and checks that it notices mistakes.
#include <cstdio>
#include <exception>
#include <iostream>
#include <istream>
#include <memory>
#include <optional>
#include <sstream>
#include <stdexcept>
#include <string>
#include <string_view>
#include <utility>

#ifdef _WIN32
#include <process.h>
#include <windows.h>
#else
#include <pthread.h>
#endif

#include "cases/calls.hpp"
#include "core/agent.hpp"
#include "core/check.hpp"
#include "core/plan.hpp"
#include "core/state.hpp"
#include "core/step.hpp"
#include "core/wire.hpp"
#include "json.hpp"
#include "place.hpp"

using namespace decorum;

namespace {

/// Where C++ and Lean aren't the same, or a line that isn't right.
struct Difference : std::runtime_error {
  using std::runtime_error::runtime_error;
};

/// For the message: the value as JSON.
std::string shown(const Json* value) {
  if (!value) return "nothing";
  Writer to;
  const auto show = [&](const auto& self, const Json& x) -> void {
    switch (x.kind) {
      case Json::Kind::none:
        return to.raw("null");
      case Json::Kind::flag:
        return write::flag(to, x.flag);
      case Json::Kind::number:
        return to.raw(x.text);
      case Json::Kind::text:
        return to.text(x.text);
      case Json::Kind::items:
        to.open("[");
        for (const Json& item : x.items) self(self, item);
        return to.close("]");
      case Json::Kind::fields:
        to.open();
        for (std::size_t i = 0; i < x.names.size(); i++) {
          to.field(x.names[i], x.items[i], [&](Writer&, const Json& field) { self(self, field); });
        }
        return to.close();
    }
  };
  show(show, *value);
  return to.done();
}

/// A place inside of a value. The text is only needed if there's a difference.
struct Path {
  const Path* above;
  std::string_view name;
  std::size_t index = 0;

  std::string shown() const {
    if (!above) return std::string(name);
    return above->shown() + (name.empty() ? "[" + std::to_string(index) + "]" : "." + std::string(name));
  }
};

[[noreturn]] void differ(const Path& path, const Json* lean, const Json* ours) {
  throw Difference(path.shown() + "\n    Lean: " + shown(lean) + "\n    C++:  " + shown(ours));
}

void compare(const Json& lean, const Json& ours, const Path& path) {
  if (lean.kind != ours.kind || lean.flag != ours.flag) differ(path, &lean, &ours);
  if (lean.text != ours.text) {
    // `1` and `1.0` are the same number. No number in a recording is too large for this.
    if (lean.kind != Json::Kind::number || std::stod(lean.text) != std::stod(ours.text)) differ(path, &lean, &ours);
  }
  if (lean.kind == Json::Kind::items) {
    if (lean.items.size() != ours.items.size()) differ(path, &lean, &ours);
    for (std::size_t i = 0; i < lean.items.size(); i++) compare(lean.items[i], ours.items[i], Path{&path, "", i});
  }
  if (lean.kind == Json::Kind::fields) {
    for (std::size_t i = 0; i < lean.names.size(); i++) {
      const Path place{&path, lean.names[i]};
      const Json* other = ours.find(lean.names[i]);
      if (!other) differ(place, &lean.items[i], nullptr);
      compare(lean.items[i], *other, place);
    }
    for (std::size_t i = 0; i < ours.names.size(); i++) {
      if (!lean.find(ours.names[i])) differ(Path{&path, ours.names[i]}, nullptr, &ours.items[i]);
    }
  }
}

const Json& field(const Json& entry, std::string_view name) {
  const Json* found = entry.find(name);
  if (!found) throw Difference("the field \"" + std::string(name) + "\" is missing");
  return *found;
}

/// Compares a field of the line with what C++ gives.
void same(const Json& entry, const std::string& name, const std::string& ours) {
  compare(field(entry, name), Json::parse(ours), Path{nullptr, name});
}

template <class A, class F>
std::string written(const A& value, const F& write) {
  Writer to;
  write(to, value);
  return to.done();
}

/// Reads a value, does something with it, and writes the result.
std::string convert(const Json& value, const std::string& name, const core::Case& convert) {
  Writer to;
  convert(Place(value, name), to);
  return to.done();
}

class Replay {
 public:
  int steps = 0;
  int calls = 0;
  int reads = 0;

  void run(std::istream& from) {
    std::string line;
    for (int number = 1; std::getline(from, line); number++) {
      if (line.empty()) continue;
      try {
        check(line);
      } catch (const std::exception& e) {
        throw Difference("line " + std::to_string(number) + ": " + e.what() + "\nin " + line.substr(0, 3000));
      }
    }
  }

 private:
  // What the next step starts from
  core::Agent agent;
  core::State state;

  void check(const std::string& line) {
    const Json entry = Json::parse(line);
    const std::string& kind = field(entry, "kind").text;
    if (kind == "call") {
      const std::string& name = field(entry, "name").text;
      const auto call = core::calls().find(name);
      if (call == core::calls().end()) throw Difference("there is no function " + name);
      calls++;
      same(entry, "value", convert(field(entry, "args"), name, call->second));
    } else if (kind == "read") {
      reads++;
      read_again(entry);
    } else if (kind == "broken") {
      reads++;
      refuse(field(entry, "json").text);
    } else if (kind == "agent") {
      agent = core::read_agent(Place(field(entry, "agent"), "agent"));
      state = core::State{};
      same(entry, "problems", written(core::agent_all_problems(agent), write::list(write::text)));
    } else if (kind == "resume") {
      agent = core::read_agent(Place(field(entry, "agent"), "agent"));
    } else if (kind == "step") {
      step(entry);
    } else {
      throw Difference("the kind \"" + kind + "\" is unknown");
    }
  }

  void step(const Json& entry) {
    const core::Event event = core::read_event(Place(field(entry, "event"), "event"));
    state = core::step(agent, read::nat(Place(field(entry, "now"), "now")), event, state);
    steps++;
    same(entry, "state", written(state, core::write_state));
    same(entry, "missing", written(core::missing(agent, state), write::list(write::text)));
    same(entry, "pending", written(core::pending(agent, state), write::flag));
    // Reading a state and writing it again changes nothing.
    same(entry, "state", written(core::read_state(Place(field(entry, "state"), "state")), core::write_state));
  }

  static void refuse(const std::string& text) {
    try {
      Json::parse(text);
    } catch (const Refused&) {
      return;
    }
    throw Difference("this isn't JSON, but it was read");
  }

  static void read_again(const Json& entry) {
    const std::string& name = field(entry, "type").text;
    const auto type = core::types().find(name);
    if (type == core::types().end()) throw Difference("there is no type " + name);
    const Json value = Json::parse(field(entry, "json").text);
    const Json* expected = entry.find("error");
    std::string ours;
    std::optional<std::string> error;
    try {
      ours = convert(value, name, type->second);
    } catch (const Refused& e) {
      error = e.what();
    }
    if (error.has_value() != (expected != nullptr) || (error && *error != expected->text)) {
      throw Difference("the error\n    Lean: " + shown(expected) + "\n    C++:  " + error.value_or("nothing"));
    }
    if (!error) same(entry, "value", ours);
  }
};

Replay replay(const std::string& text) {
  std::istringstream from(text);
  Replay done;
  done.run(from);
  return done;
}

std::string unpacked(const std::string& path) {
#ifdef _WIN32
  const std::unique_ptr<std::FILE, int (*)(std::FILE*)> from(_popen(("gzip -dc \"" + path + "\"").c_str(), "rb"), _pclose);
#else
  const std::unique_ptr<std::FILE, int (*)(std::FILE*)> from(popen(("gzip -dc '" + path + "'").c_str(), "r"), pclose);
#endif
  std::string out;
  char part[4096];
  while (const std::size_t n = std::fread(part, 1, sizeof part, from.get())) out.append(part, n);
  if (out.empty()) throw Difference("gzip can't read " + path);
  return out;
}

/// If the replay didn't notice differences, it would be worth nothing.
void notices(std::string text, std::string_view right, std::string_view wrong, std::string_view where) {
  const std::size_t at = text.find(right);
  if (at == std::string::npos) throw Difference("the recording doesn't have " + std::string(right));
  text.replace(at, right.size(), wrong);
  try {
    replay(text);
  } catch (const Difference& e) {
    // The line itself is at the end of the message, and has the place in it for sure.
    const std::string message = e.what();
    if (message.substr(0, message.find("\nin ")).find(where) != std::string::npos) return;
    throw Difference(std::string(wrong) + " should be an error about " + std::string(where) + ", but it's " + message);
  }
  throw Difference("nobody noticed " + std::string(wrong));
}

void stored(const std::string& folder) {
  const std::string operations = unpacked(folder + "/operations.jsonl.gz");
  const std::string traces = unpacked(folder + "/traces.jsonl.gz");
  const Replay first = replay(operations);
  const Replay second = replay(traces);
  const Replay third = replay(unpacked(folder + "/texts.jsonl.gz"));
  if (first.calls < 5000 || first.reads < 5000 || second.steps < 1000 || third.calls < 5000) throw Difference("the recordings are too short");
  notices(traces, "\"pending\":false", "\"pending\":true", "pending");
  notices(traces, "\"missing\":[]", "\"missing\":[\"day\"]", "missing");
  notices(traces, "\"problems\":[]", "\"problems\":[\"a problem\"]", "problems");
  notices(traces, "\"over\":false", "\"over\":true", "state.over");
  notices(operations, "\"value\":true", "\"value\":false", "value");
  notices(operations, "is missing\"", "is there\"", "the error");
  std::cout << second.steps << " steps, " << first.calls + third.calls << " calls and " << first.reads << " readings, all the same\n";
}

/// Everything has to work with 256 KB of the stack. One of the operations is a step with 2,000 moves. `std::thread` can't be told a size.
void storedOnSmallStack(std::string folder) {
  struct Work {
    std::string folder;
    std::exception_ptr error;
    static void run(void* self) {
      auto& work = *static_cast<Work*>(self);
      try {
        stored(work.folder);
      } catch (...) {
        work.error = std::current_exception();
      }
    }
  } work{std::move(folder), nullptr};
  constexpr unsigned size = 256 << 10;
#ifdef _WIN32
  const auto run = [](void* self) -> unsigned {
    Work::run(self);
    return 0;
  };
  const auto thread = reinterpret_cast<HANDLE>(_beginthreadex(nullptr, size, run, &work, STACK_SIZE_PARAM_IS_A_RESERVATION, nullptr));
  if (!thread) throw Difference("there's no thread");
  WaitForSingleObject(thread, INFINITE);
  CloseHandle(thread);
#else
  const auto run = [](void* self) -> void* {
    Work::run(self);
    return nullptr;
  };
  pthread_t thread;
  pthread_attr_t settings;
  pthread_attr_init(&settings);
  if (pthread_attr_setstacksize(&settings, size) != 0 || pthread_create(&thread, &settings, run, &work) != 0) {
    throw Difference("there's no thread");
  }
  pthread_join(thread, nullptr);
  pthread_attr_destroy(&settings);
#endif
  if (work.error) std::rethrow_exception(work.error);
}

}  // namespace

int main(int argc, char** argv) {
  try {
    if (argc == 3 && std::string_view(argv[1]) == "--stored") {
      storedOnSmallStack(argv[2]);
      return 0;
    }
    std::ios::sync_with_stdio(false);
    Replay done;
    done.run(std::cin);
    if (done.steps + done.calls + done.reads == 0) throw Difference("the input is empty");
    std::cout << done.steps << " steps, " << done.calls << " calls and " << done.reads << " readings, all the same\n";
    return 0;
  } catch (const std::exception& e) {
    std::cerr << e.what() << "\n";
    return 1;
  }
}
