"use client";

import { useState } from "react";
import type { Book, ShelfStatus } from "@/lib/types";
import { BookCover } from "./BookCover";
import {
  Search,
  Globe,
  Sparkles,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Loader2,
  Download,
  RefreshCw,
  Database,
  ExternalLink,
  User,
  X,
} from "lucide-react";

type SearchSource = "all" | "local" | "nli" | "google_books" | "open_library";

const SOURCE_OPTIONS: { id: SearchSource; label: string }[] = [
  { id: "all", label: "כל המאגרים" },
  { id: "nli", label: "הספרייה הלאומית" },
  { id: "google_books", label: "Google Books" },
  { id: "open_library", label: "Open Library" },
  { id: "local", label: "מאגר סימנייה" },
];

interface DiscoverViewProps {
  localBooks: Book[];
  shelfStatusByBookId: Record<string, ShelfStatus>;
  onUpdateShelf: (bookId: string, status: ShelfStatus | "remove") => Promise<void>;
  onImportExternalBook: (book: Book, status?: ShelfStatus) => Promise<void>;
  onFinishBook: (book: Book) => void;
  onSelectBook: (book: Book) => void;
  onSyncComplete: (addedCount: number, totalBooksInDb: number) => Promise<void>;
}

const QUICK_TOPICS = [
  { label: "חדשים 2025–2026", query: "", newOnly: true },
  { label: "מותחן ריגול", query: "מותחן ריגול", newOnly: false },
  { label: "ספרות ישראלית", query: "ספרות ישראלית", newOnly: false },
  { label: "מתח פסיכולוגי", query: "מתח פסיכולוגי", newOnly: false },
  { label: "מדע בדיוני", query: "מדע בדיוני", newOnly: false },
  { label: "פסיכולוגיה וכלכלה", query: "פסיכולוגיה וכלכלה", newOnly: false },
  { label: "התפתחות אישית", query: "התפתחות אישית", newOnly: false },
  { label: "פנטזיה", query: "פנטזיה", newOnly: false },
];

export function DiscoverView({
  localBooks,
  shelfStatusByBookId,
  onUpdateShelf,
  onImportExternalBook,
  onFinishBook,
  onSelectBook,
  onSyncComplete,
}: DiscoverViewProps) {
  const [query, setQuery] = useState("");
  const [authorQuery, setAuthorQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState<SearchSource>("all");
  const [newOnly, setNewOnly] = useState(false);
  const [localResults, setLocalResults] = useState<Book[] | null>(null);
  const [externalResults, setExternalResults] = useState<Book[]>([]);
  const [correctedQuery, setCorrectedQuery] = useState<string | null>(null);
  const [correctedAuthor, setCorrectedAuthor] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [importingId, setImportingId] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncBatchIndex, setSyncBatchIndex] = useState(0);
  const [enriching, setEnriching] = useState(false);
  const [enrichedBook, setEnrichedBook] = useState<Book | null>(null);

  const combinedSearchText = [query.trim(), authorQuery.trim()]
    .filter(Boolean)
    .join(" ");

  async function handleSmartEnrich() {
    if (combinedSearchText.length < 2) return;
    setEnriching(true);
    setEnrichedBook(null);
    try {
      const res = await fetch("/api/books/enrich", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: combinedSearchText }),
      });
      const data = (await res.json()) as { book?: Book };
      if (res.ok && data.book) {
        setEnrichedBook(data.book);
      }
    } finally {
      setEnriching(false);
    }
  }

  async function handleSyncHebrew() {
    setSyncing(true);
    try {
      const res = await fetch("/api/books/sync-hebrew", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batchIndex: syncBatchIndex }),
      });
      const data = (await res.json()) as {
        addedCount?: number;
        totalBooksInDb?: number;
        nextBatchIndex?: number;
      };
      setSyncBatchIndex(data.nextBatchIndex ?? syncBatchIndex + 1);
      await onSyncComplete(data.addedCount ?? 0, data.totalBooksInDb ?? localBooks.length);
    } finally {
      setSyncing(false);
    }
  }

  const displayedLocal =
    localResults ??
    (newOnly ? localBooks.filter((b) => b.isNewRelease) : localBooks);

  async function runSearch(
    q: string,
    onlyNew: boolean,
    src: SearchSource = sourceFilter,
    author: string = authorQuery
  ) {
    setSearching(true);
    setHasSearched(true);
    try {
      const params = new URLSearchParams({
        q,
        author,
        newOnly: String(onlyNew),
        source: src,
        external: src === "local" ? "false" : "true",
      });
      const res = await fetch(`/api/books/search?${params.toString()}`);
      const data = (await res.json()) as {
        local: Book[];
        external: Book[];
        correctedQuery?: string | null;
        correctedAuthor?: string | null;
      };
      setLocalResults(data.local ?? []);
      setExternalResults(data.external ?? []);
      setCorrectedQuery(data.correctedQuery ?? null);
      setCorrectedAuthor(data.correctedAuthor ?? null);
    } finally {
      setSearching(false);
    }
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    runSearch(query, newOnly, sourceFilter, authorQuery);
  }

  async function handleImport(book: Book, status?: ShelfStatus) {
    setImportingId(book.id);
    try {
      await onImportExternalBook(book, status);
      setExternalResults((prev) => prev.filter((b) => b.id !== book.id));
    } finally {
      setImportingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Search Header */}
      <div className="rounded-2xl bg-white border border-[#E8E2D9] p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-stone-900">
              גילוי ספרים וחיפוש חי בקטלוג הספרייה הלאומית של ישראל (NLI)
            </h2>
            <p className="text-xs text-stone-500">
              חפש כל ספר או סופר בעברית או באנגלית — תוכל לייבא ספרים ישירות למאגר סימנייה ולמדף שלך
            </p>
          </div>
          <button
            type="button"
            disabled={syncing}
            onClick={handleSyncHebrew}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-950 text-xs font-semibold transition cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "מסנכרן ספרים בעברית..." : "סנכרן עוד ספרים בעברית מה-API"}
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="flex flex-col lg:flex-row gap-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 flex-1">
            <div className="relative">
              <Search className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="חפש שם ספר או נושא..."
                className="w-full rounded-xl border border-[#E8E2D9] bg-[#FAF8F5] pr-10 pl-8 py-2.5 text-sm focus:outline-none focus:border-amber-600 focus:bg-white"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="נקה שם ספר"
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <div className="relative">
              <User className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={authorQuery}
                onChange={(e) => setAuthorQuery(e.target.value)}
                placeholder="מחבר (למשל: יובל נח הררי, אתגר קרת)..."
                className="w-full rounded-xl border border-[#E8E2D9] bg-[#FAF8F5] pr-10 pl-8 py-2.5 text-sm focus:outline-none focus:border-amber-600 focus:bg-white"
              />
              {authorQuery && (
                <button
                  type="button"
                  onClick={() => setAuthorQuery("")}
                  aria-label="נקה מחבר"
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
          <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-[#E8E2D9] bg-[#FAF8F5] text-xs font-medium text-stone-700 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={newOnly}
              onChange={(e) => setNewOnly(e.target.checked)}
              className="accent-amber-700"
            />
            חדשים בלבד (2025–2026)
          </label>
          <button
            type="submit"
            disabled={searching}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-sm font-semibold transition cursor-pointer shrink-0"
          >
            {searching ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Search className="w-4 h-4" />
            )}
            חפש
          </button>
        </form>

        {/* Source Filter Pills + Google Search Link */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-stone-500 ml-1">
              <Database className="w-3.5 h-3.5" />
              סינון מאגר:
            </span>
            {SOURCE_OPTIONS.map((opt) => {
              const active = sourceFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setSourceFilter(opt.id);
                    if (combinedSearchText.length >= 2 || hasSearched) {
                      runSearch(query, newOnly, opt.id, authorQuery);
                    }
                  }}
                  className={`px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
                    active
                      ? "bg-stone-900 text-white"
                      : "bg-[#FAF8F5] border border-[#E8E2D9] text-stone-700 hover:bg-stone-100"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {combinedSearchText.length >= 2 && (
            <button
              type="button"
              disabled={enriching}
              onClick={handleSmartEnrich}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-950 text-xs font-bold transition cursor-pointer"
            >
              {enriching ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              שלוף פרטי ספר אוטומטית מהרשת
            </button>
          )}
        </div>

        {enrichedBook && (
          <div className="rounded-2xl bg-amber-50/80 border border-amber-300 p-4 flex flex-col sm:flex-row gap-4 items-start">
            <BookCover book={enrichedBook} size="md" />
            <div className="flex-1 min-w-0 space-y-1.5">
              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-200 text-amber-950">
                <Sparkles className="w-3 h-3" />
                נשלף והועשר אוטומטית (מחבר, עטיפה וז&apos;אנר)
              </span>
              <h4 className="font-serif font-bold text-stone-900 text-base">
                {enrichedBook.title}
              </h4>
              <p className="text-xs text-stone-600">
                {enrichedBook.author} · {enrichedBook.publishedYear} · {enrichedBook.pages} עמ&apos;
              </p>
              <div className="flex flex-wrap gap-1">
                {enrichedBook.genres.map((g) => (
                  <span
                    key={g}
                    className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-white border border-amber-200 text-stone-700"
                  >
                    {g}
                  </span>
                ))}
              </div>
              <p className="text-xs text-stone-600 line-clamp-2">
                {enrichedBook.description}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    handleImport(enrichedBook, "want_to_read");
                    setEnrichedBook(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  ייבא והוסף לרשימת הקריאה
                </button>
                <button
                  type="button"
                  onClick={() => onFinishBook(enrichedBook)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#E8E2D9] bg-white text-stone-700 hover:bg-stone-50 text-xs font-medium cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  סיימתי ושתף
                </button>
              </div>
            </div>
          </div>
        )}

        {(correctedQuery || correctedAuthor) && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2 text-xs text-amber-950">
            <span>
              תיקון כתיב אוטומטי: מציג תוצאות עבור{" "}
              {correctedQuery && (
                <>
                  הספר <strong className="underline">{correctedQuery}</strong>
                </>
              )}
              {correctedQuery && correctedAuthor && " · "}
              {correctedAuthor && (
                <>
                  המחבר <strong className="underline">{correctedAuthor}</strong>
                </>
              )}
            </span>
            <button
              type="button"
              onClick={() => {
                const nextQ = correctedQuery ?? query;
                const nextA = correctedAuthor ?? authorQuery;
                if (correctedQuery) setQuery(correctedQuery);
                if (correctedAuthor) setAuthorQuery(correctedAuthor);
                runSearch(nextQ, newOnly, sourceFilter, nextA);
              }}
              className="text-xs font-bold text-amber-800 hover:underline cursor-pointer"
            >
              החלף חיפוש
            </button>
          </div>
        )}

        {/* Quick Chips */}
        <div className="flex flex-wrap gap-1.5">
          {QUICK_TOPICS.map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={() => {
                setQuery(chip.query);
                setNewOnly(chip.newOnly);
                runSearch(chip.query, chip.newOnly);
              }}
              className="px-3 py-1 rounded-full bg-[#FAF8F5] hover:bg-amber-50 border border-[#E8E2D9] text-xs font-medium text-stone-700 transition cursor-pointer"
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {/* External API Results */}
      {externalResults.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
            <Globe className="w-4 h-4 text-amber-700" />
            תוצאות חיות מהספרייה הלאומית / Open Library ({externalResults.length})
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {externalResults.map((book) => (
              <div
                key={book.id}
                className="rounded-2xl bg-white border border-amber-200/80 p-4 flex gap-3.5 shadow-xs"
              >
                <BookCover book={book} size="md" />
                <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200">
                        {book.source === "nli"
                          ? "הספרייה הלאומית"
                          : book.source === "google_books"
                            ? "Google Books"
                            : "Open Library"}
                      </span>
                    </div>
                    <h4 className="font-serif font-bold text-stone-900 text-base leading-snug">
                      {book.title}
                    </h4>
                    <p className="text-xs text-stone-500">
                      {book.author} · {book.publishedYear}
                    </p>
                    <p className="text-xs text-stone-600 line-clamp-2">
                      {book.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      disabled={importingId === book.id}
                      onClick={() => handleImport(book, "want_to_read")}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold cursor-pointer"
                    >
                      {importingId === book.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      ייבא והוסף לרשימת הקריאה
                    </button>
                    <button
                      type="button"
                      onClick={() => onFinishBook(book)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#E8E2D9] text-stone-700 hover:bg-stone-50 text-xs font-medium cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      סיימתי
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Local Catalog */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-amber-600" />
            {hasSearched
              ? `תוצאות במאגר סימנייה (${displayedLocal.length})`
              : `קטלוג סימנייה וחדשים על המדף (${displayedLocal.length})`}
          </h3>
          {hasSearched && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setNewOnly(false);
                setLocalResults(null);
                setExternalResults([]);
                setHasSearched(false);
              }}
              className="text-xs text-amber-800 hover:underline cursor-pointer"
            >
              אפס חיפוש
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {displayedLocal.map((book) => {
            const status = shelfStatusByBookId[book.id];
            const isSaved = status === "want_to_read";
            const isRead = status === "read";
            return (
              <div
                key={book.id}
                className="rounded-2xl bg-white border border-[#E8E2D9] p-4 flex gap-3.5 shadow-xs hover:shadow-md transition"
              >
                <button
                  type="button"
                  onClick={() => onSelectBook(book)}
                  className="shrink-0 cursor-pointer hover:scale-[1.03] transition self-start"
                >
                  <BookCover book={book} size="md" />
                </button>
                <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => onSelectBook(book)}
                      className="text-right font-serif font-bold text-stone-900 hover:text-amber-800 transition text-base leading-snug cursor-pointer"
                    >
                      {book.title}
                    </button>
                    <p className="text-xs text-stone-500">
                      {book.author} · {book.publishedYear} · {book.pages} עמ&apos;
                    </p>
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {book.genres.map((g) => (
                        <span
                          key={g}
                          className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-[#FAF8F5] border border-[#E8E2D9] text-stone-600"
                        >
                          {g}
                        </span>
                      ))}
                    </div>
                    <p className="text-xs text-stone-600 line-clamp-2">
                      {book.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    {!isRead ? (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateShelf(
                            book.id,
                            isSaved ? "remove" : "want_to_read"
                          )
                        }
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                          isSaved
                            ? "bg-amber-100 text-amber-900 border border-amber-300"
                            : "bg-stone-900 text-white hover:bg-stone-800"
                        }`}
                      >
                        {isSaved ? (
                          <>
                            <BookmarkCheck className="w-3.5 h-3.5" />
                            ברשימת הקריאה
                          </>
                        ) : (
                          <>
                            <Bookmark className="w-3.5 h-3.5" />
                            רוצה לקרוא
                          </>
                        )}
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        כבר קראת
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => onFinishBook(book)}
                      className="text-xs font-medium text-amber-800 hover:underline mr-auto cursor-pointer"
                    >
                      שתף שסיימתי
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
