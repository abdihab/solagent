import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function loadSchemaSql(filename: string): string {
  const candidates = [
    path.resolve(__dirname, '../../sql', filename),
    path.resolve(process.cwd(), 'backend/sql', filename),
    path.resolve(process.cwd(), 'sql', filename),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return fs.readFileSync(candidate, 'utf8');
    }
  }
  throw new Error(`Unable to locate SQL schema "${filename}". Checked: ${candidates.join(', ')}`);
}

export interface DatabaseClient {
  readonly driver: 'sqlite' | 'postgres';
  readonly provider: 'sqlite' | 'postgres' | 'supabase';
  query<T extends Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  queryOne<T extends Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | null>;
  execute(sql: string, params?: unknown[]): Promise<void>;
  close(): Promise<void>;
}

/**
 * Translates PostgreSQL-style numbered parameters ($1, $2, ...) into positional `?`
 * placeholders and ordered argument arrays compatible with `node:sqlite`.
 */
function translatePgSqlForSqlite(
  sql: string,
  params: unknown[]
): { sql: string; values: (string | number | bigint | Uint8Array | null)[] } {
  const values: (string | number | bigint | Uint8Array | null)[] = [];
  const translated = sql.replace(/\$(\d+)/g, (_match, idxStr) => {
    const idx = Number(idxStr) - 1;
    const raw = params[idx];
    if (raw === undefined || raw === null) {
      values.push(null);
    } else if (typeof raw === 'boolean') {
      values.push(raw ? 1 : 0);
    } else if (
      typeof raw === 'string' ||
      typeof raw === 'number' ||
      typeof raw === 'bigint' ||
      raw instanceof Uint8Array
    ) {
      values.push(raw);
    } else {
      values.push(JSON.stringify(raw));
    }
    return '?';
  });

  return { sql: translated, values };
}

class SqliteDatabaseClient implements DatabaseClient {
  readonly driver = 'sqlite' as const;
  readonly provider = 'sqlite' as const;
  private readonly db: DatabaseSync;

  constructor(sqlitePath: string) {
    if (sqlitePath !== ':memory:') {
      fs.mkdirSync(path.dirname(sqlitePath), { recursive: true });
    }
    this.db = new DatabaseSync(sqlitePath);
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec('PRAGMA journal_mode = WAL;');

    const schemaSql = loadSchemaSql('schema.sqlite.sql');
    this.db.exec(schemaSql);
  }

  async query<T extends Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    const { sql: translated, values } = translatePgSqlForSqlite(sql, params);
    const stmt = this.db.prepare(translated);
    return stmt.all(...values) as T[];
  }

  async queryOne<T extends Record<string, unknown>>(
    sql: string,
    params: unknown[] = []
  ): Promise<T | null> {
    const rows = await this.query<T>(sql, params);
    return rows[0] ?? null;
  }

  async execute(sql: string, params: unknown[] = []): Promise<void> {
    const { sql: translated, values } = translatePgSqlForSqlite(sql, params);
    const stmt = this.db.prepare(translated);
    stmt.run(...values);
  }

  async close(): Promise<void> {
    this.db.close();
  }
}

class PostgresDatabaseClient implements DatabaseClient {
  readonly driver = 'postgres' as const;
  readonly provider: 'postgres' | 'supabase';
  private readonly pool: pg.Pool;

  private constructor(pool: pg.Pool, provider: 'postgres' | 'supabase') {
    this.pool = pool;
    this.provider = provider;
  }

  static async create(connectionString: string): Promise<PostgresDatabaseClient> {
    const isSupabase = /supabase\.(co|com)/i.test(connectionString);
    const isLocal = /localhost|127\.0\.0\.1/i.test(connectionString);
    const pool = new pg.Pool({
      connectionString,
      ssl: isLocal ? undefined : { rejectUnauthorized: false },
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
    const schemaSql = loadSchemaSql(isSupabase ? 'supabase.sql' : 'schema.postgres.sql');
    await pool.query(schemaSql);
    return new PostgresDatabaseClient(pool, isSupabase ? 'supabase' : 'postgres');
  }

  async query<T extends Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    const res = await this.pool.query(sql, params);
    return res.rows as T[];
  }

  async queryOne<T extends Record<string, unknown>>(
    sql: string,
    params: unknown[] = []
  ): Promise<T | null> {
    const rows = await this.query<T>(sql, params);
    return rows[0] ?? null;
  }

  async execute(sql: string, params: unknown[] = []): Promise<void> {
    await this.pool.query(sql, params);
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

export async function createDatabaseClient(
  databaseUrl: string,
  sqlitePath: string
): Promise<DatabaseClient> {
  if (databaseUrl && /^postgres(ql)?:\/\//i.test(databaseUrl)) {
    return PostgresDatabaseClient.create(databaseUrl);
  }
  return new SqliteDatabaseClient(sqlitePath);
}
