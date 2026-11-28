import { NextRequest, NextResponse } from "next/server";
import { dbAll } from "@/lib/db";
import { mapBook } from "@/lib/recommendations";
import {
  matchesBookQuery,
  scoreSearchRelevance,
  searchExternalBooks,
} from "@/lib/bookApi";
import type { Book } from "@/lib/types";

interface SectionBookRaw {
  positionIndex: number;
  title: string;
  author?: string;
  spineColor?: string;
  confidence: "high" | "uncertain";
  reason?: string;
}

export async function POST(request: NextRequest) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: "מפתח GEMINI_API_KEY לא מוגדר בשרת" },
      { status: 500 }
    );
  }

  const body = (await request.json()) as {
    imageBase64?: string;
    mimeType?: string;
    sectionLabel?: string;
  };

  const imageBase64 = body.imageBase64?.replace(/^data:[^;]+;base64,/, "") || "";
  if (!imageBase64 || imageBase64.length < 100) {
    return NextResponse.json({ error: "תמונה לא תקינה" }, { status: 400 });
  }

  const prompt = `You are a Hebrew/English bookshelf mapper scanning ONE specific shelf section: "${body.sectionLabel || "מדף"}".
Read EVERY book spine visible in this close-up photo STRICTLY IN PHYSICAL ORDER FROM RIGHT TO LEFT (positionIndex 1 = rightmost book, 2 = next book to the left, etc.).

CRITICAL RULES:
1. Preserve the EXACT physical order from RIGHT to LEFT!
2. NEVER invent or hallucinate unreadable books.
3. If a title is clearly readable -> "confidence": "high".
4. If partially blurry/obscured -> "confidence": "uncertain", provide your closest candidate in "title", and explain briefly in Hebrew in "reason".
5. For each book, estimate its real spine background color as a rich hex color in "spineColor" (e.g. "#1E3A5F", "#7F1D1D", "#14532D", "#78350F", "#3B0764", "#1F2937").

Return ONLY valid JSON:
{
  "books": [
    {
      "positionIndex": 1,
      "title": "string",
      "author": "string",
      "spineColor": "#1E3A5F",
      "confidence": "high" | "uncertain",
      "reason": "string"
    }
  ],
  "unreadableCount": 0
}`;

  const modelsToTry = [
    process.env.GEMINI_VISION_MODEL,
    "gemini-3-flash-preview",
    "gemini-flash-latest",
    "gemini-2.5-flash-lite",
  ].filter(Boolean) as string[];

  let parsed: { books?: SectionBookRaw[]; unreadableCount?: number } = {
    books: [],
    unreadableCount: 0,
  };

  try {
    let geminiRes: Response | null = null;
    for (const model of modelsToTry) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          model
        )}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(45000),
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { text: prompt },
                  {
                    inlineData: {
                      mimeType: body.mimeType || "image/jpeg",
                      data: imageBase64,
                    },
                  },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: "application/json",
            },
          }),
        }
      );
      geminiRes = res;
      if (res.ok) break;
      if (res.status !== 404 && res.status !== 503) break;
    }

    if (!geminiRes || !geminiRes.ok) {
      return NextResponse.json(
        { error: `שגיאה בקריאה ל-Gemini Vision (${geminiRes?.status ?? 500})` },
        { status: 502 }
      );
    }

    const gj = (await geminiRes.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const raw =
      gj.candidates?.[0]?.content?.parts?.[0]?.text
        ?.replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/```$/i, "")
        .trim() || "{}";
    parsed = JSON.parse(raw);
  } catch {
    return NextResponse.json(
      { error: "לא הצלחתי לנתח את תמונת החלק הזה. נסה לצלם שוב מקרוב." },
      { status: 500 }
    );
  }

  const rawLocal = await dbAll<Parameters<typeof mapBook>[0]>("SELECT * FROM books");
  const localBooks = rawLocal.map(mapBook);

  const orderedRaw = (parsed.books ?? [])
    .filter((b) => b.title && b.title.trim().length >= 2)
    .sort((a, b) => (a.positionIndex ?? 0) - (b.positionIndex ?? 0));

  const detected = await Promise.all(
    orderedRaw.slice(0, 30).map(async (item, idx) => {
      const title = item.title.trim();
      const author = (item.author || "").trim();

      const localHits = localBooks
        .filter((b) => matchesBookQuery(b, title))
        .sort(
          (a, b) => scoreSearchRelevance(b, title) - scoreSearchRelevance(a, title)
        );

      let matchedBook: Book | null =
        localHits.length > 0 && scoreSearchRelevance(localHits[0], title) >= 340
          ? localHits[0]
          : null;

      if (!matchedBook) {
        const ext = await searchExternalBooks(
          author ? `${title} ${author}` : title,
          { limit: 3, source: "all" }
        );
        if (ext.length > 0 && scoreSearchRelevance(ext[0], title) >= 240) {
          matchedBook = ext[0];
        }
      }

      const validHex =
        item.spineColor && /^#[0-9A-Fa-f]{6}$/.test(item.spineColor)
          ? item.spineColor
          : "#78350F";

      return {
        scanId: `sec_${idx}_${Date.now()}`,
        positionIndex: idx + 1,
        title: matchedBook?.title || title,
        author: matchedBook?.author || author,
        spineColor: validHex,
        confidence: item.confidence === "uncertain" ? "uncertain" : "high",
        reason: (item.reason || "").trim(),
        matchedBook,
      };
    })
  );

  return NextResponse.json({
    detected,
    unreadableCount: Number(parsed.unreadableCount ?? 0),
  });
}
