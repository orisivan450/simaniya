import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { dbGet, dbRun } from "@/lib/db";
import { mapBook } from "@/lib/recommendations";
import {
  buildExpandedHebrewSynopsis,
  pickCopyrightSafeBackdrop,
} from "@/lib/coversAndSynopsis";

const GRADIENTS = [
  "from-amber-700 via-orange-800 to-stone-900",
  "from-emerald-700 via-teal-900 to-slate-950",
  "from-indigo-700 via-slate-900 to-zinc-950",
  "from-rose-800 via-stone-900 to-neutral-950",
];

export async function POST(request: NextRequest) {
  const body = (await request.json()) as {
    title?: string;
    author?: string;
    genre?: string;
    publishedYear?: number;
    description?: string;
  };

  const title = body.title?.trim() || "";
  const author = body.author?.trim() || "";
  const genre = body.genre?.trim() || "ספרות ישראלית";
  const publishedYear = Number(body.publishedYear) || 2024;
  const rawDescription =
    body.description?.trim() || "ספר בעברית שנוסף על ידי הקהילה בסימנייה.";

  if (title.length < 2 || author.length < 2) {
    return NextResponse.json(
      { error: "יש להזין שם ספר ושם סופר" },
      { status: 400 }
    );
  }

  const id = `b_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const gradient = GRADIENTS[Math.floor(Math.random() * GRADIENTS.length)];
  const genres = [genre];
  const tags = [genre, "קהילה"];
  const coverUrl = pickCopyrightSafeBackdrop(genres, tags, title);
  const richDescription = buildExpandedHebrewSynopsis({
    title,
    author,
    publishedYear,
    genres,
    tags,
    pages: 320,
    description: rawDescription,
    isNewRelease: publishedYear >= 2025,
  });

  await dbRun(
    `INSERT INTO books (
      id, external_id, title, author, published_year, is_new_release,
      genres, tags, description, cover_url, cover_gradient, pages, language, source, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 320, 'he', 'local', ?)`,
    [
      id,
      `custom_${id}`,
      title,
      author,
      publishedYear,
      publishedYear >= 2025 ? 1 : 0,
      JSON.stringify(genres),
      JSON.stringify(tags),
      richDescription,
      coverUrl,
      gradient,
      now,
    ]
  );

  const row = await dbGet<Parameters<typeof mapBook>[0]>(
    "SELECT * FROM books WHERE id = ?",
    [id]
  );

  return NextResponse.json({ book: mapBook(row!) });
}
