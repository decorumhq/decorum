# Generated from core/ by `lake exe render`. Don't edit it.

"""# One function for each basic operation

They're printed for every language like the core itself, next to its tests. `lake exe operations` calls each of them with all
combinations of unusual arguments, and every language has to give the same results. A function that's added here is
tested everywhere without another line.

The second half is about how the code is written rather than about one operation: patterns, names, and variables that get their
value later.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from typing import TypeAlias

from decorum_ai._place import Place, items, option, text
from decorum_ai._prelude import (
    as_json,
    byte_at,
    char_of,
    code_of,
    div,
    filter_map,
    find_some,
    first,
    fold,
    has,
    last,
    lower,
    mod,
    pieces_of,
    replace,
    split,
    take_while,
    to_list,
    tokens_of,
    unreachable,
)
from decorum_ai._core.data.json import Json, JsonNum, JsonObj, json_text
from decorum_ai._core.agent import (
    Need,
    Test,
    TestAtLeast,
    TestAtMost,
    TestHolds,
    TestIs,
    TestIsNot,
    TestKnown,
    Trust,
)
from decorum_ai._core.wire import read_json, write_json


def operations_not(a: bool) -> bool:
    return not a


def operations_and(a: bool, b: bool) -> bool:
    return a and b


def operations_or(a: bool, b: bool) -> bool:
    return a or b


def operations_eq(a: int, b: int) -> bool:
    return a == b


def operations_eq_int(a: int, b: int) -> bool:
    return a == b


def operations_eq_text(a: str, b: str) -> bool:
    return a == b


def operations_eq_enum(a: Trust, b: Trust) -> bool:
    return a == b


def operations_eq_option(a: str | None, b: str | None) -> bool:
    return a == b


def operations_eq_list(a: tuple[str, ...], b: tuple[str, ...]) -> bool:
    return a == b


def operations_eq_pair(a: tuple[str, int | None], b: tuple[str, int | None]) -> bool:
    return a == b


def operations_eq_union(a: Test, b: Test) -> bool:
    return a == b


def operations_eq_structure(a: Need, b: Need) -> bool:
    return a == b


def operations_ne(a: int, b: int) -> bool:
    return a != b


def operations_ne_text(a: str, b: str) -> bool:
    return a != b


def operations_ne_option(a: Need | None, b: Need | None) -> bool:
    return a != b


def operations_ne_list(a: tuple[int | None, ...], b: tuple[int | None, ...]) -> bool:
    return a != b


def operations_lt(a: int, b: int) -> bool:
    return a < b


def operations_lt_int(a: int, b: int) -> bool:
    return a < b


def operations_le(a: int, b: int) -> bool:
    return a <= b


def operations_le_int(a: int, b: int) -> bool:
    return a <= b


def operations_add(a: int, b: int) -> int:
    return a + b


def operations_add_int(a: int, b: int) -> int:
    return a + b


def operations_mul(a: int, b: int) -> int:
    return a * b


def operations_mul_int(a: int, b: int) -> int:
    return a * b


def operations_min(a: int, b: int) -> int:
    return min(a, b)


def operations_min_int(a: int, b: int) -> int:
    return min(a, b)


def operations_max(a: int, b: int) -> int:
    return max(a, b)


def operations_max_int(a: int, b: int) -> int:
    return max(a, b)


def operations_sub(a: int, b: int) -> int:
    return max(0, a - b)


def operations_div(a: int, b: int) -> int:
    return div(a, b)


def operations_mod(a: int, b: int) -> int:
    return mod(a, b)


def operations_int_sub(a: int, b: int) -> int:
    return a - b


def operations_int_neg(a: int) -> int:
    return -a


def operations_nat_to_int(a: int, b: int) -> int:
    return a - b


OPERATIONS_LARGEST: int = 9007199254740991


def operations_str_append(a: str, b: str) -> str:
    return f"{a}-{b}"


def operations_str_is_empty(a: str) -> bool:
    return not a


def operations_str_join(parts: tuple[str, ...], mark: str) -> str:
    return mark.join(parts)


def operations_str_split(text: str, mark: str) -> tuple[str, ...]:
    return split(text, mark)


def operations_str_contains(text: str, part_: str) -> bool:
    return has(text, part_)


def operations_str_lower(text: str) -> str:
    return lower(text)


def operations_str_trim(text: str) -> str:
    return text.strip(" \t\n\r")


def operations_str_chars(text: str) -> tuple[str, ...]:
    return tuple(text)


def operations_str_code(text: str) -> int:
    return code_of(text)


def operations_str_of_code(n: int) -> str:
    return char_of(n)


def operations_str_codes(text: str) -> str:
    """The numbers of all characters that a text can start with, there and back."""
    return "".join(char_of(code_of(c)) for c in tuple(text))


def operations_str_length(text: str) -> int:
    return len(text)


def operations_str_parts(text: str) -> tuple[tuple[str, str], ...]:
    """What's in front of a place and behind it. For most texts, the last number is too large."""
    return tuple((text[:n], text[n:]) for n in (0, 1, 2, 3, 4, 5, 9007199254740991))


def operations_str_pieces(text: str, marks: str) -> tuple[str, ...]:
    return pieces_of(text, marks)


def operations_str_tokens(json: str) -> tuple[str, ...]:
    return tokens_of(json)


def operations_str_quote(text: str) -> str:
    return as_json(text)


def operations_str_byte(table: str, i: int) -> int:
    """Only for ASCII, like the operation itself."""
    return byte_at(table, i) if all(code_of(c) < 128 for c in tuple(table)) else 0


def operations_str_sorted(texts: tuple[str, ...]) -> tuple[str, ...]:
    return tuple(sorted(texts))


def operations_str_of_nat(n: int) -> str:
    return str(n)


def operations_str_of_int(n: int) -> str:
    return str(n)


# The characters that some language would treat in a special way.
OPERATIONS_STRANGE: str = "\"'\\/\n\r\t$&${x}#{x}{x}%s`<&>?? é日本😀\u2028\u0085"


def operations_list_append(a: tuple[int, ...], b: tuple[int, ...]) -> tuple[int, ...]:
    return (*a, *b)


def operations_list_appends(a: tuple[int, ...], b: tuple[int, ...], n: int) -> tuple[int, ...]:
    """With single items and more than two lists."""
    return (n, *a, n, n, *b)


def operations_list_is_empty(l: tuple[int, ...]) -> bool:
    return not l


def operations_list_length(l: tuple[str, ...]) -> int:
    return len(l)


def operations_list_map(l: tuple[str, ...]) -> tuple[int, ...]:
    return tuple(len(s) for s in l)


def operations_list_filter(l: tuple[int, ...], n: int) -> tuple[int, ...]:
    return tuple(x for x in l if x < n)


def operations_list_filter_map(l: tuple[int | None, ...]) -> tuple[int, ...]:
    return filter_map(l, lambda x: x)


def operations_list_flat_map(l: tuple[tuple[int, ...], ...]) -> tuple[int, ...]:
    return tuple(part for x in l for part in (*x, 0))


def operations_list_any(l: tuple[int, ...], n: int) -> bool:
    return any(n < x for x in l)


def operations_list_all(l: tuple[int, ...], n: int) -> bool:
    return all(n < x for x in l)


def operations_list_find(l: tuple[int, ...], n: int) -> int | None:
    return next((x for x in l if n < x), None)


def operations_list_find_some(l: tuple[int | None, ...], n: int) -> int | None:
    return find_some(l, lambda x: (x if n < x else None) if x is not None else None)


def operations_list_take_while(l: tuple[int, ...], n: int) -> tuple[int, ...]:
    return take_while(l, lambda x: x < n)


def operations_list_contains(l: tuple[int, ...], n: int) -> bool:
    return n in l


def operations_list_contains_text(l: tuple[str, ...], text: str) -> bool:
    return text in l


def operations_list_contains_structure(l: tuple[Need, ...], need: Need) -> bool:
    return need in l


def operations_list_contains_option(l: tuple[int | None, ...], n: int | None) -> bool:
    return n in l


def operations_list_foldl(l: tuple[str, ...]) -> str:
    """The order matters in this one."""
    return fold(l, "", lambda all_, s: f"({all_}{s})")


def operations_list_reverse(l: tuple[int, ...]) -> tuple[int, ...]:
    return l[::-1]


def operations_list_head(l: tuple[int, ...]) -> int | None:
    return first(l)


def operations_list_last(l: tuple[int, ...]) -> int | None:
    return last(l)


def operations_list_take(l: tuple[int, ...], n: int) -> tuple[int, ...]:
    return l[:n]


def operations_list_drop(l: tuple[int, ...], n: int) -> tuple[int, ...]:
    return l[n:]


def operations_list_zip(a: tuple[int, ...], b: tuple[str, ...]) -> tuple[tuple[int, str], ...]:
    return tuple(zip(a, b, strict=False))


def operations_eq_part(l: tuple[int, ...], n: int) -> bool:
    """In some languages, a part of a list is a place in the whole one."""
    return l[:n] == l


def operations_opt_is_some(a: int | None) -> bool:
    return a is not None


def operations_opt_is_none(a: str | None) -> bool:
    return a is None


def operations_opt_get_d(a: int | None, n: int) -> int:
    return a if a is not None else n


def operations_opt_map(a: int | None) -> bool | None:
    return a == 0 if a is not None else None


def operations_opt_bind(a: int | None) -> str | None:
    return (None if a == 0 else str(a)) if a is not None else None


def operations_opt_or(a: int | None, b: int | None) -> int | None:
    return a if a is not None else b


def operations_opt_to_list(a: str | None) -> tuple[str, ...]:
    return to_list(a)


def operations_fst(a: tuple[str, int]) -> str:
    return a[0]


def operations_snd(a: tuple[str, int]) -> int:
    return a[1]


@dataclass(frozen=True, slots=True, kw_only=True)
class OperationsTreeNone:
    pass


@dataclass(frozen=True, slots=True, kw_only=True)
class OperationsTreeTree:
    left: OperationsTree
    right: OperationsTree


@dataclass(frozen=True, slots=True, kw_only=True)
class OperationsTreeList:
    items: tuple[OperationsTree, ...]


@dataclass(frozen=True, slots=True, kw_only=True)
class OperationsTreeNamed:
    type: str
    self: OperationsTree | None


# A type that contains itself. `None`, `OperationsTreeTree` and `OperationsTreeList` are names that some languages use for something else.
OperationsTree: TypeAlias = (
    OperationsTreeNone | OperationsTreeTree | OperationsTreeList | OperationsTreeNamed
)


def operations_weight(deep: int, t: OperationsTree) -> int:
    if deep == 0:
        return 0
    if isinstance(t, OperationsTreeNone):
        return 1
    if deep > 0 and isinstance(t, OperationsTreeTree):
        deep2 = deep - 1
        left = t.left
        right = t.right
        return operations_weight(deep2, left) + operations_weight(deep2, right)
    if deep > 0 and isinstance(t, OperationsTreeList):
        deep2 = deep - 1
        items = t.items
        return fold(items, 1, lambda n, t2: n + operations_weight(deep2, t2))
    if deep > 0 and isinstance(t, OperationsTreeNamed):
        deep2 = deep - 1
        self = t.self
        return operations_weight(deep2, self) if self is not None else 2
    unreachable()


def operations_same_tree(a: OperationsTree, b: OperationsTree) -> bool:
    return a == b


@dataclass(frozen=True, slots=True, kw_only=True)
class OperationsBranch:
    """A structure that contains itself, with a function as an argument of another one."""

    text: str = "leaf"
    twigs: tuple[OperationsBranch, ...] = ()
    best: OperationsBranch | None = None


def operations_visit(deep: int, f: Callable[[str], bool], b: OperationsBranch) -> tuple[str, ...]:
    if deep == 0:
        return ()
    deep2 = deep - 1
    return (
        *((b.text,) if f(b.text) else ()),
        *(part for b2 in b.twigs for part in operations_visit(deep2, f, b2)),
        *(operations_visit(deep2, f, b.best) if b.best is not None else ()),
    )


def operations_visits(b: OperationsBranch, text: str) -> tuple[str, ...]:
    return operations_visit(5, lambda t: t != text, b)


def operations_same_branch(a: OperationsBranch, b: OperationsBranch) -> bool:
    return a == b


@dataclass(frozen=True, slots=True, kw_only=True)
class OperationsAnswered:
    """Values that are JSON themselves, for example the answer of a function."""

    data: Json
    more: tuple[Json, ...] = (JsonObj(fields=(("a", JsonNum(text="1")),)),)
    last: Json | None = None


def operations_data_of(a: OperationsAnswered) -> tuple[str, ...]:
    all2: tuple[Json, ...] = (a.data, *a.more, *((a.last,) if a.last is not None else ()))
    return tuple(json_text(json) for json in all2)


def operations_places(l: tuple[int | None, ...]) -> str:
    """The first pattern that fits decides, also inside of lists and options."""
    if not l:
        return "empty"
    if l and l[0] is None and not l[1:]:
        return "one none"
    if l and l[0] is None and l[1:] and l[1:][0] is not None and l[1:][0] == 0:
        return "none and zero"
    if l and l[0] is not None and l[0] > 0:
        n = l[0] - 1
        rest = l[1:]
        return f"{n} before {len(rest)}"
    if l and l[0] is None:
        rest = l[1:]
        return f"none before {len(rest)}"
    if l and l[0] is not None and l[0] == 0:
        return "zero"
    unreachable()


def operations_both(a: Test | None, b: tuple[Trust, tuple[str, ...]]) -> str:
    if a is not None and isinstance(a, TestIs) and b[0] == "heard" and b[1] and not b[1][1:]:
        data = a.data
        text = b[1][0]
        return f"{data}{text}"
    if a is not None and isinstance(a, TestAtMost) and b[1]:
        limit = a.limit
        return str(limit)
    if a is None and b[0] == "verified":
        return "none"
    if a is not None and isinstance(a, TestHolds):
        trust = b[0]
        texts = b[1]
        return "assumed" if trust == "assumed" else "".join(texts)
    texts = b[1]
    return str(len(texts))


def operations_later(a: Test | None, n: int) -> tuple[Test | None, int]:
    """`chosen` and `size` are assigned in branches, and have the type of a union and of an option."""
    chosen: Test | None
    if a is not None and isinstance(a, TestAtMost):
        limit = a.limit
        chosen = TestIs(data=str(limit)) if limit < 0 else TestKnown()
    elif a is not None:
        t = a
        chosen = t
    elif a is None:
        chosen = None if n == 0 else TestAtLeast(limit=n)
    else:
        unreachable()
    size: int
    if chosen is not None and isinstance(chosen, TestIs):
        data = chosen.data
        size = len(data)
    elif chosen is not None and isinstance(chosen, TestIsNot):
        size = n
    elif chosen is not None:
        size = 1
    elif chosen is None:
        size = 0
    else:
        unreachable()
    return (chosen, size)


def operations_updates(needs: tuple[Need, ...], fact: str) -> tuple[Need, ...]:
    """Changes some fields and keeps the others, inside of an expression."""
    return tuple(
        replace(n, trust="verified", test=TestIs(data=fact))
        if n.fact == fact
        else replace(n, fact=fact)
        for n in needs
    )


def operations_nested(l: tuple[int | None, ...], text: str) -> tuple[str, ...]:
    """Matches inside of an argument, of a condition and of a function."""
    value: bool
    if l and l[0] is not None:
        n = l[0]
        value = n == 0
    else:
        value = not text
    if value and len(l) < 5:

        def each(x2: int | None) -> str:
            if x2 is not None:
                double = x2 + x2
                return text if double == 0 else f"{mod(x2, 10)}{text}"
            return "none"

        return tuple(map(each, l))
    value2: str
    if not l:
        value2 = "empty"
    else:
        rest = l[1:]
        value2 = str(len(rest))
    return (f"{text}{value2}",)


def operations_words(type_: str, self: int, end: int | None, list_: tuple[int, ...]) -> str:
    """Names that are words of some language, or that its library uses."""
    string = f"{type_}{self}"
    range_ = mod(end if end is not None else self, 100)
    len_ = len(list_)

    def func(it: int) -> int:
        return mod(it, 100) + range_

    match = fold(tuple(map(func, list_)), len_, lambda default, case: default + case)
    return f"{string}{match}"


def operations_rounds(n: int) -> int:
    return mod(n, 100000)


def operations_loops_turns(n: int, a: int, b: int) -> tuple[int, ...]:
    """Each new value needs the old one of the other."""
    while True:
        if n == 0:
            return (a, b)
        n2 = n - 1
        n, a, b = n2, b, mod(a + b, 1000)


def operations_loops_swaps(n: int, a: Need, b: Need) -> tuple[Need, ...]:
    while True:
        if n == 0:
            return (a, b)
        n2 = n - 1
        n, a, b = n2, b, a


def operations_loops_rising(ns: tuple[int, ...], least: int) -> bool:
    """The call is the last half of a condition."""
    while True:
        if not ns:
            return True
        x2 = ns[0]
        rest = ns[1:]
        if least <= x2:
            ns, least = rest, x2 + 1
            continue
        return False


def operations_loops_reaches(n: int, x2: int) -> bool:
    while True:
        if n == 0:
            return False
        n2 = n - 1
        if n2 == x2:
            return True
        n = n2


def operations_loops_collect(
    need: Need, n: int, l: tuple[int, ...], found: tuple[Need, ...]
) -> tuple[Need, ...]:
    """Functions inside the loop use what changes, and `need` stays the same, but ends up in the result."""
    while True:
        if n == 0:
            return found if l else (need,)
        n2 = n - 1
        next_: tuple[int, ...] = (
            tuple(x + mod(n2, 3) + len(l) for x in l)
            if any(x == n2 for x in l)
            else (mod(n2, 5), *l[:3])
        )
        n, l, found = (
            n2,
            next_,
            (*found, need)
            if len(found) < len(l)
            else tuple(x2 for x2 in found if x2 != need or 4 in l),
        )


def operations_loops_down(n: int, t: OperationsTree) -> OperationsTree:
    """The new value is a part of the old one."""
    while True:
        if n > 0 and isinstance(t, OperationsTreeTree):
            n2 = n - 1
            left = t.left
            n, t = n2, left
            continue
        if n > 0 and isinstance(t, OperationsTreeNamed) and t.self is not None:
            n2 = n - 1
            t2 = t.self
            n, t = n2, t2
            continue
        if n > 0 and isinstance(t, OperationsTreeList) and t.items:
            n2 = n - 1
            t2 = t.items[0]
            if mod(n2, 2) == 0:
                n, t = n2, t2
                continue
            return t2
        return t


def operations_loops_copies(n: int, text: str) -> str:
    """A text of `2 ^ n` copies."""
    while True:
        if n == 0:
            return text
        n2 = n - 1
        n, text = n2, f"{text}{text}"


def operations_loops_sum(table: str, n: int, total: int) -> int:
    """The sum of the characters at every place of an ASCII text."""
    while True:
        if n == 0:
            return total
        n2 = n - 1
        n, total = n2, mod(total + byte_at(table, n2), 1000003)


def operations_loops_search(
    f: Callable[[str], bool], n: int, branchs: tuple[OperationsBranch, ...], found: tuple[str, ...]
) -> tuple[str, ...]:
    """A list of what's left to do, with a function that stays the same."""
    while True:
        if n == 0:
            return found
        if not branchs:
            return found
        if n > 0 and branchs:
            n2 = n - 1
            b = branchs[0]
            rest = branchs[1:]
            n, branchs, found = n2, (*b.twigs, *rest), (*found, b.text) if f(b.text) else found
            continue
        unreachable()


def operations_loops_below(
    links: tuple[OperationsBranch, ...], n: int, seen: tuple[str, ...], texts: tuple[str, ...]
) -> tuple[str, ...]:
    """The texts, and everything that they lead to, one level after the other. `seen` is new in each round, and a function uses it."""
    while True:
        if n == 0:
            return seen
        n2 = n - 1
        if not texts:
            return seen
        seen2: tuple[str, ...] = (*seen, *texts)
        next_ = tuple(b2.text for text in texts for b in links if b.text == text for b2 in b.twigs)
        n, seen, texts = n2, seen2, tuple(text for text in next_ if text not in seen2)


def operations_fibonacci(n: int) -> tuple[int, ...]:
    return operations_loops_turns(operations_rounds(n), 0, 1)


def operations_swap(n: int, a: Need, b: Need) -> tuple[Need, ...]:
    return operations_loops_swaps(operations_rounds(n), a, b)


def operations_is_rising(l: tuple[int, ...], n: int) -> bool:
    return operations_loops_rising(l, n)


def operations_counts_to(n: int, x: int) -> bool:
    return operations_loops_reaches(operations_rounds(n), operations_rounds(x))


def operations_collected(need: Need, n: int, l: tuple[int, ...]) -> tuple[Need, ...]:
    return operations_loops_collect(need, mod(n, 1000), l, ())


def operations_leftmost(n: int, t: OperationsTree) -> OperationsTree:
    return operations_loops_down(n, t)


def operations_texts(b: OperationsBranch, text: str) -> tuple[str, ...]:
    return operations_loops_search(lambda t: t != text, 100, (b,), ())


def operations_str_long(emoji: bool) -> tuple[int, ...]:
    """About a million code points. An operation that looks at a text from its start for each of them would need hours here."""
    text = operations_loops_copies(17, 'a😀\\",[' if emoji else 'ab\n"c\\",')
    half = div(len(text), 2)
    ascii = operations_loops_copies(17, 'ab{\\"}, ')
    return (
        len(text),
        len(text[:half]),
        code_of(text[half + 1 :]),
        len(pieces_of(text, ",[")),
        len(tokens_of(text)),
        len(tokens_of('"' + operations_loops_copies(19, "\\\\"))),
        len(as_json(text)),
        len(tuple(sorted(pieces_of(text, ",[")))),
        operations_loops_sum(ascii, len(ascii), 0),
    )


def operations_leads_to(text: str, other: str) -> tuple[str, ...]:
    links: tuple[OperationsBranch, ...] = (
        OperationsBranch(
            text=text, twigs=(OperationsBranch(text="one"), OperationsBranch(text="two"))
        ),
        OperationsBranch(text="one", twigs=(OperationsBranch(text=other),)),
        OperationsBranch(
            text=other,
            twigs=(
                OperationsBranch(text="two"),
                OperationsBranch(text=text),
                OperationsBranch(text="three"),
            ),
        ),
        OperationsBranch(
            text="three", twigs=(OperationsBranch(text="one"), OperationsBranch(text="end"))
        ),
    )
    return operations_loops_below(links, 1000, (), (text,))


def read_operations_tree(at: Place) -> OperationsTree:
    match at.kind("none", "Tree", "list", "named"):
        case "none":
            at.only("kind")
            return OperationsTreeNone()
        case "Tree":
            at.only("kind", "left", "right")
            return OperationsTreeTree(
                left=at.field("left", read_operations_tree),
                right=at.field("right", read_operations_tree),
            )
        case "list":
            at.only("kind", "items")
            return OperationsTreeList(items=at.field("items", items(read_operations_tree)))
        case "named":
            at.only("kind", "type", "self")
            return OperationsTreeNamed(
                type=at.field("type", text), self=at.field("self", option(read_operations_tree))
            )
    unreachable()


def write_operations_tree(value: OperationsTree) -> dict[str, object]:
    match value:
        case OperationsTreeNone():
            return {"kind": "none"}
        case OperationsTreeTree():
            return {
                "kind": "Tree",
                "left": write_operations_tree(value.left),
                "right": write_operations_tree(value.right),
            }
        case OperationsTreeList():
            return {"kind": "list", "items": [write_operations_tree(x) for x in value.items]}
        case OperationsTreeNamed():
            return {
                "kind": "named",
                "type": value.type,
                "self": None if value.self is None else write_operations_tree(value.self),
            }


def read_operations_branch(at: Place) -> OperationsBranch:
    at.only("text", "twigs", "best")
    return OperationsBranch(
        text=at.field_or("text", text, "leaf"),
        twigs=at.field_or("twigs", items(read_operations_branch), ()),
        best=at.field_or("best", option(read_operations_branch), None),
    )


def write_operations_branch(value: OperationsBranch) -> dict[str, object]:
    return {
        "text": value.text,
        "twigs": [write_operations_branch(x) for x in value.twigs],
        "best": None if value.best is None else write_operations_branch(value.best),
    }


def read_operations_answered(at: Place) -> OperationsAnswered:
    at.only("data", "more", "last")
    return OperationsAnswered(
        data=at.field("data", read_json),
        more=at.field_or("more", items(read_json), (JsonObj(fields=(("a", JsonNum(text="1")),)),)),
        last=at.field_or("last", option(read_json), None),
    )


def write_operations_answered(value: OperationsAnswered) -> dict[str, object]:
    return {
        "data": write_json(value.data),
        "more": [write_json(x) for x in value.more],
        "last": None if value.last is None else write_json(value.last),
    }
