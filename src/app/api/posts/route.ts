import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import type { InStatement } from "@libsql/client";
import { dbBatch, dbGet } from "@/lib/db";

export async function POST(request: NextRequest) {
  const body = (await request.json()) as {
    userId: string;
    bookId: string;
    rating: number;
    content: string;
    moodTags?: string[];
  };

  const { userId, bookId, rating, content, moodTags = [] } = body;
  if (!userId || !bookId || !rating || !content?.trim()) {
    return NextResponse.json(
      { error: "יש לבחור ספר, דירוג ולכתוב מה חשבת עליו" },
      { status: 400 }
    );
  }

  const safeRating = Math.min(5, Math.max(1, Math.round(rating)));
  const now = new Date().toISOString();
  const postId = `p_${crypto.randomUUID().slice(0, 8)}`;
  const moodJson = JSON.stringify(moodTags.slice(0, 5));

  const existingUb = await dbGet<{ id: string }>(
    "SELECT id FROM user_books WHERE user_id = ? AND book_id = ?",
    [userId, bookId]
  );

  const statements: InStatement[] = [
    {
      sql: `INSERT INTO posts (id, user_id, book_id, rating, content, mood_tags, post_type, created_at)
            VALUES (?, ?, ?, ?, ?, ?, 'finished', ?)`,
      args: [postId, userId, bookId, safeRating, content.trim(), moodJson, now],
    },
  ];

  if (existingUb) {
    statements.push({
      sql: `UPDATE user_books
            SET status = 'read', rating = ?, review = ?, mood_tags = ?, finished_at = ?
            WHERE id = ?`,
      args: [safeRating, content.trim(), moodJson, now, existingUb.id],
    });
  } else {
    const ubId = `ub_${crypto.randomUUID().slice(0, 8)}`;
    statements.push({
      sql: `INSERT INTO user_books (id, user_id, book_id, status, rating, review, mood_tags, finished_at, created_at)
            VALUES (?, ?, ?, 'read', ?, ?, ?, ?, ?)`,
      args: [
        ubId,
        userId,
        bookId,
        safeRating,
        content.trim(),
        moodJson,
        now,
        now,
      ],
    });
  }

  await dbBatch(statements);

  return NextResponse.json({ id: postId, ok: true });
}
