// Generated from core/ by `lake exe render`. Don't edit it.

// # One function for each basic operation
//
// They're printed for every language like the core itself, next to its tests. `lake exe operations` calls each of them with all
// combinations of unusual arguments, and every language has to give the same results. A function that's added here is
// tested everywhere without another line.
//
// The second half is about how the code is written rather than about one operation: patterns, names, and variables that get their
// value later.
#pragma once

#include "core/data_json.hpp"
#include "core/agent.hpp"
#include "core/brief.hpp"
#include "place.hpp"
#include "prelude.hpp"

namespace decorum::core {

bool operations_not(bool a);

bool operations_and(bool a, bool b);

bool operations_or(bool a, bool b);

bool operations_eq(std::int64_t a, std::int64_t b);

bool operations_eq_int(std::int64_t a, std::int64_t b);

bool operations_eq_text(const std::string& a, const std::string& b);

bool operations_eq_enum(Trust a, Trust b);

bool operations_eq_option(const std::optional<std::string>& a, const std::optional<std::string>& b);

bool operations_eq_list(const List<std::string>& a, const List<std::string>& b);

bool operations_eq_pair(
  const std::pair<std::string, std::optional<std::int64_t>>& a,
  const std::pair<std::string, std::optional<std::int64_t>>& b
);

bool operations_eq_union(const Test& a, const Test& b);

bool operations_eq_structure(const Need& a, const Need& b);

bool operations_ne(std::int64_t a, std::int64_t b);

bool operations_ne_text(const std::string& a, const std::string& b);

bool operations_ne_option(const std::optional<Need>& a, const std::optional<Need>& b);

bool operations_ne_list(
  const List<std::optional<std::int64_t>>& a,
  const List<std::optional<std::int64_t>>& b
);

bool operations_lt(std::int64_t a, std::int64_t b);

bool operations_lt_int(std::int64_t a, std::int64_t b);

bool operations_le(std::int64_t a, std::int64_t b);

bool operations_le_int(std::int64_t a, std::int64_t b);

std::int64_t operations_add(std::int64_t a, std::int64_t b);

std::int64_t operations_add_int(std::int64_t a, std::int64_t b);

std::int64_t operations_mul(std::int64_t a, std::int64_t b);

std::int64_t operations_mul_int(std::int64_t a, std::int64_t b);

std::int64_t operations_min(std::int64_t a, std::int64_t b);

std::int64_t operations_min_int(std::int64_t a, std::int64_t b);

std::int64_t operations_max(std::int64_t a, std::int64_t b);

std::int64_t operations_max_int(std::int64_t a, std::int64_t b);

std::int64_t operations_sub(std::int64_t a, std::int64_t b);

std::int64_t operations_div(std::int64_t a, std::int64_t b);

std::int64_t operations_mod(std::int64_t a, std::int64_t b);

std::int64_t operations_int_sub(std::int64_t a, std::int64_t b);

std::int64_t operations_int_neg(std::int64_t a);

std::int64_t operations_nat_to_int(std::int64_t a, std::int64_t b);

const std::int64_t& operations_largest();

std::string operations_str_append(const std::string& a, const std::string& b);

bool operations_str_is_empty(const std::string& a);

std::string operations_str_join(const List<std::string>& parts, const std::string& mark);

List<std::string> operations_str_split(const std::string& text, const std::string& mark);

bool operations_str_contains(const std::string& text, const std::string& part);

std::string operations_str_lower(const std::string& text);

std::string operations_str_trim(const std::string& text);

List<std::string> operations_str_chars(const std::string& text);

std::int64_t operations_str_code(const std::string& text);

std::string operations_str_of_code(std::int64_t n);

/// The numbers of all characters that a text can start with, there and back.
std::string operations_str_codes(const std::string& text);

std::int64_t operations_str_length(const std::string& text);

/// What's in front of a place and behind it. For most texts, the last number is too large.
List<std::pair<std::string, std::string>> operations_str_parts(const std::string& text);

List<std::string> operations_str_pieces(const std::string& text, const std::string& marks);

List<std::string> operations_str_tokens(const std::string& json);

std::string operations_str_quote(const std::string& text);

/// Only for ASCII, like the operation itself.
std::int64_t operations_str_byte(const std::string& table, std::int64_t i);

List<std::string> operations_str_sorted(const List<std::string>& texts);

std::string operations_str_of_nat(std::int64_t n);

std::string operations_str_of_int(std::int64_t n);

/// The characters that some language would treat in a special way.
const std::string& operations_strange();

List<std::int64_t> operations_list_append(const List<std::int64_t>& a, const List<std::int64_t>& b);

/// With single items and more than two lists.
List<std::int64_t> operations_list_appends(
  const List<std::int64_t>& a,
  const List<std::int64_t>& b,
  std::int64_t n
);

bool operations_list_is_empty(const List<std::int64_t>& l);

std::int64_t operations_list_length(const List<std::string>& l);

List<std::int64_t> operations_list_map(const List<std::string>& l);

List<std::int64_t> operations_list_filter(const List<std::int64_t>& l, std::int64_t n);

List<std::int64_t> operations_list_filter_map(const List<std::optional<std::int64_t>>& l);

List<std::int64_t> operations_list_flat_map(const List<List<std::int64_t>>& l);

bool operations_list_any(const List<std::int64_t>& l, std::int64_t n);

bool operations_list_all(const List<std::int64_t>& l, std::int64_t n);

std::optional<std::int64_t> operations_list_find(const List<std::int64_t>& l, std::int64_t n);

std::optional<std::int64_t> operations_list_find_some(
  const List<std::optional<std::int64_t>>& l,
  std::int64_t n
);

List<std::int64_t> operations_list_take_while(const List<std::int64_t>& l, std::int64_t n);

bool operations_list_contains(const List<std::int64_t>& l, std::int64_t n);

bool operations_list_contains_text(const List<std::string>& l, const std::string& text);

bool operations_list_contains_structure(const List<Need>& l, const Need& need);

bool operations_list_contains_option(
  const List<std::optional<std::int64_t>>& l,
  std::optional<std::int64_t> n
);

/// The order matters in this one.
std::string operations_list_foldl(const List<std::string>& l);

List<std::int64_t> operations_list_reverse(const List<std::int64_t>& l);

std::optional<std::int64_t> operations_list_head(const List<std::int64_t>& l);

std::optional<std::int64_t> operations_list_last(const List<std::int64_t>& l);

List<std::int64_t> operations_list_take(const List<std::int64_t>& l, std::int64_t n);

List<std::int64_t> operations_list_drop(const List<std::int64_t>& l, std::int64_t n);

List<std::pair<std::int64_t, std::string>> operations_list_zip(
  const List<std::int64_t>& a,
  const List<std::string>& b
);

/// In some languages, a part of a list is a place in the whole one.
bool operations_eq_part(const List<std::int64_t>& l, std::int64_t n);

bool operations_opt_is_some(std::optional<std::int64_t> a);

bool operations_opt_is_none(const std::optional<std::string>& a);

std::int64_t operations_opt_get_d(std::optional<std::int64_t> a, std::int64_t n);

std::optional<bool> operations_opt_map(std::optional<std::int64_t> a);

std::optional<std::string> operations_opt_bind(std::optional<std::int64_t> a);

std::optional<std::int64_t> operations_opt_or(std::optional<std::int64_t> a, std::optional<std::int64_t> b);

List<std::string> operations_opt_to_list(const std::optional<std::string>& a);

std::string operations_fst(const std::pair<std::string, std::int64_t>& a);

std::int64_t operations_snd(const std::pair<std::string, std::int64_t>& a);

/// A type that contains itself. `std::nullopt`, `OperationsTree::Tree` and `OperationsTree::List` are names that some languages use for something else.
struct OperationsTree {
  struct None;
  struct Tree;
  struct List;
  struct Named;

  Far<std::variant<None, Tree, List, Named>> value;

  bool operator==(const OperationsTree& x) const;
};

struct OperationsTree::None {
  bool operator==(const None&) const = default;
};

struct OperationsTree::Tree {
  OperationsTree left;
  OperationsTree right;

  bool operator==(const Tree&) const = default;
};

struct OperationsTree::List {
  decorum::List<OperationsTree> items;

  bool operator==(const List&) const = default;
};

struct OperationsTree::Named {
  std::string type;
  std::optional<OperationsTree> self;

  bool operator==(const Named&) const = default;
};

inline bool OperationsTree::operator==(const OperationsTree& x) const {
  return value == x.value;
}

std::int64_t operations_weight(std::int64_t deep, const OperationsTree& t);

bool operations_same_tree(const OperationsTree& a, const OperationsTree& b);

/// A structure that contains itself, with a function as an argument of another one.
struct OperationsBranch {
  std::string text = "leaf";
  List<OperationsBranch> twigs = {};
  Far<OperationsBranch> best = std::nullopt;

  bool operator==(const OperationsBranch&) const = default;
};

List<std::string> operations_visit(
  std::int64_t deep,
  const std::function<bool(const std::string&)>& f,
  const OperationsBranch& b
);

List<std::string> operations_visits(const OperationsBranch& b, const std::string& text);

bool operations_same_branch(const OperationsBranch& a, const OperationsBranch& b);

/// Values that are JSON themselves, for example the answer of a function.
struct OperationsAnswered {
  Json_ data;
  List<Json_> more = List<Json_>{
    Json_{Json_::Obj{
      .fields = List<std::pair<std::string, Json_>>{
        std::pair<std::string, Json_>{"a", Json_{Json_::Num{.text = "1"}}}
      }
    }}
  };
  std::optional<Json_> last = std::nullopt;

  bool operator==(const OperationsAnswered&) const = default;
};

List<std::string> operations_data_of(const OperationsAnswered& a);

/// The first pattern that fits decides, also inside of lists and options.
std::string operations_places(const List<std::optional<std::int64_t>>& l);

std::string operations_both(const std::optional<Test>& a, const std::pair<Trust, List<std::string>>& b);

/// `chosen` and `size` are assigned in branches, and have the type of a union and of an option.
std::pair<std::optional<Test>, std::int64_t> operations_later(const std::optional<Test>& a, std::int64_t n);

/// Changes some fields and keeps the others, inside of an expression.
List<Need> operations_updates(const List<Need>& needs, const std::string& fact);

/// Matches inside of an argument, of a condition and of a function.
List<std::string> operations_nested(const List<std::optional<std::int64_t>>& l, const std::string& text);

/// Names that are words of some language, or that its library uses.
std::string operations_words(
  const std::string& type,
  std::int64_t self,
  std::optional<std::int64_t> end,
  const List<std::int64_t>& list
);

std::int64_t operations_rounds(std::int64_t n);

List<std::int64_t> operations_fibonacci(std::int64_t n);

List<Need> operations_swap(std::int64_t n, const Need& a, const Need& b);

bool operations_is_rising(const List<std::int64_t>& l, std::int64_t n);

bool operations_counts_to(std::int64_t n, std::int64_t x);

List<Need> operations_collected(const Need& need, std::int64_t n, const List<std::int64_t>& l);

OperationsTree operations_leftmost(std::int64_t n, const OperationsTree& t);

List<std::string> operations_texts(const OperationsBranch& b, const std::string& text);

/// About a million code points. An operation that looks at a text from its start for each of them would need hours here.
List<std::int64_t> operations_str_long(bool emoji);

List<std::string> operations_leads_to(const std::string& text, const std::string& other);

OperationsTree read_operations_tree(const Place& at);
void write_operations_tree(Writer& to, const OperationsTree& x);

OperationsBranch read_operations_branch(const Place& at);
void write_operations_branch(Writer& to, const OperationsBranch& x);

OperationsAnswered read_operations_answered(const Place& at);
void write_operations_answered(Writer& to, const OperationsAnswered& x);

}  // namespace decorum::core
