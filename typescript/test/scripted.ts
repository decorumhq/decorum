import { ScriptedModel } from "../src/index.ts";

/** A scripted model that understands "Pay fifty", for the programs that the command line tests start. */
export default () => new ScriptedModel([
  { say: "Let me see.", note: { want: ["pay", "balance"], facts: [{ fact: "amount", value: "50", quote: "fifty" }] } },
  ...Array.from({ length: 9 }, () => ({ note: {} })),
], { read: () => "other" });
