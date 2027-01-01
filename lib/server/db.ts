import pg, { Pool, type PoolClient, type QueryResultRow } from "pg";
import { sslFor } from "@/scripts/ssl.mjs";

// Server only. The app connects as app_rw_login, which can read and write rows
// and nothing else (scripts/migrate.mjs, DB-6). Every query is parameterised (DB-1).

// Return DATE columns as 'YYYY-MM-DD' strings instead of local-midnight Date objects.
pg.types.setTypeParser(1082, (value) => value);

let pool: Pool | null = null;

/**
 * The database dropped a connection: a restart, a failover. The pool opens a
 * new one next time. Unheard, the error would be the process's own, and the
 * whole connection would go in the log (TECH_RULES 4: codes only).
 */
const lost = (error: Error) => console.error(`[StatCast] A database connection was lost (${(error as { code?: string }).code ?? "closed"}).`);

/** Lazily created connection pool. */
export function getPool(): Pool {
  if (pool) return pool;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set.");
  pool = new Pool({ connectionString, max: 5, ssl: sslFor(connectionString) });
  pool.on("error", lost);
  return pool;
}

/** Anything that can run a query: the pool or a transaction client. */
export type Queryable = Pick<PoolClient, "query">;

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = [],
  client: Queryable = getPool(),
): Promise<T[]> {
  const { rows } = await client.query<T>(text, params);
  return rows;
}

export async function queryOne<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = [],
  client: Queryable = getPool(),
): Promise<T | null> {
  const rows = await query<T>(text, params, client);
  return rows[0] ?? null;
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  client.on("error", lost);
  let broken = false;
  try {
    await client.query("begin");
    const result = await fn(client);
    await client.query("commit");
    return result;
  } catch (err) {
    // A connection that can't roll back is gone: what went wrong first is what's thrown, and nobody gets it again.
    await client.query("rollback").catch(() => (broken = true));
    throw err;
  } finally {
    client.off("error", lost);
    client.release(broken);
  }
}
