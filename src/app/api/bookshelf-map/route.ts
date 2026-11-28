import { NextRequest, NextResponse } from "next/server";
import { dbAll, dbGet, dbRun, safeJsonParse } from "@/lib/db";
import { mapBook } from "@/lib/recommendations";

export interface BookcaseSection {
  row: number;
  col: number;
  label: string;
  instruction: string;
  scanned: boolean;
}

interface DbBookcaseMap {
  id: string;
  user_id: string;
  name: string;
  rows_count: number;
  cols_count: number;
  sections_json: string;
  created_at: string;
  updated_at: string;
}

interface DbBookcaseSlot {
  id: string;
  map_id: string;
  user_id: string;
  shelf_row: number;
  shelf_col: number;
  position_index: number;
  book_id: string | null;
  title: string;
  author: string;
  spine_color: string;
  created_at: string;
}

export async function GET(request: NextRequest) {
  const userId = request.nextUrl.searchParams.get("userId") || "u1";

  const mapRow = await dbGet<DbBookcaseMap>(
    "SELECT * FROM bookcase_maps WHERE user_id = ? ORDER BY updated_at DESC LIMIT 1",
    [userId]
  );

  if (!mapRow) {
    return NextResponse.json({ map: null, slots: [] });
  }

  const [slotRows, rawBooks] = await Promise.all([
    dbAll<DbBookcaseSlot>(
      `SELECT * FROM bookcase_slots
       WHERE map_id = ?
       ORDER BY shelf_row ASC, shelf_col ASC, position_index ASC`,
      [mapRow.id]
    ),
    dbAll<Parameters<typeof mapBook>[0]>("SELECT * FROM books"),
  ]);

  const bookMap = new Map(rawBooks.map(mapBook).map((b) => [b.id, b]));

  const slots = slotRows.map((s) => ({
    id: s.id,
    mapId: s.map_id,
    shelfRow: s.shelf_row,
    shelfCol: s.shelf_col,
    positionIndex: s.position_index,
    bookId: s.book_id,
    title: s.title,
    author: s.author,
    spineColor: s.spine_color,
    book: s.book_id ? (bookMap.get(s.book_id) ?? null) : null,
  }));

  return NextResponse.json({
    map: {
      id: mapRow.id,
      userId: mapRow.user_id,
      name: mapRow.name,
      rowsCount: mapRow.rows_count,
      colsCount: mapRow.cols_count,
      sections: safeJsonParse<BookcaseSection[]>(mapRow.sections_json, []),
      createdAt: mapRow.created_at,
      updatedAt: mapRow.updated_at,
    },
    slots,
  });
}

export async function DELETE(request: NextRequest) {
  const userId = request.nextUrl.searchParams.get("userId");
  if (!userId) {
    return NextResponse.json({ error: "חסר userId" }, { status: 400 });
  }
  await dbRun("DELETE FROM bookcase_maps WHERE user_id = ?", [userId]);
  return NextResponse.json({ ok: true });
}
