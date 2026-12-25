import assert from "node:assert/strict";
import { test } from "node:test";
import { readTwiml } from "../examples/22-phone-line/twilio/twiml.ts";
import { signed, twiml } from "../src/twilio/index.ts";

// The example from the documentation of Twilio: https://www.twilio.com/docs/usage/webhooks/webhooks-security
const example = {
  url: "https://mycompany.com/myapp.php?foo=1&bar=2",
  signature: "RSOYDt4T1cUTdK1PDd93/VVr8B8=",
  form: new URLSearchParams({ To: "+18005551212", From: "+14158675309", Digits: "1234", Caller: "+14158675309", CallSid: "CA1234567890ABCDE" }),
};

test("a request is only accepted if the signature is valid for exactly this request", async () => {
  assert.equal(await signed(example, "12345"), true);
  assert.equal(await signed({ ...example, url: `${example.url}#rc=3` }, "12345"), true, "Twilio does not sign what follows a #");
  assert.equal(await signed(example, ["67890", "12345"]), true, "there are two tokens while one is being replaced");
  for (const [parts, token] of [
    [example, "67890"], [example, []], [example, ""], [{ ...example, signature: undefined }, "12345"], [{ ...example, signature: "" }, ""],
    [{ ...example, url: "https://mycompany.com/myapp.php?foo=1" }, "12345"], [{ url: example.url, signature: example.signature }, "12345"],
    [{ ...example, form: new URLSearchParams([...example.form, ["Digits", "5"]]) }, "12345"],
  ] as const) assert.equal(await signed(parts, token), false);
});

test("the TwiML is well-formed and keeps the text, whatever characters it contains", () => {
  const nasty = `"Tom" & 'Ann' <b>\n\u0000\u001b😀\ud83d</Say>`;
  const clean = `"Tom" & 'Ann' <b>\n😀</Say>`;
  const document = twiml.response(
    twiml.say(nasty, { voice: nasty }),
    twiml.connect({ url: "wss://example.com/?a=1&b=2", action: "/next", greeting: nasty, hints: ["Mill Road", "a, b", " "], parameters: { [nasty]: nasty } }),
  );
  const [say, connect] = readTwiml(document);
  assert.deepEqual([say!.text, say!.attributes["voice"]], [clean, clean]);
  const [relay] = connect!.children;
  assert.deepEqual([relay!.attributes["url"], relay!.attributes["welcomeGreeting"], relay!.attributes["hints"]], ["wss://example.com/?a=1&b=2", clean, "Mill Road,a  b"]);
  assert.deepEqual(relay!.children[0]!.attributes, { name: clean, value: clean });
});

test("every verb is written the way Twilio expects it", () => {
  const xml = (...verbs: Parameters<typeof twiml.response>) => twiml.response(...verbs).replace(/^.*?<Response\/?>|<\/Response>$/g, "");
  assert.equal(xml(), "");
  assert.equal(xml(twiml.pause(2), twiml.hangup()), '<Pause length="2"/><Hangup/>');
  assert.equal(xml(twiml.reject()), "<Reject/>");
  assert.equal(xml(twiml.reject(true)), '<Reject reason="busy"/>');
  assert.equal(xml(twiml.dial({ to: "+15550123", action: "/next", screen: "/screen", limit: 60 })),
    '<Dial action="/next" answerOnBridge="true" timeout="20" timeLimit="60"><Number url="/screen">+15550123</Number></Dial>');
  assert.equal(xml(twiml.record({ action: "/done", done: "/recording#rc=3" })),
    '<Record action="/done" recordingStatusCallback="/recording#rc=3" maxLength="120" playBeep="true" trim="trim-silence"/>');
  const gather = '<Gather input="dtmf" numDigits="1" action="/screen"><Say>Press 1.</Say></Gather>';
  assert.equal(xml(twiml.whisper({ announce: "A caller.", accept: { prompt: "Press 1.", action: "/screen" } })), `<Say>A caller.</Say>${gather}${gather}<Hangup/>`);
});

test("a call can start in any language, and has the settings of the others", () => {
  const relay = (languages?: twiml.Language[]) => readTwiml(twiml.response(twiml.connect({ url: "wss://x", action: "/", ...(languages && { languages }) })))[0]!.children[0]!;
  assert.equal(relay().attributes["language"], "en-US");
  const voice = { ttsProvider: "ElevenLabs", voice: "abc", transcriptionProvider: "Deepgram", speechModel: "nova-3-general" } as const;
  const two = relay([{ code: "de-DE", ...voice }, { code: "en-GB", voice: "def" }]);
  assert.deepEqual([two.attributes["language"], two.attributes["voice"], two.attributes["speechModel"]], ["de-DE", "abc", "nova-3-general"]);
  assert.deepEqual(two.children.map(({ name, attributes }) => [name, attributes]), [["Language", { code: "en-GB", voice: "def" }]]);
  const multi = relay([{ code: "multi", ...voice }]).attributes;
  assert.deepEqual([multi["language"], multi["ttsLanguage"], multi["transcriptionLanguage"]], [undefined, "multi", "multi"]);
  const { ttsProvider, transcriptionProvider } = relay([{ code: "multi" }]).attributes;
  assert.deepEqual([ttsProvider, transcriptionProvider], ["ElevenLabs", "Deepgram"], "no other provider supports it");
});
