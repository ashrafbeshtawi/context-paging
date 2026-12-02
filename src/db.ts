import pg from "pg";

let pool: pg.Pool | null = null;
let turnPool: pg.Pool | null = null;

function intEnv(name: string, fallback: number): number {
  const n = parseInt(process.env[name] || "", 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function connectionConfig(): pg.PoolConfig {
  return {
    host: process.env.PG_HOST || "localhost",
    port: parseInt(process.env.PG_PORT || "5433", 10),
    user: process.env.PG_USER || "context_paging",
    password: process.env.PG_PASSWORD || "context_paging",
    database: process.env.PG_DATABASE || "context_paging",
    // Fail instead of waiting forever when every connection is taken.
    connectionTimeoutMillis: intEnv("PG_CONNECT_TIMEOUT_MS", 10_000),
  };
}

// Short queries: session list, history reads, page table, ...
export function getPool(): pg.Pool {
  if (pool) return pool;
  pool = new pg.Pool({ ...connectionConfig(), max: intEnv("PG_POOL_MAX", 10) });
  return pool;
}

// Chat turns. A turn keeps its connection in an open transaction for the whole
// agent run (model calls included), so turns get their own pool: however many
// turns run at once, they can never take the connections the short queries
// above need. Its size is the number of turns that can run at the same time.
export function getTurnPool(): pg.Pool {
  if (turnPool) return turnPool;
  turnPool = new pg.Pool({ ...connectionConfig(), max: intEnv("PG_TURN_POOL_MAX", 5) });
  return turnPool;
}

export async function closePool(): Promise<void> {
  const pools = [pool, turnPool].filter((p): p is pg.Pool => p !== null);
  pool = null;
  turnPool = null;
  await Promise.all(pools.map((p) => p.end()));
}

export async function query<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<pg.QueryResult<T>> {
  return getPool().query<T>(text, params);
}
