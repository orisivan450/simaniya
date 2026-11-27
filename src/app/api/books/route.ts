import { NextRequest, NextResponse } from "next/server";
import { dbAll } from "@/lib/db";
import { mapBook, mapUserBook } from "@/lib/recommendations";

export async function GET(request: NextRequest) {
  const userId = request.nextUrl.searchParams.get("userId") || "u1";

  const [rawBooks, rawShelf] = await Promise.all([
    dbAll<Parameters<typeof mapBook>[0]>(
      "SELECT * FROM books ORDER BY is_new_release DESC, published_year DESC, title ASC"
    ),
    dbAll<Parameters<typeof mapUserBook>[0]>(
      "SELECT * FROM user_books WHERE user_id = ? ORDER BY created_at DESC",
      [userId]
    ),
  ]);

  const books = rawBooks.map(mapBook);
  const bookMap = new Map(books.map((b) => [b.id, b]));

  const shelfRows = rawShelf.map((row) => {
    const ub = mapUserBook(row);
    return {
      ...ub,
      book: bookMap.get(ub.bookId),
    };
  });

  return NextResponse.json({
    books,
    shelf: shelfRows,
  });
}
