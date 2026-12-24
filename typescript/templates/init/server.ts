import { serve } from "decorum-ai";
import { listen } from "decorum-ai/node";
import host from "./agent.ts";

/*
 * The server that Decorum Cloud calls: `npm start`. The cloud runs the conversations and calls your agent's functions here. Every
 * request has to be signed with your project's secret, so nobody else can call them.
 */

const { DECORUM_SIGNING_SECRET: secret, PORT: port = "8080" } = process.env;
if (!secret) {
  console.error("Set DECORUM_SIGNING_SECRET, for example in .env. You'll find it in your project's settings at https://app.decorumhq.com.");
  process.exit(1);
}

await listen(serve(host, { secret }), Number(port));
console.log(`Listening for Decorum Cloud on port ${port}.`);
