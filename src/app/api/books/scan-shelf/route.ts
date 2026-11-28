import { NextRequest, NextResponse } from "next/server";
import { dbAll } from "@/lib/db";
import { mapBook } from "@/lib/recommendations";
import {
  matchesBookQuery,
  scoreSearchRelevance,
  searchExternalBooks,
} from "@/lib/bookApi";
import type { Book } from "@/lib/types";

interface GeminiDetectedRaw {
  title: string;
  author?: string;
  confidence: "high" | "uncertain";
  spineHint?: string;
  reason?: string;
}

interface GeminiShelfResponse {
  books?: GeminiDetectedRaw[];
  unreadableCount?: number;
}

export interface ScannedBookCandidate {
  scanId: string;
  detectedTitle: string;
  detectedAuthor: string;
  confidence: "high" | "uncertain";
  spineHint: string;
  reason: string;
  matchedBook: Book | null;
}

const SYSTEM_PROMPT = `You are an expert Hebrew and English bookshelf OCR assistant.
Examine the uploaded photo of a bookshelf or stack of books.
Extract EVERY book whose title is clearly or partially readable on the spine or cover.

CRITICAL RULES:
1. NEVER invent, hallucinate, or blindly guess books whose text is unreadable or completely blurry.
2. If you can read the full title clearly -> set "confidence": "high".
3. If the title is partially obscured, blurry, cut off, or you are not 100% sure -> set "confidence": "uncertain", provide your best candidate in "title", and explain briefly in Hebrew in "reason" (e.g., "חלק מהאותיות מטושטשות").
4. Count how many additional books are visible on the shelf whose titles are completely unreadable and return that number in "unreadableCount".
5. Keep Hebrew titles in Hebrew, English titles in English.
6. Provide a short Hebrew visual hint in "spineHint" describing where the book is (e.g., "כריכה כחולה בצד שמאל", "ספר לבן עבה במרכז") so the user can recognize it on their shelf.

Return ONLY valid JSON matching this exact schema:
{
  "books": [
    {
      "title": "string",
      "author": "string",
      "confidence": "high" | "uncertain",
      "spineHint": "string",
      "reason": "string"
    }
  ],
  "unreadableCount": 0
}`;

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
  };

  const imageBase64 = body.imageBase64?.replace(/^data:[^;]+;base64,/, "") || "";
  const mimeType = body.mimeType || "image/jpeg";

  if (!imageBase64 || imageBase64.length < 100) {
    return NextResponse.json(
      { error: "יש להעלות תמונה תקינה של מדף הספרים" },
      { status: 400 }
    );
  }

  const modelsToTry = [
    process.env.GEMINI_VISION_MODEL,
    "gemini-3-flash-preview",
    "gemini-flash-latest",
    "gemini-2.5-flash-lite",
  ].filter(Boolean) as string[];

  let parsed: GeminiShelfResponse = { books: [], unreadableCount: 0 };

  try {
    let geminiRes: Response | null = null;
    for (const model of modelsToTry) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(45000),
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: SYSTEM_PROMPT },
                {
                  inlineData: {
                    mimeType,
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
      });
      geminiRes = res;
      if (res.ok) break;
      if (res.status !== 404 && res.status !== 503) break;
    }

    if (!geminiRes || !geminiRes.ok) {
      const errTxt = geminiRes ? await geminiRes.text() : "No response";
      return NextResponse.json(
        {
          error: `שגיאה בקריאה ל-Gemini Vision (${geminiRes?.status ?? 500})`,
          details: errTxt.slice(0, 200),
        },
        { status: 502 }
      );
    }

    const geminiJson = (await geminiRes.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const rawText =
      geminiJson.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "{}";
    const cleanedJson = rawText
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```$/i, "")
      .trim();
    parsed = JSON.parse(cleanedJson) as GeminiShelfResponse;
  } catch (err) {
    return NextResponse.json(
      {
        error: "לא הצלחתי לנתח את התמונה. נסה לצלם שוב בתאורה ברורה יותר.",
        details: (err as Error)?.message,
      },
      { status: 500 }
    );
  }

  const rawDetected = (parsed.books ?? []).filter(
    (b) => b.title && b.title.trim().length >= 2
  );

  // Load local catalog once for instant matching
  const rawLocal = await dbAll<Parameters<typeof mapBook>[0]>(
    "SELECT * FROM books"
  );
  const localBooks = rawLocal.map(mapBook);

  // Cross-match each detected book against local DB first, then NLI / Open Library
  const detected: ScannedBookCandidate[] = await Promise.all(
    rawDetected.slice(0, 25).map(async (item, idx) => {
      const title = item.title.trim();
      const author = (item.author || "").trim();
      const query = author ? `${title} ${author}` : title;

      // 1. Check local catalog
      const localHits = localBooks
        .filter((b) => matchesBookQuery(b, title))
        .sort(
          (a, b) => scoreSearchRelevance(b, title) - scoreSearchRelevance(a, title)
        );

      let matchedBook: Book | null =
        localHits.length > 0 && scoreSearchRelevance(localHits[0], title) >= 340
          ? localHits[0]
          : null;

      // 2. If not in local catalog, look up in NLI / Open Library
      if (!matchedBook) {
        const ext = await searchExternalBooks(query, { limit: 4, source: "all" });
        if (ext.length > 0 && scoreSearchRelevance(ext[0], title) >= 240) {
          matchedBook = ext[0];
        } else if (author) {
          const extTitleOnly = await searchExternalBooks(title, {
            limit: 4,
            source: "all",
          });
          if (
            extTitleOnly.length > 0 &&
            scoreSearchRelevance(extTitleOnly[0], title) >= 240
          ) {
            matchedBook = extTitleOnly[0];
          }
        }
      }

      return {
        scanId: `scan_${idx}_${Date.now()}`,
        detectedTitle: title,
        detectedAuthor: author || matchedBook?.author || "",
        confidence: item.confidence === "uncertain" ? "uncertain" : "high",
        spineHint: (item.spineHint || "").trim(),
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
