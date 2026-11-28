"use client";

import { useEffect, useState } from "react";
import type { Book, User } from "@/lib/types";
import { BookCover } from "./BookCover";
import { StarRating } from "./StarRating";
import {
  Sparkles,
  Search,
  Check,
  Plus,
  Globe,
  Loader2,
  BookMarked,
  X,
  LogOut,
} from "lucide-react";

interface OnboardingViewProps {
  user: User;
  onComplete: (updatedUser: User) => void;
  onLogout: () => void;
}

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

export function OnboardingView({
  user,
  onComplete,
  onLogout,
}: OnboardingViewProps) {
  const [catalog, setCatalog] = useState<Book[]>([]);
  const [externalResults, setExternalResults] = useState<Book[]>([]);
  const [query, setQuery] = useState("");
  const [selectedGenre, setSelectedGenre] = useState<string>("הכל");
  const [searchingExternal, setSearchingExternal] = useState(false);

  const [selectedMap, setSelectedMap] = useState<
    Record<string, { book: Book; rating: number }>
  >({});

  // Quick custom Hebrew book adder
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customTitle, setCustomTitle] = useState("");
  const [customAuthor, setCustomAuthor] = useState("");
  const [customGenre, setCustomGenre] = useState("מתח פסיכולוגי");
  const [addingCustom, setAddingCustom] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/books?userId=${user.id}`)
      .then((r) => r.json())
      .then((data: { books?: Book[] }) => {
        setCatalog(data.books ?? []);
      });
  }, [user.id]);

  // Live local + external Open Library Hebrew search as user types
  const [filteredLocal, setFilteredLocal] = useState<Book[]>([]);
  useEffect(() => {
    const trimmed = query.trim();
    const timer = setTimeout(async () => {
      if (!trimmed) {
        setFilteredLocal(
          selectedGenre === "הכל"
            ? catalog
            : catalog.filter((b) => b.genres.includes(selectedGenre))
        );
        setExternalResults([]);
        return;
      }
      const includeExt = trimmed.length >= 2;
      if (includeExt) setSearchingExternal(true);
      try {
        const res = await fetch(
          `/api/books/search?q=${encodeURIComponent(trimmed)}&external=${
            includeExt ? "true" : "false"
          }`
        );
        const data = (await res.json()) as {
          local?: Book[];
          external?: Book[];
        };
        const list = data.local ?? [];
        setFilteredLocal(
          selectedGenre === "הכל"
            ? list
            : list.filter((b) => b.genres.includes(selectedGenre))
        );
        setExternalResults(data.external ?? []);
      } finally {
        setSearchingExternal(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [query, selectedGenre, catalog]);

  async function handleExternalSearch() {
    if (query.trim().length < 2) return;
    setSearchingExternal(true);
    try {
      const res = await fetch(
        `/api/books/search?q=${encodeURIComponent(query)}&external=true`
      );
      const data = (await res.json()) as { external?: Book[] };
      setExternalResults(data.external ?? []);
    } finally {
      setSearchingExternal(false);
    }
  }

  function toggleSelectBook(book: Book) {
    setSelectedMap((prev) => {
      const copy = { ...prev };
      if (copy[book.id]) {
        delete copy[book.id];
      } else {
        copy[book.id] = { book, rating: 5 };
      }
      return copy;
    });
  }

  function updateRating(bookId: string, rating: number) {
    setSelectedMap((prev) => {
      if (!prev[bookId]) return prev;
      return {
        ...prev,
        [bookId]: { ...prev[bookId], rating },
      };
    });
  }

  async function handleAddCustomBook(e: React.FormEvent) {
    e.preventDefault();
    if (!customTitle.trim() || !customAuthor.trim()) return;
    setAddingCustom(true);
    try {
      const res = await fetch("/api/books/custom", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: customTitle,
          author: customAuthor,
          genre: customGenre,
        }),
      });
      const data = (await res.json()) as { book?: Book };
      if (res.ok && data.book) {
        setCatalog((prev) => [data.book!, ...prev]);
        setSelectedMap((prev) => ({
          ...prev,
          [data.book!.id]: { book: data.book!, rating: 5 },
        }));
        setCustomTitle("");
        setCustomAuthor("");
        setShowCustomForm(false);
      }
    } finally {
      setAddingCustom(false);
    }
  }

  const selectedItems = Object.values(selectedMap);
  const count = selectedItems.length;
  const canContinue = count >= 3;
  const progressPercent = Math.min(100, Math.round((count / 5) * 100));

  async function handleFinishOnboarding() {
    if (!canContinue) {
      setError("יש לבחור לפחות 3 ספרים שקראת כדי להתחיל");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const finalBooks: { bookId: string; rating: number }[] = [];

      for (const item of selectedItems) {
        let bookId = item.book.id;
        if (item.book.source !== "local") {
          const impRes = await fetch("/api/books/import", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ book: item.book }),
          });
          const impData = (await impRes.json()) as { id: string };
          bookId = impData.id;
        }
        finalBooks.push({ bookId, rating: item.rating });
      }

      const res = await fetch("/api/auth/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id, books: finalBooks }),
      });
      const data = (await res.json()) as { user?: User; error?: string };
      if (!res.ok || !data.user) {
        setError(data.error || "שגיאה בשמירת הספרים");
        return;
      }

      onComplete(data.user);
    } catch {
      setError("שגיאת תקשורת, נסה שוב");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-[100dvh] bg-[#FAF8F5] pb-36">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E8E2D9] safe-top">
        <div className="max-w-5xl mx-auto px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <img
              src="/simaniya-logo.png"
              alt="סימנייה"
              className="w-10 h-10 rounded-xl object-cover shadow-xs ring-1 ring-black/10 shrink-0"
            />
            <div>
              <h1 className="font-serif font-bold text-lg text-stone-900 leading-none">
                שלום {user.name.split(" ")[0]}! בוא נכייל את האלגוריתם שלך
              </h1>
              <p className="text-xs text-stone-500 mt-0.5">
                בחר לפחות <strong>3 ספרים</strong> שכבר קראת (מומלץ <strong>5</strong> לדיוק מירבי)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-500 hover:text-stone-900 px-2.5 py-1.5 rounded-lg hover:bg-stone-100 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            התנתק
          </button>
        </div>

        {/* Progress Bar */}
        <div className="max-w-5xl mx-auto px-4 pb-3 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-stone-700">
              {count === 0
                ? "בחר את הספרים הראשונים שלך מהמאגר למטה"
                : count < 3
                  ? `נבחרו ${count} ספרים — עוד ${3 - count} כדי להמשיך (מומלץ 5)`
                  : count < 5
                    ? `מעולה! נבחרו ${count} ספרים — אפשר להמשיך עכשיו, או להוסיף עוד ${5 - count} לדיוק מירבי`
                    : `מושלם! נבחרו ${count} ספרים — האלגוריתם מוכן לתת לך המלצות מדויקות`}
            </span>
            <span
              className={`font-bold ${
                count >= 5
                  ? "text-emerald-700"
                  : count >= 3
                    ? "text-amber-700"
                    : "text-stone-500"
              }`}
            >
              {count} / 5 מומלץ
            </span>
          </div>
          <div className="h-2 rounded-full bg-stone-200 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                count >= 5
                  ? "bg-emerald-600"
                  : count >= 3
                    ? "bg-amber-600"
                    : "bg-amber-400"
              }`}
              style={{ width: `${Math.max(4, progressPercent)}%` }}
            />
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-6 space-y-6">
        {/* Selected Books Tray with Ratings */}
        {selectedItems.length > 0 && (
          <section className="rounded-2xl bg-white border border-amber-200 p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-600" />
                הספרים שבחרת ({selectedItems.length}) — דרג אותם כדי שהאלגוריתם יכיר את הטעם שלך:
              </h2>
            </div>
            <div className="flex flex-wrap gap-2.5">
              {selectedItems.map(({ book, rating }) => (
                <div
                  key={book.id}
                  className="inline-flex items-center gap-2.5 rounded-xl bg-[#FAF8F5] border border-[#E8E2D9] px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-stone-900 truncate max-w-[160px]">
                      {book.title}
                    </p>
                    <StarRating
                      value={rating}
                      onChange={(r) => updateRating(book.id, r)}
                      size="sm"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleSelectBook(book)}
                    className="p-1 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                    aria-label="הסר"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Search & Genre Filters */}
        <section className="rounded-2xl bg-white border border-[#E8E2D9] p-4 space-y-3 shadow-xs">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="חפש ספר בעברית או סופר (למשל: בית ספר לקסם אישי, נלסון דה מיל, הררי, אשכול נבו)..."
                className="w-full rounded-xl border border-[#E8E2D9] bg-[#FAF8F5] pr-10 pl-3 py-2.5 text-sm focus:outline-none focus:border-amber-600 focus:bg-white"
              />
            </div>
            <button
              type="button"
              onClick={handleExternalSearch}
              disabled={query.trim().length < 2 || searchingExternal}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#E8E2D9] text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-40 cursor-pointer shrink-0"
            >
              {searchingExternal ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Globe className="w-3.5 h-3.5" />
              )}
              חפש גם ב-Google Books
            </button>
            <button
              type="button"
              onClick={() => setShowCustomForm((s) => !s)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              הוסף ספר ידנית
            </button>
          </div>

          {/* Inline Custom Book Form */}
          {showCustomForm && (
            <form
              onSubmit={handleAddCustomBook}
              className="rounded-xl bg-[#FAF8F5] border border-amber-200 p-3.5 grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end"
            >
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                  שם הספר
                </label>
                <input
                  type="text"
                  required
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="שם הספר בעברית"
                  className="w-full rounded-lg border border-[#E8E2D9] bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                  שם הסופר/ת
                </label>
                <input
                  type="text"
                  required
                  value={customAuthor}
                  onChange={(e) => setCustomAuthor(e.target.value)}
                  placeholder="שם הסופר"
                  className="w-full rounded-lg border border-[#E8E2D9] bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                  ז&apos;אנר עיקרי
                </label>
                <select
                  value={customGenre}
                  onChange={(e) => setCustomGenre(e.target.value)}
                  className="w-full rounded-lg border border-[#E8E2D9] bg-white px-2.5 py-1.5 text-xs"
                >
                  {GENRE_OPTIONS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={addingCustom}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 cursor-pointer h-[30px]"
              >
                {addingCustom ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                הוסף ובחר
              </button>
            </form>
          )}

          {/* Genre Filter Chips */}
          <div className="flex flex-wrap gap-1.5">
            {["הכל", ...GENRE_OPTIONS].map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setSelectedGenre(g)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition cursor-pointer ${
                  selectedGenre === g
                    ? "bg-stone-900 text-white"
                    : "bg-[#FAF8F5] text-stone-700 border border-[#E8E2D9] hover:bg-stone-100"
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </section>

        {/* External Results if any */}
        {externalResults.length > 0 && (
          <section className="space-y-2.5">
            <h3 className="text-xs font-bold text-amber-900">
              תוצאות חיות מ-Google Books בעברית:
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {externalResults.map((book) => {
                const isSelected = Boolean(selectedMap[book.id]);
                return (
                  <button
                    key={book.id}
                    type="button"
                    onClick={() => toggleSelectBook(book)}
                    className={`text-right rounded-2xl p-3.5 border flex items-center gap-3 transition cursor-pointer ${
                      isSelected
                        ? "bg-amber-50 border-amber-500 ring-1 ring-amber-400"
                        : "bg-white border-[#E8E2D9] hover:border-amber-300"
                    }`}
                  >
                    <BookCover book={book} size="sm" showNewBadge={false} />
                    <div className="flex-1 min-w-0">
                      <p className="font-serif font-bold text-sm text-stone-900 truncate">
                        {book.title}
                      </p>
                      <p className="text-xs text-stone-500 truncate">
                        {book.author} · {book.publishedYear}
                      </p>
                    </div>
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                        isSelected
                          ? "bg-amber-700 text-white"
                          : "bg-stone-100 text-stone-400"
                      }`}
                    >
                      {isSelected ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Plus className="w-3.5 h-3.5" />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Local Hebrew Catalog Grid */}
        <section className="space-y-2.5">
          <h3 className="text-xs font-bold text-stone-600">
            מאגר הספרים בעברית ({filteredLocal.length}) — לחץ על ספרים שכבר קראת:
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredLocal.map((book) => {
              const isSelected = Boolean(selectedMap[book.id]);
              return (
                <button
                  key={book.id}
                  type="button"
                  onClick={() => toggleSelectBook(book)}
                  className={`text-right rounded-2xl p-3.5 border flex items-center gap-3 transition cursor-pointer ${
                    isSelected
                      ? "bg-amber-50 border-amber-500 ring-1 ring-amber-400"
                      : "bg-white border-[#E8E2D9] hover:border-amber-300 hover:shadow-xs"
                  }`}
                >
                  <BookCover book={book} size="sm" showNewBadge={false} />
                  <div className="flex-1 min-w-0 space-y-0.5">
                    <p className="font-serif font-bold text-sm text-stone-900 truncate">
                      {book.title}
                    </p>
                    <p className="text-xs text-stone-500 truncate">
                      {book.author}
                    </p>
                    <p className="text-[10px] text-stone-400 truncate">
                      {book.genres.join(" · ")}
                    </p>
                  </div>
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                      isSelected
                        ? "bg-amber-700 text-white"
                        : "bg-stone-100 text-stone-400"
                    }`}
                  >
                    {isSelected ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </main>

      {/* Sticky Bottom Action Bar */}
      <div className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E8E2D9] px-4 pt-3 safe-bottom-lg shadow-lg">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-xs text-stone-600">
            {error ? (
              <span className="text-rose-700 font-semibold">{error}</span>
            ) : canContinue ? (
              <span className="text-emerald-800 font-semibold">
                מעולה! בחרת {count} ספרים. לחץ להפעלת אלגוריתם ההמלצות האישי שלך.
              </span>
            ) : (
              <span>
                נדרשים לפחות <strong>3 ספרים</strong> (מומלץ 5) כדי ליצור המלצות ראשוניות מדויקות.
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={!canContinue || submitting}
            onClick={handleFinishOnboarding}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-sm font-bold shadow-sm disabled:opacity-40 transition cursor-pointer"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            בנה לי את אלגוריתם ההמלצות ({count}/3+)
          </button>
        </div>
      </div>
    </div>
  );
}
