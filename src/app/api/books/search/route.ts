import { NextRequest, NextResponse } from "next/server";
import { dbAll } from "@/lib/db";
import { mapBook } from "@/lib/recommendations";
import {
  containsHebrew,
  matchesBookQuery,
  scoreSearchRelevance,
  searchExternalBooks,
  suggestHebrewAuthorSpelling,
  suggestHebrewSpelling,
  type BookSearchSource,
} from "@/lib/bookApi";

export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") || "").trim();
  const author = (request.nextUrl.searchParams.get("author") || "").trim();
  const newOnly = request.nextUrl.searchParams.get("newOnly") === "true";
  const includeExternal = request.nextUrl.searchParams.get("external") !== "false";
  const sourceParam = (request.nextUrl.searchParams.get("source") ||
    "all") as BookSearchSource;

  const rawLocal = await dbAll<Parameters<typeof mapBook>[0]>(
    "SELECT * FROM books ORDER BY is_new_release DESC, published_year DESC, title ASC"
  );
  const allLocal = rawLocal.map(mapBook);
  const uniqueLocalAuthors = Array.from(
    new Set(
      allLocal
        .map((b) => b.author)
        .filter((a) => a && a !== "מחבר לא ידוע")
    )
  );

  const shouldIncludeLocal = sourceParam === "all" || sourceParam === "local";
  let localMatches = shouldIncludeLocal
    ? allLocal
        .filter((b) => {
          if (newOnly && !b.isNewRelease) return false;
          return matchesBookQuery(b, q, author);
        })
        .sort(
          (a, b) =>
            scoreSearchRelevance(b, q, author) -
            scoreSearchRelevance(a, q, author)
        )
    : [];

  let externalMatches: ReturnType<typeof mapBook>[] = [];
  const existingExternalIds = new Set(
    allLocal.map((b) => b.externalId).filter(Boolean)
  );

  let correctedQuery: string | null = null;
  let correctedAuthor: string | null = null;

  const hasSearchTerm = q.length >= 2 || author.length >= 2;

  if (includeExternal && sourceParam !== "local" && hasSearchTerm) {
    const [fetched, titleSuggestion, authorSuggestion] = await Promise.all([
      searchExternalBooks(q, {
        newOnly,
        limit: 12,
        source: sourceParam,
        author,
      }),
      q.length >= 3 && containsHebrew(q)
        ? suggestHebrewSpelling(q)
        : Promise.resolve(null),
      author.length >= 2
        ? suggestHebrewAuthorSpelling(author, uniqueLocalAuthors)
        : Promise.resolve(null),
    ]);

    externalMatches = fetched.filter((b) => !existingExternalIds.has(b.externalId));

    const topRawScore =
      externalMatches.length > 0
        ? scoreSearchRelevance(externalMatches[0], q, author)
        : 0;
    const hasStrongLocal =
      localMatches.length > 0 &&
      scoreSearchRelevance(localMatches[0], q, author) >= 340;

    const shouldApplyTitleCorrection = Boolean(
      titleSuggestion && !hasStrongLocal && topRawScore < 450
    );
    const shouldApplyAuthorCorrection = Boolean(
      authorSuggestion && (externalMatches.length < 4 || topRawScore < 550)
    );

    if (shouldApplyTitleCorrection || shouldApplyAuthorCorrection) {
      const effectiveQ = shouldApplyTitleCorrection ? titleSuggestion! : q;
      const effectiveAuthor = shouldApplyAuthorCorrection
        ? authorSuggestion!
        : author;

      if (shouldApplyTitleCorrection) correctedQuery = titleSuggestion!;
      if (shouldApplyAuthorCorrection) correctedAuthor = authorSuggestion!;

      if (shouldIncludeLocal) {
        const extraLocal = allLocal.filter((b) => {
          if (newOnly && !b.isNewRelease) return false;
          return matchesBookQuery(b, effectiveQ, effectiveAuthor);
        });
        const seenLocal = new Set(localMatches.map((b) => b.id));
        localMatches = [
          ...localMatches,
          ...extraLocal.filter((b) => !seenLocal.has(b.id)),
        ].sort(
          (a, b) =>
            scoreSearchRelevance(b, effectiveQ, effectiveAuthor) -
            scoreSearchRelevance(a, effectiveQ, effectiveAuthor)
        );
      }

      const correctedExternal = await searchExternalBooks(effectiveQ, {
        newOnly,
        limit: 12,
        source: sourceParam,
        author: effectiveAuthor,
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
  } else if (hasSearchTerm) {
    // Local-only mode: still apply Hebrew spell correction for title & author
    const [titleSuggestion, authorSuggestion] = await Promise.all([
      q.length >= 3 && containsHebrew(q) && localMatches.length === 0
        ? suggestHebrewSpelling(q)
        : Promise.resolve(null),
      author.length >= 2
        ? suggestHebrewAuthorSpelling(author, uniqueLocalAuthors)
        : Promise.resolve(null),
    ]);

    const effectiveQ = titleSuggestion || q;
    const effectiveAuthor = authorSuggestion || author;

    if (titleSuggestion || authorSuggestion) {
      const extraLocal = allLocal
        .filter((b) => {
          if (newOnly && !b.isNewRelease) return false;
          return matchesBookQuery(b, effectiveQ, effectiveAuthor);
        })
        .sort(
          (a, b) =>
            scoreSearchRelevance(b, effectiveQ, effectiveAuthor) -
            scoreSearchRelevance(a, effectiveQ, effectiveAuthor)
        );
      if (extraLocal.length > 0) {
        if (titleSuggestion) correctedQuery = titleSuggestion;
        if (authorSuggestion) correctedAuthor = authorSuggestion;
        const seenLocal = new Set(localMatches.map((b) => b.id));
        localMatches = [
          ...localMatches,
          ...extraLocal.filter((b) => !seenLocal.has(b.id)),
        ];
      }
    }
  }

  return NextResponse.json({
    local: localMatches,
    external: externalMatches,
    source: sourceParam,
    correctedQuery,
    correctedAuthor,
  });
}
