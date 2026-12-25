"""Replays what Lean has recorded, and stops at the first difference. conformance/README.steps.md
describes the lines.

lake exe traces 7 400 80 | PYTHONPATH=src python3 tests/replay.py
"""

from __future__ import annotations

import json
import sys
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from typing import TypeVar

from decorum_ai._core import (
    Agent,
    State,
    agent_all_problems,
    missing,
    pending,
    read_agent,
    read_event,
    read_state,
    step,
    write_state,
)
from decorum_ai._place import Place, natural, parse
from generated.calls import CALLS, TYPES

A = TypeVar("A")


@dataclass
class Tally:
    steps: int = 0
    calls: int = 0
    reads: int = 0


class Different(Exception):
    """The first difference."""


def replay(lines: Iterable[str]) -> Tally:
    """`lines` may only be split at line feeds."""
    done = Tally()
    agent = Agent(role="", facts=())
    state = State()
    for number, line in enumerate(lines, 1):
        if not line.strip():
            continue
        try:
            entry = parse(line)
            assert isinstance(entry, dict)
            match entry["kind"]:
                case "call":
                    done.calls += 1
                    same(entry, "value", read(entry["args"], entry["name"], CALLS[entry["name"]]))
                case "read":
                    done.reads += 1
                    reading(entry)
                case "broken":
                    done.reads += 1
                    broken(str(entry["json"]))
                case "agent":
                    agent = read(entry["agent"], "agent", read_agent)
                    state = State()
                    same(entry, "problems", list(agent_all_problems(agent)))
                case "resume":
                    agent = read(entry["agent"], "agent", read_agent)
                case "step":
                    done.steps += 1
                    event = read(entry["event"], "event", read_event)
                    state = step(agent, read(entry["now"], "now", natural), event, state)
                    same(entry, "state", write_state(state))
                    same(entry, "missing", list(missing(agent, state)))
                    same(entry, "pending", pending(agent, state))
                    # Reading a state and writing it again changes nothing.
                    same(entry, "state", write_state(read(entry["state"], "state", read_state)))
                case kind:
                    raise Different(f"the kind {kind} is unknown")
        except Exception as error:
            raise Different(f"line {number}: {error!r}\nin {line[:3000]}") from error
    return done


def read(value: object, name: str, reads: Callable[[Place], A]) -> A:
    return reads(Place(value, name))


def reading(entry: dict[str, object]) -> None:
    name, text = str(entry["type"]), str(entry["json"])
    try:
        value = read(parse(text), name, TYPES[name])
    except ValueError as error:
        if str(error) != entry.get("error"):
            raise
        return
    if "error" in entry:
        raise Different(f"there's no error\n    Lean: {entry['error']}")
    same(entry, "value", value)


def broken(text: str) -> None:
    try:
        parse(text)
    except ValueError:
        return
    raise Different("this isn't JSON, but it was read")


def same(entry: dict[str, object], name: str, ours: object) -> None:
    # Goes through a text, so that only real JSON is the same.
    compare(entry[name], parse(json.dumps(ours, allow_nan=False)), name)


def compare(lean: object, ours: object, at: str) -> None:
    if isinstance(lean, dict) and isinstance(ours, dict) and lean.keys() == ours.keys():
        for name in lean:
            compare(lean[name], ours[name], f"{at}.{name}")
    elif isinstance(lean, list) and isinstance(ours, list) and len(lean) == len(ours):
        for index, (one, other) in enumerate(zip(lean, ours, strict=True)):
            compare(one, other, f"{at}[{index}]")
    # In Python, `True` is 1.
    elif isinstance(lean, bool) != isinstance(ours, bool) or lean != ours:
        raise Different(f"{at}\n    Lean:   {json.dumps(lean)}\n    Python: {json.dumps(ours)}")


def main() -> None:
    # Python also sees the end of a line in `\r`, but not with this.
    sys.stdin.reconfigure(encoding="utf-8", newline="\n")  # type: ignore[union-attr]
    done = replay(sys.stdin)
    if done == Tally():
        sys.exit("the input is empty")
    print(f"{done.steps} steps, {done.calls} calls and {done.reads} readings, all the same")


if __name__ == "__main__":
    try:
        main()
    except Different as difference:
        sys.exit(str(difference))
