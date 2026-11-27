import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { dbGet, dbRun } from "@/lib/db";
import type { ShelfStatus } from "@/lib/types";

export async function POST(request: NextRequest) {
  const body = (await request.json()) as {
    userId: string;
    bookId: string;
    status: ShelfStatus | "remove";
    rating?: number | null;
    review?: string | null;
  };

  const { userId, bookId, status, rating, review } = body;
  if (!userId || !bookId || !status) {
    return NextResponse.json({ error: "פרמטרים חסרים" }, { status: 400 });
  }

  if (status === "remove") {
    await dbRun("DELETE FROM user_books WHERE user_id = ? AND book_id = ?", [
      userId,
      bookId,
    ]);
    return NextResponse.json({ ok: true, status: null });
  }

  const now = new Date().toISOString();
  const existing = await dbGet<{
    id: string;
    rating: number | null;
    review: string | null;
  }>("SELECT id, rating, review FROM user_books WHERE user_id = ? AND book_id = ?", [
    userId,
    bookId,
  ]);

  const finalRating =
    rating !== undefined ? rating : existing?.rating ?? (status === "read" ? 4 : null);
  const finalReview = review !== undefined ? review : existing?.review ?? null;
  const finishedAt = status === "read" ? now : null;

  if (existing) {
    await dbRun(
      `UPDATE user_books
       SET status = ?, rating = ?, review = ?, finished_at = COALESCE(?, finished_at)
       WHERE id = ?`,
      [status, finalRating, finalReview, finishedAt, existing.id]
    );
  } else {
    const id = `ub_${crypto.randomUUID().slice(0, 8)}`;
    await dbRun(
      `INSERT INTO user_books (id, user_id, book_id, status, rating, review, mood_tags, finished_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, '[]', ?, ?)`,
      [id, userId, bookId, status, finalRating, finalReview, finishedAt, now]
    );
  }

  return NextResponse.json({ ok: true, status });
}
