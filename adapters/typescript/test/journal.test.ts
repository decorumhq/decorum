import assert from "node:assert/strict";
import { test } from "node:test";
import { type Entry, Elsewhere, Journal, memoryStore, type Store } from "../src/index.ts";
import { FakeClock } from "../src/clock.ts";

const entry = (time: number): Entry => ({ time, event: { kind: "tick" } });

async function journal(change: Partial<Store> = {}, patience?: number) {
  const clock = new FakeClock();
  const store = memoryStore({ now: clock.now });
  await store.create("a", {});
  const errors: unknown[] = [];
  const one = new Journal({ store: { ...store, ...change }, id: "a", clock, onError: (e) => errors.push(e), ...(patience !== undefined && { patience }) });
  const times = async () => (await store.load("a"))!.log.map((e) => e.time);
  return { clock, store, errors, one, times };
}

test("entries that arrive during a write are written together in the next one", async () => {
  const sizes: number[] = [];
  const { clock, store, one, times } = await journal({
    append: async (id, entries, from) => {
      sizes.push(entries.length);
      await clock.sleep(10);
      return store.append(id, entries, from);
    },
  });
  one.keep(entry(1));
  one.keep(entry(2));
  const first = one.written();
  await clock.pass(5);
  one.keep(entry(3));
  one.keep(entry(4));
  one.keep(entry(5));
  await clock.pass(5);
  await first;
  assert.equal(one.stored, 2);
  await clock.pass(10);
  await one.written();
  assert.deepEqual(sizes, [2, 3]);
  assert.deepEqual(await times(), [1, 2, 3, 4, 5]);
});

test("if the store fails for a moment, no entry is lost or written twice", async () => {
  let calls = 0;
  const { clock, store, errors, one, times } = await journal({
    append: async (id, entries, from) => {
      calls++;
      if (calls === 1) throw new Error("no connection");
      if (calls === 2) {
        await store.append(id, entries, from); // The entries are stored, but the response is lost.
        throw new Error("the connection broke");
      }
      return store.append(id, entries, from);
    },
  });
  one.keep(entry(1));
  await clock.pass(1000);
  one.keep(entry(2));
  await clock.pass(1000);
  await one.written();
  assert.deepEqual(await times(), [1, 2]);
  assert.equal(errors.length, 2);
});

test("if the store stays down, the journal gives up, and every waiting `written()` fails", async () => {
  const { clock, one } = await journal({ append: async () => { throw new Error("no connection"); } }, 3000);
  one.keep(entry(1));
  const waiting = [one.written(), one.written()].map((wait) => assert.rejects(wait, /no connection/));
  await clock.pass(3000);
  await Promise.all(waiting);
  one.keep(entry(2));
  await assert.rejects(one.written(), /no connection/);
});

test("the journal stops if another server has written to the log", async () => {
  const { store, one, times } = await journal();
  await store.append("a", [entry(7)], 0);
  one.keep(entry(1));
  await assert.rejects(one.written(), Elsewhere);
  assert.deepEqual(await times(), [7]);
});

test("after a failed write, the journal notices that another server has written in the meantime", async () => {
  let calls = 0;
  const { clock, store, one } = await journal({
    append: async (id, entries, from) => {
      if (++calls > 1) return store.append(id, entries, from);
      await store.append(id, [entry(9)], from);
      throw new Error("no connection");
    },
  });
  one.keep(entry(1));
  const refused = assert.rejects(one.written(), Elsewhere);
  await clock.pass(1000);
  await refused;
});
