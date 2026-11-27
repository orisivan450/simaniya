import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import type { InStatement } from "@libsql/client";
import { dbBatch, dbGet, safeJsonParse } from "@/lib/db";
import { getSessionUserId } from "@/lib/auth";
import { mapUser } from "@/lib/recommendations";

export async function POST(request: NextRequest) {
  const sessionUserId = await getSessionUserId();
  const body = (await request.json()) as {
    userId?: string;
    books: { bookId: string; rating: number }[];
  };

  const userId = sessionUserId || body.userId;
  if (!userId) {
    return NextResponse.json({ error: "יש להתחבר תחילה" }, { status: 401 });
  }

  const books = Array.isArray(body.books) ? body.books : [];
  if (books.length < 3) {
    return NextResponse.json(
      {
        error:
          "יש לבחור לפחות 3 ספרים שקראת (מומלץ 5) כדי לבנות את אלגוריתם ההמלצות",
      },
      { status: 400 }
    );
  }

  const now = new Date().toISOString();
  const genreCounts = new Map<string, number>();
  const statements: InStatement[] = [];

  for (const item of books) {
    const safeRating = Math.min(5, Math.max(1, Math.round(item.rating || 4)));

    const existing = await dbGet<{ id: string }>(
      "SELECT id FROM user_books WHERE user_id = ? AND book_id = ?",
      [userId, item.bookId]
    );

    if (existing) {
      statements.push({
        sql: "UPDATE user_books SET status = 'read', rating = ?, finished_at = ? WHERE id = ?",
        args: [safeRating, now, existing.id],
      });
    } else {
      const ubId = `ub_${crypto.randomUUID().slice(0, 8)}`;
      statements.push({
        sql: `INSERT INTO user_books (id, user_id, book_id, status, rating, review, mood_tags, finished_at, created_at)
              VALUES (?, ?, ?, 'read', ?, NULL, '[]', ?, ?)`,
        args: [ubId, userId, item.bookId, safeRating, now, now],
      });
    }

    if (safeRating >= 4) {
      const bookRow = await dbGet<{ genres: string }>(
        "SELECT genres FROM books WHERE id = ?",
        [item.bookId]
      );
      if (bookRow) {
        for (const g of safeJsonParse<string[]>(bookRow.genres, [])) {
          genreCounts.set(g, (genreCounts.get(g) ?? 0) + safeRating);
        }
      }
    }
  }

  const topGenres = Array.from(genreCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([g]) => g);

  statements.push({
    sql: "UPDATE users SET onboarding_completed = 1, favorite_genres = ? WHERE id = ?",
    args: [JSON.stringify(topGenres), userId],
  });

  await dbBatch(statements);

  const updated = await dbGet<Parameters<typeof mapUser>[0]>(
    "SELECT * FROM users WHERE id = ?",
    [userId]
  );

  return NextResponse.json({ user: mapUser(updated!), ok: true });
}
