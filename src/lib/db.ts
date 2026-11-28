import { createClient, type Client, type InArgs, type InStatement } from "@libsql/client";
import fs from "fs";
import path from "path";
import { seedDatabase } from "./seed";
import { EXPANDED_HEBREW_BOOKS } from "./hebrewCatalog";
import { hashPassword } from "./auth";
import {
  buildExpandedHebrewSynopsis,
  pickCopyrightSafeBackdrop,
} from "./coversAndSynopsis";

const DATA_DIR = path.join(process.cwd(), "data");
const LOCAL_DB_PATH = path.join(DATA_DIR, "simaniya.db");

declare global {
  var __simaniyaClient: Client | undefined;
  var __simaniyaReadyPromise: Promise<Client> | undefined;
}

function createLibsqlClient(): Client {
  const tursoUrl = process.env.TURSO_DATABASE_URL?.trim();
  const tursoToken = process.env.TURSO_AUTH_TOKEN?.trim();

  if (tursoUrl) {
    return createClient({
      url: tursoUrl,
      authToken: tursoToken || undefined,
    });
  }

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  return createClient({
    url: `file:${LOCAL_DB_PATH}`,
  });
}

async function initSchema(client: Client) {
  await client.batch(
    [
      `CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        handle TEXT NOT NULL UNIQUE,
        email TEXT UNIQUE,
        password_hash TEXT,
        onboarding_completed INTEGER NOT NULL DEFAULT 0,
        avatar_color TEXT NOT NULL,
        avatar_initials TEXT NOT NULL,
        bio TEXT NOT NULL DEFAULT '',
        favorite_genres TEXT NOT NULL DEFAULT '[]',
        reading_goal INTEGER NOT NULL DEFAULT 24,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS books (
        id TEXT PRIMARY KEY,
        external_id TEXT UNIQUE,
        title TEXT NOT NULL,
        author TEXT NOT NULL,
        published_year INTEGER NOT NULL,
        is_new_release INTEGER NOT NULL DEFAULT 0,
        genres TEXT NOT NULL DEFAULT '[]',
        tags TEXT NOT NULL DEFAULT '[]',
        description TEXT NOT NULL DEFAULT '',
        cover_url TEXT,
        cover_gradient TEXT NOT NULL DEFAULT 'from-amber-700 to-stone-800',
        pages INTEGER NOT NULL DEFAULT 300,
        language TEXT NOT NULL DEFAULT 'he',
        source TEXT NOT NULL DEFAULT 'local',
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS user_books (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
        status TEXT NOT NULL CHECK(status IN ('read', 'reading', 'want_to_read')),
        rating INTEGER CHECK(rating IS NULL OR (rating >= 1 AND rating <= 5)),
        review TEXT,
        mood_tags TEXT NOT NULL DEFAULT '[]',
        finished_at TEXT,
        created_at TEXT NOT NULL,
        UNIQUE(user_id, book_id)
      )`,
      `CREATE TABLE IF NOT EXISTS connections (
        id TEXT PRIMARY KEY,
        requester_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        addressee_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        status TEXT NOT NULL CHECK(status IN ('pending', 'accepted', 'declined')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(requester_id, addressee_id)
      )`,
      `CREATE TABLE IF NOT EXISTS posts (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
        rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
        content TEXT NOT NULL,
        mood_tags TEXT NOT NULL DEFAULT '[]',
        post_type TEXT NOT NULL DEFAULT 'finished',
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS post_likes (
        post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        PRIMARY KEY (post_id, user_id)
      )`,
      `CREATE TABLE IF NOT EXISTS post_comments (
        id TEXT PRIMARY KEY,
        post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        content TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS bookcase_maps (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name TEXT NOT NULL DEFAULT 'ארון הספרים שלי',
        rows_count INTEGER NOT NULL,
        cols_count INTEGER NOT NULL,
        sections_json TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS bookcase_slots (
        id TEXT PRIMARY KEY,
        map_id TEXT NOT NULL REFERENCES bookcase_maps(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        shelf_row INTEGER NOT NULL,
        shelf_col INTEGER NOT NULL,
        position_index INTEGER NOT NULL,
        book_id TEXT REFERENCES books(id) ON DELETE SET NULL,
        title TEXT NOT NULL,
        author TEXT NOT NULL DEFAULT '',
        spine_color TEXT NOT NULL DEFAULT '#78350F',
        created_at TEXT NOT NULL
      )`,
    ],
    "write"
  );
}

async function runMigrations(client: Client) {
  const colsRes = await client.execute("PRAGMA table_info(users)");
  const colNames = new Set(colsRes.rows.map((r) => String(r.name)));

  if (!colNames.has("email")) {
    await client.execute("ALTER TABLE users ADD COLUMN email TEXT");
    await client.execute(
      "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email)"
    );
  }
  if (!colNames.has("password_hash")) {
    await client.execute("ALTER TABLE users ADD COLUMN password_hash TEXT");
  }
  if (!colNames.has("onboarding_completed")) {
    await client.execute(
      "ALTER TABLE users ADD COLUMN onboarding_completed INTEGER NOT NULL DEFAULT 0"
    );
  }

  // Ensure demo users have emails, password ('123456'), and onboarding_completed = 1
  const demoEmails: Record<string, string> = {
    u1: "ori@simaniya.co.il",
    u2: "noa@simaniya.co.il",
    u3: "daniel@simaniya.co.il",
    u4: "maya@simaniya.co.il",
    u5: "omer@simaniya.co.il",
    u6: "tamar@simaniya.co.il",
  };
  const defaultDemoHash = hashPassword("123456");

  const demoStmts: InStatement[] = Object.entries(demoEmails).map(
    ([id, email]) => ({
      sql: `UPDATE users
            SET email = COALESCE(email, ?),
                password_hash = COALESCE(password_hash, ?),
                onboarding_completed = 1
            WHERE id = ?`,
      args: [email, defaultDemoHash, id],
    })
  );
  await client.batch(demoStmts, "write");

  // Upsert expanded Hebrew catalog (with copyright-safe covers & rich synopses)
  const now = new Date().toISOString();
  const bookStmts: InStatement[] = EXPANDED_HEBREW_BOOKS.map((b) => {
    const coverUrl = pickCopyrightSafeBackdrop(b.genres, b.tags, b.title);
    const richDesc = buildExpandedHebrewSynopsis({
      title: b.title,
      author: b.author,
      publishedYear: b.published_year,
      genres: b.genres,
      tags: b.tags,
      pages: b.pages,
      description: b.description,
      isNewRelease: Boolean(b.is_new_release),
    });
    return {
      sql: `INSERT OR IGNORE INTO books (
        id, external_id, title, author, published_year, is_new_release,
        genres, tags, description, cover_url, cover_gradient, pages, language, source, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'local', ?)`,
      args: [
        b.id,
        b.external_id,
        b.title,
        b.author,
        b.published_year,
        b.is_new_release,
        JSON.stringify(b.genres),
        JSON.stringify(b.tags),
        richDesc,
        coverUrl,
        b.cover_gradient,
        b.pages,
        b.language,
        now,
      ],
    };
  });
  await client.batch(bookStmts, "write");
}

export async function getDb(): Promise<Client> {
  if (!global.__simaniyaReadyPromise) {
    global.__simaniyaReadyPromise = (async () => {
      const client = global.__simaniyaClient ?? createLibsqlClient();
      global.__simaniyaClient = client;

      await initSchema(client);

      const countRes = await client.execute("SELECT COUNT(*) as count FROM users");
      const userCount = Number(countRes.rows[0]?.count ?? 0);
      if (userCount === 0) {
        await seedDatabase(client);
      }

      await runMigrations(client);
      return client;
    })().catch((err) => {
      global.__simaniyaReadyPromise = undefined;
      throw err;
    });
  }
  return global.__simaniyaReadyPromise;
}

export async function dbAll<T>(sql: string, args: InArgs = []): Promise<T[]> {
  const db = await getDb();
  const res = await db.execute({ sql, args });
  return res.rows.map((row) => ({ ...row }) as unknown as T);
}

export async function dbGet<T>(
  sql: string,
  args: InArgs = []
): Promise<T | undefined> {
  const rows = await dbAll<T>(sql, args);
  return rows[0];
}

export async function dbRun(sql: string, args: InArgs = []) {
  const db = await getDb();
  return db.execute({ sql, args });
}

export async function dbBatch(statements: InStatement[]) {
  const db = await getDb();
  return db.batch(statements, "write");
}

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
