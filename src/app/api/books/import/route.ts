import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { dbGet, dbRun } from "@/lib/db";
import { fetchRealBookSynopsis, resolveBookCoverUrl } from "@/lib/bookApi";
import {
  pickCopyrightSafeBackdrop,
  stripGenericSynopsisFiller,
} from "@/lib/coversAndSynopsis";
import type { Book, ShelfStatus } from "@/lib/types";

export async function POST(request: NextRequest) {
  const body = (await request.json()) as {
    book: Book;
    userId?: string;
    shelfStatus?: ShelfStatus;
  };

  const { book, userId, shelfStatus } = body;
  if (!book?.title || !book?.author) {
    return NextResponse.json({ error: "נתוני ספר חסרים" }, { status: 400 });
  }

  const now = new Date().toISOString();
  let bookId = book.id;

  const existing = book.externalId
    ? await dbGet<{ id: string }>(
        "SELECT id FROM books WHERE external_id = ?",
        [book.externalId]
      )
    : undefined;

  if (existing) {
    bookId = existing.id;
  } else {
    bookId = `b_${crypto.randomUUID().slice(0, 8)}`;
    const genres = book.genres?.length ? book.genres : ["עיון וטכנולוגיה"];
    const tags = book.tags?.length ? book.tags : ["חדש"];
    let finalCoverUrl = book.coverUrl || null;
    if (
      !finalCoverUrl ||
      finalCoverUrl.includes("nli.alma.exlibrisgroup.com") ||
      finalCoverUrl.includes("#cc-backdrop")
    ) {
      const resolved = await resolveBookCoverUrl(book.title, book.author);
      finalCoverUrl =
        resolved || pickCopyrightSafeBackdrop(genres, tags, book.title);
    }
    let finalDescription = stripGenericSynopsisFiller(book.description || "");
    if (
      !finalDescription ||
      finalDescription.length < 90 ||
      finalDescription.startsWith("נושאים:") ||
      finalDescription.startsWith("הוצאה:") ||
      finalDescription.includes("הספרייה הלאומית") ||
      finalDescription.includes("Open Library")
    ) {
      const realSynopsis = await fetchRealBookSynopsis(
        book.title,
        book.author,
        book.externalId
      );
      if (realSynopsis) finalDescription = realSynopsis;
    }
    await dbRun(
      `INSERT INTO books (id, external_id, title, author, published_year, is_new_release, genres, tags, description, cover_url, cover_gradient, pages, language, source, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        bookId,
        book.externalId || bookId,
        book.title,
        book.author,
        book.publishedYear || 2025,
        book.isNewRelease || (book.publishedYear ?? 0) >= 2025 ? 1 : 0,
        JSON.stringify(genres),
        JSON.stringify(tags),
        finalDescription,
        finalCoverUrl,
        book.coverGradient || "from-amber-700 to-stone-900",
        book.pages || 300,
        book.language || "he",
        book.source || "google_books",
        now,
      ]
    );
  }

  if (userId && shelfStatus) {
    const existingUb = await dbGet<{ id: string }>(
      "SELECT id FROM user_books WHERE user_id = ? AND book_id = ?",
      [userId, bookId]
    );

    if (existingUb) {
      await dbRun("UPDATE user_books SET status = ? WHERE id = ?", [
        shelfStatus,
        existingUb.id,
      ]);
    } else {
      const ubId = `ub_${crypto.randomUUID().slice(0, 8)}`;
      await dbRun(
        `INSERT INTO user_books (id, user_id, book_id, status, rating, review, mood_tags, finished_at, created_at)
         VALUES (?, ?, ?, ?, NULL, NULL, '[]', NULL, ?)`,
        [ubId, userId, bookId, shelfStatus, now]
      );
    }
  }

  return NextResponse.json({ id: bookId, ok: true });
}
