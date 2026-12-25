// Generated from core/ by `lake exe render`. Don't edit it.

//! # One function for each basic operation
//!
//! They're printed for every language like the core itself, next to its tests. `lake exe operations` calls each of them with all
//! combinations of unusual arguments, and every language has to give the same results. A function that's added here is
//! tested everywhere without another line.
//!
//! The second half is about how the code is written rather than about one operation: patterns, names, and variables that get their
//! value later.

use decorum::core::*;
use decorum::json::{Error, Place, Wire, Writer};
use decorum::prelude::{self};
use decorum::prelude::{List, Str};
use std::sync::Arc;

pub fn operations_not(a: bool) -> bool {
    !a
}

pub fn operations_and(a: bool, b: bool) -> bool {
    a && b
}

pub fn operations_or(a: bool, b: bool) -> bool {
    a || b
}

pub fn operations_eq(a: u64, b: u64) -> bool {
    a == b
}

pub fn operations_eq_int(a: i64, b: i64) -> bool {
    a == b
}

pub fn operations_eq_text(a: &str, b: &str) -> bool {
    *a == *b
}

pub fn operations_eq_enum(a: Trust, b: Trust) -> bool {
    a == b
}

pub fn operations_eq_option(a: &Option<Str>, b: &Option<Str>) -> bool {
    a.as_deref() == b.as_deref()
}

pub fn operations_eq_list(a: &[Str], b: &[Str]) -> bool {
    *a == *b
}

pub fn operations_eq_pair(a: &(Str, Option<u64>), b: &(Str, Option<u64>)) -> bool {
    *a == *b
}

pub fn operations_eq_union(a: &Test, b: &Test) -> bool {
    *a == *b
}

pub fn operations_eq_structure(a: &Need, b: &Need) -> bool {
    *a == *b
}

pub fn operations_ne(a: u64, b: u64) -> bool {
    a != b
}

pub fn operations_ne_text(a: &str, b: &str) -> bool {
    *a != *b
}

pub fn operations_ne_option(a: &Option<Need>, b: &Option<Need>) -> bool {
    *a != *b
}

pub fn operations_ne_list(a: &[Option<i64>], b: &[Option<i64>]) -> bool {
    *a != *b
}

pub fn operations_lt(a: u64, b: u64) -> bool {
    a < b
}

pub fn operations_lt_int(a: i64, b: i64) -> bool {
    a < b
}

pub fn operations_le(a: u64, b: u64) -> bool {
    a <= b
}

pub fn operations_le_int(a: i64, b: i64) -> bool {
    a <= b
}

pub fn operations_add(a: u64, b: u64) -> u64 {
    a + b
}

pub fn operations_add_int(a: i64, b: i64) -> i64 {
    a + b
}

pub fn operations_mul(a: u64, b: u64) -> u64 {
    a * b
}

pub fn operations_mul_int(a: i64, b: i64) -> i64 {
    a * b
}

pub fn operations_min(a: u64, b: u64) -> u64 {
    a.min(b)
}

pub fn operations_min_int(a: i64, b: i64) -> i64 {
    a.min(b)
}

pub fn operations_max(a: u64, b: u64) -> u64 {
    a.max(b)
}

pub fn operations_max_int(a: i64, b: i64) -> i64 {
    a.max(b)
}

pub fn operations_sub(a: u64, b: u64) -> u64 {
    a.saturating_sub(b)
}

pub fn operations_div(a: u64, b: u64) -> u64 {
    prelude::div(a, b)
}

pub fn operations_mod(a: u64, b: u64) -> u64 {
    prelude::modulo(a, b)
}

pub fn operations_int_sub(a: i64, b: i64) -> i64 {
    a - b
}

pub fn operations_int_neg(a: i64) -> i64 {
    -a
}

pub fn operations_nat_to_int(a: u64, b: u64) -> i64 {
    a as i64 - b as i64
}

pub const OPERATIONS_LARGEST: u64 = 9007199254740991;

pub fn operations_str_append(a: &str, b: &str) -> Str {
    Str::from(format!("{a}-{b}"))
}

pub fn operations_str_is_empty(a: &str) -> bool {
    a.is_empty()
}

pub fn operations_str_join(parts: &[Str], mark: &str) -> Str {
    prelude::join(parts.iter(), mark)
}

pub fn operations_str_split(text: &str, mark: &str) -> List<Str> {
    prelude::split(text, mark)
}

pub fn operations_str_contains(text: &str, part: &str) -> bool {
    prelude::has(text, part)
}

pub fn operations_str_lower(text: &str) -> Str {
    Str::from(text.to_ascii_lowercase())
}

pub fn operations_str_trim(text: &str) -> Str {
    prelude::trim(text)
}

pub fn operations_str_chars(text: &str) -> List<Str> {
    prelude::chars(text)
}

pub fn operations_str_code(text: &str) -> u64 {
    prelude::code(text)
}

pub fn operations_str_of_code(n: u64) -> Str {
    prelude::of_code(n)
}

/// The numbers of all characters that a text can start with, there and back.
pub fn operations_str_codes(text: &str) -> Str {
    prelude::join(prelude::chars(text).into_iter().map(|c| prelude::of_code(prelude::code(&c))), "")
}

pub fn operations_str_length(text: &str) -> u64 {
    prelude::length(text)
}

/// What's in front of a place and behind it. For most texts, the last number is too large.
pub fn operations_str_parts(text: &str) -> List<(Str, Str)> {
    [0, 1, 2, 3, 4, 5, 9007199254740991]
        .into_iter()
        .map(|n| (prelude::take_text(n, text), prelude::drop_text(n, text)))
        .collect::<List<_>>()
}

pub fn operations_str_pieces(text: &str, marks: &str) -> List<Str> {
    prelude::pieces(text, marks)
}

pub fn operations_str_tokens(json: &str) -> List<Str> {
    prelude::tokens(json)
}

pub fn operations_str_quote(text: &str) -> Str {
    prelude::quote(text)
}

/// Only for ASCII, like the operation itself.
pub fn operations_str_byte(table: &str, i: u64) -> u64 {
    if prelude::chars(table).into_iter().all(|c| prelude::code(&c) < 128) { prelude::byte_at(table, i) } else { 0 }
}

pub fn operations_str_sorted(texts: &[Str]) -> List<Str> {
    prelude::sorted(texts)
}

pub fn operations_str_of_nat(n: u64) -> Str {
    Str::from(n.to_string())
}

pub fn operations_str_of_int(n: i64) -> Str {
    Str::from(n.to_string())
}

/// The characters that some language would treat in a special way.
pub const OPERATIONS_STRANGE: &str = "\"'\\/\n\r\t$&${x}#{x}{x}%s`<&>?? é日本😀 ";

pub fn operations_list_append(a: &[u64], b: &[u64]) -> List<u64> {
    a.iter().copied().chain(b.iter().copied()).collect::<List<_>>()
}

/// With single items and more than two lists.
pub fn operations_list_appends(a: &[u64], b: &[u64], n: u64) -> List<u64> {
    [n].into_iter()
        .chain(a.iter().copied())
        .chain([n, n])
        .chain(b.iter().copied())
        .chain(std::iter::empty::<u64>())
        .collect::<List<_>>()
}

pub fn operations_list_is_empty(l: &[u64]) -> bool {
    l.is_empty()
}

pub fn operations_list_length(l: &[Str]) -> u64 {
    l.len() as u64
}

pub fn operations_list_map(l: &[Str]) -> List<u64> {
    l.iter().map(|s| prelude::length(s)).collect::<List<_>>()
}

pub fn operations_list_filter(l: &[u64], n: u64) -> List<u64> {
    l.iter().copied().filter(|&x| x < n).collect::<List<_>>()
}

pub fn operations_list_filter_map(l: &[Option<u64>]) -> List<u64> {
    l.iter().copied().flatten().collect::<List<_>>()
}

pub fn operations_list_flat_map(l: &[List<u64>]) -> List<u64> {
    l.iter().flat_map(|x| x.iter().copied().chain([0]).collect::<List<_>>()).collect::<List<_>>()
}

pub fn operations_list_any(l: &[u64], n: u64) -> bool {
    l.iter().copied().any(|x| n < x)
}

pub fn operations_list_all(l: &[u64], n: u64) -> bool {
    l.iter().copied().all(|x| n < x)
}

pub fn operations_list_find(l: &[u64], n: u64) -> Option<u64> {
    l.iter().copied().find(|&x| n < x)
}

pub fn operations_list_find_some(l: &[Option<u64>], n: u64) -> Option<u64> {
    l.iter().copied().find_map(|x| x.and_then(|y| if n < y { Some(y) } else { None }))
}

pub fn operations_list_take_while(l: &[u64], n: u64) -> List<u64> {
    l.iter().copied().take_while(|&x| x < n).collect::<List<_>>()
}

pub fn operations_list_contains(l: &[u64], n: u64) -> bool {
    l.contains(&n)
}

pub fn operations_list_contains_text(l: &[Str], text: &str) -> bool {
    prelude::includes(l, text)
}

pub fn operations_list_contains_structure(l: &[Need], need: &Need) -> bool {
    l.contains(need)
}

pub fn operations_list_contains_option(l: &[Option<u64>], n: Option<u64>) -> bool {
    l.contains(&n)
}

/// The order matters in this one.
pub fn operations_list_foldl(l: &[Str]) -> Str {
    l.iter().fold(Str::from(""), |all, s| Str::from(format!("({all}{s})")))
}

pub fn operations_list_reverse(l: &[u64]) -> List<u64> {
    l.iter().copied().rev().collect::<List<_>>()
}

pub fn operations_list_head(l: &[u64]) -> Option<u64> {
    l.first().copied()
}

pub fn operations_list_last(l: &[u64]) -> Option<u64> {
    l.last().copied()
}

pub fn operations_list_take(l: &[u64], n: u64) -> List<u64> {
    l.iter().copied().take(prelude::count(n)).collect::<List<_>>()
}

pub fn operations_list_drop(l: &[u64], n: u64) -> List<u64> {
    l.iter().copied().skip(prelude::count(n)).collect::<List<_>>()
}

pub fn operations_list_zip(a: &[u64], b: &[Str]) -> List<(u64, Str)> {
    prelude::zip(a, b)
}

/// In some languages, a part of a list is a place in the whole one.
pub fn operations_eq_part(l: &[u64], n: u64) -> bool {
    l.iter().copied().take(prelude::count(n)).collect::<List<_>>() == *l
}

pub fn operations_opt_is_some(a: Option<u64>) -> bool {
    a.is_some()
}

pub fn operations_opt_is_none(a: &Option<Str>) -> bool {
    a.is_none()
}

pub fn operations_opt_get_d(a: Option<u64>, n: u64) -> u64 {
    a.unwrap_or(n)
}

pub fn operations_opt_map(a: Option<u64>) -> Option<bool> {
    a.map(|n| n == 0)
}

pub fn operations_opt_bind(a: Option<u64>) -> Option<Str> {
    a.and_then(|n| if n == 0 { None } else { Some(Str::from(n.to_string())) })
}

pub fn operations_opt_or(a: Option<u64>, b: Option<u64>) -> Option<u64> {
    a.or(b)
}

pub fn operations_opt_to_list(a: &Option<Str>) -> List<Str> {
    a.as_ref().into_iter().cloned().collect::<List<_>>()
}

pub fn operations_fst(a: &(Str, u64)) -> Str {
    a.0.clone()
}

pub fn operations_snd(a: &(Str, u64)) -> u64 {
    a.1
}

/// A type that contains itself. `None`, `OperationsTree::Tree` and `OperationsTree::List` are names that some languages use for something else.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum OperationsTree {
    None,
    Tree { left: Arc<OperationsTree>, right: Arc<OperationsTree> },
    List { items: List<Arc<OperationsTree>> },
    Named { type_: Str, self_: Option<Arc<OperationsTree>> },
}

pub fn operations_weight(deep: u64, t: &Arc<OperationsTree>) -> u64 {
    match (deep, &**t) {
        (0, _) => 0,
        (_, OperationsTree::None) => 1,
        (deep2 @ 1.., OperationsTree::Tree { left, right }) => {
            let deep2 = deep2 - 1;
            operations_weight(deep2, left) + operations_weight(deep2, right)
        }
        (deep2 @ 1.., OperationsTree::List { items }) => {
            let deep2 = deep2 - 1;
            items.iter().fold(1, |n, t2| n + operations_weight(deep2, t2))
        }
        (deep2 @ 1.., OperationsTree::Named { self_, .. }) => {
            let deep2 = deep2 - 1;
            self_.as_ref().map(|t2| operations_weight(deep2, t2)).unwrap_or(2)
        }
    }
}

pub fn operations_same_tree(a: &Arc<OperationsTree>, b: &Arc<OperationsTree>) -> bool {
    *a == *b
}

/// A structure that contains itself, with a function as an argument of another one.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct OperationsBranch {
    pub text: Str,
    pub twigs: List<Arc<OperationsBranch>>,
    pub best: Option<Arc<OperationsBranch>>,
}

impl Default for OperationsBranch {
    fn default() -> Self {
        OperationsBranch { text: Str::from("leaf"), twigs: List::new(), best: None }
    }
}

pub fn operations_visit(deep: u64, f: &dyn Fn(&str) -> bool, b: &Arc<OperationsBranch>) -> List<Str> {
    match deep {
        0 => List::new(),
        deep2 @ 1.. => {
            let deep2 = deep2 - 1;
            (if f(&b.text) { List::from([b.text.clone()]) } else { List::new() })
                .into_iter()
                .chain(b.twigs.iter().flat_map(|b2| operations_visit(deep2, f, b2)))
                .chain(b.best.as_ref().map(|b2| operations_visit(deep2, f, b2)).unwrap_or_default())
                .collect::<List<_>>()
        }
    }
}

pub fn operations_visits(b: &Arc<OperationsBranch>, text: &str) -> List<Str> {
    operations_visit(5, &|t| *t != *text, b)
}

pub fn operations_same_branch(a: &Arc<OperationsBranch>, b: &Arc<OperationsBranch>) -> bool {
    *a == *b
}

/// Values that are JSON themselves, for example the answer of a function.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct OperationsAnswered {
    pub data: Json,
    pub more: List<Json>,
    pub last: Option<Json>,
}

impl OperationsAnswered {
    /// The other fields get the defaults of the core.
    pub fn new(data: Json) -> Self {
        OperationsAnswered {
            data,
            more: List::from([Json::Obj {
                fields: List::from([(Str::from("a"), Json::Num { text: Str::from("1") })]),
            }]),
            last: None,
        }
    }
}

pub fn operations_data_of(a: &OperationsAnswered) -> List<Str> {
    [a.data.clone()]
        .into_iter()
        .chain(a.more.iter().cloned())
        .chain(a.last.as_ref().cloned())
        .map(|json| json_text(&json))
        .collect::<List<_>>()
}

/// The first pattern that fits decides, also inside of lists and options.
pub fn operations_places(l: &[Option<u64>]) -> Str {
    match l {
        [] => Str::from("empty"),
        [None] => Str::from("one none"),
        [None, Some(0), ..] => Str::from("none and zero"),
        [Some(n @ 1..), rest @ ..] => {
            let n = *n - 1;
            Str::from(format!("{n} before {}", (rest.len() as u64)))
        }
        [None, rest @ ..] => Str::from(format!("none before {}", (rest.len() as u64))),
        [Some(0), ..] => Str::from("zero"),
    }
}

pub fn operations_both(a: &Option<Test>, b: &(Trust, List<Str>)) -> Str {
    match (a, b) {
        (Some(Test::Is { data }), (Trust::Heard, it2_1)) if matches!(&**it2_1, [_]) => {
            let [text, ..] = &**it2_1 else { unreachable!() };
            Str::from(format!("{data}{text}"))
        }
        (Some(Test::AtMost { limit }), (_, it2_1)) if matches!(&**it2_1, [_, ..]) => Str::from((*limit).to_string()),
        (None, (Trust::Verified, _)) => Str::from("none"),
        (Some(Test::Holds), (trust, texts)) => {
            if *trust == Trust::Assumed {
                Str::from("assumed")
            } else {
                prelude::join(texts.iter(), "")
            }
        }
        (_, (_, texts)) => Str::from((texts.len() as u64).to_string()),
    }
}

/// `chosen` and `size` are assigned in branches, and have the type of a union and of an option.
pub fn operations_later(a: &Option<Test>, n: u64) -> (Option<Test>, u64) {
    let chosen = match a {
        Some(Test::AtMost { limit }) => {
            if *limit < 0 {
                Some(Test::Is { data: Str::from((*limit).to_string()) })
            } else {
                Some(Test::Known)
            }
        }
        Some(t) => Some(t.clone()),
        None => {
            if n == 0 {
                None
            } else {
                Some(Test::AtLeast { limit: n as i64 })
            }
        }
    };
    let size = match &chosen {
        Some(Test::Is { data }) => prelude::length(data),
        Some(Test::IsNot { .. }) => n,
        Some(_) => 1,
        None => 0,
    };
    (chosen, size)
}

/// Changes some fields and keeps the others, inside of an expression.
pub fn operations_updates(needs: &[Need], fact: &str) -> List<Need> {
    needs
        .iter()
        .map(|n| {
            if n.fact == *fact {
                Need { trust: Trust::Verified, test: Test::Is { data: Str::from(fact) }, ..n.clone() }
            } else {
                Need { fact: Str::from(fact), ..n.clone() }
            }
        })
        .collect::<List<_>>()
}

/// Matches inside of an argument, of a condition and of a function.
pub fn operations_nested(l: &[Option<u64>], text: &str) -> List<Str> {
    if (match l {
        [Some(n), ..] => *n == 0,
        _ => text.is_empty(),
    }) && (l.len() as u64) < 5
    {
        l.iter()
            .copied()
            .map(|x2| match x2 {
                Some(n) => {
                    let double = n + n;
                    if double == 0 { Str::from(text) } else { Str::from(format!("{}{text}", prelude::modulo(n, 10))) }
                }
                None => Str::from("none"),
            })
            .collect::<List<_>>()
    } else {
        List::from([Str::from(format!(
            "{text}{}",
            (match l {
                [] => {
                    Str::from("empty")
                }
                [_, rest @ ..] => {
                    Str::from((rest.len() as u64).to_string())
                }
            })
        ))])
    }
}

/// Names that are words of some language, or that its library uses.
pub fn operations_words(type_: &str, self_: u64, end: Option<u64>, list: &[u64]) -> Str {
    let string = Str::from(format!("{type_}{self_}"));
    let range = prelude::modulo(end.unwrap_or(self_), 100);
    let len = list.len() as u64;
    let func = |it: u64| prelude::modulo(it, 100) + range;
    let match_ = list.iter().copied().map(func).fold(len, |default, case| default + case);
    Str::from(format!("{string}{match_}"))
}

pub fn operations_rounds(n: u64) -> u64 {
    prelude::modulo(n, 100000)
}

/// Each new value needs the old one of the other.
fn operations_loops_turns(mut n: u64, mut a: u64, mut b: u64) -> List<u64> {
    loop {
        match n {
            0 => {
                return List::from([a, b]);
            }
            n2 @ 1.. => {
                let n2 = n2 - 1;
                (n, a, b) = (n2, b, prelude::modulo(a + b, 1000));
            }
        }
    }
}

fn operations_loops_swaps(mut n: u64, mut a: Need, mut b: Need) -> List<Need> {
    loop {
        match n {
            0 => {
                return List::from([a, b]);
            }
            n2 @ 1.. => {
                let n2 = n2 - 1;
                (n, a, b) = (n2, b, a);
            }
        }
    }
}

/// The call is the last half of a condition.
fn operations_loops_rising(mut ns: &[u64], mut least: u64) -> bool {
    loop {
        match ns {
            [] => {
                return true;
            }
            [x2, rest @ ..] => {
                if least <= *x2 {
                    (ns, least) = (rest, *x2 + 1);
                } else {
                    return false;
                }
            }
        }
    }
}

fn operations_loops_reaches(mut n: u64, x2: u64) -> bool {
    loop {
        match n {
            0 => {
                return false;
            }
            n2 @ 1.. => {
                let n2 = n2 - 1;
                if n2 == x2 {
                    return true;
                } else {
                    n = n2;
                }
            }
        }
    }
}

/// Functions inside the loop use what changes, and `need` stays the same, but ends up in the result.
fn operations_loops_collect(need: &Need, mut n: u64, mut l: List<u64>, mut found: List<Need>) -> List<Need> {
    loop {
        match n {
            0 => {
                if l.is_empty() {
                    return List::from([need.clone()]);
                } else {
                    return found;
                }
            }
            n2 @ 1.. => {
                let n2 = n2 - 1;
                let next = if l.contains(&n2) {
                    l.iter().copied().map(|x| x + prelude::modulo(n2, 3) + l.len() as u64).collect::<List<_>>()
                } else {
                    [prelude::modulo(n2, 5)].into_iter().chain(l.iter().copied().take(3)).collect::<List<_>>()
                };
                (n, l, found) = (
                    n2,
                    next,
                    if (found.len() as u64) < l.len() as u64 {
                        found.iter().cloned().chain([need.clone()]).collect::<List<_>>()
                    } else {
                        found.iter().filter(|&x| *x != *need || l.contains(&4)).cloned().collect::<List<_>>()
                    },
                );
            }
        }
    }
}

/// The new value is a part of the old one.
fn operations_loops_down(mut n: u64, mut t: Arc<OperationsTree>) -> Arc<OperationsTree> {
    loop {
        match (n, &*t) {
            (n2 @ 1.., OperationsTree::Tree { left, .. }) => {
                let n2 = n2 - 1;
                (n, t) = (n2, left.clone());
            }
            (n2 @ 1.., OperationsTree::Named { self_: Some(t2), .. }) => {
                let n2 = n2 - 1;
                (n, t) = (n2, t2.clone());
            }
            (n2 @ 1.., OperationsTree::List { items: it2_items }) if matches!(&**it2_items, [_, ..]) => {
                let n2 = n2 - 1;
                let [t2, ..] = &**it2_items else { unreachable!() };
                if prelude::modulo(n2, 2) == 0 {
                    (n, t) = (n2, t2.clone());
                } else {
                    return t2.clone();
                }
            }
            (_, _) => {
                return t;
            }
        }
    }
}

/// A text of `2 ^ n` copies.
fn operations_loops_copies(mut n: u64, mut text: Str) -> Str {
    loop {
        match n {
            0 => {
                return text;
            }
            n2 @ 1.. => {
                let n2 = n2 - 1;
                (n, text) = (n2, Str::from(format!("{text}{text}")));
            }
        }
    }
}

/// The sum of the characters at every place of an ASCII text.
fn operations_loops_sum(table: &str, mut n: u64, mut total: u64) -> u64 {
    loop {
        match n {
            0 => {
                return total;
            }
            n2 @ 1.. => {
                let n2 = n2 - 1;
                (n, total) = (n2, prelude::modulo(total + prelude::byte_at(table, n2), 1000003));
            }
        }
    }
}

/// A list of what's left to do, with a function that stays the same.
fn operations_loops_search(
    f: &dyn Fn(&str) -> bool,
    mut n: u64,
    mut branchs: List<Arc<OperationsBranch>>,
    mut found: List<Str>,
) -> List<Str> {
    loop {
        match (n, &*branchs) {
            (0, _) | (_, []) => {
                return found;
            }
            (n2 @ 1.., [b, rest @ ..]) => {
                let n2 = n2 - 1;
                (n, branchs, found) = (
                    n2,
                    b.twigs.iter().chain(rest.iter()).cloned().collect::<List<_>>(),
                    if f(&b.text) { found.iter().cloned().chain([b.text.clone()]).collect::<List<_>>() } else { found },
                );
            }
        }
    }
}

/// The texts, and everything that they lead to, one level after the other. `seen` is new in each round, and a function uses it.
fn operations_loops_below(
    links: &[Arc<OperationsBranch>],
    mut n: u64,
    mut seen: List<Str>,
    mut texts: List<Str>,
) -> List<Str> {
    loop {
        match n {
            0 => {
                return seen;
            }
            n2 @ 1.. => {
                let n2 = n2 - 1;
                if texts.is_empty() {
                    return seen;
                } else {
                    let seen2 = seen.iter().chain(texts.iter()).cloned().collect::<List<_>>();
                    let next = texts
                        .iter()
                        .flat_map(|text| {
                            links
                                .iter()
                                .filter(|&b| b.text == *text)
                                .flat_map(|b| b.twigs.iter().map(|b2| b2.text.clone()).collect::<List<_>>())
                                .collect::<List<_>>()
                        })
                        .collect::<List<_>>();
                    (n, seen, texts) = (
                        n2,
                        seen2.clone(),
                        next.iter().filter(|&text| !prelude::includes(&seen2, text)).cloned().collect::<List<_>>(),
                    );
                }
            }
        }
    }
}

pub fn operations_fibonacci(n: u64) -> List<u64> {
    operations_loops_turns(operations_rounds(n), 0, 1)
}

pub fn operations_swap(n: u64, a: Need, b: Need) -> List<Need> {
    operations_loops_swaps(operations_rounds(n), a, b)
}

pub fn operations_is_rising(l: &[u64], n: u64) -> bool {
    operations_loops_rising(l, n)
}

pub fn operations_counts_to(n: u64, x: u64) -> bool {
    operations_loops_reaches(operations_rounds(n), operations_rounds(x))
}

pub fn operations_collected(need: &Need, n: u64, l: &[u64]) -> List<Need> {
    operations_loops_collect(need, prelude::modulo(n, 1000), List::from(l), List::new())
}

pub fn operations_leftmost(n: u64, t: Arc<OperationsTree>) -> Arc<OperationsTree> {
    operations_loops_down(n, t)
}

pub fn operations_texts(b: &Arc<OperationsBranch>, text: &str) -> List<Str> {
    operations_loops_search(&|t| *t != *text, 100, List::from([b.clone()]), List::new())
}

/// About a million code points. An operation that looks at a text from its start for each of them would need hours here.
pub fn operations_str_long(emoji: bool) -> List<u64> {
    let text = operations_loops_copies(17, if emoji { Str::from("a😀\\\",[") } else { Str::from("ab\n\"c\\\",") });
    let half = prelude::div(prelude::length(&text), 2);
    let ascii = operations_loops_copies(17, Str::from("ab{\\\"}, "));
    List::from([
        prelude::length(&text),
        prelude::length(&prelude::take_text(half, &text)),
        prelude::code(&prelude::drop_text(half + 1, &text)),
        prelude::pieces(&text, ",[").len() as u64,
        prelude::tokens(&text).len() as u64,
        prelude::tokens(&Str::from(format!("\"{}", operations_loops_copies(19, Str::from("\\\\"))))).len() as u64,
        prelude::length(&prelude::quote(&text)),
        prelude::sorted(&prelude::pieces(&text, ",[")).len() as u64,
        operations_loops_sum(&ascii, prelude::length(&ascii), 0),
    ])
}

pub fn operations_leads_to(text: &str, other: &str) -> List<Str> {
    let links = List::from([
        Arc::new(OperationsBranch {
            text: Str::from(text),
            twigs: List::from([
                Arc::new(OperationsBranch { text: Str::from("one"), twigs: List::new(), best: None }),
                Arc::new(OperationsBranch { text: Str::from("two"), twigs: List::new(), best: None }),
            ]),
            best: None,
        }),
        Arc::new(OperationsBranch {
            text: Str::from("one"),
            twigs: List::from([Arc::new(OperationsBranch { text: Str::from(other), twigs: List::new(), best: None })]),
            best: None,
        }),
        Arc::new(OperationsBranch {
            text: Str::from(other),
            twigs: List::from([
                Arc::new(OperationsBranch { text: Str::from("two"), twigs: List::new(), best: None }),
                Arc::new(OperationsBranch { text: Str::from(text), twigs: List::new(), best: None }),
                Arc::new(OperationsBranch { text: Str::from("three"), twigs: List::new(), best: None }),
            ]),
            best: None,
        }),
        Arc::new(OperationsBranch {
            text: Str::from("three"),
            twigs: List::from([
                Arc::new(OperationsBranch { text: Str::from("one"), twigs: List::new(), best: None }),
                Arc::new(OperationsBranch { text: Str::from("end"), twigs: List::new(), best: None }),
            ]),
            best: None,
        }),
    ]);
    operations_loops_below(&links, 1000, List::new(), List::from([Str::from(text)]))
}

impl Wire for OperationsTree {
    fn read(at: &Place) -> Result<Self, Error> {
        Ok(match at.kind(&["none", "Tree", "list", "named"])? {
            "none" => {
                at.only(&["kind"])?;
                OperationsTree::None
            }
            "Tree" => {
                at.only(&["kind", "left", "right"])?;
                OperationsTree::Tree { left: at.field("left")?, right: at.field("right")? }
            }
            "list" => {
                at.only(&["kind", "items"])?;
                OperationsTree::List { items: at.field("items")? }
            }
            "named" => {
                at.only(&["kind", "type", "self"])?;
                OperationsTree::Named { type_: at.field("type")?, self_: at.field("self")? }
            }
            _ => unreachable!(),
        })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        match self {
            OperationsTree::None => {
                to.kind("none");
            }
            OperationsTree::Tree { left, right } => {
                to.kind("Tree");
                to.field("left", left);
                to.field("right", right);
            }
            OperationsTree::List { items } => {
                to.kind("list");
                to.field("items", items);
            }
            OperationsTree::Named { type_, self_ } => {
                to.kind("named");
                to.field("type", type_);
                to.field("self", self_);
            }
        }
        to.close();
    }
}

impl Wire for OperationsBranch {
    fn read(at: &Place) -> Result<Self, Error> {
        at.only(&["text", "twigs", "best"])?;
        let text = at.maybe("text")?;
        let twigs = at.maybe("twigs")?;
        let best = at.maybe("best")?;
        let other = OperationsBranch::default();
        Ok(OperationsBranch {
            text: text.unwrap_or(other.text),
            twigs: twigs.unwrap_or(other.twigs),
            best: best.unwrap_or(other.best),
        })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        to.field("text", &self.text);
        to.field("twigs", &self.twigs);
        to.field("best", &self.best);
        to.close();
    }
}

impl Wire for OperationsAnswered {
    fn read(at: &Place) -> Result<Self, Error> {
        at.only(&["data", "more", "last"])?;
        let data = at.field("data")?;
        let more = at.maybe("more")?;
        let last = at.maybe("last")?;
        let other = OperationsAnswered::new(data);
        Ok(OperationsAnswered { more: more.unwrap_or(other.more), last: last.unwrap_or(other.last), ..other })
    }
    fn write(&self, to: &mut Writer) {
        to.open();
        to.field("data", &self.data);
        to.field("more", &self.more);
        to.field("last", &self.last);
        to.close();
    }
}
