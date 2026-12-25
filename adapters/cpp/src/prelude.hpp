// The operations of the core that C++ doesn't have. They're written by hand and not proved. `lake exe operations` checks them against
// the results from Lean, with unusual arguments.
#pragma once

#include <algorithm>
#include <concepts>
#include <cstddef>
#include <cstdint>
#include <functional>
#include <initializer_list>
#include <memory>
#include <optional>
#include <stdexcept>
#include <string>
#include <string_view>
#include <type_traits>
#include <utility>
#include <variant>
#include <vector>

/// For a function that shouldn't become a part of the one that calls it, because that would need more of the stack.
#if defined(_MSC_VER)
#define DECORUM_APART __declspec(noinline)
#else
#define DECORUM_APART [[gnu::noinline]]
#endif

namespace decorum {

namespace prelude {

/// For a branch that Lean has proved can't be reached.
[[noreturn]] inline void unreachable() {
  throw std::logic_error("decorum: unreachable branch reached; a value did not match its type");
}

}  // namespace prelude

/// A list that never changes. Copies share the items, so copying a state only costs a counter for each list.
template <class T>
class List {
 public:
  using value_type = T;

  List() = default;
  List(std::initializer_list<T> items) : List(std::vector<T>(items)) {}
  // Not simply `std::vector<T>`: to copy a list, a compiler would then look into the vector, and `T` may not be complete yet.
  template <std::same_as<std::vector<T>> Items>
  explicit List(Items items) : size_(static_cast<std::uint32_t>(items.size())) {
    if (size_ > 0) items_ = std::make_shared<const std::vector<T>>(std::move(items));
  }

  const T* begin() const { return items_ ? items_->data() + from_ : nullptr; }
  const T* end() const { return items_ ? begin() + size_ : nullptr; }
  std::int64_t size() const { return size_; }
  bool empty() const { return size_ == 0; }
  const T& front() const { return *begin(); }
  const T& back() const { return *(end() - 1); }

  /// At most `n` items after the first `from`. It shares the items as well.
  List slice(std::int64_t from, std::int64_t n) const {
    List out = *this;
    from = std::min(from, size());
    out.from_ += static_cast<std::uint32_t>(from);
    out.size_ = static_cast<std::uint32_t>(std::min(n, size() - from));
    return out;
  }

  friend bool operator==(const List& a, const List& b) {
    return a.size_ == b.size_ && (a.begin() == b.begin() || std::equal(a.begin(), a.end(), b.begin()));
  }

 private:
  std::shared_ptr<const std::vector<T>> items_;
  std::uint32_t from_ = 0;
  std::uint32_t size_ = 0;
};

/// The same as `std::optional`, but the value is somewhere else, so that a type can have itself inside.
template <class T>
class Far {
 public:
  using value_type = T;

  Far() = default;
  Far(std::nullopt_t) {}
  // Templates for the same reason as in `List`, and so is the way back.
  template <std::same_as<std::optional<T>> Option>
  Far(Option option) {
    if (option) value_ = std::make_shared<const T>(*std::move(option));
  }
  template <class Value>
    requires(!std::same_as<Value, Far> && !std::same_as<Value, std::optional<T>> && std::constructible_from<T, Value>)
  Far(Value value) : value_(std::make_shared<const T>(std::move(value))) {}

  template <std::same_as<std::optional<T>> Option>
  operator Option() const {
    return value_ ? Option(*value_) : std::nullopt;
  }

  bool has_value() const { return value_ != nullptr; }
  const T& operator*() const {
    if (!value_) prelude::unreachable();
    return *value_;
  }
  const T* operator->() const { return &**this; }

  friend bool operator==(const Far& a, const Far& b) {
    return a.value_ == b.value_ || (a.value_ && b.value_ && *a.value_ == *b.value_);
  }

 private:
  std::shared_ptr<const T> value_;
};

namespace prelude {

/// What a function returns.
template <class F, class... A>
using Result = std::decay_t<std::invoke_result_t<const F&, const A&...>>;

// Numbers

/// Subtracts natural numbers, and stops at zero.
inline std::int64_t minus(std::int64_t a, std::int64_t b) { return a > b ? a - b : 0; }
/// Divides natural numbers. It rounds down, and dividing by zero gives zero.
inline std::int64_t div(std::int64_t a, std::int64_t b) { return b == 0 ? 0 : a / b; }
/// The remainder of `div`. With zero as the divisor, it's the number itself.
inline std::int64_t mod(std::int64_t a, std::int64_t b) { return b == 0 ? a : a % b; }
inline std::int64_t min(std::int64_t a, std::int64_t b) { return a < b ? a : b; }
inline std::int64_t max(std::int64_t a, std::int64_t b) { return a > b ? a : b; }

// Texts, in UTF-8

inline void add(std::string& out, std::string_view text) { out += text; }
inline void add(std::string& out, std::int64_t number) { out += std::to_string(number); }

/// Puts texts and numbers together.
template <class... A>
std::string cat(const A&... parts) {
  std::string out;
  (add(out, parts), ...);
  return out;
}

/// Whether `part` occurs in the text. An empty part never does.
inline bool has(std::string_view text, std::string_view part) {
  return !part.empty() && text.find(part) != std::string_view::npos;
}

std::string join(const List<std::string>& texts, std::string_view mark);
/// Splits a text at every mark. With an empty mark, the text isn't split.
List<std::string> split(const std::string& text, std::string_view mark);
/// Only changes the letters from A to Z.
std::string lower(std::string text);
/// Without spaces, tabs, line feeds and carriage returns at both ends.
std::string trim(const std::string& text);
/// Each code point as a text of its own.
List<std::string> chars(const std::string& text);
/// The number of the first code point, or 0 for an empty text.
std::int64_t code_of(const std::string& text);
/// The code point with this number. If there's none, as for halves of surrogate pairs, it's U+0000.
std::string char_of(std::int64_t code);
/// How many code points a text has.
std::int64_t length(std::string_view text);
/// The first `n` code points, and what comes after them.
std::string take_text(std::int64_t n, const std::string& text);
std::string drop_text(std::int64_t n, const std::string& text);
/// Cuts a text before and after each code point that is in `marks`.
List<std::string> pieces(std::string_view text, std::string_view marks);
/// Cuts a JSON text into texts with their quotes, the marks `{}[]:,`, and whatever is between them.
List<std::string> tokens(std::string_view json);
/// The text as a JSON string with its quotes.
std::string quote(std::string_view text);
/// The number of the character at a place of an ASCII text, or 0 behind the end.
inline std::int64_t byte_at(std::string_view table, std::int64_t i) {
  return static_cast<std::size_t>(i) < table.size() ? static_cast<unsigned char>(table[static_cast<std::size_t>(i)]) : 0;
}
/// The texts in the order of their code points, which is also that of UTF-8.
List<std::string> sorted(const List<std::string>& texts);

// Unions

template <class V>
const V& inside(const V& value) {
  return value;
}
template <class V>
const V& inside(const Far<V>& value) {
  return *value;
}

/// The value as this constructor, or null.
template <class C, class U>
const C* get(const U& x) {
  return std::get_if<C>(&inside(x.value));
}
/// Whether it has this constructor.
template <class C, class U>
bool is(const U& x) {
  return std::holds_alternative<C>(inside(x.value));
}
/// The value, which has this constructor for sure.
template <class C, class U>
const C& as(const U& x) {
  return std::get<C>(inside(x.value));
}

// Lists

template <class A>
std::int64_t size(const List<A>& list) {
  return list.size();
}

template <class A, class F>
auto map(const List<A>& list, const F& f) {
  std::vector<Result<F, A>> out;
  out.reserve(static_cast<std::size_t>(list.size()));
  for (const A& item : list) out.push_back(f(item));
  return List<Result<F, A>>(std::move(out));
}

template <class A, class F>
List<A> filter(const List<A>& list, const F& f) {
  std::vector<A> out;
  for (const A& item : list) {
    if (f(item)) out.push_back(item);
  }
  return List<A>(std::move(out));
}

/// Keeps the results that aren't empty.
template <class A, class F>
auto filter_map(const List<A>& list, const F& f) {
  using B = typename Result<F, A>::value_type;
  std::vector<B> out;
  for (const A& item : list) {
    if (auto b = f(item); b.has_value()) out.push_back(*std::move(b));
  }
  return List<B>(std::move(out));
}

/// The items at the same places of two lists, up to the end of the shorter one.
template <class A, class B>
List<std::pair<A, B>> zip(const List<A>& a, const List<B>& b) {
  std::vector<std::pair<A, B>> out;
  for (auto [x, y] = std::pair(a.begin(), b.begin()); x != a.end() && y != b.end(); ++x, ++y) out.emplace_back(*x, *y);
  return List<std::pair<A, B>>(std::move(out));
}

template <class A, class F>
auto flat_map(const List<A>& list, const F& f) {
  using B = typename Result<F, A>::value_type;
  std::vector<B> out;
  for (const A& item : list) {
    const List<B> more = f(item);
    out.insert(out.end(), more.begin(), more.end());
  }
  return List<B>(std::move(out));
}

template <class A, class F>
bool any(const List<A>& list, const F& f) {
  return std::any_of(list.begin(), list.end(), f);
}

template <class A, class F>
bool all(const List<A>& list, const F& f) {
  return std::all_of(list.begin(), list.end(), f);
}

/// The first item that passes.
template <class A, class F>
std::optional<A> find(const List<A>& list, const F& f) {
  for (const A& item : list) {
    if (f(item)) return item;
  }
  return std::nullopt;
}

/// The first result that isn't empty.
template <class A, class F>
Result<F, A> find_some(const List<A>& list, const F& f) {
  for (const A& item : list) {
    if (auto b = f(item); b.has_value()) return b;
  }
  return std::nullopt;
}

/// The items before the first one that doesn't pass.
template <class A, class F>
List<A> take_while(const List<A>& list, const F& f) {
  std::int64_t n = 0;
  for (const A& item : list) {
    if (!f(item)) break;
    n++;
  }
  return list.slice(0, n);
}

template <class A>
bool contains(const List<A>& list, const std::type_identity_t<A>& value) {
  return std::find(list.begin(), list.end(), value) != list.end();
}

template <class B, class A, class F>
B fold(const List<A>& list, const F& f, B start) {
  for (const A& item : list) start = f(start, item);
  return start;
}

template <class A>
List<A> reverse(const List<A>& list) {
  std::vector<A> out(list.begin(), list.end());
  std::reverse(out.begin(), out.end());
  return List<A>(std::move(out));
}

template <class A>
std::optional<A> first(const List<A>& list) {
  return list.empty() ? std::nullopt : std::optional<A>(list.front());
}

template <class A>
std::optional<A> last(const List<A>& list) {
  return list.empty() ? std::nullopt : std::optional<A>(list.back());
}

template <class A>
List<A> take(const List<A>& list, std::int64_t n) {
  return list.slice(0, n);
}

template <class A>
List<A> drop(const List<A>& list, std::int64_t n) {
  return list.slice(n, list.size());
}

template <class A, class... Rest>
List<A> append(const List<A>& start, const Rest&... rest) {
  if ((rest.empty() && ...)) return start;
  std::vector<A> out;
  out.reserve(static_cast<std::size_t>((start.size() + ... + rest.size())));
  out.insert(out.end(), start.begin(), start.end());
  (out.insert(out.end(), rest.begin(), rest.end()), ...);
  return List<A>(std::move(out));
}

// Options, which are a `std::optional` or a `Far`

/// The value, or another one that takes some work.
template <class O, class F>
typename O::value_type value_or(const O& option, const F& other) {
  if (option.has_value()) return *option;
  return other();
}

/// The same, if the other one can be empty as well.
template <class O, class F>
std::optional<typename O::value_type> either(const O& option, const F& other) {
  if (option.has_value()) return *option;
  return other();
}

template <class O, class F>
auto map_some(const O& option, const F& f) {
  using B = Result<F, typename O::value_type>;
  return option.has_value() ? std::optional<B>(f(*option)) : std::nullopt;
}

template <class O, class F>
Result<F, typename O::value_type> and_then(const O& option, const F& f) {
  if (option.has_value()) return f(*option);
  return std::nullopt;
}

/// A list with the value, or an empty one.
template <class O>
List<typename O::value_type> list_of(const O& option) {
  if (option.has_value()) return {*option};
  return {};
}

}  // namespace prelude
}  // namespace decorum
