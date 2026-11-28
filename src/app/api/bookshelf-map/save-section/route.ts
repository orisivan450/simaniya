import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import type { InStatement } from "@libsql/client";
import { dbBatch, dbGet, safeJsonParse } from "@/lib/db";
import type { BookcaseSection } from "../route";

export async function POST(request: NextRequest) {
  const body = (await request.json()) as {
    userId?: string;
    mapId?: string;
    shelfRow?: number;
    shelfCol?: number;
    books?: {
      positionIndex: number;
      bookId?: string | null;
      title: string;
      author?: string;
      spineColor?: string;
    }[];
  };

  const { userId, mapId, shelfRow, shelfCol, books = [] } = body;
  if (!userId || !mapId || !shelfRow || !shelfCol) {
    return NextResponse.json({ error: "פרמטרים חסרים" }, { status: 400 });
  }

  const mapRow = await dbGet<{ id: string; sections_json: string }>(
    "SELECT id, sections_json FROM bookcase_maps WHERE id = ? AND user_id = ?",
    [mapId, userId]
  );
  if (!mapRow) {
    return NextResponse.json({ error: "מפת הארון לא נמצאה" }, { status: 404 });
  }

  const now = new Date().toISOString();
  const sections = safeJsonParse<BookcaseSection[]>(mapRow.sections_json, []);
  const updatedSections = sections.map((s) =>
    s.row === shelfRow && s.col === shelfCol ? { ...s, scanned: true } : s
  );

  const statements: InStatement[] = [
    {
      sql: "DELETE FROM bookcase_slots WHERE map_id = ? AND shelf_row = ? AND shelf_col = ?",
      args: [mapId, shelfRow, shelfCol],
    },
  ];

  books.forEach((b, idx) => {
    const slotId = `slot_${crypto.randomUUID().slice(0, 8)}`;
    statements.push({
      sql: `INSERT INTO bookcase_slots (
        id, map_id, user_id, shelf_row, shelf_col, position_index, book_id, title, author, spine_color, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        slotId,
        mapId,
        userId,
        shelfRow,
        shelfCol,
        idx + 1,
        b.bookId || null,
        b.title.trim(),
        (b.author || "").trim(),
        b.spineColor || "#78350F",
        now,
      ],
    });
  });

  statements.push({
    sql: "UPDATE bookcase_maps SET sections_json = ?, updated_at = ? WHERE id = ?",
    args: [JSON.stringify(updatedSections), now, mapId],
  });

  await dbBatch(statements);

  return NextResponse.json({ ok: true, sections: updatedSections });
}
