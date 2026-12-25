/* The cases in `conformance/chat.jsonl.gz`. Each one is about something that a chat has to decide. */
import { type Received, type Reply, type Say, site, Stage, Visitor } from "./stage.ts";
import type { Bytes, Happening, Json } from "./world.ts";

export type Case = readonly [name: string, about: string, run: (stage: Stage) => Promise<unknown>];

/* What the model and the application do in these cases. */

const note = (say: string, note?: unknown): Say => ({ say, ...(note !== undefined && { note }) });
export const booking = (): Say[] => [
  note("Let me see.", { want: "join" }),
  note("Which one would you like?", { asked: ["chosen"] }),
  note("Friday it is. What is your name?", { facts: [{ fact: "chosen", value: "Friday at 6 PM", quote: "Friday at 6 PM" }], asked: ["name"] }),
  note("Thank you, Kim.", { facts: [{ fact: "name", value: "Kim", quote: "Kim" }] }),
];
const choices = (...texts: (string | Json)[]) => () => ({ choices: texts.map((text) => ({ value: typeof text === "string" ? text : Object.values(text)[0], text })) });
export const classes = choices("Monday at 9 AM", "Friday at 6 PM");
const hm = (n: number): Say[] => Array.from({ length: n }, () => note("Hm."));
const ok = (kind: string, more: Json = {}): Happening => ({ kind, ...more });
const failed = (error: string): Happening => ({ kind: "failed", error });
const after = (ms: number, answer: Happening): Reply => ({ after: ms, answer });

const post = (stage: Stage, path: string, body?: Bytes, headers: Record<string, string> = {}, more: Json = {}): Promise<Received> =>
  stage.request(path, { method: "POST", ...(body !== undefined && { body }), headers, ...more });

/** Goes on until the question of the studio is open. */
export async function upToTheQuestion(visitor: Visitor): Promise<void> {
  for (const text of ["I'd like to join a class", "Friday at 6 PM", "Kim"]) await visitor.say(text);
  if (visitor.asked === 0) throw new Error("nothing is being asked");
}

/** Answers the questions about the store in a way of its own, and leaves the others alone. */
const storing = (answer: (question: Json, usual: () => Happening, nth: number) => Reply | null, kinds = ["append"]) => {
  let nth = 0;
  return { answer: (question: Json, usual: () => Happening) => (kinds.includes(question["kind"]) ? answer(question, usual, nth++) : null) };
};

export const cases: Case[] = [
  /* Whole conversations. */

  ["a complete chat", "Choices, a question, a button and an end. Afterwards, the ended chat can still be read, and it's removed from memory after five minutes.", async (stage) => {
    await stage.server("studio", {}, { script: [...booking(), { say: "" }], tools: { classes } });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    await visitor.look();
    await upToTheQuestion(visitor);
    const id = visitor.asked;
    await visitor.post("press", { id, yes: true });
    await visitor.post("press", { id, yes: true });
    await visitor.post("press", { id, yes: false });
    await stage.pass(31_000);
    await visitor.post("end");
    await visitor.say("One more thing");
    await visitor.post("messages", { text: "Kim", key: "k3" });
    await visitor.post("press", { id: 99, yes: true });
    await visitor.post("heard", { id: 13 });
    await visitor.post("end");
    await visitor.listen(0);
    await visitor.listen(30);
    await visitor.listen(32);
    await stage.pass(301_000);
    await visitor.listen(31);
    await visitor.say("Hello?");
    await stage.pass(301_000);
  }],

  ["a yes in words", "It counts if the question has been seen. A second model reads the reply, and what the first one says in the meantime is dropped.", async (stage) => {
    await stage.server("studio", { reader: true }, { script: [...booking(), note("Great!"), { say: "" }], tools: { classes } });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    await upToTheQuestion(visitor);
    await visitor.post("heard", { id: visitor.asked });
    await visitor.say("yes", { seen: visitor.asked });
    await stage.pass(1000);
  }],

  ["a yes to a question that wasn't seen", "The user began to write before the question appeared, so the words don't count and it's asked again.", async (stage) => {
    await stage.server("studio", {}, { script: [...booking(), note("Sure?"), note("Good.")], tools: { classes } });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    await upToTheQuestion(visitor);
    await visitor.say("yes", { seen: 1 });
    await stage.pass(1000);
    await visitor.post("press", { id: visitor.asked, yes: false });
    await stage.pass(1000);
  }],

  ["a button that words can't replace", "The question comes with `button: true`. A yes in words isn't enough.", async (stage) => {
    await stage.server("desk", {}, {
      script: [note("", { want: "leave", facts: [{ fact: "message", value: "I love the new tea.", quote: "I love the new tea" }] }), note("Please use the button."), note("Bye."), note("")],
    });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    await visitor.say("Tell the team that I love the new tea.");
    await visitor.look();
    await visitor.say("yes", { seen: visitor.asked });
    await visitor.post("press", { id: visitor.asked, yes: true });
    await stage.pass(1000);
  }],

  ["a reply in small pieces", "The model needs time, so a filler comes in between, and two utterances are open at once. The user presses the button before the question is complete.", async (stage) => {
    await stage.server("studio", {}, {
      script: [
        { say: "Let me see what there is.", note: { want: "join" }, after: 5000, pause: 700, pieces: 14 },
        { say: "There are two classes this week. One is on Monday and one is on Friday. Which one would you like?", note: { asked: ["chosen"] }, after: 500, pause: 700, pieces: 14 },
        { say: "Fine.", note: { facts: [{ fact: "chosen", value: "Friday", quote: "Friday" }, { fact: "name", value: "Kim", quote: "Kim" }] }, after: 100, pause: 300, pieces: 20 },
        { say: "", after: 12_000 },
      ],
      tools: { classes },
    });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    await visitor.look();
    await visitor.say("What do you have?");
    await stage.pass(8000);
    await visitor.look();
    await stage.pass(12_000);
    await visitor.say("Friday, my name is Kim");
    await stage.until(() => visitor.asked !== 0);
    await visitor.post("press", { id: visitor.asked, yes: true });
    await stage.pass(20_000);
  }],

  ["heard before it's complete", "A program reports an utterance while the agent is still writing it. It gets its `close` at the usual time.", async (stage) => {
    await stage.server("hello", {}, { script: [{ say: "First this. Then that. And the rest.", pieces: 12, pause: 1000 }] });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    await visitor.say("Hi");
    for (let i = 0; i < 3; i++) {
      await stage.pass(1000);
      await visitor.post("heard", { id: 3 });
    }
    await stage.pass(5000);
  }],

  ["interrupting", "The user writes again while the agent is still answering, so the first answer stops and gets a `close`.", async (stage) => {
    await stage.server("studio", {}, {
      script: [{ say: "One thing. And another thing. And one more.", pause: 500, pieces: 12 }, { say: "All right. Go on.", after: 300, pause: 200, pieces: 9 }, note("Yes.")],
      tools: { classes },
    });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    await visitor.say("Tell me everything");
    await stage.pass(1100);
    await visitor.say("Stop");
    await visitor.post("heard", { id: 3 });
    await stage.pass(350);
    await visitor.say("Really");
    await stage.pass(5000);
  }],

  /* Opening a chat. */

  ["opening: bodies", "What a page can send to open a chat, and what's wrong with it.", async (stage) => {
    await stage.server("hello");
    const bodies: (Bytes | undefined)[] = [
      undefined, "", "{}", " \r\n\t{ } ", '{"language":"en"}', '{"language":""}', '{"metadata":{"page":"/tea","visits":[1,2.5,null,true],"ü":"\\u00fc"}}', '{"metadata":null}',
      '{"metadata":"a","metadata":"b"}', '{"something":"else"}', '{"given":{"customer":1}}', '{"given":{}}', '{"given":[]}', '{"given":null}', '{"given":"x"}',
      '{"language":5}', '{"language":null}', '{"given":1,"language":2}', "{", "nope", "{} {}", "{'a':1}", '{"a":1,}', '{"a":01}', '{"a":"\t"}', "\u00a0{}", "[]", "null", "5", '"text"', "true", " ",
      // Things that each language reads in its own way.
      '{"metadata":[1e400,-1e400,-0,1.0,9007199254740993,0.1,1e21,1e-7,123456789012345678901234567890]}', '{"metadata":{"b":1,"a":2,"10":3,"2":4}}', '{"language":"en","language":5}', '{"metadata":{"__proto__":{"a":1}}}', '{"__proto__":{"language":5}}',
      '{"metadata":"\\ud800"}', '{"metadata":"\\udf75\\ud83c"}', '{"metadata":{"\\ud800":1}}', `{"language":${"[".repeat(300)}${"]".repeat(300)}}`, `{"language":${"[".repeat(10_000)}${"]".repeat(10_000)}}`, "[".repeat(300), "NaN", "-", "1.", '{"a":.5}', '{"a":1}//',
    ];
    for (const body of bodies) await post(stage, "/chat", body);
  }],

  ["opening: bytes", "A mark at the start is skipped, wrong bytes become U+FFFD, and a letter that isn't complete at the end is dropped without a word.", async (stage) => {
    await stage.server("hello");
    const hex = (text: string): Bytes => ({ hex: Buffer.from(text, "latin1").toString("hex") });
    for (const body of ["\u{feff}{}", hex('{"metadata":"\xc3\xbc \xff \xe2\x82 \xed\xa0\x80"}'), hex("{}\xc3"), hex("{}\xc3("), hex("{}\xf0\x9f\x98"), hex('{"metadata":"a\0b"}'), '{"metadata":"\u{1f375} tea"}', '{"metadata":"\\ud83c\\udf75"}'] as Bytes[]) await post(stage, "/chat", body);
  }],

  ["opening: size", "The limit counts bytes. The body is refused as soon as it's over the limit, even if it isn't complete.", async (stage) => {
    await stage.server("hello", { limits: { body: 20 } });
    await post(stage, "/chat", '{"metadata":"12345"}');
    await post(stage, "/chat", '{"metadata":"123456"}');
    await post(stage, "/chat", '{"metadata":"\u00fc\u00fc!"}');
    await post(stage, "/chat", '{"metadata":"\u00fc\u00fc\u00fc"}');
    await post(stage, "/chat", "nonsense that is too long");
    const parts = async (...all: ({ part: Bytes } | { error: string } | { end: true })[]) => {
      const got = await post(stage, "/chat", "in parts");
      for (const part of all) {
        await stage.world.give("s1", { kind: "body", r: got.r, ...part }, stage.now + 10);
        await stage.pass();
      }
    };
    await parts({ part: '{"metadata":"' }, { part: { hex: "c3" } }, { part: { hex: "bc" } }, { part: '"}' }, { end: true });
    await parts({ part: '{"metadata":"' }, { part: "12345678" }, { part: '"}' }, { end: true });
    await parts({ part: "{" }, { error: "the connection broke" });
    await parts({ end: true });
  }],

  ["opening: the default limits", "32,768 bytes for a request, and 4,000 characters for a message.", async (stage) => {
    await stage.server("hello", {}, { script: hm(1) });
    const visitor = await Visitor.open(stage);
    const long = (n: number) => ({ text: "x".repeat(n), key: "long" });
    await visitor.post("messages", long(4001));
    await visitor.post("messages", long(4000));
    await post(stage, "/chat", `{"metadata":"${"x".repeat(32_753)}"}`);
    await post(stage, "/chat", `{"x":"${"x".repeat(32_761)}"}`);
  }],

  ["opening: what `start` returns", "It sees what the page has sent, and decides how the chat begins.", async (stage) => {
    const starts: Json[] = [
      { start: {} },
      { start: { given: { customer: "kim" }, metadata: { user: 7 } } },
      { start: { language: "en", metadata: null } },
      { start: { given: { customer: null, nobody: 1, orders: 2 }, without: ["orders", "nothing"], opening: "Welcome back, Kim." } },
      { start: { today: "2027-01-05T18:30" } },
      { start: { timeZone: "Asia/Tokyo" } },
      { start: { today: "tomorrow" } },
      { start: { timeZone: "Mars/Olympus" } },
      { start: { given: { plan: { value: 3, text: "the big plan" } } } },
      { response: { status: 401, headers: [["content-type", "application/json"], ["x-why", "session"]], body: '{"error":{"code":"sign_in","message":"Sign in first."}}' } },
      { response: { status: 302, headers: [["location", "https://shop.example/login"]] } },
      { response: { status: 200, headers: [["content-type", "text/plain;charset=UTF-8"]], body: "Closed today." } },
      { refusal: { status: 423, code: "locked", message: "Not now.", headers: { "retry-after": "60" } } },
      { start: null },
    ];
    const bodies: Json[] = [{ given: { customer: "x" }, metadata: 5, language: "en" }, {}, { language: "es" }];
    let nth = 0;
    await stage.server("desk", { origins: ["https://friend.example"] }, {
      start: () => starts[nth++]!,
      answer: (question) => (question["kind"] === "start" && nth >= starts.length ? after(700, failed("the shop's database is down")) : null),
    });
    for (let i = 0; i <= starts.length; i++) await post(stage, "/chat", JSON.stringify(bodies[i % 3]), i % 4 === 1 ? { origin: "https://friend.example" } : {});
    await stage.pass(1000);
    await stage.pass(400_000);
  }],

  ["opening: a language", "The page asks for one, `start` can decide on another, and an unknown one becomes the first.", async (stage) => {
    const starts: Json[] = [{}, { language: "en" }, { language: "es" }, { language: "tlh" }, { language: null }];
    let nth = 0;
    await stage.server("clinic", {}, { start: () => ({ start: starts[nth++] ?? {} }) });
    for (const language of ["es-MX", "es", "en", "es", "es", undefined, "Spanish", "espa\u00f1ol", " ES_mx ", "fr"]) await Visitor.open(stage, language === undefined ? {} : { language });
  }],

  ["opening: the store fails", "Without the store there's no chat. If the first entries can't be stored, the page is told to try again, and the next try opens another chat.", async (stage) => {
    let nth = 0;
    await stage.server("hello", {}, storing((_, usual) => {
      nth++;
      if (nth === 1) return after(20, failed("there's already a chat with this id"));
      if (nth === 2) return after(8000, usual());
      if (nth === 3) return after(3000, usual());
      if (nth === 4) return { answer: ok("created") };
      if (nth === 5) return { answer: ok("appended", { ok: false }) };
      if (nth === 6) return { answer: ok("created") };
      return { answer: failed("the disk is full") };
    }, ["create", "append", "load"]));
    for (const wait of [100, 12_000, 100, 10_000]) {
      await post(stage, "/chat", "{}");
      await stage.pass(wait);
    }
  }],

  ["opening: two at once", "Everything takes time, and each page gets its own chat.", async (stage) => {
    await stage.server("hello", {}, {
      start: ({ opening }) => ({ start: { metadata: opening.metadata } }),
      answer: (question, usual) => (question["kind"] === "start" ? after(question["opening"].metadata === 1 ? 300 : 100, usual()) : question["kind"] === "sign" ? after(50, usual()) : null),
    });
    await stage.request("/chat", { method: "POST", body: '{"metadata":1}', wait: false });
    await stage.request("/chat", { method: "POST", body: '{"metadata":2}', wait: false });
    await stage.pass(1000);
  }],

  /* Who may use it. */

  ["origins", "Pages from the same host and from the listed sites are allowed. The answer to a preflight request is always 204 if the site may use the chat.", async (stage) => {
    await stage.server("hello", { origins: ["https://friend.example", "https://slash.example/", "null."] });
    await stage.server("hello", { origins: ["*"] }, {}, "s2");
    const from = (origin: string | undefined, { method = "POST", host, who = "s1", path = "/chat" }: { method?: string; host?: string; who?: string; path?: string } = {}) =>
      stage.request(path, { method, headers: { ...(origin !== undefined && { origin }), ...(host !== undefined && { host }) }, who });
    await from(site);
    await from("https://friend.example");
    await from("http://shop.example");
    for (const origin of ["https://stranger.example", "https://friend.example:8443", "https://FRIEND.example", "https://slash.example", "https://slash.example/", "null", "", "shop.example", "::", "https://shop.example.evil.example", "https://friend.example, https://friend.example"]) await from(origin, { path: "/nowhere" });
    await from("https://shop.example", { host: "shop.example" });
    await from("https://www.shop.example", { host: "www.shop.example", path: "/nowhere" });
    await from("https://shop.example", { host: "SHOP.example", path: "/nowhere" });
    await from("https://shop.example:443", { host: "shop.example", path: "/nowhere" });
    await from("https://shop.example", { host: "shop.example:443", path: "/nowhere" });
    await from("http://localhost:3000", { host: "localhost:3000", path: "/nowhere" });
    await from("http://localhost:3000", { host: "localhost:3001", path: "/nowhere" });
    for (const origin of [undefined, site, "https://friend.example", "https://stranger.example"]) await from(origin, { method: "OPTIONS" });
    await from("https://friend.example", { method: "OPTIONS", path: "/nowhere/at/all" });
    await from("https://friend.example", { method: "PUT" });
    await from("https://stranger.example", { who: "s2" });
    await from("null", { who: "s2", path: "/nowhere" });
    await from("https://stranger.example", { who: "s2", method: "OPTIONS", path: "/chat/1/stream" });
  }],

  ["addresses and methods", "What's under the path of the chat, and what isn't.", async (stage) => {
    await stage.server("hello");
    const id = "0123456789abcdef0123456789abcdef";
    const ask = (method: string, path: string) => stage.request(path, { method });
    for (const path of ["/", "/chat/", "/Chat", "/chats", "/chat/x", `/chat/${id}`, `/chat/${id}/`, `/chat/${id}/nothing`, `/chat/${id}/messages/`, `/chat/${id}/messages/1`, `/chat//messages`,
      `/chat/${"a".repeat(65)}/end`, "/chat/a-b/end", "/chat/a%62/end", `/chat/${id}/toString`, `/chat/${id}/__proto__`, `/chat/${id}/Stream`, `/chatx/${id}/end`, `/x/chat/${id}/end`]) await ask("POST", path);
    for (const [method, path] of [["GET", "/chat"], ["PUT", "/chat"], ["DELETE", "/chat"], ["HEAD", "/chat"], ["PATCH", "/chat"], ["POST", `/chat/${id}/stream`], ["GET", `/chat/${id}/messages`], ["DELETE", `/chat/${id}/end`], ["HEAD", `/chat/${id}/stream`],
      ["GET", "/chats"], ["PUT", "/chat/"], ["GET", `/chat/${id}/nothing`], ["DELETE", `/chat/${id}/nothing`], ["GET", `/chat/${id}`]] as const) await ask(method, path);
    await ask("POST", `/chat/${"a".repeat(64)}/end`);
    await ask("GET", "/chat/A/stream");
    await ask("POST", "/chat?x=1#there");
  }],

  ["other paths", "A path with several parts, a slash at the end, and none at all.", async (stage) => {
    for (const [i, path] of ["/support/chat", "/", "/chat/", ""].entries()) {
      const who = `s${i + 1}`;
      await stage.server("hello", { path }, {}, who);
      await post(stage, path || "/", "{}", {}, { who });
      const headers = { authorization: `Bearer ${stage.tokenFor("x")}` };
      for (const under of [`${path}/x/end`, `${path}x/end`, "/chat/x/end"]) await post(stage, under, "{}", headers, { who });
    }
  }],

  ["tokens", "A token that's fine, and all kinds that aren't. The new secret signs, and the old one still counts.", async (stage) => {
    await stage.server("hello", { secrets: ["n3w", "s3cret"] });
    const visitor = await Visitor.open(stage);
    const other = await Visitor.open(stage);
    const { id, token } = visitor;
    const tried = async (authorization: string | undefined, path = `/chat/${id}/heard`) => post(stage, path, '{"id":0}', authorization === undefined ? {} : { authorization });
    const [text, signature] = token.split(".") as [string, string];
    const old = stage.tokenFor(id);
    for (const authorization of [
      undefined, "", "Bearer", "Bearer ", `Bearer ${token}`, `bearer ${token}`, `BEARER ${token}`, `Bearer  ${token}`, ` Bearer ${token} `, `Bearer ${token} x`, `Token ${token}`, token,
      `Bearer ${token}, Bearer ${token}`, `Bearer ${other.token}`, `Bearer ${old}`, `Bearer ${stage.tokenFor(id, { secret: "0ther" })}`, `Bearer ${stage.tokenFor("0")}`,
      `Bearer ${token}x`, `Bearer ${token.slice(0, -1)}`, `Bearer ${token.slice(4)}`, "Bearer dct_", "Bearer dct_.", `Bearer ${text}`, `Bearer ${text}.`, `Bearer ${text}.${signature}.more`,
      `Bearer ${text}.${signature}=`, `Bearer ${text}.${signature}==`, `Bearer ${text}x.${signature}`, `Bearer ${text}.\u00fc`, `Bearer ${text}.*`, "Bearer dct_e30.e30",
    ]) await tried(authorization);
    // The last letter of a signature has two bits that mean nothing.
    const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    const at = letters.indexOf(signature.at(-1)!);
    await tried(`Bearer ${text}.${signature.slice(0, -1)}${letters[at ^ 1]}`);
    await tried(`Bearer ${text}.${signature.slice(0, -1)}${letters[at ^ 4]}`);
    // The usual alphabet of base64 is accepted too.
    await tried(`Bearer ${text}.${signature.replaceAll("-", "+").replaceAll("_", "/")}`);
    // Tokens with a valid signature and something else inside.
    for (const payload of ["{", "null", "5", "{}", { c: id }, { e: 9e9 }, { c: id, e: "9000000000" }, { c: id, e: 9e9, more: 1 }, { c: 5, e: 9e9 }, { c: id, e: null }, { c: id, e: true }]) await tried(`Bearer ${stage.tokenFor(id, { payload })}`);
    await post(stage, `/chat/${id}/nothing`, "{", {});
    await post(stage, `/chat/${id}/messages`, "{", {});
  }],

  ["a token expires", "It's valid for 24 hours, up to the second.", async (stage) => {
    await stage.server("hello", { idle: 3_600_000 });
    await stage.pass(999);
    const visitor = await Visitor.open(stage);
    await stage.pass(86_399_000);
    await visitor.post("heard", { id: 0 });
    await stage.pass(1);
    await visitor.post("heard", { id: 0 });
    await visitor.listen();
  }],

  ["authorize", "It's called for every request to a chat, after the body has been read and the chat has been found.", async (stage) => {
    const answers: (Reply | boolean)[] = [true, false, after(200, ok("authorized", { ok: true })), { answer: failed("no session") }, true, false, true, { answer: ok("authorized", { ok: null }) }];
    await stage.server("hello", {}, {
      start: ({ opening }) => ({ start: { metadata: opening.metadata } }), authorize: () => true, script: hm(2),
      answer: (question, usual) => {
        if (question["kind"] !== "authorize") return null;
        const next = answers.shift();
        return typeof next === "object" ? next : { answer: { ...usual(), ok: next ?? true } };
      },
    });
    const visitor = await Visitor.open(stage, { metadata: { user: 2 } });
    await visitor.listen();
    await visitor.say("Hi");
    await visitor.say("Hi again");
    await stage.pass(300);
    await visitor.say("And again");
    await visitor.post("messages", "{");
    await visitor.post("messages", "[]");
    await visitor.post("messages", {});
    await visitor.post("heard", { id: 0 });
    await visitor.listen(0);
    await visitor.post("end");
    const plain = await Visitor.open(stage);
    await plain.post("heard", { id: 1 }); // `authorize` has returned nothing.
    await plain.post("end");
  }],

  /* What a page can do. */

  ["messages: fields", "Each field is checked before anything happens.", async (stage) => {
    await stage.server("hello", { limits: { message: 10, perMinute: 100 } }, { script: hm(40) });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    const bodies: (Json | string)[] = [
      {}, { text: "Hi" }, { key: "a" }, { text: "", key: "a" }, { text: " \n\t\u00a0\u3000\ufeff\u2028", key: "a" }, { text: 5, key: "a" }, { text: ["Hi"], key: "a" }, { text: "Hi", key: "" }, { text: "Hi", key: 7 }, { text: "Hi", key: " " },
      { text: "12345678901", key: "a" }, { text: "12345678901", key: "" }, { text: "Hi", key: "k".repeat(101) }, { text: "Hi", key: "a", seen: -1 }, { text: "Hi", key: "a", seen: 1.5 }, { text: "Hi", key: "a", seen: "1" }, { text: "Hi", key: "a", seen: null },
      '{"text":"Hi","key":"a","seen":9007199254740992}', '{"text":"Hi","key":"a","seen":1e999}',
      { text: "1234567890", key: "b" }, { text: "Hi", key: "k".repeat(100), seen: 0 }, { text: "\u200b", key: "c", seen: 1 }, { text: "  Hi  ", key: " d ", seen: 99 }, { text: "Hi\nyou", key: "e", more: true },
      '{"text":"Hi","key":"f","seen":9007199254740991}', '{"text":"Hi","key":"g","seen":1.0}', '{"text":"Hi","key":"h","seen":2e0}', '{"text":"Hi","key":"i","seen":-0}', { text: "\ud83c\udf75!", key: "j" }, { text: "a\ud800b", key: "\udfff" },
    ];
    for (const body of bodies) await visitor.post("messages", body);
  }],

  ["messages: what counts as empty", "The spaces of Unicode do. U+0085, control characters and invisible letters don't, although some languages take them for spaces.", async (stage) => {
    await stage.server("silent", { limits: { perMinute: 100 } }, { script: hm(9) });
    const visitor = await Visitor.open(stage);
    for (const code of [0x9, 0xb, 0xc, 0x20, 0x1680, 0x2000, 0x2005, 0x200a, 0x2028, 0x2029, 0x202f, 0x205f, 0x85, 0x1c, 0x1f, 0x180e, 0x2060]) await visitor.post("messages", { text: String.fromCharCode(code), key: `${code}` });
  }],

  ["messages: how the length is counted", "In JavaScript, a letter outside the first 65,536 counts as two.", async (stage) => {
    await stage.server("hello", { limits: { message: 4 } }, { script: hm(4) });
    const visitor = await Visitor.open(stage);
    await visitor.post("messages", { text: "\u{1f375}\u{1f375}", key: "1" });
    await visitor.post("messages", { text: "\u{1f375}\u{1f375}\u{1f375}", key: "2" });
    await visitor.post("messages", { text: "Hi", key: "\u{1f375}".repeat(50) });
    await visitor.post("messages", { text: "Hi", key: "\u{1f375}".repeat(51) });
  }],

  ["press, heard, language and end: fields", "What's wrong with them, and what makes no difference.", async (stage) => {
    await stage.server("clinic", { limits: { perMinute: 100 } }, { script: hm(3) });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    for (const body of [{}, { id: 1 }, { yes: true }, { id: "1", yes: true }, { id: 1, yes: "true" }, { id: 1, yes: 1 }, { id: -1, yes: true }, { id: 0, yes: true }, { id: 1, yes: true }, { id: 1, yes: false }]) await visitor.post("press", body);
    for (const body of [{}, { id: null }, { id: 0.5 }, { id: 0 }, { id: 99 }, { id: 1 }, { id: 1 }]) await visitor.post("heard", body);
    for (const language of [undefined, "", " ", 5, "fr", "x".repeat(101), "en", "es-MX", "Spanish", "en_US", " EN ", "Spanisch", "e", "esp"]) await visitor.post("language", { language });
    await visitor.post("end", "[]");
    await visitor.post("end", "{");
    await visitor.post("end", { anything: 1 });
    await visitor.post("language", { language: "en" });
    await visitor.post("language", { language: "es" });
    await stage.pass(40_000);
  }],

  ["the same message twice", "The key decides. The second one is answered like the first, even at the same moment and after the end.", async (stage) => {
    await stage.server("hello", { limits: { perMinute: 1 } }, { script: hm(2) });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    await visitor.post("messages", { text: "Hi", key: "a" }, false);
    await visitor.post("messages", { text: "Hi", key: "a" }, false);
    await stage.pass();
    await visitor.post("messages", { text: "Something else", key: "a" });
    await visitor.post("messages", { text: "Hi", key: "b" });
    await visitor.post("end");
    await visitor.post("messages", { text: "Hi", key: "a" });
    await visitor.post("messages", { text: "Hi", key: "b" });
  }],

  ["too many messages", "The log counts, and the answer says how many seconds to wait. A message drops out exactly one minute later.", async (stage) => {
    await stage.server("hello", { limits: { perMinute: 2 } }, { script: hm(9) });
    const visitor = await Visitor.open(stage);
    await visitor.say("?");
    await stage.pass(400);
    await visitor.say("two");
    await stage.pass(1);
    await visitor.say("three");
    await stage.pass(59_598);
    await visitor.say("three, 59,999 ms after the first");
    await stage.pass(1);
    await visitor.say("three, one minute after the first");
    await visitor.say("four");
    await stage.pass(399);
    await visitor.say("four");
    await stage.pass(1);
    await visitor.say("four");
    await visitor.say("five");
  }],

  ["the default for messages per minute", "20 messages.", async (stage) => {
    await stage.server("silent");
    const visitor = await Visitor.open(stage);
    for (let i = 0; i < 21; i++) await visitor.say(`${i}`, {}, false);
    await stage.pass();
  }],

  ["changes of language count as messages", "So does the language at the start of the chat, and one that the model has noted.", async (stage) => {
    await stage.server("clinic", { limits: { perMinute: 4 } }, { script: [note("Claro.", { language: "es" }), note("Sure.")] });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    await visitor.say("Hablemos espa\u00f1ol");
    await visitor.post("language", { language: "es" });
    await visitor.post("language", { language: "en" });
    await visitor.post("language", { language: "es" });
    await visitor.say("Hi");
    for (const language of ["fr", "en", "es"]) await visitor.post("language", { language });
  }],

  ["another server allows fewer messages", "There are more messages in the last minute than it allows. The wait is until all but one of them are too old.", async (stage) => {
    await stage.server("silent", {}, { script: hm(9) });
    await stage.server("silent", { limits: { perMinute: 2 } }, { script: hm(9) }, "s2");
    const visitor = await Visitor.open(stage);
    for (const text of ["one", "two", "three", "four"]) {
      await visitor.say(text);
      await stage.pass(10_000);
    }
    visitor.who = "s2";
    await visitor.say("five");
    await stage.pass(49_999);
    await visitor.say("five");
    await stage.pass(1);
    await visitor.say("five");
  }],

  ["too many messages while `authorize` takes its time", "The limit goes by the time when `authorize` has answered.", async (stage) => {
    await stage.server("silent", { limits: { perMinute: 1 } }, { authorize: () => true, script: hm(9), answer: (question, usual) => (question["kind"] === "authorize" ? after(1500, usual()) : null) });
    const visitor = await Visitor.open(stage);
    await visitor.say("one");
    await stage.pass(60_000);
    await visitor.say("two");
    await stage.pass(1500);
    await visitor.say("three");
    await stage.pass(58_499);
    await visitor.say("four");
    await stage.pass(2000);
  }],

  ["no messages allowed", "With `perMinute: 0`, every message fails with a 500, because there's nothing to count from.", async (stage) => {
    await stage.server("hello", { limits: { perMinute: 0 } });
    const visitor = await Visitor.open(stage);
    await visitor.say("Hi");
    await visitor.post("heard", { id: 1 });
  }],

  ["an agent with one language", "It can't be changed.", async (stage) => {
    await stage.server("hello");
    const visitor = await Visitor.open(stage);
    await visitor.post("language", { language: "en" });
  }],

  ["changing the language in the middle", "Questions and lists that are open come again in the other language.", async (stage) => {
    await stage.server("clinic", {}, {
      script: [
        note("Sure.", { want: "book" }), note("Which time?", { asked: ["time"] }), note("\u00bfQu\u00e9 hora?", { asked: ["time"] }),
        note("Muy bien.", { facts: [{ fact: "time", value: "viernes a las 9:15", quote: "viernes" }, { fact: "name", value: "Ana", quote: "Ana" }] }), note("Good."), note(""),
      ],
      tools: { times: choices({ en: "Friday at 9:15", es: "viernes a las 9:15" }, { en: "Monday at 11:30", es: "lunes a las 11:30" }) },
    });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    await visitor.say("I need an appointment");
    await stage.pass(100);
    await visitor.post("language", { language: "es" });
    await stage.pass(100);
    await visitor.say("viernes, soy Ana");
    await stage.pass(100);
    await visitor.post("language", { language: "en" });
    await stage.pass(100);
    await visitor.post("press", { id: visitor.asked, yes: true });
    await stage.pass(100);
  }],

  /* Streams. */

  ["streams: where they begin", "The header counts more than the address. A number that's too high means the end.", async (stage) => {
    await stage.server("hello", {}, { script: hm(3) });
    const visitor = await Visitor.open(stage);
    await visitor.say("Hi");
    const open = async (after: string, header?: string) => {
      const got = await stage.request(`/chat/${visitor.id}/stream${after}`, { headers: { authorization: `Bearer ${visitor.token}`, ...(header !== undefined && { "last-event-id": header }) } });
      if (got.status === 200) await stage.gone(got);
    };
    for (const after of ["", "?after=0", "?after=3", "?after=99", "?after=", "?after=+2", "?after=%202%20", "?after=1e0", "?after=0x2", "?after=2.0", "?after=-0", "?after=1.5", "?after=-1", "?after=x", "?after=Infinity", "?after=1&after=5", "?After=3", "?after=9007199254740991", "?after=9007199254740992"]) await open(after);
    for (const header of ["", "0", "2", " 2 ", "3x", "-1", "2, 3"]) await open("?after=4", header);
    // It's only looked at once the chat has been found.
    for (const after of ["1", "x"]) await stage.request(`/chat/nobody/stream?after=${after}`, { headers: { authorization: `Bearer ${stage.tokenFor("nobody")}` } });
  }],

  ["streams: heartbeats and pages that leave", "A comment every 15 seconds for each stream, counted from its start. A page that has left gets nothing more, and two pages get the same events.", async (stage) => {
    await stage.server("hello", {}, { script: hm(3) });
    const visitor = await Visitor.open(stage);
    const other = new Visitor(stage, visitor);
    await visitor.listen();
    await stage.pass(5000);
    await other.listen();
    await stage.pass(26_000);
    await visitor.say("Hi");
    await visitor.hangUp();
    await visitor.say("Hi again");
    await stage.pass(15_000);
    await visitor.listen();
    await visitor.say("Still here");
    await other.hangUp();
    await stage.pass(16_000);
  }],

  ["streams: a page that leaves early", "It disconnects while its chat is still being loaded, and while `authorize` is still running.", async (stage) => {
    await stage.server("hello", { idle: 1000 }, { authorize: () => true, answer: (question, usual) => (["load", "authorize"].includes(question["kind"]) ? after(200, usual()) : null) });
    const visitor = await Visitor.open(stage);
    await stage.pass(2000);
    await visitor.listen();
    await visitor.hangUp();
    await stage.pass(300);
    const message = await visitor.post("messages", { text: "Hi", key: "1" });
    await stage.pass(100);
    await stage.gone(message);
    await stage.pass(5000);
  }],

  ["events only appear once they're stored", "The store takes 400 ms. Meanwhile more happens, which is stored together afterwards, and the answers to the requests wait.", async (stage) => {
    await stage.server("studio", {}, { script: [...booking(), note("")], tools: { classes, join: () => ({ after: 100, answer: ok("returned", { answer: {} }) }) }, answer: (question, usual) => (question["kind"] === "append" ? after(400, usual()) : null) });
    const visitor = await stage.request("/chat", { method: "POST", body: "{}" }).then(async (got) => {
      await stage.pass(1000);
      return new Visitor(stage, JSON.parse(got.body!) as Json);
    });
    await visitor.listen();
    await visitor.say("I'd like to join a class");
    await stage.pass(100);
    await visitor.post("heard", { id: 1 });
    await stage.pass(5000);
    await visitor.say("Friday at 6 PM");
    await stage.pass(5000);
    await visitor.say("Kim");
    await stage.pass(5000);
    await visitor.post("press", { id: visitor.asked, yes: true });
    await visitor.say("Did it work?");
    await stage.pass(5000);
  }],

  ["words that are cut off before they're stored", "The user writes again while the store is slow, so what the agent was about to say is never said.", async (stage) => {
    let slow = false;
    await stage.server("hello", {}, { script: [{ say: "First one. Second one. Third one.", pieces: 11, pause: 100 }, note("Fine.")], answer: (question, usual) => (question["kind"] === "append" ? { after: slow ? 1000 : 0, answer: usual() } : null) });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    await visitor.post("heard", { id: 1 });
    await visitor.say("Go on");
    slow = true;
    await stage.pass(150);
    await visitor.say("Stop");
    await stage.pass(5000);
  }],

  /* How a chat ends. */

  ["the agent says goodbye", "The reason is `done`, and the stream is closed after the last event.", async (stage) => {
    await stage.server("hello", {}, { script: [note("Goodbye.", { bye: "bye" })] });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    await visitor.say("That was all, bye.");
    await visitor.look();
    await stage.pass(60_000);
    await visitor.say("Oh, wait");
    await visitor.post("press", { id: 3, yes: true });
    await visitor.post("language", { language: "en" });
  }],

  ["the user says nothing", "The agent asks twice, says goodbye, and the reason is `quiet`.", async (stage) => {
    await stage.server("brief", {}, { script: [note("Sure."), note("Are you still there?"), note("Hello?"), note("Goodbye then.")] });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    await visitor.say("One moment.");
    for (let i = 0; i < 8; i++) {
      await visitor.look();
      await stage.pass(5000);
    }
  }],

  ["busy while something is looked up", "The user doesn't need it anymore, but they still have no answer, so the agent stays busy until it's there. After an answer, it isn't busy.", async (stage) => {
    const kind = (value: string): Json => ({ facts: [{ fact: "kind", value, quote: value }] });
    await stage.server("shelf", {}, {
      script: [
        note("Which kind?", { want: "order", asked: ["kind"] }), note(""), note("Green, good.", kind("green")), note("", { drop: ["order"] }), note("What else?"),
        note("Is green still fine?", { want: "order", asked: ["kind"] }), note(""), note("Black, good.", kind("black")), note("All right.", { drop: ["order"] }),
      ],
      tools: { teas: () => after(3000, ok("returned", { answer: choices("Sencha", "Matcha")() })), sizes: choices("50 grams", "100 grams") },
    });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    for (const text of ["Tea, please", "green", "Forget it", "Tea, please", "black", "Forget it"]) {
      await visitor.say(text);
      await stage.pass(text === "Forget it" ? 10_000 : 100);
    }
  }],

  ["an agent that doesn't ask twice", "It hangs up after the first silence, with `quiet`. After a goodbye, the reason is still `done`.", async (stage) => {
    await stage.server("curt", {}, { script: [note("Goodbye.", { bye: "bye" }), note("Sure."), note("Goodbye then.")] });
    for (const text of ["That was all, bye.", "One moment."]) {
      const visitor = await Visitor.open(stage);
      await visitor.listen();
      await visitor.say(text);
      await visitor.look();
      await stage.pass(10_000);
      await visitor.look();
      await stage.pass(5000);
    }
  }],

  ["two lists at once", "A page shows the one that the agent has just asked about, or otherwise the first one that's open.", async (stage) => {
    const fact = (name: string, value: string): Json => ({ fact: name, value, quote: value });
    await stage.server("shelf", {}, {
      script: [
        note("Which kind?", { want: "order", asked: ["kind"] }), note(""), note("Green, good.", { facts: [fact("kind", "green")] }), note("How large?", { asked: ["size"] }),
        note("And which tea?", { facts: [fact("size", "50 grams")], asked: ["tea"] }), note("All right, no tea.", { drop: ["order"] }), note("Hm."), note("Hm."),
      ],
      tools: { teas: choices("Sencha", "Matcha"), sizes: choices("50 grams", "100 grams") },
    });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    for (const text of ["Tea, please", "green", "50 grams", "Forget it", "Hm"]) {
      await visitor.say(text);
      await stage.pass(1000);
    }
    await stage.pass(10_000);
  }],

  ["a question and a list at once", "The user is asked for a yes and then wants something else first. There's a list for that, but it isn't shown as long as the question is.", async (stage) => {
    await stage.server("counter", {}, {
      script: [note("Of course.", { want: ["leave", "join"], facts: [{ fact: "message", value: "I love the tea", quote: "I love the tea" }] }), note("Let me see.", { want: ["join", "leave"] }), note("Hm."), note("Hm.")],
      tools: { classes },
    });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    await visitor.say("Tell them I love the tea, and I'd like to join a class");
    await visitor.say("The class first, please");
    await stage.pass(1000);
    await visitor.look();
    await stage.pass(1000);
  }],

  ["a list without entries", "There's nothing to pick, so the page isn't told about the list.", async (stage) => {
    await stage.server("shelf", {}, {
      script: [note("Let me see.", { want: "order", facts: [{ fact: "kind", value: "green", quote: "green" }] }), note("There's no green tea today."), note("Hm.")],
      tools: { teas: choices(), sizes: choices("50 grams", "100 grams") },
    });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    await visitor.say("Some green tea, please");
    await stage.pass(1000);
    await visitor.say("Oh");
    await stage.pass(1000);
  }],

  ["the user leaves while the agent is still working", "They get `end` with `gone` at once. What they agreed to is still done, and the chat stays in memory until then.", async (stage) => {
    await stage.server("studio", { idle: 2000 }, {
      script: [...booking(), note("Good."), note("")], read: () => after(3000, ok("reading", { reading: "yes" })),
      tools: { classes, join: () => after(5000, ok("returned", { answer: {} })) },
    });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    await upToTheQuestion(visitor);
    await visitor.look();
    await visitor.say("yes", { seen: visitor.asked });
    await visitor.post("end");
    await visitor.post("press", { id: visitor.asked, yes: true });
    await stage.pass(20_000);
    await visitor.listen(0);
  }],

  ["a person takes over", "The last event is `person`, and `handoff` is called once, after the log has been stored. An error in it changes nothing.", async (stage) => {
    await stage.server("desk", { handoff: "throws" }, {
      start: () => ({ start: { metadata: "page 3" } }), script: [note("I'll get someone.", { human: true })],
      answer: (question, usual) => (question["kind"] === "append" ? after(50, usual()) : null),
    });
    const got = await stage.request("/chat", { method: "POST", body: "{}" });
    await stage.pass(100);
    const visitor = new Visitor(stage, JSON.parse(got.body!) as Json);
    await visitor.listen();
    await visitor.say("A person, please");
    await stage.pass(1000);
    await visitor.look();
    await stage.pass(1000);
    await visitor.say("Hello?");
    await stage.pass(400_000);
    await visitor.listen(0);
  }],

  ["a person takes over without `handoff`", "The page gets the same event, and nobody is called.", async (stage) => {
    await stage.server("desk", { handoff: false }, { start: () => ({ start: {} }), script: [note("I'll get someone.", { human: true })] });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    await visitor.say("A person, please");
    await visitor.look();
    await stage.pass(1000);
  }],

  ["the application ended it", "A log with a `finish` from another program. The reason is `limit`.", async (stage) => {
    await stage.server("hello", {}, { script: hm(1) });
    const visitor = await Visitor.open(stage);
    await visitor.say("Hi");
    await stage.stop();
    const kept = stage.store.get(visitor.id)!;
    kept.log.push({ time: stage.now, event: { kind: "finish", text: "Our time is up." } });
    await stage.server("hello", {}, {}, "s2");
    const again = new Visitor(stage, visitor, "s2");
    await again.listen();
    await again.say("Hello?");
  }],

  /* When something fails. */

  ["the model fails", "It can't be reached, declines to answer, never answers, or has nothing to say.", async (stage) => {
    await stage.server("brief", {}, { script: [{ fail: true }, { fail: true }, { say: "I was", fail: true }, { decline: true }, { never: true }, { never: true }, { say: "" }, { say: "" }, note("Fine.")] });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    for (const text of ["one", "two", "three", "four", "five"]) {
      await visitor.say(text);
      await stage.pass(12_000);
    }
  }],

  ["the functions of the application fail", "One throws, one says no, and one takes longer than it may.", async (stage) => {
    let nth = 0;
    await stage.server("studio", {}, {
      script: [...booking(), ...hm(9)],
      tools: { classes: () => (nth++ === 0 ? { answer: failed("the calendar is down") } : classes()), join: () => after(200, ok("returned", { answer: { no: { reason: "the class is full", say: "That one is full.", stale: ["classes"] } } })) },
    });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    await upToTheQuestion(visitor);
    await visitor.post("press", { id: visitor.asked, yes: true });
    await stage.pass(3000);
  }],

  ["the store fails for a moment", "It's tried again after 50, 100 and 200 ms, up to one second, for five seconds. Before each new try, the chat looks whether the entries have arrived after all.", async (stage) => {
    let nth = 0;
    await stage.server("hello", {}, { script: hm(9), ...storing((_, usual) => {
      nth++;
      const written = (): Reply => { usual(); return { answer: failed("the connection broke") }; };
      switch (nth) {
        case 2: case 8: return { answer: failed("the disk is full") };
        case 3: return { answer: usual() }; // It has looked, and nothing has arrived.
        case 4: return { answer: usual() };
        case 5: return written();
        case 6: return { answer: failed("still broken") };
        default: return { answer: usual() };
      }
    }, ["append", "load"]) });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    for (const text of ["one", "two", "three"]) {
      await visitor.say(text);
      await stage.pass(3000);
    }
  }],

  ["the last attempt to store something", "It begins at the latest five seconds after the first one. The first store needs 450 ms for its error, and the second one 451.", async (stage) => {
    for (const [i, ms] of [450, 451].entries()) {
      let broken = false;
      await stage.server("hello", {}, { script: hm(9), ...storing((_, usual, nth) => (nth === 0 ? { answer: usual() } : broken ? { answer: failed("the disk is full") } : ((broken = true), after(ms, failed("the disk is full"))))) }, `s${i + 1}`);
      const visitor = await Visitor.open(stage, {}, `s${i + 1}`);
      await visitor.say("Hi");
      await stage.pass(10_000);
    }
  }],

  ["the store fails for good", "After five seconds, the request gets a 503, the stream is closed, and the chat leaves this server. The next request loads it again, and what wasn't stored never happened.", async (stage) => {
    let down = false;
    await stage.server("studio", {}, { script: [...booking(), ...booking(), note("")], tools: { classes }, ...storing((_, usual) => (down ? after(10, failed("the disk is full")) : { answer: usual() }), ["append", "load"]) });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    await upToTheQuestion(visitor);
    down = true;
    const id = visitor.asked;
    await visitor.post("press", { id, yes: true });
    await stage.pass(1000);
    await visitor.say("Did it work?");
    await visitor.post("heard", { id: 0 });
    await stage.pass(5000);
    await visitor.post("press", { id, yes: true });
    await visitor.listen();
    down = false;
    await stage.pass(1000);
    await visitor.listen();
    await visitor.post("press", { id, yes: true });
    await stage.pass(1000);
  }],

  ["the store is slow", "A single attempt can take as long as it wants. If it fails after more than five seconds, there's no second one.", async (stage) => {
    let nth = 0;
    await stage.server("hello", { idle: 10_000 }, { script: hm(9), ...storing((_, usual) => {
      nth++;
      if (nth === 2) return after(30_000, usual());
      if (nth === 6) return after(6000, failed("too slow"));
      return { answer: usual() };
    }) });
    const visitor = await Visitor.open(stage);
    await visitor.say("one");
    await stage.pass(40_000);
    await visitor.listen(0);
    await visitor.say("two");
    await visitor.say("three");
    await stage.pass(20_000);
  }],

  ["the store is slower than the time that a chat stays", "The chat stays as long as something isn't stored, even if it's only one entry.", async (stage) => {
    await stage.server("hello", { idle: 10_000 }, storing((_, usual, nth) => (nth === 1 ? after(25_000, usual()) : { answer: usual() })));
    const visitor = await Visitor.open(stage);
    await visitor.post("heard", { id: 1 });
    await stage.pass(60_000);
  }],

  ["the store never answers", "The request never gets a response, and the chat stays in memory.", async (stage) => {
    let nth = 0;
    await stage.server("hello", { idle: 10_000 }, { script: hm(1), ...storing((_, usual) => (nth++ === 0 ? { answer: usual() } : undefined)) });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    await visitor.say("Hello?");
    await visitor.post("heard", { id: 1 });
    await stage.pass(100_000);
  }],

  ["the store gives back something else", "Keys in another order are the same entry. Another entry in the same place, or fewer entries, mean that another server has continued the chat.", async (stage) => {
    const backwards = (x: unknown): unknown => (Array.isArray(x) ? x.map(backwards) : typeof x === "object" && x !== null ? Object.fromEntries(Object.entries(x).reverse().map(([name, value]) => [name, backwards(value)])) : x);
    for (const [i, change] of [
      (log: Json[]) => log.map(backwards) as Json[],
      (log: Json[]) => log.map((entry, at) => (at === log.length - 1 ? { ...entry, time: entry["time"] + 1 } : entry)),
      (log: Json[]) => [...log, { time: stage.now, event: { kind: "tick" } }],
      (log: Json[]) => log.slice(0, 1),
      () => undefined,
    ].entries()) {
      const who = `s${i + 1}`;
      let nth = 0;
      await stage.server("hello", {}, { script: hm(2), ...storing((_, usual) => {
        nth++;
        if (nth === 2) {
          usual();
          return { answer: failed("the connection broke") };
        }
        if (nth !== 3) return { answer: usual() };
        const { stored } = usual() as Json;
        const log = change(stored.log);
        return { answer: ok("loaded", log && { stored: { ...stored, log } }) };
      }, ["append", "load"]) }, who);
      const visitor = await Visitor.open(stage, {}, who);
      await visitor.listen();
      await visitor.say("Hi");
      await stage.pass(200);
    }
  }],

  ["loading fails", "The request gets a 500, and the next one tries again. A chat that doesn't exist, or has no entries, is a 404. One with a single entry is continued.", async (stage) => {
    await stage.server("hello");
    const visitor = await Visitor.open(stage);
    await stage.stop();
    let nth = 0;
    const first = ({ stored: { about, log } }: Happening): Reply => ({ answer: ok("loaded", { stored: { about, log: log.slice(0, 1) } }) });
    await stage.server("hello", {}, storing((_, usual) => [
      { answer: failed("no connection") }, { answer: ok("loaded") }, { answer: ok("loaded", { stored: { about: { agent: "?" }, log: [] } }) }, first(usual()),
    ][nth++] ?? { answer: usual() }, ["load"]), "s2");
    const again = new Visitor(stage, visitor, "s2");
    for (let i = 0; i < 4; i++) await again.post("heard", { id: 0 });
    await stage.pass();
  }],

  ["two requests while a chat is being loaded", "They share one load. If it fails, both fail.", async (stage) => {
    await stage.server("hello");
    const visitor = await Visitor.open(stage);
    await stage.stop();
    let nth = 0;
    await stage.server("hello", {}, { script: hm(2), ...storing((_, usual) => after(500, nth++ === 0 ? failed("no connection") : usual()), ["load"]) }, "s2");
    const again = new Visitor(stage, visitor, "s2");
    for (let i = 0; i < 2; i++) {
      await again.listen();
      await again.say("Hi", { key: "1" });
      await stage.pass(600);
    }
  }],

  ["the agent has changed", "Chats of the old one can't go on.", async (stage) => {
    await stage.server("hello");
    const visitor = await Visitor.open(stage);
    await stage.stop();
    await stage.server("silent", {}, {}, "s2");
    const again = new Visitor(stage, visitor, "s2");
    await again.listen();
    await again.post("heard", { id: 0 });
    await stage.tell(1, visitor.id, "customer", "kim", "s2");
  }],

  ["a server without a secret", "It doesn't start.", async (stage) => {
    for (const secrets of ["", [], ["s3cret", ""]]) await stage.server("hello", { secrets });
  }],

  ["errors without `onError`", "They go to the console.", async (stage) => {
    await stage.server("hello", { onError: false }, storing(() => ({ answer: failed("the disk is full") }), ["create"]));
    await post(stage, "/chat", "{}");
  }],

  /* Memory, restarts and several servers. */

  ["idle", "A chat leaves the memory when nobody has been connected or done anything for a minute. When the user is back, it's loaded and goes on.", async (stage) => {
    await stage.server("studio", { idle: 60_000 }, { script: [...booking()], tools: { classes } });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    await stage.pass(300_000);
    await visitor.post("heard", { id: 0 });
    await visitor.hangUp();
    await stage.pass(59_000);
    await visitor.post("heard", { id: 0 });
    await stage.pass(2000);
    await visitor.say("I'd like to join a class");
    await stage.pass(59_999);
    await visitor.post("heard", { id: 5 });
    await stage.pass(59_999);
    await visitor.listen();
    await visitor.hangUp();
    await stage.pass(61_000);
    await visitor.listen();
    await stage.pass(5000);
  }],

  ["idle while something is still running", "It stays until the model and the application have answered, or would have had to.", async (stage) => {
    await stage.server("studio", { idle: 1000 }, { script: [{ say: "Let me see.", note: { want: "join" }, after: 4000 }, note("Which one?")], tools: { classes: () => after(5000, ok("returned", { answer: classes() })) } });
    const visitor = await Visitor.open(stage);
    await visitor.say("I'd like to join a class");
    await stage.pass(20_000);
    await visitor.listen();
  }],

  ["idle at the moment when a function runs out of time", "The function never answers, and both times are the same.", async (stage) => {
    await stage.server("studio", { idle: 30_000 }, { script: [note("Let me see.", { want: "join" }), note("That didn't work.")], tools: { classes: () => undefined } });
    const visitor = await Visitor.open(stage);
    await visitor.say("I'd like to join a class");
    await stage.pass(100_000);
  }],

  ["idle in the middle of a request", "`authorize` takes longer than the chat stays in memory, so the message gets a 503, and a stream is closed again right after its events.", async (stage) => {
    await stage.server("hello", { idle: 1000 }, { authorize: () => true, script: hm(2), answer: (question, usual) => (question["kind"] === "authorize" ? after(1500, usual()) : null) });
    const visitor = await Visitor.open(stage);
    await visitor.say("Hi");
    await visitor.listen();
    await stage.pass(2000);
    await visitor.say("Hi");
    await stage.pass(2000);
  }],

  ["an act that waits until its line was seen", "It isn't started after the chat has left the memory.", async (stage) => {
    await stage.server("switchboard", { idle: 30_000 }, { script: [note("", { want: "connect" }), ...hm(5)], tools: { connect: () => ({}) } });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    await visitor.say("Can I talk to the owner?");
    await visitor.hangUp();
    await stage.pass(200_000);
    await visitor.listen();
  }],

  ["an act that begins when its line was seen", "The user is connected to somebody else for a while, and then comes back. That leaves an empty message in the log, which doesn't count for the limit.", async (stage) => {
    await stage.server("switchboard", { limits: { perMinute: 2 } }, { script: [note("", { want: "connect" }), note("Welcome back.")], tools: { connect: () => after(8000, ok("returned", { answer: { value: "they talked" } })) } });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    await visitor.say("Can I talk to the owner?");
    await stage.pass(100);
    await visitor.look();
    await stage.pass(20_000);
    await visitor.say("Thanks");
    await visitor.say("That was quick");
  }],

  ["another server continues", "It gives the page the same events with the same numbers. The first server only notices when it wants to store something.", async (stage) => {
    await stage.server("studio", {}, { script: [...booking(), note("Hello!")], tools: { classes } });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    await upToTheQuestion(visitor);
    await visitor.look();
    await stage.server("studio", {}, { script: [note("")], tools: { classes } }, "s2");
    const same = new Visitor(stage, visitor, "s2");
    await same.listen();
    await same.post("press", { id: same.asked, yes: true });
    await visitor.say("Hello?");
    await visitor.listen();
  }],

  ...[false, true].map((again): Case => [
    `a crash during an act, ${again ? "with" : "without"} \`again\``, again ? "The act is run once more, with the same key." : "Nobody knows whether it was done, and the agent says so.", async (stage) => {
      const agent = again ? "steady" : "studio";
      await stage.server(agent, {}, { script: booking(), tools: { classes, join: () => undefined } });
      const visitor = await Visitor.open(stage);
      await visitor.listen();
      await upToTheQuestion(visitor);
      await visitor.post("press", { id: visitor.asked, yes: true });
      await stage.stop();
      await stage.server(agent, {}, { script: [note("I can't tell whether it went through."), note("")], tools: { classes } }, "s2");
      const same = new Visitor(stage, visitor, "s2");
      await same.listen(visitor.last);
      await stage.pass(1000);
    },
  ]),

  ["a crash while the agent is answering", "What was stored is kept. The unfinished answer is closed, and the new server asks the model again.", async (stage) => {
    await stage.server("studio", {}, { script: [{ say: "There are two. One is on Monday. The other one is on Friday.", pieces: 16, pause: 500 }], tools: { classes } });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    await visitor.say("What do you have?");
    await stage.pass(1200);
    await stage.stop();
    await stage.pass(30_000);
    await stage.server("studio", {}, { script: [note("As I said, Monday and Friday."), ...hm(2)], tools: { classes } }, "s2");
    const same = new Visitor(stage, visitor, "s2");
    await same.listen(visitor.last);
    await stage.pass(5000);
    await same.say("Thanks");
  }],

  ["settings that `start` has returned", "They're stored with the chat, so they still apply on another server.", async (stage) => {
    const start = () => ({ start: { opening: "Welcome back.", without: ["join"], given: {}, timeZone: "Asia/Tokyo", metadata: [1] } });
    await stage.server("studio", {}, { start, tools: { classes } });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    await stage.stop();
    await stage.server("studio", {}, { script: [note("", { want: "join" }), note("I can't do that.")], tools: { classes }, authorize: () => true }, "s2");
    const same = new Visitor(stage, visitor, "s2");
    await same.listen();
    await same.say("Can I join?");
    await stage.pass(100);
  }],

  /* Values from the application. */

  ["tell", "The application sets a value during a chat, on any server. It fails if the chat or the fact doesn't exist.", async (stage) => {
    const script = () => [note("", { want: "orders" }), note("Here they are."), note("Something else?")];
    const tools = { orders: ({ values }: Json) => ({ value: `orders of ${values.customer}` }) };
    await stage.server("desk", {}, { start: () => ({ start: { given: { plan: "small" } } }), script: script(), tools });
    await stage.server("desk", {}, { script: script(), tools }, "s2");
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    await stage.tell(1, visitor.id, "customer", "kim");
    await visitor.say("My orders?");
    await stage.tell(2, visitor.id, "customer", "sam", "s2");
    await stage.tell(3, visitor.id, "customer");
    await stage.tell(4, visitor.id, "plan", { value: 5, text: "the big one" });
    await stage.tell(5, visitor.id, "orders", "none");
    await stage.tell(6, visitor.id, "nothing", 1);
    await stage.tell(7, "nobody", "customer", "x");
  }],

  ["tell while another server has the chat", "It's tried once more on the chat from the store. If that fails too, the application gets the error.", async (stage) => {
    await stage.server("desk", {}, storing((_, usual, nth) => (![1, 4, 6].includes(nth) ? { answer: usual() } : { answer: ok("appended", { ok: false }) })));
    const visitor = await Visitor.open(stage);
    await stage.tell(1, visitor.id, "customer", "kim");
    await stage.tell(2, visitor.id, "customer", "sam");
    await stage.tell(3, visitor.id, "customer", "pat");
  }],

  /* Danger, and lines that have to be seen. */

  ["something dangerous", "The warning is said at once, next to the answer that's on its way. The check of a message can fail and is repeated.", async (stage) => {
    let nth = 0;
    await stage.server("guard", {}, {
      script: [{ say: "I'm here to help. What is it?", after: 800, pieces: 10, pause: 100 }, note("Are you outside?"), note("Good."), note("")],
      answer: (question, usual) => (question["kind"] !== "watch" ? null : ++nth < 3 ? { answer: failed("too busy") } : after(200, { ...usual(), shows: { gas: nth < 5 } })),
    });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    await visitor.say("It smells of gas in here");
    await stage.pass(10_000);
    await visitor.look();
    await visitor.say("Oh, that was the neighbour's garlic");
    await stage.pass(10_000);
  }],

  ["danger that's found after the user has left", "The check takes longer than the chat stays in memory, so it starts again when the chat is loaded. Then the chat waits for it, and the emergency team is told.", async (stage) => {
    await stage.server("guard", { idle: 1000 }, {
      script: [note("I see.")], tools: { alarm: () => ({}) },
      answer: (question) => (question["kind"] === "watch" ? after(8000, ok("sighting", { shows: { gas: true } })) : null),
    });
    const visitor = await Visitor.open(stage);
    await visitor.say("It smells of gas");
    await stage.pass(5000);
    await visitor.post("end");
    await stage.pass(20_000);
  }],

  ["a notice before a question", "The last line that a page reports counts for all the ones before it.", async (stage) => {
    await stage.server("guard", {}, { script: [note("Sure.", { want: "visit", facts: [{ fact: "day", value: "2027-01-08", quote: "January 8" }] }), note("")] });
    const visitor = await Visitor.open(stage);
    await visitor.listen();
    await visitor.say("Can somebody come on January 8?");
    await stage.pass(100);
    await visitor.look();
    await stage.pass(100);
    await visitor.look();
    await visitor.post("press", { id: visitor.asked, yes: true });
    await stage.pass(100);
  }],
];
