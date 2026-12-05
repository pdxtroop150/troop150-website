import { DatabaseSync } from "node:sqlite";
import type { D1Database } from "@cloudflare/workers-types";
import { describe, expect, it } from "vitest";
import { LOCK_EXPIRES_MS, withOrderLock } from "./orderLock";

/** The parts of D1 the lock uses, backed by an in-memory SQLite database. */
function fakeD1() {
  const sqlite = new DatabaseSync(":memory:");
  const db = {
    prepare(sql: string) {
      let params: unknown[] = [];
      const statement = {
        bind(...values: unknown[]) {
          params = values;
          return statement;
        },
        async run() {
          const { changes } = sqlite.prepare(sql).run(...params);
          return { success: true, meta: { changes: Number(changes) } };
        },
      };
      return statement;
    },
  };
  const locks = () => sqlite.prepare("SELECT order_id FROM order_locks").all();
  return { db: db as unknown as D1Database, locks };
}

/** A promise that the test resolves when it chooses. */
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}

/**
 * Starts a call whose work waits until `release()`, and resolves once the
 * call holds the lock and its work has started.
 */
async function holdLock(db: D1Database, orderId: string, now?: () => number) {
  const started = deferred();
  const gate = deferred();
  const result = withOrderLock(
    db,
    orderId,
    async () => {
      started.resolve();
      await gate.promise;
      return "held";
    },
    now,
  );
  await started.promise;
  return { result, release: gate.resolve };
}

describe("withOrderLock", () => {
  it("runs the work and removes the lock afterwards", async () => {
    const { db, locks } = fakeD1();
    expect(await withOrderLock(db, "order-1", async () => "done")).toEqual({
      locked: true,
      result: "done",
    });
    expect(locks()).toEqual([]);
  });

  it("skips the work while another call holds the order's lock", async () => {
    const { db } = fakeD1();
    const first = await holdLock(db, "order-1");

    let ran = false;
    const second = await withOrderLock(db, "order-1", async () => {
      ran = true;
    });
    expect(second).toEqual({ locked: false });
    expect(ran).toBe(false);

    first.release();
    expect(await first.result).toEqual({ locked: true, result: "held" });
    // Once released, a later call gets the lock.
    expect(await withOrderLock(db, "order-1", async () => "later")).toEqual({
      locked: true,
      result: "later",
    });
  });

  it("lets only one of many simultaneous calls run", async () => {
    const { db } = fakeD1();
    let runs = 0;
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        withOrderLock(db, "order-1", async () => {
          runs++;
          await new Promise((r) => setTimeout(r, 10));
        }),
      ),
    );
    expect(runs).toBe(1);
    expect(results.filter((r) => r.locked)).toHaveLength(1);
  });

  it("doesn't block other orders", async () => {
    const { db } = fakeD1();
    const first = await holdLock(db, "order-1");
    expect(await withOrderLock(db, "order-2", async () => "other")).toEqual({
      locked: true,
      result: "other",
    });
    first.release();
    await first.result;
  });

  it("removes the lock when the work fails, so a retry can run", async () => {
    const { db, locks } = fakeD1();
    await expect(
      withOrderLock(db, "order-1", async () => {
        throw new Error("Sheets is down");
      }),
    ).rejects.toThrow("Sheets is down");
    expect(locks()).toEqual([]);
    expect((await withOrderLock(db, "order-1", async () => "retry")).locked).toBe(true);
  });

  it("takes over an expired lock, and the old holder leaves the new lock alone", async () => {
    const { db, locks } = fakeD1();
    let time = 1_000_000;
    const now = () => time;

    const first = await holdLock(db, "order-1", now);

    time += LOCK_EXPIRES_MS - 1;
    expect(await withOrderLock(db, "order-1", async () => "too soon", now)).toEqual({
      locked: false,
    });

    time += 1;
    const second = await holdLock(db, "order-1", now);

    // The first call finishing late must not remove the second call's lock.
    first.release();
    await first.result;
    expect(locks()).toEqual([{ order_id: "order-1" }]);

    second.release();
    await second.result;
    expect(locks()).toEqual([]);
  });
});
