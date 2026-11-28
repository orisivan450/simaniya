import { NextRequest, NextResponse } from "next/server";
import { dbRun } from "@/lib/db";
import { getBookDetailsWithSimilar } from "@/lib/recommendations";
import {
  fetchRealBookSynopsis,
  normalizeHebrewText,
  searchBooksByAuthorExternal,
} from "@/lib/bookApi";
import {
  pickCopyrightSafeBackdrop,
  stripGenericSynopsisFiller,
} from "@/lib/coversAndSynopsis";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const userId = request.nextUrl.searchParams.get("userId") || "u1";

  const details = await getBookDetailsWithSimilar(id, userId);
  if (!details) {
    return NextResponse.json({ error: "הספר לא נמצא" }, { status: 404 });
  }

  if (!details.book.coverUrl) {
    details.book.coverUrl = pickCopyrightSafeBackdrop(
      details.book.genres,
      details.book.tags,
      details.book.title
    );
    await dbRun("UPDATE books SET cover_url = ? WHERE id = ?", [
      details.book.coverUrl,
      details.book.id,
    ]);
  }

  // 1. Strip any old generic filler paragraphs if present
  const cleanedDesc = stripGenericSynopsisFiller(details.book.description);
  let finalDesc = cleanedDesc;

  // 2. If description is short (< 500 chars) or just catalog metadata, fetch full REAL synopsis (intro + plot)
  const needsRealSynopsis =
    !cleanedDesc ||
    cleanedDesc.length < 500 ||
    cleanedDesc.startsWith("נושאים:") ||
    cleanedDesc.startsWith("הוצאה:") ||
    cleanedDesc.includes("ממאגר Open Library") ||
    cleanedDesc.includes("הספרייה הלאומית של ישראל");

  if (needsRealSynopsis) {
    const realSynopsis = await fetchRealBookSynopsis(
      details.book.title,
      details.book.author,
      details.book.externalId
    );
    if (realSynopsis && realSynopsis.length > cleanedDesc.length) {
      finalDesc = realSynopsis;
    }
  }

  if (finalDesc !== details.book.description) {
    details.book.description = finalDesc;
    await dbRun("UPDATE books SET description = ? WHERE id = ?", [
      finalDesc,
      details.book.id,
    ]);
  }

  // 3. Always search the big external catalogs (NLI / Open Library / Google Books) for more books by the same author
  if (
    details.bySameAuthor.length < 6 &&
    details.book.author &&
    details.book.author !== "מחבר לא ידוע"
  ) {
    const externalByAuthor = await searchBooksByAuthorExternal(
      details.book.author,
      details.book.title,
      6
    );
    const existingNormTitles = new Set([
      normalizeHebrewText(details.book.title),
      ...details.bySameAuthor.map((b) => normalizeHebrewText(b.title)),
    ]);
    for (const extBook of externalByAuthor) {
      const nt = normalizeHebrewText(extBook.title);
      if (!existingNormTitles.has(nt)) {
        existingNormTitles.add(nt);
        details.bySameAuthor.push(extBook);
      }
      if (details.bySameAuthor.length >= 6) break;
    }
  }

  return NextResponse.json(details);
}
