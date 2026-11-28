import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { dbRun } from "@/lib/db";
import type { BookcaseSection } from "../route";

const OVERVIEW_PROMPT = `You are a bookshelf structure analyzer.
The user uploaded a wide photo of their entire physical bookcase/bookshelf.
Your job is to inspect the bookcase layout and divide it into clear, logical close-up photo sections so the user can photograph each section one by one and map every book in order.

RULES:
1. Count the horizontal shelves/rows that contain books (from top = 1 to bottom = N). Clamp between 1 and 8.
2. Decide how many horizontal photo sections (columns) are needed per shelf so book spines will be readable in close-up photos (1 for narrow shelves, 2 for medium shelves, 3 for wide shelves). Clamp between 1 and 4.
3. Order columns from RIGHT to LEFT (col 1 = right side, col 2 = middle/left, etc.) because this is a Hebrew RTL app.
4. For each (row, col) section, write a clear Hebrew "label" (e.g. "מדף 1 (עליון) · צד ימין") and a short helpful Hebrew "instruction" telling the user exactly what to photograph (e.g. "צלם מקרוב את החלק הימני של המדף העליון").

Return ONLY valid JSON:
{
  "rowsCount": 3,
  "colsCount": 2,
  "bookcaseSummary": "תיאור קצר בעברית של הארון שזוהה (למשל: ארון עץ עם 3 מדפים רחבים)",
  "sections": [
    {
      "row": 1,
      "col": 1,
      "label": "מדף 1 (עליון) · צד ימין",
      "instruction": "צלם מקרוב את החלק הימני של המדף העליון"
    }
  ]
}`;

function buildFallbackSections(rows: number, cols: number): BookcaseSection[] {
  const colNames: Record<number, string[]> = {
    1: ["כל המדף"],
    2: ["צד ימין", "צד שמאל"],
    3: ["צד ימין", "מרכז", "צד שמאל"],
    4: ["ימין", "מרכז-ימין", "מרכז-שמאל", "שמאל"],
  };
  const labels = colNames[cols] || colNames[2];
  const sections: BookcaseSection[] = [];
  for (let r = 1; r <= rows; r++) {
    const rowTag = r === 1 ? " (עליון)" : r === rows && rows > 1 ? " (תחתון)" : "";
    for (let c = 1; c <= cols; c++) {
      const colLabel = labels[c - 1] || `חלק ${c}`;
      sections.push({
        row: r,
        col: c,
        label: `מדף ${r}${rowTag} · ${colLabel}`,
        instruction: `צלם מקרוב את ${colLabel} של מדף ${r}${rowTag}`,
        scanned: false,
      });
    }
  }
  return sections;
}

export async function POST(request: NextRequest) {
  const body = (await request.json()) as {
    userId?: string;
    imageBase64?: string;
    mimeType?: string;
    manualRows?: number;
    manualCols?: number;
    name?: string;
  };

  const userId = body.userId;
  if (!userId) {
    return NextResponse.json({ error: "חסר מזהה משתמש" }, { status: 400 });
  }

  let rowsCount = Math.min(8, Math.max(1, Number(body.manualRows) || 3));
  let colsCount = Math.min(4, Math.max(1, Number(body.manualCols) || 2));
  let sections: BookcaseSection[] = [];
  let bookcaseSummary = "";

  const imageBase64 = body.imageBase64?.replace(/^data:[^;]+;base64,/, "") || "";
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (imageBase64 && apiKey) {
    const modelsToTry = [
      process.env.GEMINI_VISION_MODEL,
      "gemini-3-flash-preview",
      "gemini-flash-latest",
      "gemini-2.5-flash-lite",
    ].filter(Boolean) as string[];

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
            signal: AbortSignal.timeout(40000),
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    { text: OVERVIEW_PROMPT },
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

      if (geminiRes?.ok) {
        const gj = (await geminiRes.json()) as {
          candidates?: { content?: { parts?: { text?: string }[] } }[];
        };
        const raw =
          gj.candidates?.[0]?.content?.parts?.[0]?.text
            ?.replace(/^```json\s*/i, "")
            .replace(/^```\s*/i, "")
            .replace(/```$/i, "")
            .trim() || "{}";
        const parsed = JSON.parse(raw) as {
          rowsCount?: number;
          colsCount?: number;
          bookcaseSummary?: string;
          sections?: Omit<BookcaseSection, "scanned">[];
        };

        rowsCount = Math.min(8, Math.max(1, Number(parsed.rowsCount) || 3));
        colsCount = Math.min(4, Math.max(1, Number(parsed.colsCount) || 2));
        bookcaseSummary = parsed.bookcaseSummary || "";

        if (Array.isArray(parsed.sections) && parsed.sections.length > 0) {
          sections = parsed.sections.map((s) => ({
            row: Number(s.row) || 1,
            col: Number(s.col) || 1,
            label: s.label || `מדף ${s.row} · חלק ${s.col}`,
            instruction: s.instruction || `צלם מקרוב את מדף ${s.row} חלק ${s.col}`,
            scanned: false,
          }));
        }
      }
    } catch {
      // Fallback to clean grid below
    }
  }

  if (sections.length === 0) {
    sections = buildFallbackSections(rowsCount, colsCount);
  }

  // Replace existing map for this user cleanly
  await dbRun("DELETE FROM bookcase_maps WHERE user_id = ?", [userId]);

  const id = `bm_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const name = body.name?.trim() || bookcaseSummary || "ארון הספרים שלי";

  await dbRun(
    `INSERT INTO bookcase_maps (id, user_id, name, rows_count, cols_count, sections_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, userId, name, rowsCount, colsCount, JSON.stringify(sections), now, now]
  );

  return NextResponse.json({
    map: {
      id,
      userId,
      name,
      rowsCount,
      colsCount,
      sections,
      createdAt: now,
      updatedAt: now,
    },
    bookcaseSummary,
  });
}
