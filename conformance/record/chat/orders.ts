/*
 * Requests that arrive at the same moment. The signatures are checked in the background, so the requests don't have to
 * continue in the order in which they came. These cases go through the possible orders, each with a chat of its own, and
 * `sound` checks what's the same in all of them.
 */
import { booking, type Case, classes, upToTheQuestion } from "./cases.ts";
import { eventsIn, Stage, Visitor } from "./stage.ts";
import type { Agent, Json } from "./world.ts";

/** All orders of the numbers below `n`. */
const orders = (n: number): number[][] =>
  n === 0 ? [[]] : orders(n - 1).flatMap((order) => Array.from({ length: n }, (_, place) => order.toSpliced(place, 0, n - 1)));

/** Sends some requests, and lets their signature checks end in this order. */
async function inOrder(stage: Stage, order: readonly number[], requests: readonly (() => Promise<unknown>)[], kind = "verify"): Promise<void> {
  stage.held.add(kind);
  for (const send of requests) await send();
  const left = order.map((_, i) => i);
  for (const which of order) {
    const place = left.indexOf(which);
    left.splice(place, 1);
    await stage.release(place);
  }
  stage.held.clear();
  while (stage.waiting.length > 0) await stage.release();
}

/**
 * What every chat guarantees, no matter what happens and in which order: a stream has no gaps, its events are the ones that
 * follow from the stored log, so they have the same numbers on every server, and a message that was accepted is in the log
 * exactly once.
 */
export function sound(stage: Stage, agents: ReadonlyMap<string, Agent>, feedOf: (spec: Json, log: readonly Json[]) => Json[]): void {
  // Some settings change the compiled agent. The recording has it then.
  const specs = new Map(stage.lines.flatMap(({ out }) => out).flatMap((o) => (o.kind === "talk" && o["spec"] !== undefined ? [[o["chat"] as string, o["spec"] as Json]] : [])));
  const feeds = new Map([...stage.store].map(([id, { about, log }]) => {
    const { spec } = [...agents.values()].find(({ version }) => version === about["agent"])!;
    return [id, feedOf(specs.get(id) ?? spec, log).map((event) => JSON.stringify(event))];
  }));
  const asked = new Map<string, Json>();
  const texts = new Map<string, string>();
  for (const { who, in: input, out } of stage.lines) {
    if (who.startsWith("p")) continue;
    if (input.kind === "request") asked.set(`${who} ${input["r"]}`, input);
    for (const { kind, r, status, text } of out as readonly Json[]) {
      const request = asked.get(`${who} ${r}`);
      if (kind === "write") texts.set(`${who} ${r}`, (texts.get(`${who} ${r}`) ?? "") + text);
      if (kind !== "respond" || status !== 202 || !request!["url"].endsWith("/messages")) continue;
      const { key } = JSON.parse(request!["body"]) as Json;
      const found = stage.store.get(request!["url"].split("/").at(-2))!.log.filter((entry) => entry["key"] === key);
      if (found.length !== 1) throw new Error(`the message ${key} was accepted, but is ${found.length} times in the log`);
    }
  }
  for (const [name, text] of texts) {
    const { url, headers } = asked.get(name) as Json;
    const { pathname, searchParams } = new URL(url);
    const feed = feeds.get(pathname.split("/").at(-2)!)!;
    const events = eventsIn(text);
    const after = Math.min(Number(Object.fromEntries(headers)["last-event-id"] ?? searchParams.get("after") ?? 0), (events[0]?.["n"] ?? Infinity) - 1);
    events.forEach((event, i) => {
      if (event["n"] !== after + i + 1) throw new Error(`${name}: event ${event["n"]} comes after ${after + i}`);
      if (JSON.stringify(event) !== feed[event["n"] - 1]) throw new Error(`${name}: ${JSON.stringify(event)} doesn't follow from the log, which says ${feed[event["n"] - 1]}`);
    });
  }
}

const script = () => Array.from({ length: 4 }, () => ({ say: "Fine." }));
const studio = { script: () => [...booking(), ...script()], tools: { classes } };

async function asking(stage: Stage): Promise<Visitor> {
  const visitor = await Visitor.open(stage);
  await visitor.listen();
  await upToTheQuestion(visitor);
  return visitor;
}

export const atOnce: Case[] = [
  ["at once: two messages", "Both orders. The log and the events have them in the order in which their signatures were checked. In the last two chats, only one message per minute is allowed, so the second one is refused.", async (stage) => {
    await stage.server("hello", {}, { script });
    await stage.server("hello", { limits: { perMinute: 1 } }, { script }, "s2");
    for (const who of ["s1", "s2"]) {
      for (const order of orders(2)) {
        const visitor = await Visitor.open(stage, {}, who);
        await visitor.listen();
        await inOrder(stage, order, ["one", "two"].map((text) => () => visitor.say(text)));
      }
    }
  }],

  ["at once: the same key", "The first one counts, and both are accepted.", async (stage) => {
    await stage.server("hello", {}, { script });
    for (const order of orders(2)) {
      const visitor = await Visitor.open(stage);
      await visitor.listen();
      await inOrder(stage, order, ["one", "two"].map((text) => () => visitor.post("messages", { text, key: "k" })));
    }
  }],

  ["at once: a message, a yes and an end", "All six orders. A message takes the question back until the agent has answered, so a yes that comes after it gets `not_asked`, and the question is asked again. After the end, the message gets `ended`.", async (stage) => {
    await stage.server("studio", {}, studio);
    for (const order of orders(3)) {
      const visitor = await asking(stage);
      const id = visitor.asked;
      await inOrder(stage, order, [() => visitor.say("Is it on the first floor?"), () => visitor.post("press", { id, yes: true }), () => visitor.post("end")]);
    }
  }],

  ["at once: heard, a yes in words and a no with the button", "All six orders. The words only count if the question was seen before.", async (stage) => {
    await stage.server("studio", {}, studio);
    for (const order of orders(3)) {
      const visitor = await asking(stage);
      const id = visitor.asked;
      await inOrder(stage, order, [() => visitor.post("heard", { id }), () => visitor.say("yes", { seen: id }), () => visitor.post("press", { id, yes: false })]);
    }
  }],

  ["at once: a stream and two messages", "All six orders. An event is either there when the stream begins or it comes later, and its number is the same.", async (stage) => {
    await stage.server("hello", {}, { script });
    for (const order of orders(3)) {
      const visitor = await Visitor.open(stage);
      await inOrder(stage, order, [() => visitor.listen(0), () => visitor.say("one"), () => visitor.say("two")]);
    }
  }],

  ["at once: `authorize` for two requests", "The one whose `authorize` answers first comes first.", async (stage) => {
    await stage.server("hello", {}, { script, authorize: () => true });
    for (const order of orders(2)) {
      const visitor = await Visitor.open(stage);
      await visitor.listen();
      await inOrder(stage, order, [() => visitor.say("one"), () => visitor.post("end")], "authorize");
    }
  }],

  ["at once: several messages while the store is writing", "What arrives in the meantime is written together afterwards. All of it is answered then.", async (stage) => {
    await stage.server("hello", {}, { script });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    stage.held.add("append");
    for (const text of ["one", "two", "three", "four"]) await visitor.say(text);
    await stage.request(`/chat/${visitor.id}/stream`, { headers: { authorization: `Bearer ${visitor.token}` } });
    await stage.release();
    await stage.release();
    stage.held.clear();
    while (stage.waiting.length > 0) await stage.release();
  }],

  ["at once: two servers write", "A server that loads a chat writes that it continues it, even if a page only wants the stream. Whoever writes first keeps the chat. The other one answers 503, closes its streams and drops what it had.", async (stage) => {
    await stage.server("hello", {}, { script });
    await stage.server("hello", {}, { script }, "s2");
    for (const order of orders(2)) {
      const one = await Visitor.open(stage);
      await one.listen();
      const other = new Visitor(stage, { id: one.id, token: one.token }, "s2");
      await inOrder(stage, order, [() => one.say("one"), () => other.listen(0)], "append");
      await other.post("messages", { text: "two", key: "other" });
      await one.listen();
      await one.say("three");
    }
  }],

  ["at once: one server loads while another one writes", "If it loads first, it gets the log without the new message. Then its own first write fails, and the next request loads the chat again.", async (stage) => {
    await stage.server("silent", {}, { script });
    await stage.server("silent", {}, { script }, "s2");
    for (const order of orders(2)) {
      const one = await Visitor.open(stage);
      const other = new Visitor(stage, { id: one.id, token: one.token }, "s2");
      stage.held.add("append");
      await inOrder(stage, order, [() => one.say("one"), () => other.listen(0)], "load");
      await other.post("messages", { text: "two", key: "other" });
      await other.listen();
    }
  }],
];
