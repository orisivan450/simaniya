"use client";

import { useEffect, useState } from "react";
import type { Book, ShelfStatus } from "@/lib/types";
import { BookCover } from "./BookCover";
import { StarRating } from "./StarRating";
import {
  X,
  Search,
  Plus,
  Check,
  Loader2,
  Globe,
  Sparkles,
  BookOpenCheck,
  Database,
  CheckCircle2,
  BookOpen,
  Bookmark,
  User,
} from "lucide-react";

type SearchSource = "all" | "local" | "nli" | "google_books" | "open_library";

const SHELF_TARGET_OPTIONS: {
  id: ShelfStatus;
  label: string;
  shortLabel: string;
  hint: string;
  icon: typeof CheckCircle2;
}[] = [
  {
    id: "read",
    label: "ספר שקראתי",
    shortLabel: "קראתי",
    hint: "משקל גבוה באלגוריתם לפי הדירוג שלך",
    icon: CheckCircle2,
  },
  {
    id: "reading",
    label: "קורא עכשיו",
    shortLabel: "קורא עכשיו",
    hint: "מחזק ז'אנרים ונושאים שמעניינים אותך כרגע",
    icon: BookOpen,
  },
  {
    id: "want_to_read",
    label: "רוצה לקרוא",
    shortLabel: "רוצה לקרוא",
    hint: "מסמן לאלגוריתם סגנונות שמושכים אותך",
    icon: Bookmark,
  },
];

const SOURCE_OPTIONS: { id: SearchSource; label: string }[] = [
  { id: "all", label: "כל המאגרים" },
  { id: "nli", label: "הספרייה הלאומית" },
  { id: "google_books", label: "Google Books" },
  { id: "open_library", label: "Open Library" },
  { id: "local", label: "מאגר סימנייה" },
];

const GENRE_OPTIONS = [
  "מותחן ריגול",
  "מתח פסיכולוגי",
  "ספרות ישראלית",
  "מדע בדיוני",
  "פנטזיה",
  "פסיכולוגיה וכלכלה",
  "התפתחות אישית",
  "עיון וטכנולוגיה",
  "רומן עכשווי",
  "רומן היסטורי",
  "היסטוריה",
  "עדות וביוגרפיה",
];

interface BulkAddReadBooksModalProps {
  open: boolean;
  onClose: () => void;
  userId: string;
  initialShelf?: ShelfStatus;
  shelfStatusByBookId: Record<string, ShelfStatus>;
  localBooks: Book[];
  onBooksAdded: () => Promise<void>;
}

export function BulkAddReadBooksModal({
  open,
  onClose,
  userId,
  initialShelf = "read",
  shelfStatusByBookId,
  localBooks,
  onBooksAdded,
}: BulkAddReadBooksModalProps) {
  const [targetShelf, setTargetShelf] = useState<ShelfStatus>(initialShelf);
  const [query, setQuery] = useState("");
  const [authorQuery, setAuthorQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState<SearchSource>("all");
  const [localResults, setLocalResults] = useState<Book[]>([]);
  const [externalResults, setExternalResults] = useState<Book[]>([]);
  const [correctedQuery, setCorrectedQuery] = useState<string | null>(null);
  const [correctedAuthor, setCorrectedAuthor] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);

  const [ratingsById, setRatingsById] = useState<Record<string, number>>({});
  const [addedByBookId, setAddedByBookId] = useState<Record<string, ShelfStatus>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [enriching, setEnriching] = useState(false);
  const [enrichedBook, setEnrichedBook] = useState<Book | null>(null);
  const [enrichError, setEnrichError] = useState<string | null>(null);

  const combinedSearchText = [query.trim(), authorQuery.trim()]
    .filter(Boolean)
    .join(" ");

  async function handleSmartEnrich() {
    if (combinedSearchText.length < 2) return;
    setEnriching(true);
    setEnrichError(null);
    setEnrichedBook(null);
    try {
      const res = await fetch("/api/books/enrich", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: combinedSearchText }),
      });
      const data = (await res.json()) as { book?: Book; error?: string };
      if (!res.ok || !data.book) {
        setEnrichError(data.error || "לא נמצאו פרטים ברשת");
        return;
      }
      setEnrichedBook(data.book);
    } catch {
      setEnrichError("שגיאה בשליפת הפרטים");
    } finally {
      setEnriching(false);
    }
  }

  // Quick manual book add
  const [showCustom, setShowCustom] = useState(false);
  const [customTitle, setCustomTitle] = useState("");
  const [customAuthor, setCustomAuthor] = useState("");
  const [customGenre, setCustomGenre] = useState("ספרות ישראלית");
  const [customRating, setCustomRating] = useState(5);
  const [addingCustom, setAddingCustom] = useState(false);

  useEffect(() => {
    if (open) {
      setTargetShelf(initialShelf);
      setQuery("");
      setAuthorQuery("");
      setCorrectedQuery(null);
      setCorrectedAuthor(null);
      setExternalResults([]);
      setAddedByBookId({});
      setEnrichedBook(null);
      setEnrichError(null);
      setShowCustom(false);
    }
  }, [open, initialShelf]);

  // Instant local search + race-condition-safe external search with AbortController
  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    const trimmedAuthor = authorQuery.trim();
    if (!trimmed && !trimmedAuthor) {
      setLocalResults(
        sourceFilter === "all" || sourceFilter === "local"
          ? localBooks.filter((b) => shelfStatusByBookId[b.id] !== targetShelf)
          : []
      );
      setExternalResults([]);
      setCorrectedQuery(null);
      setCorrectedAuthor(null);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    setSearching(true);

    // 1. Instant local match right away (0ms) so UI never flickers
    if (sourceFilter === "all" || sourceFilter === "local") {
      const qLower = trimmed.toLowerCase();
      const aLower = trimmedAuthor.toLowerCase();
      const instantLocal = localBooks.filter((b) => {
        if (shelfStatusByBookId[b.id] === targetShelf) return false;
        const matchQ =
          !qLower ||
          b.title.toLowerCase().includes(qLower) ||
          b.author.toLowerCase().includes(qLower);
        const matchA = !aLower || b.author.toLowerCase().includes(aLower);
        return matchQ && matchA;
      });
      if (instantLocal.length > 0) {
        setLocalResults(instantLocal);
      }
    } else {
      setLocalResults([]);
    }

    // 2. Debounced full fuzzy + Hebrew spell-correction + external API search
    const hasMinLength = trimmed.length >= 2 || trimmedAuthor.length >= 2;
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          q: trimmed,
          author: trimmedAuthor,
          source: sourceFilter,
          external: hasMinLength && sourceFilter !== "local" ? "true" : "false",
        });
        const res = await fetch(`/api/books/search?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          local?: Book[];
          external?: Book[];
          correctedQuery?: string | null;
          correctedAuthor?: string | null;
        };
        if (controller.signal.aborted) return;
        setLocalResults(
          (data.local ?? []).filter((b) => shelfStatusByBookId[b.id] !== targetShelf)
        );
        setExternalResults(data.external ?? []);
        setCorrectedQuery(data.correctedQuery ?? null);
        setCorrectedAuthor(data.correctedAuthor ?? null);
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 350);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, authorQuery, sourceFilter, targetShelf, open, localBooks, shelfStatusByBookId]);

  if (!open) return null;

  const activeShelfMeta =
    SHELF_TARGET_OPTIONS.find((s) => s.id === targetShelf) ??
    SHELF_TARGET_OPTIONS[0];
  const addedCount = Object.keys(addedByBookId).length;

  async function handleQuickAdd(book: Book) {
    setSavingId(book.id);
    const rating = targetShelf === "read" ? (ratingsById[book.id] ?? 5) : null;
    try {
      let bookId = book.id;
      if (book.source !== "local") {
        const impRes = await fetch("/api/books/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ book }),
        });
        const impData = (await impRes.json()) as { id: string };
        bookId = impData.id;
      }

      await fetch("/api/books/shelf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId,
          bookId,
          status: targetShelf,
          rating,
        }),
      });

      setAddedByBookId((prev) => ({ ...prev, [book.id]: targetShelf }));
    } finally {
      setSavingId(null);
    }
  }

  async function handleAddCustom(e: React.FormEvent) {
    e.preventDefault();
    if (!customTitle.trim() || !customAuthor.trim()) return;
    setAddingCustom(true);
    try {
      const createRes = await fetch("/api/books/custom", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: customTitle,
          author: customAuthor,
          genre: customGenre,
        }),
      });
      const createData = (await createRes.json()) as { book?: Book };
      if (createRes.ok && createData.book) {
        await fetch("/api/books/shelf", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId,
            bookId: createData.book.id,
            status: targetShelf,
            rating: targetShelf === "read" ? customRating : null,
          }),
        });
        setAddedByBookId((prev) => ({
          ...prev,
          [createData.book!.id]: targetShelf,
        }));
        setCustomTitle("");
        setCustomAuthor("");
        setShowCustom(false);
      }
    } finally {
      setAddingCustom(false);
    }
  }

  async function handleDone() {
    if (addedCount > 0) {
      await onBooksAdded();
    }
    onClose();
  }

  function renderBookRow(book: Book, isExternal = false) {
    const addedShelf = addedByBookId[book.id];
    const isAdded = addedShelf === targetShelf;
    const isSaving = savingId === book.id;
    const rating = ratingsById[book.id] ?? 5;

    return (
      <div
        key={book.id}
        className={`rounded-xl border p-3 flex items-center gap-3 transition ${
          isAdded
            ? "bg-emerald-50/70 border-emerald-200"
            : "bg-white border-[#E8E2D9] hover:border-amber-300"
        }`}
      >
        <BookCover book={book} size="sm" showNewBadge={false} />
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <p className="font-serif font-bold text-sm text-stone-900 truncate">
              {book.title}
            </p>
            {isExternal && (
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200">
                {book.source === "nli"
                  ? "הספרייה הלאומית"
                  : book.source === "google_books"
                    ? "Google Books"
                    : "Open Library"}
              </span>
            )}
          </div>
          <p className="text-xs text-stone-500 truncate">
            {book.author} · {book.publishedYear}
          </p>
          {targetShelf === "read" ? (
            <div className="flex items-center gap-2">
              <StarRating
                value={rating}
                onChange={
                  isAdded
                    ? undefined
                    : (r) =>
                        setRatingsById((prev) => ({
                          ...prev,
                          [book.id]: r,
                        }))
                }
                size="sm"
              />
              <span className="text-[11px] text-stone-400">
                {isAdded ? "נוסף למדף 'קראתי'" : "בחר דירוג"}
              </span>
            </div>
          ) : (
            <p className="text-[11px] text-stone-400">
              {isAdded
                ? `נוסף למדף '${activeShelfMeta.shortLabel}'`
                : `יתווסף למדף '${activeShelfMeta.shortLabel}' ויעדכן המלצות`}
            </p>
          )}
        </div>

        <button
          type="button"
          disabled={isAdded || isSaving}
          onClick={() => handleQuickAdd(book)}
          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition cursor-pointer ${
            isAdded
              ? "bg-emerald-700 text-white"
              : "bg-stone-900 hover:bg-stone-800 text-white"
          }`}
        >
          {isSaving ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : isAdded ? (
            <>
              <Check className="w-3.5 h-3.5" />
              נוסף
            </>
          ) : (
            <>
              <Plus className="w-3.5 h-3.5" />
              {activeShelfMeta.shortLabel}
            </>
          )}
        </button>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-stone-950/50 backdrop-blur-xs p-0 sm:p-4"
      onClick={handleDone}
    >
      <div
        className="bg-white rounded-t-3xl sm:rounded-2xl border border-[#E8E2D9] shadow-2xl w-full max-w-2xl max-h-[88dvh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="border-b border-[#E8E2D9] px-5 py-4 flex items-center justify-between bg-white">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
              <BookOpenCheck className="w-5 h-5" />
            </span>
            <div>
              <h2 className="font-bold text-stone-900 text-base">
                הוספת ספרים למדף
              </h2>
              <p className="text-xs text-stone-500">
                בחר לאיזה מדף להוסיף — כל ספר מעדכן ומדייק את אלגוריתם ההמלצות שלך
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDone}
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Target Shelf Selector */}
        <div className="px-4 pt-3 pb-2 bg-[#FAF8F5] border-b border-[#F0EBE3] space-y-1.5">
          <div className="grid grid-cols-3 gap-2">
            {SHELF_TARGET_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = targetShelf === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTargetShelf(opt.id)}
                  className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                    active
                      ? "bg-amber-700 text-white border-amber-700 shadow-xs"
                      : "bg-white border-[#E8E2D9] text-stone-700 hover:bg-stone-50"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {opt.label}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-stone-500 text-center">
            {activeShelfMeta.hint}
          </p>
        </div>

        {/* Search Controls */}
        <div className="p-4 border-b border-[#F0EBE3] bg-[#FAF8F5] space-y-2.5">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 flex-1">
              {/* Book Title Field */}
              <div className="relative">
                <Search className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="שם הספר (עברית או אנגלית)..."
                  className="w-full rounded-xl border border-[#E8E2D9] bg-white pr-10 pl-8 py-2.5 text-sm focus:outline-none focus:border-amber-600"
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

              {/* Author Field (with Hebrew typo tolerance & spell-correction) */}
              <div className="relative">
                <User className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={authorQuery}
                  onChange={(e) => setAuthorQuery(e.target.value)}
                  placeholder="מחבר (למשל: דוד גרוסמן, אתגר קרת)..."
                  className="w-full rounded-xl border border-[#E8E2D9] bg-white pr-10 pl-8 py-2.5 text-sm focus:outline-none focus:border-amber-600"
                />
                {searching ? (
                  <Loader2 className="w-4 h-4 text-amber-700 animate-spin absolute left-2.5 top-1/2 -translate-y-1/2" />
                ) : authorQuery ? (
                  <button
                    type="button"
                    onClick={() => setAuthorQuery("")}
                    aria-label="נקה מחבר"
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                ) : null}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowCustom((s) => {
                  const next = !s;
                  if (next) {
                    if (!customTitle && query.trim()) setCustomTitle(query.trim());
                    if (!customAuthor && authorQuery.trim())
                      setCustomAuthor(authorQuery.trim());
                  }
                  return next;
                });
              }}
              className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900 hover:bg-amber-100 shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              הוסף ידנית
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-500 ml-1">
                <Database className="w-3.5 h-3.5" />
                מאגר:
              </span>
              {SOURCE_OPTIONS.map((opt) => {
                const active = sourceFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSourceFilter(opt.id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                      active
                        ? "bg-stone-900 text-white"
                        : "bg-white border border-[#E8E2D9] text-stone-700 hover:bg-stone-100"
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
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-950 text-[11px] font-bold transition cursor-pointer"
              >
                {enriching ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Sparkles className="w-3 h-3" />
                )}
                שלוף פרטים אוטומטית מהרשת
              </button>
            )}
          </div>

          {(correctedQuery || correctedAuthor) && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-1.5 text-xs text-amber-950">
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
                  if (correctedQuery) setQuery(correctedQuery);
                  if (correctedAuthor) setAuthorQuery(correctedAuthor);
                }}
                className="text-[11px] font-bold text-amber-800 hover:underline cursor-pointer"
              >
                החלף חיפוש
              </button>
            </div>
          )}

          {enrichError && (
            <p className="text-[11px] text-rose-700 font-medium">{enrichError}</p>
          )}

          {enrichedBook && (
            <div className="rounded-xl bg-amber-50 border border-amber-300 p-3 space-y-2">
              <p className="text-[11px] font-bold text-amber-900 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" />
                נשלפו פרטים אוטומטית מהרשת (מחבר, עטיפה וז&apos;אנר להמלצות):
              </p>
              {renderBookRow(enrichedBook, true)}
              <div className="flex flex-wrap gap-1 pt-0.5">
                {enrichedBook.genres.map((g) => (
                  <span
                    key={g}
                    className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-amber-200 text-amber-950"
                  >
                    ז&apos;אנר: {g}
                  </span>
                ))}
              </div>
            </div>
          )}

          {showCustom && (
            <form
              onSubmit={handleAddCustom}
              className="rounded-xl bg-white border border-amber-200 p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5"
            >
              <input
                type="text"
                required
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="שם הספר"
                className="rounded-lg border border-[#E8E2D9] px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                required
                value={customAuthor}
                onChange={(e) => setCustomAuthor(e.target.value)}
                placeholder="שם הסופר/ת"
                className="rounded-lg border border-[#E8E2D9] px-2.5 py-1.5 text-xs"
              />
              <select
                value={customGenre}
                onChange={(e) => setCustomGenre(e.target.value)}
                className="rounded-lg border border-[#E8E2D9] px-2.5 py-1.5 text-xs"
              >
                {GENRE_OPTIONS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
              <div className="flex items-center justify-between gap-2">
                {targetShelf === "read" ? (
                  <StarRating
                    value={customRating}
                    onChange={setCustomRating}
                    size="sm"
                  />
                ) : (
                  <span className="text-[11px] text-stone-500">
                    מדף: {activeShelfMeta.shortLabel}
                  </span>
                )}
                <button
                  type="submit"
                  disabled={addingCustom}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-700 text-white text-xs font-semibold hover:bg-amber-800 cursor-pointer"
                >
                  {addingCustom ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Plus className="w-3 h-3" />
                  )}
                  הוסף ל{activeShelfMeta.shortLabel}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Scrollable Book List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {localResults.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-bold text-stone-500">
                במאגר סימנייה ({localResults.length}):
              </p>
              <div className="space-y-2">
                {localResults.slice(0, 20).map((b) => renderBookRow(b, false))}
              </div>
            </div>
          )}

          {externalResults.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-bold text-sky-800 flex items-center gap-1">
                <Globe className="w-3.5 h-3.5" />
                תוצאות חיות ממאגר Open Library העולמי ({externalResults.length}):
              </p>
              <div className="space-y-2">
                {externalResults.map((b) => renderBookRow(b, true))}
              </div>
            </div>
          )}

          {!searching &&
            localResults.length === 0 &&
            externalResults.length === 0 && (
              <p className="text-xs text-stone-500 text-center py-8">
                לא נמצאו ספרים תואמים — תוכל להוסיף כל ספר תוך שניות דרך כפתור &quot;הוסף ידנית&quot; למעלה.
              </p>
            )}
        </div>

        {/* Footer */}
        <div className="border-t border-[#E8E2D9] px-5 pt-3.5 safe-bottom-lg bg-white flex items-center justify-between gap-3 shrink-0">
          <span className="text-xs font-semibold text-emerald-800 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-amber-600" />
            {addedCount > 0
              ? `נוספו ${addedCount} ספרים למדפים שלך!`
              : "הוסף ספרים לכל מדף כדי לדייק את ההמלצות"}
          </span>
          <button
            type="button"
            onClick={handleDone}
            className="px-5 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-sm font-bold shadow-xs cursor-pointer"
          >
            {addedCount > 0 ? "סיימתי — עדכן המלצות" : "סגור"}
          </button>
        </div>
      </div>
    </div>
  );
}
