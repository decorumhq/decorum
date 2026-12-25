import { spawn } from "node:child_process";
import { once } from "node:events";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { styleText } from "node:util";
import { command, numberFrom, Problem } from "./command.ts";
import { serverFor } from "./dev/server.ts";
import { sourcesAt } from "./project.ts";

const usual = 7366;

export default command({
  summary: "Talk to the agent in the browser and see what the engine is doing",
  takes: "[agent…]",
  options: {
    port: { type: "string", value: "<n>", about: `Port for the page (${usual}, or the next free one). 0 picks any free port` },
    "no-open": { type: "boolean", about: "Don't open the browser" },
  },
  more: `When you change one of the agent's files, the conversation starts over, and you can repeat the same steps with one click.
The page can only be opened on this computer. If you pass a folder with several agents, you can pick one on the page.`,
  async run({ port, "no-open": stay }, given) {
    const sources = sourcesAt(given);
    const server = serverFor(sources);
    // The processes of the conversations are killed in an `exit` handler, and that doesn't run if a signal ends this process.
    for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.once(signal, () => process.exit());
    const chosen = port === undefined ? undefined : numberFrom(port, "--port", 0, 65_535);
    const at = chosen === undefined ? await listen(server, usual, 10) : await listen(server, chosen);
    // We don't use localhost, because another program can have the same port there on IPv6.
    const url = `http://127.0.0.1:${at}`;
    console.log(`${styleText("green", "✓")} ${sources.length === 1 ? sources[0]!.name : `${sources.length} agents`} at ${styleText("cyan", url)}\n  The conversation starts over when you save a file. Press Ctrl+C to stop.`);
    if (!stay && process.stdout.isTTY && !process.env["CI"]) open(url);
    await once(server, "close");
  },
});

/** Listens on `port`. If it's in use, the next `others` ports are tried as well. Other computers can't connect to it. */
async function listen(server: Server, port: number, others = 0): Promise<number> {
  try {
    server.listen(port, "127.0.0.1");
    await once(server, "listening");
    return (server.address() as AddressInfo).port;
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    if (code !== "EADDRINUSE") throw new Problem(`Can't use port ${port}: ${(error as Error).message}.`);
    if (others === 0) throw new Problem(`Port ${port} is already in use. Choose another one with --port.`);
    return listen(server, port + 1, others - 1);
  }
}

/** Opens the page in the browser. If that fails, users still have the URL in the terminal. */
function open(url: string): void {
  const [program, ...args] = process.platform === "darwin" ? ["open", url]
    : process.platform === "win32" ? ["cmd", "/c", "start", "", url]
    : ["xdg-open", url];
  spawn(program!, args, { stdio: "ignore", detached: true }).on("error", () => {}).unref();
}
