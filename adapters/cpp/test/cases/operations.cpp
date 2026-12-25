// Generated from core/ by `lake exe render`. Don't edit it.

#include "cases/operations.hpp"

#include "core/data_json.hpp"
#include "core/agent.hpp"
#include "core/brief.hpp"
#include "core/wire.hpp"

namespace decorum::core {

bool operations_not(bool a) {
  return !a;
}

bool operations_and(bool a, bool b) {
  return a && b;
}

bool operations_or(bool a, bool b) {
  return a || b;
}

bool operations_eq(std::int64_t a, std::int64_t b) {
  return a == b;
}

bool operations_eq_int(std::int64_t a, std::int64_t b) {
  return a == b;
}

bool operations_eq_text(const std::string& a, const std::string& b) {
  return a == b;
}

bool operations_eq_enum(Trust a, Trust b) {
  return a == b;
}

bool operations_eq_option(const std::optional<std::string>& a, const std::optional<std::string>& b) {
  return a == b;
}

bool operations_eq_list(const List<std::string>& a, const List<std::string>& b) {
  return a == b;
}

bool operations_eq_pair(
  const std::pair<std::string, std::optional<std::int64_t>>& a,
  const std::pair<std::string, std::optional<std::int64_t>>& b
) {
  return a == b;
}

bool operations_eq_union(const Test& a, const Test& b) {
  return a == b;
}

bool operations_eq_structure(const Need& a, const Need& b) {
  return a == b;
}

bool operations_ne(std::int64_t a, std::int64_t b) {
  return a != b;
}

bool operations_ne_text(const std::string& a, const std::string& b) {
  return a != b;
}

bool operations_ne_option(const std::optional<Need>& a, const std::optional<Need>& b) {
  return a != b;
}

bool operations_ne_list(
  const List<std::optional<std::int64_t>>& a,
  const List<std::optional<std::int64_t>>& b
) {
  return a != b;
}

bool operations_lt(std::int64_t a, std::int64_t b) {
  return a < b;
}

bool operations_lt_int(std::int64_t a, std::int64_t b) {
  return a < b;
}

bool operations_le(std::int64_t a, std::int64_t b) {
  return a <= b;
}

bool operations_le_int(std::int64_t a, std::int64_t b) {
  return a <= b;
}

std::int64_t operations_add(std::int64_t a, std::int64_t b) {
  return a + b;
}

std::int64_t operations_add_int(std::int64_t a, std::int64_t b) {
  return a + b;
}

std::int64_t operations_mul(std::int64_t a, std::int64_t b) {
  return a * b;
}

std::int64_t operations_mul_int(std::int64_t a, std::int64_t b) {
  return a * b;
}

std::int64_t operations_min(std::int64_t a, std::int64_t b) {
  return prelude::min(a, b);
}

std::int64_t operations_min_int(std::int64_t a, std::int64_t b) {
  return prelude::min(a, b);
}

std::int64_t operations_max(std::int64_t a, std::int64_t b) {
  return prelude::max(a, b);
}

std::int64_t operations_max_int(std::int64_t a, std::int64_t b) {
  return prelude::max(a, b);
}

std::int64_t operations_sub(std::int64_t a, std::int64_t b) {
  return prelude::minus(a, b);
}

std::int64_t operations_div(std::int64_t a, std::int64_t b) {
  return prelude::div(a, b);
}

std::int64_t operations_mod(std::int64_t a, std::int64_t b) {
  return prelude::mod(a, b);
}

std::int64_t operations_int_sub(std::int64_t a, std::int64_t b) {
  return a - b;
}

std::int64_t operations_int_neg(std::int64_t a) {
  return -a;
}

std::int64_t operations_nat_to_int(std::int64_t a, std::int64_t b) {
  return a - b;
}

const std::int64_t& operations_largest() {
  static const std::int64_t it = 9007199254740991;
  return it;
}

std::string operations_str_append(const std::string& a, const std::string& b) {
  return prelude::cat(a, "-", b);
}

bool operations_str_is_empty(const std::string& a) {
  return a.empty();
}

std::string operations_str_join(const List<std::string>& parts, const std::string& mark) {
  return prelude::join(parts, mark);
}

DECORUM_APART List<std::string> operations_str_split(const std::string& text, const std::string& mark) {
  return prelude::split(text, mark);
}

bool operations_str_contains(const std::string& text, const std::string& part) {
  return prelude::has(text, part);
}

std::string operations_str_lower(const std::string& text) {
  return prelude::lower(text);
}

std::string operations_str_trim(const std::string& text) {
  return prelude::trim(text);
}

DECORUM_APART List<std::string> operations_str_chars(const std::string& text) {
  return prelude::chars(text);
}

std::int64_t operations_str_code(const std::string& text) {
  return prelude::code_of(text);
}

std::string operations_str_of_code(std::int64_t n) {
  return prelude::char_of(n);
}

std::string operations_str_codes(const std::string& text) {
  return prelude::join(
    prelude::map(
      prelude::chars(text),
      [&](const std::string& c) -> std::string { return prelude::char_of(prelude::code_of(c)); }
    ),
    ""
  );
}

std::int64_t operations_str_length(const std::string& text) {
  return prelude::length(text);
}

DECORUM_APART List<std::pair<std::string, std::string>> operations_str_parts(const std::string& text) {
  return prelude::map(
    List<std::int64_t>{0, 1, 2, 3, 4, 5, 9007199254740991},
    [&](std::int64_t n) -> std::pair<std::string, std::string> {
      return std::pair<std::string, std::string>{prelude::take_text(n, text), prelude::drop_text(n, text)};
    }
  );
}

DECORUM_APART List<std::string> operations_str_pieces(const std::string& text, const std::string& marks) {
  return prelude::pieces(text, marks);
}

DECORUM_APART List<std::string> operations_str_tokens(const std::string& json) {
  return prelude::tokens(json);
}

std::string operations_str_quote(const std::string& text) {
  return prelude::quote(text);
}

std::int64_t operations_str_byte(const std::string& table, std::int64_t i) {
  return prelude::all(prelude::chars(table), [&](const std::string& c) { return prelude::code_of(c) < 128; })
    ? prelude::byte_at(table, i)
    : 0;
}

DECORUM_APART List<std::string> operations_str_sorted(const List<std::string>& texts) {
  return prelude::sorted(texts);
}

std::string operations_str_of_nat(std::int64_t n) {
  return std::to_string(n);
}

std::string operations_str_of_int(std::int64_t n) {
  return std::to_string(n);
}

const std::string& operations_strange() {
  static const std::string it = "\"'\\/\n\r\t$&${x}#{x}{x}%s`<&>?? é日本😀 ";
  return it;
}

DECORUM_APART List<std::int64_t> operations_list_append(
  const List<std::int64_t>& a,
  const List<std::int64_t>& b
) {
  return prelude::append<std::int64_t>(a, b);
}

DECORUM_APART List<std::int64_t> operations_list_appends(
  const List<std::int64_t>& a,
  const List<std::int64_t>& b,
  std::int64_t n
) {
  return prelude::append<std::int64_t>(List<std::int64_t>{n}, a, List<std::int64_t>{n, n}, b);
}

bool operations_list_is_empty(const List<std::int64_t>& l) {
  return l.empty();
}

std::int64_t operations_list_length(const List<std::string>& l) {
  return prelude::size(l);
}

DECORUM_APART List<std::int64_t> operations_list_map(const List<std::string>& l) {
  return prelude::map(l, [&](const std::string& s) -> std::int64_t { return prelude::length(s); });
}

DECORUM_APART List<std::int64_t> operations_list_filter(const List<std::int64_t>& l, std::int64_t n) {
  return prelude::filter(l, [&](std::int64_t x) { return x < n; });
}

DECORUM_APART List<std::int64_t> operations_list_filter_map(const List<std::optional<std::int64_t>>& l) {
  return prelude::filter_map(
    l,
    [&](std::optional<std::int64_t> x) -> std::optional<std::int64_t> { return x; }
  );
}

DECORUM_APART List<std::int64_t> operations_list_flat_map(const List<List<std::int64_t>>& l) {
  return prelude::flat_map(
    l,
    [&](const List<std::int64_t>& x) -> List<std::int64_t> {
      return prelude::append<std::int64_t>(x, List<std::int64_t>{0});
    }
  );
}

bool operations_list_any(const List<std::int64_t>& l, std::int64_t n) {
  return prelude::any(l, [&](std::int64_t x) { return n < x; });
}

bool operations_list_all(const List<std::int64_t>& l, std::int64_t n) {
  return prelude::all(l, [&](std::int64_t x) { return n < x; });
}

std::optional<std::int64_t> operations_list_find(const List<std::int64_t>& l, std::int64_t n) {
  return prelude::find(l, [&](std::int64_t x) { return n < x; });
}

std::optional<std::int64_t> operations_list_find_some(
  const List<std::optional<std::int64_t>>& l,
  std::int64_t n
) {
  return prelude::find_some(
    l,
    [&](std::optional<std::int64_t> x) -> std::optional<std::int64_t> {
      return prelude::and_then(
        x,
        [&](std::int64_t y) -> std::optional<std::int64_t> {
          return n < y ? std::optional<std::int64_t>(y) : std::optional<std::int64_t>();
        }
      );
    }
  );
}

DECORUM_APART List<std::int64_t> operations_list_take_while(const List<std::int64_t>& l, std::int64_t n) {
  return prelude::take_while(l, [&](std::int64_t x) { return x < n; });
}

bool operations_list_contains(const List<std::int64_t>& l, std::int64_t n) {
  return prelude::contains(l, n);
}

bool operations_list_contains_text(const List<std::string>& l, const std::string& text) {
  return prelude::contains(l, text);
}

bool operations_list_contains_structure(const List<Need>& l, const Need& need) {
  return prelude::contains(l, need);
}

bool operations_list_contains_option(
  const List<std::optional<std::int64_t>>& l,
  std::optional<std::int64_t> n
) {
  return prelude::contains(l, n);
}

std::string operations_list_foldl(const List<std::string>& l) {
  return prelude::fold<std::string>(
    l,
    [&](const std::string& all, const std::string& s) -> std::string {
      return prelude::cat("(", all, s, ")");
    },
    ""
  );
}

DECORUM_APART List<std::int64_t> operations_list_reverse(const List<std::int64_t>& l) {
  return prelude::reverse(l);
}

std::optional<std::int64_t> operations_list_head(const List<std::int64_t>& l) {
  return prelude::first(l);
}

std::optional<std::int64_t> operations_list_last(const List<std::int64_t>& l) {
  return prelude::last(l);
}

DECORUM_APART List<std::int64_t> operations_list_take(const List<std::int64_t>& l, std::int64_t n) {
  return prelude::take(l, n);
}

DECORUM_APART List<std::int64_t> operations_list_drop(const List<std::int64_t>& l, std::int64_t n) {
  return prelude::drop(l, n);
}

DECORUM_APART List<std::pair<std::int64_t, std::string>> operations_list_zip(
  const List<std::int64_t>& a,
  const List<std::string>& b
) {
  return prelude::zip(a, b);
}

bool operations_eq_part(const List<std::int64_t>& l, std::int64_t n) {
  return prelude::take(l, n) == l;
}

bool operations_opt_is_some(std::optional<std::int64_t> a) {
  return a.has_value();
}

bool operations_opt_is_none(const std::optional<std::string>& a) {
  return !a.has_value();
}

std::int64_t operations_opt_get_d(std::optional<std::int64_t> a, std::int64_t n) {
  return a.value_or(n);
}

std::optional<bool> operations_opt_map(std::optional<std::int64_t> a) {
  return prelude::map_some(a, [&](std::int64_t n) { return n == 0; });
}

DECORUM_APART std::optional<std::string> operations_opt_bind(std::optional<std::int64_t> a) {
  return prelude::and_then(
    a,
    [&](std::int64_t n) -> std::optional<std::string> {
      return n == 0 ? std::optional<std::string>() : std::optional<std::string>(std::to_string(n));
    }
  );
}

std::optional<std::int64_t> operations_opt_or(std::optional<std::int64_t> a, std::optional<std::int64_t> b) {
  return prelude::either(a, [&] { return b; });
}

DECORUM_APART List<std::string> operations_opt_to_list(const std::optional<std::string>& a) {
  return prelude::list_of(a);
}

std::string operations_fst(const std::pair<std::string, std::int64_t>& a) {
  return a.first;
}

std::int64_t operations_snd(const std::pair<std::string, std::int64_t>& a) {
  return a.second;
}

std::int64_t operations_weight(std::int64_t deep, const OperationsTree& t) {
  if (deep == 0) {
    return 0;
  }
  if (prelude::is<OperationsTree::None>(t)) {
    return 1;
  }
  if (deep > 0 && prelude::is<OperationsTree::Tree>(t)) {
    std::int64_t deep2 = deep - 1;
    const OperationsTree& left = prelude::as<OperationsTree::Tree>(t).left;
    const OperationsTree& right = prelude::as<OperationsTree::Tree>(t).right;
    return operations_weight(deep2, left) + operations_weight(deep2, right);
  }
  if (deep > 0 && prelude::is<OperationsTree::List>(t)) {
    std::int64_t deep2 = deep - 1;
    const List<OperationsTree>& items = prelude::as<OperationsTree::List>(t).items;
    return prelude::fold<std::int64_t>(
      items,
      [&](std::int64_t n, const OperationsTree& t2) -> std::int64_t {
        return n + operations_weight(deep2, t2);
      },
      1
    );
  }
  if (deep > 0 && prelude::is<OperationsTree::Named>(t)) {
    std::int64_t deep2 = deep - 1;
    const std::optional<OperationsTree>& self = prelude::as<OperationsTree::Named>(t).self;
    return prelude::map_some(
      self,
      [&](const OperationsTree& t2) -> std::int64_t { return operations_weight(deep2, t2); }
    ).value_or(2);
  }
  prelude::unreachable();
}

bool operations_same_tree(const OperationsTree& a, const OperationsTree& b) {
  return a == b;
}

DECORUM_APART List<std::string> operations_visit(
  std::int64_t deep,
  const std::function<bool(const std::string&)>& f,
  const OperationsBranch& b
) {
  if (deep == 0) {
    return List<std::string>{};
  }
  std::int64_t deep2 = deep - 1;
  return prelude::append<std::string>(
    f(b.text) ? List<std::string>{b.text} : List<std::string>{},
    prelude::flat_map(
      b.twigs,
      [&](const OperationsBranch& b2) -> List<std::string> { return operations_visit(deep2, f, b2); }
    ),
    prelude::map_some(
      b.best,
      [&](const OperationsBranch& b2) -> List<std::string> { return operations_visit(deep2, f, b2); }
    ).value_or(List<std::string>{})
  );
}

DECORUM_APART List<std::string> operations_visits(const OperationsBranch& b, const std::string& text) {
  return operations_visit(5, [&](const std::string& t) { return t != text; }, b);
}

bool operations_same_branch(const OperationsBranch& a, const OperationsBranch& b) {
  return a == b;
}

DECORUM_APART List<std::string> operations_data_of(const OperationsAnswered& a) {
  return prelude::map(
    prelude::append<Json_>(List<Json_>{a.data}, a.more, prelude::list_of(a.last)),
    [&](const Json_& json) -> std::string { return json_text(json); }
  );
}

std::string operations_places(const List<std::optional<std::int64_t>>& l) {
  if (l.empty()) {
    return "empty";
  }
  if (!l.empty() && !l.front().has_value() && prelude::drop(l, 1).empty()) {
    return "one none";
  }
  if (!l.empty() && !l.front().has_value() && !prelude::drop(l, 1).empty() &&
      prelude::drop(l, 1).front().has_value() &&
      *prelude::drop(l, 1).front() == 0) {
    return "none and zero";
  }
  if (!l.empty() && l.front().has_value() && *l.front() > 0) {
    std::int64_t n = *l.front() - 1;
    List<std::optional<std::int64_t>> rest = prelude::drop(l, 1);
    return prelude::cat(n, " before ", prelude::size(rest));
  }
  if (!l.empty() && !l.front().has_value()) {
    List<std::optional<std::int64_t>> rest = prelude::drop(l, 1);
    return prelude::cat("none before ", prelude::size(rest));
  }
  if (!l.empty() && l.front().has_value() && *l.front() == 0) {
    return "zero";
  }
  prelude::unreachable();
}

std::string operations_both(const std::optional<Test>& a, const std::pair<Trust, List<std::string>>& b) {
  if (a.has_value() && prelude::is<Test::Is>(*a) && b.first == Trust::heard && !b.second.empty() &&
      prelude::drop(b.second, 1).empty()) {
    const std::string& data = prelude::as<Test::Is>(*a).data;
    const std::string& text = b.second.front();
    return prelude::cat(data, text);
  }
  if (a.has_value() && prelude::is<Test::AtMost>(*a) && !b.second.empty()) {
    const std::int64_t limit = prelude::as<Test::AtMost>(*a).limit;
    return std::to_string(limit);
  }
  if (!a.has_value() && b.first == Trust::verified) {
    return "none";
  }
  if (a.has_value() && prelude::is<Test::Holds>(*a)) {
    const Trust trust = b.first;
    const List<std::string>& texts = b.second;
    return trust == Trust::assumed ? "assumed" : prelude::join(texts, "");
  }
  const List<std::string>& texts = b.second;
  return std::to_string(prelude::size(texts));
}

DECORUM_APART std::pair<std::optional<Test>, std::int64_t> operations_later(
  const std::optional<Test>& a,
  std::int64_t n
) {
  std::optional<Test> chosen{};
  if (a.has_value() && prelude::is<Test::AtMost>(*a)) {
    const std::int64_t limit = prelude::as<Test::AtMost>(*a).limit;
    chosen = limit < 0
      ? std::optional<Test>(Test{Test::Is{.data = std::to_string(limit)}})
      : std::optional<Test>(Test{Test::Known{}});
  } else if (a.has_value()) {
    const Test& t = *a;
    chosen = std::optional<Test>(t);
  } else if (!a.has_value()) {
    chosen = n == 0 ? std::optional<Test>() : std::optional<Test>(Test{Test::AtLeast{.limit = n}});
  } else {
    prelude::unreachable();
  }
  std::int64_t size{};
  if (chosen.has_value() && prelude::is<Test::Is>(*chosen)) {
    const std::string& data = prelude::as<Test::Is>(*chosen).data;
    size = prelude::length(data);
  } else if (chosen.has_value() && prelude::is<Test::IsNot>(*chosen)) {
    size = n;
  } else if (chosen.has_value()) {
    size = 1;
  } else if (!chosen.has_value()) {
    size = 0;
  } else {
    prelude::unreachable();
  }
  return std::pair<std::optional<Test>, std::int64_t>{chosen, size};
}

DECORUM_APART List<Need> operations_updates(const List<Need>& needs, const std::string& fact) {
  return prelude::map(needs, [&](const Need& n) -> Need {
    if (n.fact == fact) {
      Need next = n;
      next.trust = Trust::verified;
      next.test = Test{Test::Is{.data = fact}};
      return next;
    }
    Need next = n;
    next.fact = fact;
    return next;
  });
}

DECORUM_APART List<std::string> operations_nested(
  const List<std::optional<std::int64_t>>& l,
  const std::string& text
) {
  bool value{};
  if (!l.empty() && l.front().has_value()) {
    const std::int64_t n = *l.front();
    value = n == 0;
  } else {
    value = text.empty();
  }
  if (value && prelude::size(l) < 5) {
    return prelude::map(l, [&](std::optional<std::int64_t> x2) -> std::string {
      if (x2.has_value()) {
        const std::int64_t n = *x2;
        std::int64_t double_ = n + n;
        return double_ == 0 ? text : prelude::cat(prelude::mod(n, 10), text);
      }
      return "none";
    });
  }
  std::string value2{};
  if (l.empty()) {
    value2 = "empty";
  } else {
    List<std::optional<std::int64_t>> rest = prelude::drop(l, 1);
    value2 = std::to_string(prelude::size(rest));
  }
  return List<std::string>{prelude::cat(text, value2)};
}

std::string operations_words(
  const std::string& type,
  std::int64_t self,
  std::optional<std::int64_t> end,
  const List<std::int64_t>& list
) {
  std::string string = prelude::cat(type, self);
  std::int64_t range = prelude::mod(end.value_or(self), 100);
  std::int64_t len = prelude::size(list);
  const std::function<std::int64_t(std::int64_t)> func = [&](std::int64_t it_) -> std::int64_t {
    return prelude::mod(it_, 100) + range;
  };
  std::int64_t match = prelude::fold<std::int64_t>(
    prelude::map(list, func),
    [&](std::int64_t default_, std::int64_t case_) -> std::int64_t { return default_ + case_; },
    len
  );
  return prelude::cat(string, match);
}

std::int64_t operations_rounds(std::int64_t n) {
  return prelude::mod(n, 100000);
}

/// Each new value needs the old one of the other.
DECORUM_APART static List<std::int64_t> operations_loops_turns(
  std::int64_t n,
  std::int64_t a,
  std::int64_t b
) {
  while (true) {
    if (n == 0) {
      return List<std::int64_t>{a, b};
    }
    std::int64_t n2 = n - 1;
    std::tie(n, a, b) = std::tuple<std::int64_t, std::int64_t, std::int64_t>(
      n2,
      b,
      prelude::mod(a + b, 1000)
    );
  }
}

DECORUM_APART static List<Need> operations_loops_swaps(std::int64_t n, Need a, Need b) {
  while (true) {
    if (n == 0) {
      return List<Need>{a, b};
    }
    std::int64_t n2 = n - 1;
    std::tie(n, a, b) = std::tuple<std::int64_t, Need, Need>(n2, b, a);
  }
}

/// The call is the last half of a condition.
static bool operations_loops_rising(List<std::int64_t> ns, std::int64_t least) {
  while (true) {
    if (ns.empty()) {
      return true;
    }
    const std::int64_t x2 = ns.front();
    List<std::int64_t> rest = prelude::drop(ns, 1);
    if (least <= x2) {
      std::tie(ns, least) = std::tuple<List<std::int64_t>, std::int64_t>(rest, x2 + 1);
      continue;
    }
    return false;
  }
}

static bool operations_loops_reaches(std::int64_t n, std::int64_t x2) {
  while (true) {
    if (n == 0) {
      return false;
    }
    std::int64_t n2 = n - 1;
    if (n2 == x2) {
      return true;
    }
    n = n2;
  }
}

/// Functions inside the loop use what changes, and `need` stays the same, but ends up in the result.
DECORUM_APART static List<Need> operations_loops_collect(
  const Need& need,
  std::int64_t n,
  List<std::int64_t> l,
  List<Need> found
) {
  while (true) {
    if (n == 0) {
      return l.empty() ? List<Need>{need} : found;
    }
    std::int64_t n2 = n - 1;
    List<std::int64_t> next = prelude::any(l, [&](std::int64_t x) { return x == n2; })
      ? prelude::map(
        l,
        [&](std::int64_t x) -> std::int64_t { return x + prelude::mod(n2, 3) + prelude::size(l); }
      )
      : prelude::append<std::int64_t>(List<std::int64_t>{prelude::mod(n2, 5)}, prelude::take(l, 3));
    std::tie(n, l, found) = std::tuple<std::int64_t, List<std::int64_t>, List<Need>>(
      n2,
      next,
      prelude::size(found) < prelude::size(l)
        ? prelude::append<Need>(found, List<Need>{need})
        : prelude::filter(found, [&](const Need& x) { return x != need || prelude::contains(l, 4); })
    );
  }
}

/// The new value is a part of the old one.
DECORUM_APART static OperationsTree operations_loops_down(std::int64_t n, OperationsTree t) {
  while (true) {
    if (n > 0 && prelude::is<OperationsTree::Tree>(t)) {
      std::int64_t n2 = n - 1;
      const OperationsTree& left = prelude::as<OperationsTree::Tree>(t).left;
      std::tie(n, t) = std::tuple<std::int64_t, OperationsTree>(n2, left);
      continue;
    }
    if (n > 0 && prelude::is<OperationsTree::Named>(t) &&
        prelude::as<OperationsTree::Named>(t).self.has_value()) {
      std::int64_t n2 = n - 1;
      const OperationsTree& t2 = *prelude::as<OperationsTree::Named>(t).self;
      std::tie(n, t) = std::tuple<std::int64_t, OperationsTree>(n2, t2);
      continue;
    }
    if (n > 0 && prelude::is<OperationsTree::List>(t) &&
        !prelude::as<OperationsTree::List>(t).items.empty()) {
      std::int64_t n2 = n - 1;
      const OperationsTree& t2 = prelude::as<OperationsTree::List>(t).items.front();
      if (prelude::mod(n2, 2) == 0) {
        std::tie(n, t) = std::tuple<std::int64_t, OperationsTree>(n2, t2);
        continue;
      }
      return t2;
    }
    return t;
  }
}

/// A text of `2 ^ n` copies.
static std::string operations_loops_copies(std::int64_t n, std::string text) {
  while (true) {
    if (n == 0) {
      return text;
    }
    std::int64_t n2 = n - 1;
    std::tie(n, text) = std::tuple<std::int64_t, std::string>(n2, prelude::cat(text, text));
  }
}

/// The sum of the characters at every place of an ASCII text.
static std::int64_t operations_loops_sum(const std::string& table, std::int64_t n, std::int64_t total) {
  while (true) {
    if (n == 0) {
      return total;
    }
    std::int64_t n2 = n - 1;
    std::tie(n, total) = std::tuple<std::int64_t, std::int64_t>(
      n2,
      prelude::mod(total + prelude::byte_at(table, n2), 1000003)
    );
  }
}

/// A list of what's left to do, with a function that stays the same.
DECORUM_APART static List<std::string> operations_loops_search(
  const std::function<bool(const std::string&)>& f,
  std::int64_t n,
  List<OperationsBranch> branchs,
  List<std::string> found
) {
  while (true) {
    if (n == 0) {
      return found;
    }
    if (branchs.empty()) {
      return found;
    }
    if (n > 0 && !branchs.empty()) {
      std::int64_t n2 = n - 1;
      const OperationsBranch& b = branchs.front();
      List<OperationsBranch> rest = prelude::drop(branchs, 1);
      std::tie(n, branchs, found) = std::tuple<std::int64_t, List<OperationsBranch>, List<std::string>>(
        n2,
        prelude::append<OperationsBranch>(b.twigs, rest),
        f(b.text) ? prelude::append<std::string>(found, List<std::string>{b.text}) : found
      );
      continue;
    }
    prelude::unreachable();
  }
}

/// The texts, and everything that they lead to, one level after the other. `seen` is new in each round, and a function uses it.
DECORUM_APART static List<std::string> operations_loops_below(
  const List<OperationsBranch>& links,
  std::int64_t n,
  List<std::string> seen,
  List<std::string> texts
) {
  while (true) {
    if (n == 0) {
      return seen;
    }
    std::int64_t n2 = n - 1;
    if (texts.empty()) {
      return seen;
    }
    List<std::string> seen2 = prelude::append<std::string>(seen, texts);
    List<std::string> next = prelude::flat_map(
      texts,
      [&](const std::string& text) -> List<std::string> {
        return prelude::flat_map(
          prelude::filter(links, [&](const OperationsBranch& b) { return b.text == text; }),
          [&](const OperationsBranch& b) -> List<std::string> {
            return prelude::map(b.twigs, [&](const OperationsBranch& b2) -> std::string { return b2.text; });
          }
        );
      }
    );
    std::tie(n, seen, texts) = std::tuple<std::int64_t, List<std::string>, List<std::string>>(
      n2,
      seen2,
      prelude::filter(next, [&](const std::string& text) { return !prelude::contains(seen2, text); })
    );
  }
}

DECORUM_APART List<std::int64_t> operations_fibonacci(std::int64_t n) {
  return operations_loops_turns(operations_rounds(n), 0, 1);
}

DECORUM_APART List<Need> operations_swap(std::int64_t n, const Need& a, const Need& b) {
  return operations_loops_swaps(operations_rounds(n), a, b);
}

bool operations_is_rising(const List<std::int64_t>& l, std::int64_t n) {
  return operations_loops_rising(l, n);
}

bool operations_counts_to(std::int64_t n, std::int64_t x) {
  return operations_loops_reaches(operations_rounds(n), operations_rounds(x));
}

DECORUM_APART List<Need> operations_collected(const Need& need, std::int64_t n, const List<std::int64_t>& l) {
  return operations_loops_collect(need, prelude::mod(n, 1000), l, List<Need>{});
}

DECORUM_APART OperationsTree operations_leftmost(std::int64_t n, const OperationsTree& t) {
  return operations_loops_down(n, t);
}

DECORUM_APART List<std::string> operations_texts(const OperationsBranch& b, const std::string& text) {
  return operations_loops_search(
    [&](const std::string& t) { return t != text; },
    100,
    List<OperationsBranch>{b},
    List<std::string>{}
  );
}

DECORUM_APART List<std::int64_t> operations_str_long(bool emoji) {
  std::string text = operations_loops_copies(17, emoji ? "a😀\\\",[" : "ab\n\"c\\\",");
  std::int64_t half = prelude::div(prelude::length(text), 2);
  std::string ascii = operations_loops_copies(17, "ab{\\\"}, ");
  return List<std::int64_t>{
    prelude::length(text),
    prelude::length(prelude::take_text(half, text)),
    prelude::code_of(prelude::drop_text(half + 1, text)),
    prelude::size(prelude::pieces(text, ",[")),
    prelude::size(prelude::tokens(text)),
    prelude::size(prelude::tokens(prelude::cat("\"", operations_loops_copies(19, "\\\\")))),
    prelude::length(prelude::quote(text)),
    prelude::size(prelude::sorted(prelude::pieces(text, ",["))),
    operations_loops_sum(ascii, prelude::length(ascii), 0)
  };
}

DECORUM_APART List<std::string> operations_leads_to(const std::string& text, const std::string& other) {
  List<OperationsBranch> links = List<OperationsBranch>{
    OperationsBranch{
      .text = text,
      .twigs = List<OperationsBranch>{OperationsBranch{.text = "one"}, OperationsBranch{.text = "two"}}
    },
    OperationsBranch{.text = "one", .twigs = List<OperationsBranch>{OperationsBranch{.text = other}}},
    OperationsBranch{
      .text = other,
      .twigs = List<OperationsBranch>{
        OperationsBranch{.text = "two"},
        OperationsBranch{.text = text},
        OperationsBranch{.text = "three"}
      }
    },
    OperationsBranch{
      .text = "three",
      .twigs = List<OperationsBranch>{OperationsBranch{.text = "one"}, OperationsBranch{.text = "end"}}
    }
  };
  return operations_loops_below(links, 1000, List<std::string>{}, List<std::string>{text});
}

OperationsTree read_operations_tree(const Place& at) {
  const std::string& kind = at.kind({"none", "Tree", "list", "named"});
  if (kind == "none") {
    at.only({"kind"});
    return OperationsTree{OperationsTree::None{}};
  }
  if (kind == "Tree") {
    at.only({"kind", "left", "right"});
    return OperationsTree{OperationsTree::Tree{
      .left = at.field("left", read_operations_tree),
      .right = at.field("right", read_operations_tree)
    }};
  }
  if (kind == "list") {
    at.only({"kind", "items"});
    return OperationsTree{OperationsTree::List{.items = at.field("items", read::list(read_operations_tree))}};
  }
  if (kind == "named") {
    at.only({"kind", "type", "self"});
    return OperationsTree{OperationsTree::Named{
      .type = at.field("type", read::text),
      .self = at.field("self", read::option(read_operations_tree))
    }};
  }
  prelude::unreachable();
}

void write_operations_tree(Writer& to, const OperationsTree& x) {
  to.open();
  if (prelude::is<OperationsTree::None>(x)) {
    to.kind("none");
  } else if (const auto* it = prelude::get<OperationsTree::Tree>(x)) {
    to.kind("Tree");
    to.field("left", it->left, write_operations_tree);
    to.field("right", it->right, write_operations_tree);
  } else if (const auto* it = prelude::get<OperationsTree::List>(x)) {
    to.kind("list");
    to.field("items", it->items, write::list(write_operations_tree));
  } else if (const auto* it = prelude::get<OperationsTree::Named>(x)) {
    to.kind("named");
    to.field("type", it->type, write::text);
    to.field("self", it->self, write::option(write_operations_tree));
  }
  to.close();
}

OperationsBranch read_operations_branch(const Place& at) {
  at.only({"text", "twigs", "best"});
  const OperationsBranch other{};
  return OperationsBranch{
    .text = at.field_or("text", read::text, other.text),
    .twigs = at.field_or("twigs", read::list(read_operations_branch), other.twigs),
    .best = at.field_or("best", read::option(read_operations_branch), other.best)
  };
}

void write_operations_branch(Writer& to, const OperationsBranch& x) {
  to.open();
  to.field("text", x.text, write::text);
  to.field("twigs", x.twigs, write::list(write_operations_branch));
  to.field("best", x.best, write::option(write_operations_branch));
  to.close();
}

OperationsAnswered read_operations_answered(const Place& at) {
  at.only({"data", "more", "last"});
  const OperationsAnswered other{};
  return OperationsAnswered{
    .data = at.field("data", read_json),
    .more = at.field_or("more", read::list(read_json), other.more),
    .last = at.field_or("last", read::option(read_json), other.last)
  };
}

void write_operations_answered(Writer& to, const OperationsAnswered& x) {
  to.open();
  to.field("data", x.data, write_json);
  to.field("more", x.more, write::list(write_json));
  to.field("last", x.last, write::option(write_json));
  to.close();
}

}  // namespace decorum::core
