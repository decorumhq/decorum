// Reads the values of the core from JSON and writes them. The generated functions use this for their types.
#pragma once

#include <cstddef>
#include <cstdint>
#include <functional>
#include <initializer_list>
#include <optional>
#include <string>
#include <string_view>
#include <type_traits>
#include <utility>
#include <vector>

#include "json.hpp"
#include "prelude.hpp"

namespace decorum {

/// A JSON value, and where it was. Reading is strict: a field that's missing, unknown, or has the wrong type is an error that says
/// where it is. The rules are in conformance/README.steps.md.
class Place {
 public:
  template <class F>
  using Read = std::decay_t<std::invoke_result_t<const F&, const Place&>>;

  /// The name is what errors call the whole value. A place only refers to the value and to the place around it.
  Place(const Json& value, std::string_view name) : Place(value, nullptr, name, 0) {}

  const Json& value() const { return value_; }

  [[noreturn]] void refuse(std::string_view why) const;

  /// Allows no other fields than these.
  void only(std::initializer_list<std::string_view> names) const;
  /// Reads one of these texts.
  const std::string& one_of(std::initializer_list<std::string_view> names) const;
  /// Reads the kind of a union, which is one of these.
  const std::string& kind(std::initializer_list<std::string_view> names) const;

  /// Reads a field that has to be there.
  template <class F>
  Read<F> field(std::string_view name, const F& read) const {
    return read(Place(needed(name), this, name, 0));
  }

  /// Reads a field that has a default.
  template <class F>
  Read<F> field_or(std::string_view name, const F& read, const Read<F>& other) const {
    const Json* found = object().find(name);
    return found ? read(Place(*found, this, name, 0)) : other;
  }

  /// Reads all fields of an object.
  template <class F>
  List<std::pair<std::string, Read<F>>> fields(const F& read) const {
    std::vector<std::pair<std::string, Read<F>>> out;
    const Json& all = object();
    out.reserve(all.items.size());
    for (std::size_t i = 0; i < all.items.size(); i++) {
      out.emplace_back(all.names[i], read(Place(all.items[i], this, all.names[i], 0)));
    }
    return List<std::pair<std::string, Read<F>>>(std::move(out));
  }

  /// Reads an item of a list.
  template <class F>
  Read<F> item(std::size_t i, const F& read) const {
    if (value_.kind != Json::Kind::items || i >= value_.items.size()) refuse("an item is missing");
    return read(Place(value_.items[i], this, "", i));
  }

 private:
  const Json& value_;
  /// The place that this one is in, or null.
  const Place* above_;
  /// Empty for an item of a list. So is the name of a field that has none, which only makes an error harder to read.
  std::string_view name_;
  std::size_t index_;

  Place(const Json& value, const Place* above, std::string_view name, std::size_t index)
      : value_(value), above_(above), name_(name), index_(index) {}

  std::string path() const;
  const Json& object() const;
  const Json& needed(std::string_view name) const;
};

/// How to read values.
namespace read {

bool flag(const Place& at);
/// A whole number that isn't negative.
std::int64_t nat(const Place& at);
/// A whole number.
std::int64_t integer(const Place& at);
std::string text(const Place& at);

template <class F>
auto list(F read) {
  return [read](const Place& at) {
    using A = Place::Read<F>;
    if (at.value().kind != Json::Kind::items) at.refuse("expected a list");
    std::vector<A> out;
    out.reserve(at.value().items.size());
    for (std::size_t i = 0; i < at.value().items.size(); i++) out.push_back(at.item(i, read));
    return List<A>(std::move(out));
  };
}

/// A value that can be null.
template <class F>
auto option(F read) {
  return [read](const Place& at) -> std::optional<Place::Read<F>> {
    if (at.value().kind == Json::Kind::none) return std::nullopt;
    return read(at);
  };
}

/// A list with two items.
template <class F, class G>
auto pair(F first, G second) {
  return [first, second](const Place& at) {
    if (at.value().kind != Json::Kind::items || at.value().items.size() != 2) at.refuse("expected a list with two items");
    return std::pair<Place::Read<F>, Place::Read<G>>{at.item(0, first), at.item(1, second)};
  };
}

}  // namespace read

/// Builds a JSON text.
class Writer {
 public:
  /// Writes something that's JSON already, such as a number.
  void raw(std::string_view json);
  /// Escapes what JSON doesn't allow in a text, and nothing else.
  void text(std::string_view text);

  /// Starts an object or a list, and `close` ends it.
  void open(std::string_view mark = "{");
  void close(std::string_view mark = "}");

  template <class A, class F>
  void field(std::string_view name, const A& value, const F& write) {
    text(name);
    out_ += ':';
    comma_ = false;
    write(*this, value);
  }

  /// Writes the kind of a union.
  void kind(std::string_view name);

  /// The text so far.
  const std::string& done() const { return out_; }

 private:
  std::string out_;
  /// Whether something has to be separated from what comes next.
  bool comma_ = false;
};

/// How to write values.
namespace write {

void raw(Writer& to, const std::string& json);
void flag(Writer& to, bool flag);
void number(Writer& to, std::int64_t number);
void text(Writer& to, const std::string& text);

template <class F>
auto list(F write) {
  return [write](Writer& to, const auto& list) {
    to.open("[");
    for (const auto& item : list) write(to, item);
    to.close("]");
  };
}

/// A value that can be empty.
template <class F>
auto option(F write) {
  return [write](Writer& to, const auto& option) {
    if (option.has_value()) {
      write(to, *option);
    } else {
      to.raw("null");
    }
  };
}

/// A list with two items.
template <class F, class G>
auto pair(F first, G second) {
  return [first, second](Writer& to, const auto& pair) {
    to.open("[");
    first(to, pair.first);
    second(to, pair.second);
    to.close("]");
  };
}

/// An object with these fields.
template <class F>
auto fields(F write) {
  return [write](Writer& to, const auto& fields) {
    to.open();
    for (const auto& [name, value] : fields) to.field(name, value, write);
    to.close();
  };
}

}  // namespace write
}  // namespace decorum
