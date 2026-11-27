import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import type { InStatement } from "@libsql/client";
import { dbBatch, dbGet } from "@/lib/db";
import { fetchHebrewSyncBatch } from "@/lib/bookApi";
import {
  buildExpandedHebrewSynopsis,
  pickCopyrightSafeBackdrop,
} from "@/lib/coversAndSynopsis";

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as {
    batchIndex?: number;
  };
  const batchIndex = Number(body.batchIndex ?? 0);

  const { books, nextBatchIndex, totalBatches } =
    await fetchHebrewSyncBatch(batchIndex);

  const now = new Date().toISOString();
  const statements: InStatement[] = books.map((b) => {
    const id = `b_${crypto.randomUUID().slice(0, 8)}`;
    const coverUrl =
      b.coverUrl || pickCopyrightSafeBackdrop(b.genres, b.tags, b.title);
    const richDesc = buildExpandedHebrewSynopsis(b);
    return {
      sql: `INSERT OR IGNORE INTO books (
        id, external_id, title, author, published_year, is_new_release,
        genres, tags, description, cover_url, cover_gradient, pages, language, source, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        id,
        b.externalId || id,
        b.title,
        b.author,
        b.publishedYear,
        b.isNewRelease ? 1 : 0,
        JSON.stringify(b.genres),
        JSON.stringify(b.tags),
        richDesc,
        coverUrl,
        b.coverGradient,
        b.pages,
        b.language,
        b.source,
        now,
      ],
    };
  });

  let addedCount = 0;
  if (statements.length > 0) {
    const results = await dbBatch(statements);
    addedCount = results.reduce((sum, r) => sum + Number(r.rowsAffected ?? 0), 0);
  }

  const totalRow = await dbGet<{ count: number }>(
    "SELECT COUNT(*) as count FROM books"
  );

  return NextResponse.json({
    ok: true,
    fetched: books.length,
    addedCount,
    totalBooksInDb: Number(totalRow?.count ?? 0),
    nextBatchIndex,
    totalBatches,
  });
}
