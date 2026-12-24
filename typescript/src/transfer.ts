/*
 * Transfers a phone call to a person. An act with `away: true` returns a transfer, and the phone integration dials the
 * number. As JSON, it's `{ "transfer": { "to": "+1…" } }`, so a tool that runs on another server can return one too.
 */

export interface TransferOptions {
  /** The number to call, with its country code, such as "+15551234567". */
  readonly to: string;
  /** How many seconds it rings. Defaults to 20. */
  readonly ring?: number;
  /** Said to whoever picks up, before the caller is connected. The caller doesn't hear it. */
  readonly announce?: string;
  /** Whoever picks up has to press 1 to take the call. Without this, a voicemail that picks up counts as having taken the
   * call. If you give a text, it replaces "Press 1 to take the call." */
  readonly accept?: boolean | string;
  /** The number that's shown on their phone. Defaults to the caller's number. Any other number has to be one that you own or
   * that Twilio has verified. */
  readonly callerId?: string;
}

export interface Transfer {
  readonly transfer: TransferOptions;
}

/** Transfers a call to another number. Return it from an act with `away: true`: `do: () => transfer({ to: "+15551234567" })`.
 * The act is done when someone has taken the call. If nobody does, it counts as a `no`, and the agent continues with the
 * caller. */
export const transfer = (options: TransferOptions): Transfer => ({ transfer: options });

/** @internal */
export const isTransfer = (x: unknown): x is Transfer => {
  if (typeof x !== "object" || x === null || !("transfer" in x)) return false;
  const { transfer } = x;
  return typeof transfer === "object" && transfer !== null && "to" in transfer && typeof transfer.to === "string";
};
