import type { DB } from "./client";

// Pages and the agent's watcher ask for a design session every few seconds, for hours. Each of those reads kept a
// serverless Postgres (Neon) awake and used up its monthly compute, though almost none had anything new to say. This
// answers them from memory until PIVOT writes to its database: every write goes through one drizzle session, so
// `trackWrites` sees them all, and any write at all makes everything kept here out of date.

interface CacheState {
  /** Moves when a write starts and again when it ends. */
  version: number;
  /** Writes running now: nothing read meanwhile is kept or reused. */
  writing: number;
  kept: Map<string, { version: number; at: number; value: unknown }>;
  loading: Map<string, { version: number; value: Promise<unknown> }>;
}

// one per process, across Next.js's bundles and hot reloads, like the connection itself
const g = globalThis as unknown as { __pivotReads?: CacheState };
const state: CacheState = (g.__pivotReads ??= { version: 0, writing: 0, kept: new Map(), loading: new Map() });

/**
 * How long an answer is reused with no write in between: only another program writing to the same database (a second
 * PIVOT, a maintenance script) can make it wrong, so this bounds how late such a change shows. Longer than the 5
 * minutes after which Neon suspends an idle database, or the reads would keep it awake.
 */
export const READ_MAX_AGE_MS = 30 * 60_000;
const MAX_KEPT = 50;

async function duringWrite<T>(run: () => Promise<T>): Promise<T> {
  state.version++;
  state.writing++;
  try {
    return await run();
  } finally {
    state.writing--;
    state.version++;
  }
}

/** Anything but a plain select counts as a write (a `with` may hold one). */
const isRead = (sql: string) => /^[\s(]*select\b/i.test(sql);

type Run = (...args: unknown[]) => Promise<unknown>;
interface Session {
  prepareQuery(query: { sql: string }, ...rest: unknown[]): Record<"execute" | "all", Run>;
  transaction: Run;
}

/** Makes `db` report its writes to this cache. A transaction counts as one write from start to end. */
export function trackWrites<T extends DB>(db: T): T {
  const session = (db as unknown as { session: Session }).session;
  const prepare = session.prepareQuery.bind(session);
  const transaction = session.transaction.bind(session);
  session.prepareQuery = (query, ...rest) => {
    const prepared = prepare(query, ...rest);
    if (isRead(query.sql)) return prepared;
    for (const method of ["execute", "all"] as const) {
      const run = prepared[method].bind(prepared);
      prepared[method] = (...args) => duringWrite(() => run(...args));
    }
    return prepared;
  };
  session.transaction = (...args) => duringWrite(() => transaction(...args));
  return db;
}

/**
 * `load`'s answer, reused while PIVOT hasn't written to its database since it was read. Requests that arrive while it
 * loads share that one load. A failure, null, or a value `keep` refuses is never reused. Callers must not change what
 * they get.
 */
export async function cachedRead<T>(
  key: string,
  load: () => Promise<T>,
  keep: (value: T & {}) => boolean = () => true,
): Promise<T> {
  const { version } = state;
  if (state.writing) return load();
  const hit = state.kept.get(key);
  if (hit?.version === version && Date.now() - hit.at < READ_MAX_AGE_MS) return hit.value as T;
  const running = state.loading.get(key);
  if (running?.version === version) return running.value as Promise<T>;

  const at = Date.now();
  const value = load();
  const entry = { version, value };
  state.loading.set(key, entry);
  try {
    const v = await value;
    if (v != null && keep(v) && state.version === version) {
      state.kept.delete(key); // to the end: the oldest entry goes first
      state.kept.set(key, { version, at, value: v });
      if (state.kept.size > MAX_KEPT) state.kept.delete(state.kept.keys().next().value!);
    }
    return v;
  } finally {
    if (state.loading.get(key) === entry) state.loading.delete(key);
  }
}

/** Forgets everything kept: the database was closed, and the next one may be another. */
export function clearReadCache() {
  state.version++;
  state.kept.clear();
  state.loading.clear();
}
