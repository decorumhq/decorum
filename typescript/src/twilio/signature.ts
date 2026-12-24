import { same } from "../remote.ts";

/** The parts of a request that are needed to check Twilio's signature. */
export interface Signed {
  /** The URL exactly as Twilio has it, including the query. For a WebSocket, it starts with `wss:`. Anything after a `#` is
   * ignored, because it's only meant for Twilio and isn't signed. */
  readonly url: string;
  /** The value of the `X-Twilio-Signature` header. */
  readonly signature: string | null | undefined;
  /** The form fields in the body of a POST request. */
  readonly form?: URLSearchParams;
}

/** Checks whether a request comes from Twilio, which signs every request with the auth token of your account. Pass several
 * tokens while you're replacing one. */
export async function signed({ url, signature, form }: Signed, authToken: string | readonly string[]): Promise<boolean> {
  if (!signature) return false;
  const tokens = (typeof authToken === "string" ? [authToken] : authToken).filter((token) => token !== "");
  const expected = await Promise.all(tokens.map((token) => signatureOf(url, form, token)));
  return expected.map((one) => same(one, signature)).includes(true);
}

/** @internal The signature that Twilio puts in the header. It's the HMAC-SHA1 of one text: the URL, followed by the name and
 * value of every field, sorted by name. */
export async function signatureOf(url: string, form: URLSearchParams | undefined, authToken: string): Promise<string> {
  const fields = [...(form ?? [])].toSorted(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const text = url.replace(/#.*$/s, "") + fields.flat().join("");
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(authToken), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const bytes = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(text)));
  return btoa(String.fromCharCode(...bytes));
}
