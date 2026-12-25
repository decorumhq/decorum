import { Refusal } from "./requests.ts";

/**
 * Checks whether a page may use the chat. Browsers send the site that a page is from in the `Origin` header. Pages on the
 * server's own host are allowed, and so are pages from the sites in `allowed`. A program that isn't a browser can claim any
 * origin, so this only keeps out other websites.
 *
 * Returns the headers that let the page read the response.
 */
export function admit(request: Request, allowed: readonly string[]): Readonly<Record<string, string>> {
  const origin = request.headers.get("origin");
  if (origin === null) return {};
  if (allowed.includes(origin) || allowed.includes("*")) {
    return {
      "access-control-allow-origin": origin,
      "access-control-allow-methods": "GET, POST",
      "access-control-allow-headers": "authorization, content-type, last-event-id",
      "access-control-expose-headers": "retry-after",
      "access-control-max-age": "86400",
      vary: "origin",
    };
  }
  const own = request.headers.get("host") ?? new URL(request.url).host;
  if (URL.parse(origin)?.host === own) return {};
  throw new Refusal(403, "wrong_origin", `Pages from ${origin} can't use this chat. To allow them, add it to \`origins\`.`);
}
