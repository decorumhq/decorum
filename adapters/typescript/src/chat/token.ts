/*
 * A token gives access to one chat until it expires. It's signed, so the server doesn't have to store it. Its format is
 * `dct_<{"c": id, "e": expiry in seconds}>.<HMAC-SHA256 of everything before the dot>`, and the parts in angle brackets are
 * encoded as base64url.
 */

/** How long a token is valid, in milliseconds. */
export const tokenLasts = 24 * 60 * 60_000;

const prefix = "dct_";

const bytesOf = (text: string): Uint8Array<ArrayBuffer> => new TextEncoder().encode(text);

const encode = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");

const decode = (text: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));

const keyOf = (secret: string) =>
  crypto.subtle.importKey("raw", bytesOf(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);

/** Creates a token for chat `id`. It's valid for 24 hours from `now`. */
export async function issue(id: string, secret: string, now: number): Promise<string> {
  const text = prefix + encode(bytesOf(JSON.stringify({ c: id, e: Math.floor((now + tokenLasts) / 1000) })));
  const signature = await crypto.subtle.sign("HMAC", await keyOf(secret), bytesOf(text));
  return `${text}.${encode(new Uint8Array(signature))}`;
}

/** Returns the id of the chat that a token is for, or `undefined` if it wasn't signed with one of the secrets or has expired. */
export async function chatOf(token: string, secrets: readonly string[], now: number): Promise<string | undefined> {
  const [text = "", signature = ""] = token.split(".");
  if (!text.startsWith(prefix)) return undefined;
  try {
    const signed = await Promise.all(secrets.map(async (secret) =>
      crypto.subtle.verify("HMAC", await keyOf(secret), decode(signature), bytesOf(text))));
    if (!signed.includes(true)) return undefined;
    const { c, e } = JSON.parse(new TextDecoder().decode(decode(text.slice(prefix.length)))) as { c: string; e: number };
    return now < e * 1000 ? c : undefined;
  } catch {
    return undefined; // It isn't valid base64, so it isn't one of our tokens.
  }
}
