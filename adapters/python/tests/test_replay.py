from __future__ import annotations

import gzip
import json
import re
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from dataclasses import is_dataclass
from pathlib import Path

from decorum_ai import _core, _place
from decorum_ai._place import Place, parse
from replay import Different, Tally, replay

RECORDINGS = Path(__file__).resolve().parents[3] / "conformance"


def stored(name: str) -> str:
    return gzip.decompress((RECORDINGS / name).read_bytes()).decode()


def replay_on_small_stack(name: str) -> Tally:
    """Everything has to work with 256 KB of the stack. One of the operations is a step with 2,000 moves."""
    before = threading.stack_size(256 << 10)
    try:
        with ThreadPoolExecutor(1) as thread:
            return thread.submit(replay, stored(name).split("\n")).result()
    finally:
        threading.stack_size(before)


class Replay(unittest.TestCase):
    def test_operations(self) -> None:
        done = replay_on_small_stack("operations.jsonl.gz")
        self.assertGreater(done.calls, 5000)
        self.assertGreater(done.reads, 5000)

    def test_traces(self) -> None:
        self.assertGreater(replay_on_small_stack("traces.jsonl.gz").steps, 1000)

    def test_texts(self) -> None:
        """What the core does with texts, JSON, days, languages and kinds of values."""
        self.assertGreater(replay_on_small_stack("texts.jsonl.gz").calls, 5000)

    def test_defaults(self) -> None:
        """The defaults of the classes are the ones that the readers have, which the recordings check."""

        def snake(name: str) -> str:
            return re.sub("([A-Z])", r"_\1", name).lower().strip("_")

        checked = set()
        for line in filter(None, stored("operations.jsonl.gz").split("\n")):
            entry = json.loads(line)
            if entry["kind"] != "read" or "error" in entry:
                continue
            given = parse(entry["json"])
            read = getattr(_core, f"read_{snake(entry['type'])}", None)
            # `Json` stands for any JSON, so the names in there aren't fields of a class.
            if (
                not read
                or not isinstance(given, dict)
                or "kind" in given
                or entry["type"] == "Json"
            ):
                continue
            value = read(Place(given, entry["type"]))
            self.assertTrue(is_dataclass(value))
            fields = {snake(name): getattr(value, snake(name)) for name in given}
            self.assertEqual(type(value)(**fields), value)
            checked.add(entry["type"])
        self.assertGreater(len(checked), 25)

    def test_what_is_no_json(self) -> None:
        for text in ["NaN", "[1, -Infinity]", "1e400", "[" * 100_000 + "]" * 100_000, "", "[1] 2"]:
            with self.subTest(text[:9]), self.assertRaises(ValueError):
                parse(text)

    def test_pairs_and_numbers(self) -> None:
        """No type of the core has a pair, and the recordings only have a few numbers that aren't whole."""
        two = _place.pair(_place.text, _place.natural)
        self.assertEqual(two(Place(["a", 1], "x")), ("a", 1))
        for value, why in [
            (["a", "b"], "x[1]: expected a whole number from 0 to 9007199254740991"),
            (["a"], "x: expected a list with two items"),
            (["a", 1, 2], "x: expected a list with two items"),
            ("ab", "x: expected a list with two items"),
        ]:
            with self.subTest(why), self.assertRaises(ValueError) as error:
                two(Place(value, "x"))
            self.assertEqual(str(error.exception), why)
        numbers = [_place.number(written) for written in ["12", "-0.5", "1e3", "1e+21"]]
        self.assertEqual(numbers, [12, -0.5, 1000, 10**21])

    def test_mistakes_are_noticed(self) -> None:
        """If the replay didn't notice differences, the tests above would be worth nothing."""
        traces, operations = stored("traces.jsonl.gz"), stored("operations.jsonl.gz")
        for text, right, wrong, where in [
            (traces, '"pending":false', '"pending":true', "pending"),
            (traces, '"missing":[]', '"missing":["day"]', "missing"),
            (traces, '"problems":[]', '"problems":["a problem"]', "problems"),
            (traces, '"over":false', '"over":true', "state.over"),
            (operations, '"value":true', '"value":false', "value"),
            (operations, '"value":true', '"value":1', "value"),
            (operations, 'is missing"', 'is there"', "is missing"),
        ]:
            with self.subTest(wrong):
                self.assertIn(right, text)
                with self.assertRaisesRegex(Different, where):
                    replay(text.replace(right, wrong, 1).split("\n"))


if __name__ == "__main__":
    unittest.main()
