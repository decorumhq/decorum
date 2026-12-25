import type { Puppet, Recorded } from "./talk.ts";
import { type Frozen, type Input, type Item, type Setup, settled, type Step, World } from "./world.ts";

/* Plays a recorded call once more, and says where the phone code did something else than the recording. */

export interface Recording {
  readonly name: string;
  readonly setup: Setup;
  readonly steps: readonly Step[];
}

/** The agents and the specifications that the calls refer to by their names. */
export interface Tables {
  readonly agents: ReadonlyMap<string, any>;
  readonly specs: ReadonlyMap<string, any>;
}

const text = (x: unknown): string => JSON.stringify(x) ?? "nothing";
const short = (x: unknown): string => text(x).slice(0, 700);

/** Replays a call with today's conversation. Everything has to be the same, in the same order. */
export async function whole(frozen: Frozen, { agents, specs }: Tables, { setup, steps }: Recording): Promise<string | undefined> {
  const world = new World(frozen, setup, agents.get(setup.agent), steps[0]!.at);
  for (const [i, step] of steps.entries()) {
    const late = [...world.timers.values()].find(({ time, since }) => Math.max(time, since) < step.at);
    if (late !== undefined) return `step ${i}: ${late.id} should have been there at ${late.time}`;
    const { out } = await enter(world, step);
    for (let n = 0; n < Math.max(out.length, step.out.length); n++) {
      if (text(out[n]) !== text(step.out[n])) return `step ${i}, after ${short(step.in)}\n  recorded: ${short(step.out[n])}\n  now:      ${short(out[n])}`;
    }
  }
  for (const [name, spec] of world.specs) if (text(specs.get(name)) !== text(spec)) return `the specification ${name} isn't in the recording`;
  return undefined;
}

async function enter(world: World, { at, server, in: input }: Step, then?: () => Promise<void>): Promise<Step> {
  if (at < world.now) throw new Error("time goes backwards");
  world.now = at;
  const known = world.serverFor({ ...input, ...(["server", "crash", "request", "socket", "tell"].includes(input.kind) && { server }) });
  if (known !== undefined && known !== server) throw new Error(`${short(input)} is for server ${known}`);
  if (known !== undefined) return world.deliver(input, server, then);
  if (world.alone === undefined) throw new Error(`nobody waits for ${short(input)}`);
  return world.deliver({ kind: "nothing" }, server, then);
}

/** Replays only the phone code. What the conversation does comes from the recording, so this fails if something is missing there
 * that the phone code has to know. What one input leads to is compared for each kind on its own, because the order between
 * them depends on how JavaScript runs its jobs. */
export async function alone(frozen: Frozen, { agents, specs }: Tables, { setup, steps }: Recording): Promise<string | undefined> {
  let calls: { readonly item: Item; readonly at: number }[] = [];
  /** What the conversations did without being called, and how much of it has been played. */
  let own: readonly Item[] = [];
  let played = 0;
  const puppets = new Map<string, Puppet>();
  /** Plays what the conversations did before this place in the list. */
  const playUntil = (end: number): boolean => {
    let any = false;
    while (played < end) {
      const item = own[played++]!;
      if (item.kind === "talked") for (const one of item.then!) puppets.get(one["talk"])?.play([one]);
      else if (item.kind === "talked.quiet") puppets.get(item["talk"])!.rest();
      else continue;
      any = true;
    }
    return any;
  };
  const recorded: Recorded = {
    puppets,
    spec: (name) => specs.get(name),
    take(call) {
      const wanted = JSON.parse(text(call));
      const i = calls.findIndex(({ item: { then: _, spec: __, threw: ___, ...one } }) => text(one) === text(wanted));
      if (i < 0) throw new Error(`the recording has no ${short(wanted)}, but ${short(calls)}`);
      const [{ item, at }] = calls.splice(i, 1) as [typeof calls[number]];
      playUntil(at);
      return item;
    },
  };
  const world = new World(frozen, setup, agents.get(setup.agent), steps[0]!.at, recorded);
  for (const [i, step] of steps.entries()) {
    [calls, own, played] = [[], step.out, 0];
    step.out.forEach((outer, at) => visit([outer], (item) => {
      if (item.kind.startsWith("talk.") && !["talk.stored", "talk.unstored", "talk.ran"].includes(item.kind)) calls.push({ item, at });
    }));
    try {
      const { out } = await enter(world, step, async () => {
        for (let n = 1; n <= own.length; n++) {
          // If the phone code did nothing before the next events, they came at once, and their entries are stored together.
          if (playUntil(n) && !own[n]?.kind.startsWith("talk")) await settled();
        }
      });
      if (calls.length > 0) return `step ${i}: the phone code didn't call ${short(calls)}`;
      const [before, now] = [step.out, out].map((all) => channels(all));
      for (const name of new Set([...before!.keys(), ...now!.keys()])) {
        const [a, b] = [before!.get(name), now!.get(name)];
        if (text(a) !== text(b)) return `step ${i}, ${name}, after ${short(step.in)}\n  recorded: ${short(a)}\n  now:      ${short(b)}`;
      }
    } catch (error) {
      return `step ${i}: ${(error as Error).stack}`;
    }
  }
  return undefined;
}

export function visit(items: readonly Item[] | undefined, call: (item: Item) => void): void {
  for (const item of items ?? []) {
    call(item);
    visit(item.then, call);
  }
}

/** What the conversation asks for on its own, and what it does. */
const others = new Set(["look", "reply", "read", "watch", "abort", "talked"]);

/** What the phone code did, for each kind on its own. */
function channels(out: readonly Item[]): Map<string, Item[]> {
  const found = new Map<string, Item[]>();
  visit(out, ({ then: _, ...item }) => {
    const { kind } = item;
    if (others.has(kind) || kind.startsWith("talked.") || item["timer"]?.startsWith("wait:")) return;
    const name = [kind, item["socket"], item["talk"]].filter((x) => x !== undefined).join(" ");
    found.set(name, [...found.get(name) ?? [], item]);
  });
  return found;
}

export type { Input };
