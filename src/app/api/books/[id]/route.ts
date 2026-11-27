import { NextRequest, NextResponse } from "next/server";
import { dbRun } from "@/lib/db";
import { getBookDetailsWithSimilar } from "@/lib/recommendations";
import {
  buildExpandedHebrewSynopsis,
  pickCopyrightSafeBackdrop,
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

  if (details.book.description.length < 240) {
    details.book.description = buildExpandedHebrewSynopsis(details.book);
    await dbRun("UPDATE books SET description = ? WHERE id = ?", [
      details.book.description,
      details.book.id,
    ]);
  }

  return NextResponse.json(details);
}
