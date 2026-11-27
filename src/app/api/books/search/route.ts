import { NextRequest, NextResponse } from "next/server";
import { dbAll } from "@/lib/db";
import { mapBook } from "@/lib/recommendations";
import {
  containsHebrew,
  matchesBookQuery,
  scoreSearchRelevance,
  searchExternalBooks,
  suggestHebrewSpelling,
  type BookSearchSource,
} from "@/lib/bookApi";

export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") || "").trim();
  const newOnly = request.nextUrl.searchParams.get("newOnly") === "true";
  const includeExternal = request.nextUrl.searchParams.get("external") !== "false";
  const sourceParam = (request.nextUrl.searchParams.get("source") ||
    "all") as BookSearchSource;

  const rawLocal = await dbAll<Parameters<typeof mapBook>[0]>(
    "SELECT * FROM books ORDER BY is_new_release DESC, published_year DESC, title ASC"
  );
  const allLocal = rawLocal.map(mapBook);

  const shouldIncludeLocal = sourceParam === "all" || sourceParam === "local";
  let localMatches = shouldIncludeLocal
    ? allLocal
        .filter((b) => {
          if (newOnly && !b.isNewRelease) return false;
          return matchesBookQuery(b, q);
        })
        .sort((a, b) => scoreSearchRelevance(b, q) - scoreSearchRelevance(a, q))
    : [];

  let externalMatches: ReturnType<typeof mapBook>[] = [];
  const existingExternalIds = new Set(
    allLocal.map((b) => b.externalId).filter(Boolean)
  );

  let correctedQuery: string | null = null;

  if (includeExternal && sourceParam !== "local" && q.length >= 2) {
    const [fetched, suggestion] = await Promise.all([
      searchExternalBooks(q, {
        newOnly,
        limit: 12,
        source: sourceParam,
      }),
      containsHebrew(q) ? suggestHebrewSpelling(q) : Promise.resolve(null),
    ]);

    externalMatches = fetched.filter((b) => !existingExternalIds.has(b.externalId));

    const topRawScore =
      externalMatches.length > 0
        ? scoreSearchRelevance(externalMatches[0], q)
        : 0;
    const hasStrongLocal =
      localMatches.length > 0 && scoreSearchRelevance(localMatches[0], q) >= 340;

    if (suggestion && !hasStrongLocal && topRawScore < 450) {
      correctedQuery = suggestion;

      if (shouldIncludeLocal) {
        const extraLocal = allLocal.filter((b) => {
          if (newOnly && !b.isNewRelease) return false;
          return matchesBookQuery(b, suggestion);
        });
        const seenLocal = new Set(localMatches.map((b) => b.id));
        localMatches = [
          ...localMatches,
          ...extraLocal.filter((b) => !seenLocal.has(b.id)),
        ].sort(
          (a, b) =>
            scoreSearchRelevance(b, suggestion) -
            scoreSearchRelevance(a, suggestion)
        );
      }

      const correctedExternal = await searchExternalBooks(suggestion, {
        newOnly,
        limit: 12,
        source: sourceParam,
      });
      const filteredCorrected = correctedExternal.filter(
        (b) => !existingExternalIds.has(b.externalId)
      );
      if (filteredCorrected.length > 0) {
        const seenExt = new Set(filteredCorrected.map((b) => b.id));
        externalMatches = [
          ...filteredCorrected,
          ...externalMatches.filter((b) => !seenExt.has(b.id)),
        ].slice(0, 12);
      }
    }
  } else if (containsHebrew(q) && localMatches.length === 0 && q.length >= 3) {
    const suggestion = await suggestHebrewSpelling(q);
    if (suggestion) {
      const extraLocal = allLocal
        .filter((b) => {
          if (newOnly && !b.isNewRelease) return false;
          return matchesBookQuery(b, suggestion);
        })
        .sort(
          (a, b) =>
            scoreSearchRelevance(b, suggestion) -
            scoreSearchRelevance(a, suggestion)
        );
      if (extraLocal.length > 0) {
        correctedQuery = suggestion;
        localMatches = extraLocal;
      }
    }
  }

  return NextResponse.json({
    local: localMatches,
    external: externalMatches,
    source: sourceParam,
    correctedQuery,
  });
}
