import { NextRequest, NextResponse } from "next/server";
import { dbRun } from "@/lib/db";
import { getBookDetailsWithSimilar } from "@/lib/recommendations";
import { fetchRealBookSynopsis } from "@/lib/bookApi";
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

  // 2. If description is short (< 220 chars) or just catalog metadata, fetch REAL synopsis from Wikipedia / Open Library / Google Books
  const needsRealSynopsis =
    !cleanedDesc ||
    cleanedDesc.length < 220 ||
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

  return NextResponse.json(details);
}
