// A short-lived lock per Square order, held in Cloudflare D1 while the
// webhook records the order, so overlapping notifications for the same order
// can't both add a sheet row. Square sends several notifications per payment
// and doesn't wait for one to finish before sending the next.
//
// The sheet stays the record of what has been added: whoever holds the lock
// checks the sheet before adding a row, and the lock is removed when done.
// The table is created on first use, so the database only needs to exist and
// be bound to the site as TREE_RECYCLING_DB.
import type { D1Database } from "@cloudflare/workers-types";

export interface OrderLockEnv {
  TREE_RECYCLING_DB: D1Database;
}

/**
 * How long a lock lasts if its holder never removes it (for example, the
 * function was stopped partway). Recording normally takes a few seconds and
 * Square gives up waiting after 10, so its first retry, a minute later, finds
 * the lock expired and records the order.
 */
export const LOCK_EXPIRES_MS = 30_000;

const readyDatabases = new WeakSet<D1Database>();

async function ensureTable(db: D1Database): Promise<void> {
  if (readyDatabases.has(db)) {
    return;
  }
  await db
    .prepare(
      "CREATE TABLE IF NOT EXISTS order_locks (order_id TEXT PRIMARY KEY, token TEXT NOT NULL, locked_at INTEGER NOT NULL)",
    )
    .run();
  readyDatabases.add(db);
}

/**
 * Runs `work` while holding the order's lock. Returns `{ locked: false }`
 * without running it if another call holds an unexpired lock for the order.
 * The lock is removed afterwards whether or not `work` succeeds, so a retry
 * can try again after a failure.
 */
export async function withOrderLock<T>(
  db: D1Database,
  orderId: string,
  work: () => Promise<T>,
  now: () => number = Date.now,
): Promise<{ locked: true; result: T } | { locked: false }> {
  await ensureTable(db);
  const token = crypto.randomUUID();
  const lockedAt = now();
  // One statement, so two calls can't both take the lock: add it, or take
  // over one that has expired.
  const { meta } = await db
    .prepare(
      `INSERT INTO order_locks (order_id, token, locked_at) VALUES (?1, ?2, ?3)
       ON CONFLICT (order_id) DO UPDATE SET token = excluded.token, locked_at = excluded.locked_at
       WHERE order_locks.locked_at <= ?4`,
    )
    .bind(orderId, token, lockedAt, lockedAt - LOCK_EXPIRES_MS)
    .run();
  if (meta.changes !== 1) {
    return { locked: false };
  }

  try {
    return { locked: true, result: await work() };
  } finally {
    // Only remove our own lock, in case it expired and another call took it.
    await db
      .prepare("DELETE FROM order_locks WHERE order_id = ?1 AND token = ?2")
      .bind(orderId, token)
      .run();
  }
}
