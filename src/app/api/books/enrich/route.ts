import { NextRequest, NextResponse } from "next/server";
import { enrichBookByQuery } from "@/lib/bookApi";

export async function POST(request: NextRequest) {
  const body = (await request.json()) as { query?: string };
  const query = body.query?.trim() || "";
  if (query.length < 2) {
    return NextResponse.json(
      { error: "יש להזין לפחות 2 תווים של שם הספר" },
      { status: 400 }
    );
  }

  const book = await enrichBookByQuery(query);
  if (!book) {
    return NextResponse.json(
      { error: "לא נמצאו פרטים ברשת עבור הספר הזה — ניתן להוסיף ידנית" },
      { status: 404 }
    );
  }

  return NextResponse.json({ book });
}
