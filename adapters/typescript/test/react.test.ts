import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement, type ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { useConversation } from "../src/react.ts";

test("`useConversation` can render on a server, without sending requests", () => {
  let requests = 0;
  const Chat = (): ReactNode => {
    const { messages, status, asking, choices, send, press, client } = useConversation({ url: "/chat", fetch: async () => { requests++; throw new Error(); } });
    assert.deepEqual([typeof send, typeof press, client.id, asking, choices], ["function", "function", null, null, []]);
    return createElement("p", null, `${messages.length} messages, ${status}`);
  };
  assert.equal(renderToString(createElement(Chat)), "<p>0 messages, connecting</p>");
  assert.equal(requests, 0);
});
