import mysql, {
  type Pool,
  type PoolOptions,
  type ResultSetHeader,
  type RowDataPacket,
} from "mysql2/promise";
import { sanitizeReadingProgress } from "../readingProgress";
import {
  getDefaultVoiceLabel,
  isAudioPublishConfigured,
  isAudioPublisherEmail,
} from "./audioPublishToken";
import {
  AuthUser,
  FeedbackDevelopmentStatus,
  FeedbackMessageItem,
  FeedbackStatus,
  FeedbackThreadItem,
  ReadingProgress,
} from "../types";

export const FEEDBACK_STATUSES: readonly FeedbackStatus[] = [
  "open",
  "in_progress",
  "answered",
  "closed",
] as const;

export const FEEDBACK_DEVELOPMENT_STATUSES: readonly FeedbackDevelopmentStatus[] = [
  "none",
  "considering",
  "planned",
  "in_progress",
  "implemented",
  "declined",
] as const;

export interface DbUserRow {
  id: number;
  name: string;
  email: string;
  password_hash: string | null;
  google_id: string | null;
  role: "member" | "editorial";
  created_at: string;
  updated_at: string;
}

interface RawThreadRow {
  id: number;
  user_id: number;
  title: string;
  body: string;
  chapter_ref: string | null;
  status: string;
  development_status: string;
  openspec_change: string | null;
  github_issue_url: string | null;
  github_pr_url: string | null;
  implemented_at: string | null;
  deployed_at: string | null;
  created_at: string;
  updated_at: string;
  author_name: string;
  messages_count: number;
}

interface RawMessageRow {
  id: number;
  feedback_thread_id: number;
  user_id: number;
  body: string;
  created_at: string;
  author_name: string;
  author_role: string;
}

export type SqlParam = string | number | boolean | Buffer | Date | null | undefined;
type SanitizedSqlParam = string | number | boolean | Buffer | Date | null;

export interface ResolvedDbConfig {
  cacheKey: string;
  poolOptions: PoolOptions;
}

let cachedPool: Pool | null = null;
let dbPromise: Promise<Pool> | null = null;
let cachedDbKey: string | null = null;

function resolveSslOption(rawSsl?: string | null): PoolOptions["ssl"] | undefined {
  const mode = (rawSsl ?? "").trim().toLowerCase();
  if (!mode || mode === "false" || mode === "0" || mode === "disable") {
    return undefined;
  }
  if (mode === "no-verify") {
    return { rejectUnauthorized: false };
  }
  if (mode === "true" || mode === "1" || mode === "require") {
    return {
      rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== "false",
    };
  }
  return undefined;
}

export function isDbConfigured(): boolean {
  if (process.env.DATABASE_URL?.trim()) {
    return true;
  }
  const host = process.env.DB_HOST?.trim();
  const database = process.env.DB_DATABASE?.trim();
  const username = (process.env.DB_USERNAME ?? process.env.DB_USER)?.trim();
  return Boolean(host && database && username);
}

export function resolveDbConfig(): ResolvedDbConfig {
  const basePoolOptions: Omit<PoolOptions, "host" | "port" | "user" | "password" | "database" | "ssl"> = {
    connectionLimit: 5,
    maxIdle: 2,
    idleTimeout: 30000,
    enableKeepAlive: true,
    connectTimeout: 10000,
    charset: "utf8mb4",
    waitForConnections: true,
  };

  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (databaseUrl) {
    let parsed: URL;
    try {
      parsed = new URL(databaseUrl);
    } catch {
      throw new Error("DATABASE_URL is not a valid MariaDB/MySQL URL.");
    }
    const host = parsed.hostname;
    const port = parsed.port ? Number(parsed.port) : 3306;
    const user = parsed.username ? decodeURIComponent(parsed.username) : "";
    const password = parsed.password ? decodeURIComponent(parsed.password) : "";
    const database = decodeURIComponent(parsed.pathname.replace(/^\/+/, ""));
    if (!host || !user || !database || !Number.isFinite(port) || port <= 0) {
      throw new Error(
        "DATABASE_URL must include host, username, and database name (e.g. mysql://user:pass@host:3306/dbname)."
      );
    }
    const sslParam = parsed.searchParams.get("ssl") ?? process.env.DB_SSL;
    const ssl = resolveSslOption(sslParam);

    const poolOptions: PoolOptions = {
      ...basePoolOptions,
      host,
      port,
      user,
      password,
      database,
      ...(ssl ? { ssl } : {}),
    };

    return {
      cacheKey: `url:${host}:${port}:${database}:${user}:${ssl ? JSON.stringify(ssl) : "plain"}`,
      poolOptions,
    };
  }

  const host = process.env.DB_HOST?.trim();
  const portRaw = process.env.DB_PORT?.trim();
  const port = portRaw ? Number(portRaw) : 3306;
  const database = process.env.DB_DATABASE?.trim();
  const user = (process.env.DB_USERNAME ?? process.env.DB_USER)?.trim();
  const password = process.env.DB_PASSWORD ?? "";

  if (!host || !database || !user) {
    throw new Error(
      "MariaDB configuration is missing. Set DATABASE_URL or DB_HOST, DB_DATABASE, DB_USERNAME, and DB_PASSWORD."
    );
  }
  if (!Number.isFinite(port) || port <= 0) {
    throw new Error("DB_PORT must be a valid positive port number.");
  }

  const ssl = resolveSslOption(process.env.DB_SSL);
  const poolOptions: PoolOptions = {
    ...basePoolOptions,
    host,
    port,
    user,
    password,
    database,
    ...(ssl ? { ssl } : {}),
  };

  return {
    cacheKey: `env:${host}:${port}:${database}:${user}:${ssl ? JSON.stringify(ssl) : "plain"}`,
    poolOptions,
  };
}

function getEditorialEmail(): string {
  return (process.env.FEEDBACK_EDITORIAL_EMAIL || "banbientap@viwaldorf.vn")
    .trim()
    .toLowerCase();
}

async function initSchema(pool: Pool): Promise<void> {
  const statements = [
    `CREATE TABLE IF NOT EXISTS users (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      email VARCHAR(255) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NULL,
      google_id VARCHAR(255) NULL UNIQUE,
      role VARCHAR(32) NOT NULL DEFAULT 'member',
      created_at VARCHAR(64) NOT NULL,
      updated_at VARCHAR(64) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

    `CREATE TABLE IF NOT EXISTS sessions (
      token_hash VARCHAR(128) NOT NULL PRIMARY KEY,
      user_id INT UNSIGNED NOT NULL,
      expires_at VARCHAR(64) NOT NULL,
      created_at VARCHAR(64) NOT NULL,
      INDEX idx_sessions_user_id (user_id),
      CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

    `CREATE TABLE IF NOT EXISTS reading_progress (
      user_id INT UNSIGNED NOT NULL PRIMARY KEY,
      progress_json LONGTEXT NOT NULL,
      updated_at VARCHAR(64) NOT NULL,
      CONSTRAINT fk_reading_progress_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

    `CREATE TABLE IF NOT EXISTS feedback_threads (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      user_id INT UNSIGNED NOT NULL,
      title VARCHAR(255) NOT NULL,
      body TEXT NOT NULL,
      chapter_ref VARCHAR(255) NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'open',
      development_status VARCHAR(32) NOT NULL DEFAULT 'none',
      openspec_change VARCHAR(128) NULL,
      github_issue_url VARCHAR(512) NULL,
      github_pr_url VARCHAR(512) NULL,
      implemented_at VARCHAR(64) NULL,
      deployed_at VARCHAR(64) NULL,
      created_at VARCHAR(64) NOT NULL,
      updated_at VARCHAR(64) NOT NULL,
      INDEX idx_feedback_threads_status (status),
      INDEX idx_feedback_threads_dev_status (development_status),
      CONSTRAINT fk_feedback_threads_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

    `CREATE TABLE IF NOT EXISTS feedback_messages (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      feedback_thread_id INT UNSIGNED NOT NULL,
      user_id INT UNSIGNED NOT NULL,
      body TEXT NOT NULL,
      created_at VARCHAR(64) NOT NULL,
      updated_at VARCHAR(64) NOT NULL,
      INDEX idx_feedback_messages_thread_id (feedback_thread_id),
      CONSTRAINT fk_feedback_messages_thread FOREIGN KEY (feedback_thread_id) REFERENCES feedback_threads(id) ON DELETE CASCADE,
      CONSTRAINT fk_feedback_messages_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  ];

  for (const sql of statements) {
    await pool.query(sql);
  }

  const now = new Date().toISOString();
  const editorialEmail = getEditorialEmail();
  await pool.query(
    `INSERT IGNORE INTO users (name, email, password_hash, google_id, role, created_at, updated_at)
     VALUES (?, ?, NULL, NULL, 'editorial', ?, ?)`,
    ["Ban biên tập ViWaldorf", editorialEmail, now, now]
  );
}

export async function getDb(): Promise<Pool> {
  const config = resolveDbConfig();
  if (dbPromise && cachedDbKey === config.cacheKey) {
    return dbPromise;
  }

  if (cachedPool) {
    const prevPool = cachedPool;
    cachedPool = null;
    try {
      await prevPool.end();
    } catch {
      // Ignore close error
    }
  }

  cachedDbKey = config.cacheKey;
  const currentKey = config.cacheKey;

  dbPromise = (async () => {
    let pool: Pool | null = null;
    try {
      pool = mysql.createPool(config.poolOptions);
      await initSchema(pool);
      if (cachedDbKey === currentKey) {
        cachedPool = pool;
      }
      return pool;
    } catch (err) {
      if (pool) {
        try {
          await pool.end();
        } catch {
          // Ignore close error
        }
      }
      if (cachedDbKey === currentKey) {
        dbPromise = null;
        cachedPool = null;
        cachedDbKey = null;
      }
      throw err;
    }
  })();

  return dbPromise;
}

export async function resetDbForTests(): Promise<void> {
  const poolToClose = cachedPool;
  cachedPool = null;
  dbPromise = null;
  cachedDbKey = null;
  if (poolToClose) {
    try {
      await poolToClose.end();
    } catch {
      // Ignore close error
    }
  }
}

function sanitizeArgs(args: readonly SqlParam[]): SanitizedSqlParam[] {
  return args.map((v) => (v === undefined ? null : v));
}

export async function queryOne<T>(
  sql: string,
  args: readonly SqlParam[] = []
): Promise<T | undefined> {
  const pool = await getDb();
  const [rows] = await pool.query<RowDataPacket[]>(sql, sanitizeArgs(args));
  return rows[0] as unknown as T | undefined;
}

export async function queryAll<T>(
  sql: string,
  args: readonly SqlParam[] = []
): Promise<T[]> {
  const pool = await getDb();
  const [rows] = await pool.query<RowDataPacket[]>(sql, sanitizeArgs(args));
  return rows as unknown as T[];
}

export async function run(
  sql: string,
  args: readonly SqlParam[] = []
): Promise<{ rowsAffected: number; lastInsertRowid: number }> {
  const pool = await getDb();
  const [res] = await pool.query<ResultSetHeader>(sql, sanitizeArgs(args));
  return {
    rowsAffected: Number(res.affectedRows ?? 0),
    lastInsertRowid: Number(res.insertId ?? 0),
  };
}

export function toPublicAuthUser(row: DbUserRow): AuthUser {
  const canPublish =
    row.role !== "editorial" &&
    isAudioPublisherEmail(row.email) &&
    isAudioPublishConfigured();

  return {
    id: Number(row.id),
    name: row.name,
    email: row.email,
    googleConnected: Boolean(row.google_id),
    createdAt: row.created_at,
    canPublishAudio: canPublish,
    ...(canPublish ? { defaultVoiceLabel: getDefaultVoiceLabel(row.name) } : {}),
  };
}

export async function getEditorialUser(): Promise<DbUserRow> {
  const row = await queryOne<DbUserRow>(
    "SELECT * FROM users WHERE role = 'editorial' ORDER BY id ASC LIMIT 1"
  );
  if (row) return row;

  const now = new Date().toISOString();
  const editorialEmail = getEditorialEmail();
  const res = await run(
    `INSERT INTO users (name, email, password_hash, google_id, role, created_at, updated_at)
     VALUES (?, ?, NULL, NULL, 'editorial', ?, ?)`,
    ["Ban biên tập ViWaldorf", editorialEmail, now, now]
  );

  const created = await queryOne<DbUserRow>("SELECT * FROM users WHERE id = ?", [
    res.lastInsertRowid,
  ]);
  if (!created) {
    throw new Error("Could not load editorial user.");
  }
  return created;
}

export async function getUserReadingProgress(userId: number): Promise<ReadingProgress | null> {
  const row = await queryOne<{ progress_json: string }>(
    "SELECT progress_json FROM reading_progress WHERE user_id = ?",
    [userId]
  );
  if (!row) return null;
  try {
    return sanitizeReadingProgress(JSON.parse(row.progress_json));
  } catch {
    return null;
  }
}

export async function saveUserReadingProgress(
  userId: number,
  rawProgress: unknown
): Promise<ReadingProgress | null> {
  const sanitized = sanitizeReadingProgress(rawProgress);
  if (!sanitized) return null;

  const existing = await getUserReadingProgress(userId);
  if (existing && Date.parse(existing.updatedAt) > Date.parse(sanitized.updatedAt)) {
    return existing;
  }

  await run(
    `INSERT INTO reading_progress (user_id, progress_json, updated_at)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE
       progress_json = VALUES(progress_json),
       updated_at = VALUES(updated_at)`,
    [userId, JSON.stringify(sanitized), sanitized.updatedAt]
  );

  return sanitized;
}

function mapMessageRow(row: RawMessageRow): FeedbackMessageItem {
  return {
    id: Number(row.id),
    threadId: Number(row.feedback_thread_id),
    body: row.body,
    createdAt: row.created_at,
    user: {
      id: Number(row.user_id),
      name: row.author_name,
      isEditorial: row.author_role === "editorial",
    },
  };
}

function mapThreadRow(
  row: RawThreadRow,
  messages?: FeedbackMessageItem[]
): FeedbackThreadItem {
  const status = FEEDBACK_STATUSES.includes(row.status as FeedbackStatus)
    ? (row.status as FeedbackStatus)
    : "open";
  const devStatus = FEEDBACK_DEVELOPMENT_STATUSES.includes(
    row.development_status as FeedbackDevelopmentStatus
  )
    ? (row.development_status as FeedbackDevelopmentStatus)
    : "none";

  return {
    id: Number(row.id),
    title: row.title,
    body: row.body,
    chapterRef: row.chapter_ref,
    status,
    development: {
      status: devStatus,
      openspecChange: row.openspec_change,
      githubIssueUrl: row.github_issue_url,
      githubPrUrl: row.github_pr_url,
      implementedAt: row.implemented_at,
      deployedAt: row.deployed_at,
    },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    user: {
      id: Number(row.user_id),
      name: row.author_name,
    },
    messagesCount: Number(row.messages_count ?? messages?.length ?? 0),
    messages,
  };
}

export async function listFeedbackThreads(options?: {
  status?: string | null;
  includeMessages?: boolean;
}): Promise<FeedbackThreadItem[]> {
  const statusFilter =
    options?.status && FEEDBACK_STATUSES.includes(options.status as FeedbackStatus)
      ? options.status
      : null;

  const sql = `
    SELECT
      ft.*,
      u.name AS author_name,
      (SELECT COUNT(*) FROM feedback_messages fm WHERE fm.feedback_thread_id = ft.id) AS messages_count
    FROM feedback_threads ft
    JOIN users u ON u.id = ft.user_id
    ${statusFilter ? "WHERE ft.status = ?" : ""}
    ORDER BY ft.updated_at DESC, ft.id DESC
    LIMIT 100
  `;

  const rows = statusFilter
    ? await queryAll<RawThreadRow>(sql, [statusFilter])
    : await queryAll<RawThreadRow>(sql);

  if (!options?.includeMessages || rows.length === 0) {
    return rows.map((row) => mapThreadRow(row));
  }

  const threadIds = rows.map((r) => Number(r.id));
  const placeholders = threadIds.map(() => "?").join(", ");
  const msgRows = await queryAll<RawMessageRow>(
    `SELECT fm.*, u.name AS author_name, u.role AS author_role
     FROM feedback_messages fm
     JOIN users u ON u.id = fm.user_id
     WHERE fm.feedback_thread_id IN (${placeholders})
     ORDER BY fm.id ASC`,
    threadIds
  );

  const byThread = new Map<number, FeedbackMessageItem[]>();
  for (const m of msgRows) {
    const tid = Number(m.feedback_thread_id);
    const list = byThread.get(tid) || [];
    list.push(mapMessageRow(m));
    byThread.set(tid, list);
  }

  return rows.map((row) => mapThreadRow(row, byThread.get(Number(row.id)) || []));
}

export async function getFeedbackThreadById(
  threadId: number
): Promise<FeedbackThreadItem | null> {
  const row = await queryOne<RawThreadRow>(
    `SELECT
       ft.*,
       u.name AS author_name,
       (SELECT COUNT(*) FROM feedback_messages fm WHERE fm.feedback_thread_id = ft.id) AS messages_count
     FROM feedback_threads ft
     JOIN users u ON u.id = ft.user_id
     WHERE ft.id = ?`,
    [threadId]
  );

  if (!row) return null;

  const msgRows = await queryAll<RawMessageRow>(
    `SELECT fm.*, u.name AS author_name, u.role AS author_role
     FROM feedback_messages fm
     JOIN users u ON u.id = fm.user_id
     WHERE fm.feedback_thread_id = ?
     ORDER BY fm.id ASC`,
    [threadId]
  );

  return mapThreadRow(row, msgRows.map(mapMessageRow));
}

export async function createFeedbackThread(params: {
  userId: number;
  title: string;
  body: string;
  chapterRef?: string | null;
}): Promise<FeedbackThreadItem> {
  const now = new Date().toISOString();
  const chapterRef =
    params.chapterRef && params.chapterRef.trim() ? params.chapterRef.trim().slice(0, 160) : null;

  const result = await run(
    `INSERT INTO feedback_threads (user_id, title, body, chapter_ref, status, development_status, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'open', 'none', ?, ?)`,
    [params.userId, params.title.trim(), params.body.trim(), chapterRef, now, now]
  );

  const created = await getFeedbackThreadById(result.lastInsertRowid);
  if (!created) {
    throw new Error("Could not load newly created feedback thread.");
  }
  return created;
}

export async function createFeedbackReply(params: {
  threadId: number;
  userId: number;
  body: string;
  isEditorialResponse?: boolean;
}): Promise<{ thread: FeedbackThreadItem; message: FeedbackMessageItem }> {
  const existing = await getFeedbackThreadById(params.threadId);
  if (!existing) {
    throw new FeedbackActionError("Feedback thread not found.", 404);
  }
  if (existing.status === "closed") {
    throw new FeedbackActionError("This feedback thread has been closed.", 422);
  }

  const now = new Date().toISOString();
  const insertRes = await run(
    `INSERT INTO feedback_messages (feedback_thread_id, user_id, body, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)`,
    [params.threadId, params.userId, params.body.trim(), now, now]
  );

  const nextStatus: FeedbackStatus =
    params.isEditorialResponse && existing.status === "open" ? "answered" : existing.status;

  await run(`UPDATE feedback_threads SET status = ?, updated_at = ? WHERE id = ?`, [
    nextStatus,
    now,
    params.threadId,
  ]);

  const updated = await getFeedbackThreadById(params.threadId);
  const message = updated?.messages?.find((m) => m.id === insertRes.lastInsertRowid);
  if (!updated || !message) {
    throw new Error("Failed to read saved feedback reply.");
  }
  return { thread: updated, message };
}

export async function closeFeedbackThread(params: {
  threadId: number;
  userId: number;
}): Promise<FeedbackThreadItem> {
  const existing = await getFeedbackThreadById(params.threadId);
  if (!existing) {
    throw new FeedbackActionError("Feedback thread not found.", 404);
  }
  if (existing.user.id !== Number(params.userId)) {
    throw new FeedbackActionError("Only the thread author can close this feedback.", 403);
  }
  if (existing.status === "closed") {
    throw new FeedbackActionError("This feedback thread is already closed.", 422);
  }

  const now = new Date().toISOString();
  await run(`UPDATE feedback_threads SET status = 'closed', updated_at = ? WHERE id = ?`, [
    now,
    params.threadId,
  ]);

  const updated = await getFeedbackThreadById(params.threadId);
  if (!updated) {
    throw new Error("Failed to reload closed thread.");
  }
  return updated;
}

export interface FeedbackDevelopmentPatch {
  development_status?: FeedbackDevelopmentStatus;
  openspec_change?: string | null;
  github_issue_url?: string | null;
  github_pr_url?: string | null;
  implemented_at?: string | null;
  deployed_at?: string | null;
}

export async function updateFeedbackDevelopment(
  threadId: number,
  patch: FeedbackDevelopmentPatch
): Promise<FeedbackThreadItem> {
  const existing = await getFeedbackThreadById(threadId);
  if (!existing) {
    throw new FeedbackActionError("Feedback thread not found.", 404);
  }

  const nextDevStatus = patch.development_status ?? existing.development.status;
  if (!FEEDBACK_DEVELOPMENT_STATUSES.includes(nextDevStatus)) {
    throw new FeedbackActionError("Invalid development_status.", 422);
  }

  if (
    patch.openspec_change !== undefined &&
    patch.openspec_change !== null &&
    !/^[a-z0-9][a-z0-9-]{0,99}$/.test(patch.openspec_change)
  ) {
    throw new FeedbackActionError("Invalid openspec_change slug.", 422);
  }
  if (
    patch.github_issue_url !== undefined &&
    patch.github_issue_url !== null &&
    !/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/issues\/[0-9]+$/.test(
      patch.github_issue_url
    )
  ) {
    throw new FeedbackActionError("Invalid github_issue_url.", 422);
  }
  if (
    patch.github_pr_url !== undefined &&
    patch.github_pr_url !== null &&
    !/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/pull\/[0-9]+$/.test(
      patch.github_pr_url
    )
  ) {
    throw new FeedbackActionError("Invalid github_pr_url.", 422);
  }

  let nextImplementedAt =
    patch.implemented_at !== undefined ? patch.implemented_at : existing.development.implementedAt ?? null;
  const nextDeployedAt =
    patch.deployed_at !== undefined ? patch.deployed_at : existing.development.deployedAt ?? null;

  const nowIso = new Date().toISOString();

  if (nextImplementedAt !== null) {
    const ms = Date.parse(nextImplementedAt);
    if (Number.isNaN(ms) || ms > Date.now() + 60_000) {
      throw new FeedbackActionError("Invalid implemented_at timestamp.", 422);
    }
    nextImplementedAt = new Date(ms).toISOString();
  }

  let normalizedDeployedAt: string | null = nextDeployedAt;
  if (normalizedDeployedAt !== null) {
    const ms = Date.parse(normalizedDeployedAt);
    if (Number.isNaN(ms) || ms > Date.now() + 60_000) {
      throw new FeedbackActionError("Invalid deployed_at timestamp.", 422);
    }
    normalizedDeployedAt = new Date(ms).toISOString();
  }

  if (nextDevStatus === "implemented") {
    if (patch.implemented_at === null) {
      throw new FeedbackActionError(
        "The implemented status requires implemented_at; clear the status instead of setting null.",
        422
      );
    }
    if (nextImplementedAt === null) {
      nextImplementedAt = nowIso;
    }
  } else if (nextImplementedAt !== null || normalizedDeployedAt !== null) {
    throw new FeedbackActionError(
      "Leaving the implemented status requires clearing implemented_at and deployed_at in the same update.",
      422
    );
  }

  if (normalizedDeployedAt !== null) {
    if (nextDevStatus !== "implemented" || nextImplementedAt === null) {
      throw new FeedbackActionError("Deployed timestamp requires implemented status and implemented_at.", 422);
    }
    if (Date.parse(normalizedDeployedAt) < Date.parse(nextImplementedAt)) {
      throw new FeedbackActionError("deployed_at cannot be earlier than implemented_at.", 422);
    }
  }

  const nextOpenspecChange =
    patch.openspec_change !== undefined
      ? patch.openspec_change
      : existing.development.openspecChange ?? null;
  const nextIssueUrl =
    patch.github_issue_url !== undefined
      ? patch.github_issue_url
      : existing.development.githubIssueUrl ?? null;
  const nextPrUrl =
    patch.github_pr_url !== undefined
      ? patch.github_pr_url
      : existing.development.githubPrUrl ?? null;

  await run(
    `UPDATE feedback_threads
     SET development_status = ?,
         openspec_change = ?,
         github_issue_url = ?,
         github_pr_url = ?,
         implemented_at = ?,
         deployed_at = ?,
         updated_at = ?
     WHERE id = ?`,
    [
      nextDevStatus,
      nextOpenspecChange,
      nextIssueUrl,
      nextPrUrl,
      nextImplementedAt,
      normalizedDeployedAt,
      nowIso,
      threadId,
    ]
  );

  const updated = await getFeedbackThreadById(threadId);
  if (!updated) {
    throw new Error("Failed to reload updated feedback thread.");
  }
  return updated;
}

export class FeedbackActionError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}
