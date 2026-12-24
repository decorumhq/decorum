import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { WebSocket, WebSocketServer } from "ws";
import { readTwiml } from "../examples/22-phone-line/twilio/twiml.ts";
import { agent, ScriptedModel } from "../src/index.ts";
import { type Ended, phone, type PhoneHandler, type RelayMessage } from "../src/twilio/index.ts";
import { signatureOf } from "../src/twilio/signature.ts";

/* A call over a real network, with Node's HTTP server and the WebSockets of `ws`. */

/** The server from docs/build/phone.md. */
async function serve(handler: PhoneHandler) {
  const server = createServer(async (request, response) => {
    try {
      const { method = "GET", url, headers } = request;
      const answer = await handler(new Request(`http://localhost${url}`, {
        method, headers: headers as Record<string, string>, ...(method === "POST" && { body: request, duplex: "half" }),
      }));
      response.writeHead(answer.status, Object.fromEntries(answer.headers)).end(await answer.text());
    } catch {
      response.writeHead(400).end();
    }
  });
  new WebSocketServer({ server }).on("connection", handler.upgrade);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { port: (server.address() as AddressInfo).port, close: () => server.close() };
}

test("a call over HTTP and WebSockets", async () => {
  const url = "https://example.com/phone";
  const ended: Ended[] = [];
  const model = new ScriptedModel([{ say: "Goodbye.", note: { bye: "bye" } }]);
  const errors: unknown[] = [];
  const handler = phone(agent({ role: "You are a test.", opening: "Hello." }), {
    url, authToken: "secret", model, onEnd: (end) => void ended.push(end), onError: (error) => void errors.push(error),
  });
  const { port, close } = await serve(handler);
  assert.equal((await fetch(`http://127.0.0.1:${port}/phone/voice`)).status, 405);
  const post = async (address: string, fields: Record<string, string>) => {
    const form = new URLSearchParams({ CallSid: "CA1", From: "+15550100", To: "+15550199", ...fields });
    const { pathname, search } = new URL(address);
    const headers = { "x-twilio-signature": await signatureOf(address, form, "secret") };
    const response = await fetch(`http://127.0.0.1:${port}${pathname}${search}`, { method: "POST", body: form, headers });
    return readTwiml(await response.text());
  };

  const [connect] = await post(`${url}/voice`, { CallStatus: "ringing" });
  const [relay] = connect!.children;
  const socketUrl = relay!.attributes["url"]!;
  const socket = new WebSocket(socketUrl.replace("wss://example.com", `ws://127.0.0.1:${port}`), {
    headers: { "X-Twilio-Signature": await signatureOf(socketUrl, undefined, "secret") },
  });
  const said: string[] = [];
  const over = new Promise((resolve) => socket.on("message", (data) => {
    const message = JSON.parse(String(data)) as RelayMessage;
    if (message.type === "end") return resolve(message.handoffData);
    if (message.type !== "text" || message.token === "") return;
    said.push(message.token);
    socket.send(JSON.stringify({ type: "info", name: "tokensPlayed", value: message.token }));
    if (said.length === 1) socket.send(JSON.stringify({ type: "prompt", voicePrompt: "Bye", lang: "en-US", last: true }));
  }));
  await new Promise((resolve) => socket.on("open", resolve));
  socket.send(JSON.stringify({ type: "setup", callSid: "CA1", customParameters: { secret: relay!.children[0]!.attributes["value"] } }));

  assert.equal(await over, '{"reason":"done"}');
  socket.close();
  assert.deepEqual(said, ["Hello.", "Goodbye."]);
  assert.deepEqual((await post(connect!.attributes["action"]!, { SessionStatus: "ended", CallStatus: "in-progress" })).map(({ name }) => name), ["Hangup"]);
  await post(`${url}/status`, { CallStatus: "completed" });
  assert.deepEqual(ended.map(({ reason }) => reason), ["done"]);
  assert.deepEqual(errors, []);
  close();
});
