"""The tools of agent.json, using only the standard library: `DECORUM_SECRET=… python3 tools.py`.

The program that runs the conversation sends a signed POST request for every lookup and act. The body has the name of
the tool and the values it needs. The response is one of these, as JSON:

    {}                                              it's done
    {"value": …, "text": "…"}                       a value for the tools that need it, and how to say it
    {"choices": [{"value": …, "text": "…"}, …]}     a list to pick from
    {"no": "the reason"}                            it can't be done, and the agent can say why

Any status other than 200 means that something went wrong, and that there's no way to know whether it was done.
"""

import hashlib
import hmac
import json
import os
import time
import traceback
from datetime import date, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

SECRET = os.environ["DECORUM_SECRET"].encode()
MOST_BYTES = 1_000_000  # The most that a request can have. Otherwise a stranger could fill up our memory.

# A mock of the library's database.
LOANS = {
    "204417": [
        {"id": 1, "title": "Moby Dick", "due": "2026-12-28", "reserved": False},
        {"id": 2, "title": "The Art of Bread", "due": "2027-01-04", "reserved": True},
    ],
}
RENEWALS = {}  # The answer to each request, by its key.


def loans(values, call):
    books = LOANS.get(digits(values["card"]))
    if books is None:
        return {"no": "there is no card with that number"}
    return {"choices": [{"value": book, "text": book["title"]} for book in books]}


def renewable(values, call):
    # This is the book that the user picked from the list above, with all of its fields.
    if values["book"]["reserved"]:
        return {"no": "somebody else is waiting for that book"}
    return {"value": True}


def renew(values, call):
    # If the same request comes twice, it has the same key. It gets the same answer, and the book isn't renewed again.
    if call["key"] not in RENEWALS:
        due = date.fromisoformat(values["book"]["due"]) + timedelta(weeks=3)
        for book in LOANS[digits(values["card"])]:
            if book["id"] == values["book"]["id"]:
                book["due"] = due.isoformat()
        RENEWALS[call["key"]] = {"value": due.isoformat(), "text": f"{due:%A, %B} {due.day}"}
    return RENEWALS[call["key"]]


def digits(card):
    return "".join(filter(str.isdigit, card))


TOOLS = {"loans": loans, "renewable": renewable, "renew": renew}


def is_signed(header, body):
    """Whether the body was signed with our secret in the last five minutes.

    The header looks like `t=1767000000,v1=5f2c…`. While a secret is being replaced, it has a `v1` for the old and the new one."""
    parts = [part.partition("=") for part in header.split(",")]
    signed_at = next((value for name, _, value in parts if name == "t"), "")
    if not signed_at.isdecimal() or abs(int(time.time()) - int(signed_at)) > 300:
        return False
    expected = hmac.new(SECRET, signed_at.encode() + b"." + body, hashlib.sha256).hexdigest()
    return any(hmac.compare_digest(expected.encode(), value.encode()) for name, _, value in parts if name == "v1")


class Handler(BaseHTTPRequestHandler):
    timeout = 10  # Seconds. Clients that send nothing for this long are disconnected.

    def do_POST(self):
        length = self.headers.get("content-length", "")
        if not length.isdecimal() or int(length) > MOST_BYTES:
            return self.answer(413, {"error": f"send at most {MOST_BYTES} bytes, and say how many"})
        body = self.rfile.read(int(length))
        if not is_signed(self.headers.get("decorum-signature", ""), body):
            return self.answer(401, {"error": "the signature is not valid"})
        call = json.loads(body)
        tool = TOOLS.get(call["tool"])
        if tool is None:
            return self.answer(404, {"error": f"there is no tool called {call['tool']}"})
        try:
            status, content = 200, tool(call["values"], call)
        except Exception:
            traceback.print_exc()
            status, content = 500, {"error": "something went wrong"}
        self.answer(status, content)

    def answer(self, status, content):
        body = json.dumps(content).encode()
        self.send_response(status)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *_):
        """Logs nothing, because a log shouldn't contain what users have said."""


if __name__ == "__main__":
    server = ThreadingHTTPServer(("127.0.0.1", int(os.environ.get("PORT", 8766))), Handler)
    print(f"http://127.0.0.1:{server.server_port}", flush=True)
    server.serve_forever()
