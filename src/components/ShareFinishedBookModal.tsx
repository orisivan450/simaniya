"use client";

import { useEffect, useState } from "react";
import type { Book } from "@/lib/types";
import { BookCover } from "./BookCover";
import { StarRating } from "./StarRating";
import { X, Search, Sparkles, Check, Loader2, Globe } from "lucide-react";

const MOOD_OPTIONS = [
  "סוחף",
  "מעורר מחשבה",
  "לא יכולתי להניח",
  "טוויסט מפתיע",
  "מרגש",
  "מותח",
  "מאיר עיניים",
  "מצחיק",
];

interface ShareFinishedBookModalProps {
  open: boolean;
  onClose: () => void;
  userId: string;
  localBooks: Book[];
  preselectedBook?: Book | null;
  onPublished: () => void;
}

export function ShareFinishedBookModal({
  open,
  onClose,
  userId,
  localBooks,
  preselectedBook,
  onPublished,
}: ShareFinishedBookModalProps) {
  const [selectedBook, setSelectedBook] = useState<Book | null>(
    preselectedBook ?? null
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [externalResults, setExternalResults] = useState<Book[]>([]);
  const [searchingExternal, setSearchingExternal] = useState(false);

  const [rating, setRating] = useState(5);
  const [content, setContent] = useState("");
  const [moodTags, setMoodTags] = useState<string[]>(["סוחף"]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setSelectedBook(preselectedBook ?? null);
      setRating(5);
      setContent("");
      setMoodTags(["סוחף"]);
      setError(null);
      setSearchQuery("");
      setExternalResults([]);
    }
  }, [open, preselectedBook]);

  if (!open) return null;

  const normalizeHe = (s: string) =>
    s
      .toLowerCase()
      .replace(/["'״׳.,\-:;!?()]/g, " ")
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => (w.length >= 3 && (w.startsWith("ה") || w.startsWith("ו")) ? w.slice(1) : w))
      .join(" ");

  const filteredLocal = localBooks.filter((b) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    if (b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q)) {
      return true;
    }
    const tokens = normalizeHe(searchQuery).split(" ").filter(Boolean);
    const hay = normalizeHe(`${b.title} ${b.author}`);
    return tokens.every((t) => hay.includes(t));
  });

  async function handleExternalSearch() {
    if (searchQuery.trim().length < 2) return;
    setSearchingExternal(true);
    try {
      const res = await fetch(
        `/api/books/search?q=${encodeURIComponent(searchQuery)}&external=true`
      );
      const data = (await res.json()) as { external?: Book[] };
      setExternalResults(data.external ?? []);
    } finally {
      setSearchingExternal(false);
    }
  }

  function toggleMood(tag: string) {
    setMoodTags((prev) =>
      prev.includes(tag)
        ? prev.filter((t) => t !== tag)
        : prev.length < 4
          ? [...prev, tag]
          : prev
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedBook) {
      setError("בחר ספר שסיימת לקרוא");
      return;
    }
    if (!content.trim()) {
      setError("שתף לפחות משפט אחד על מה חשבת על הספר");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      let bookId = selectedBook.id;

      // If it came from Google Books / Open Library, import it first
      if (selectedBook.source !== "local") {
        const impRes = await fetch("/api/books/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ book: selectedBook }),
        });
        const impData = (await impRes.json()) as { id: string };
        bookId = impData.id;
      }

      const res = await fetch("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId,
          bookId,
          rating,
          content,
          moodTags,
        }),
      });

      if (!res.ok) {
        const d = (await res.json()) as { error?: string };
        setError(d.error || "שגיאה בשמירת הפוסט");
        return;
      }

      onPublished();
      onClose();
    } catch {
      setError("אירעה שגיאה, נסה שוב");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-stone-950/50 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-t-3xl sm:rounded-2xl border border-[#E8E2D9] shadow-2xl w-full max-w-xl max-h-[88dvh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 bg-white/95 backdrop-blur-xs border-b border-[#E8E2D9] px-5 py-4 flex items-center justify-between z-10">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-amber-100 text-amber-800">
              <Sparkles className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-bold text-stone-900 text-base">
                בדיוק סיימתי ספר!
              </h2>
              <p className="text-xs text-stone-500">
                שתף את החברים שלך ועדכן את אלגוריתם ההמלצות
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5 flex-1 overflow-y-auto safe-bottom-lg">
          {/* Book picker */}
          {!selectedBook ? (
            <div className="space-y-3">
              <label className="block text-sm font-semibold text-stone-800">
                איזה ספר סיימת לקרוא?
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="חפש לפי שם ספר או סופר..."
                    className="w-full rounded-xl border border-[#E8E2D9] bg-[#FAF8F5] pr-9 pl-3 py-2 text-sm focus:outline-none focus:border-amber-600 focus:bg-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleExternalSearch}
                  disabled={searchQuery.trim().length < 2 || searchingExternal}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-300 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-40 cursor-pointer"
                >
                  {searchingExternal ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Globe className="w-3.5 h-3.5" />
                  )}
                  חפש ב-Google Books
                </button>
              </div>

              <div className="max-h-56 overflow-y-auto space-y-1.5 border border-[#E8E2D9] rounded-xl p-2 bg-[#FAF8F5]/60">
                {filteredLocal.slice(0, 12).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setSelectedBook(b)}
                    className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-white hover:shadow-xs text-right transition cursor-pointer"
                  >
                    <BookCover book={b} size="sm" showNewBadge={false} />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-sm text-stone-900 truncate">
                        {b.title}
                      </p>
                      <p className="text-xs text-stone-500 truncate">
                        {b.author} · {b.publishedYear}
                      </p>
                    </div>
                  </button>
                ))}

                {externalResults.length > 0 && (
                  <div className="pt-2 mt-2 border-t border-[#E8E2D9]">
                    <p className="text-[11px] font-semibold text-amber-800 px-2 pb-1">
                      תוצאות חיות מ-Google Books / Open Library:
                    </p>
                    {externalResults.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setSelectedBook(b)}
                        className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-white text-right transition cursor-pointer"
                      >
                        <BookCover book={b} size="sm" showNewBadge={false} />
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-sm text-stone-900 truncate">
                            {b.title}
                          </p>
                          <p className="text-xs text-stone-500 truncate">
                            {b.author} · {b.publishedYear}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {filteredLocal.length === 0 && externalResults.length === 0 && (
                  <p className="text-xs text-stone-500 text-center py-6">
                    לא נמצא במאגר המקומי — לחץ על &quot;חפש ב-Google Books&quot; למעלה
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3 p-3 rounded-xl bg-[#FAF8F5] border border-[#E8E2D9]">
              <BookCover book={selectedBook} size="sm" showNewBadge={false} />
              <div className="flex-1 min-w-0">
                <p className="font-bold text-stone-900 truncate">
                  {selectedBook.title}
                </p>
                <p className="text-xs text-stone-500">
                  {selectedBook.author} · {selectedBook.publishedYear}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBook(null)}
                className="text-xs font-medium text-amber-800 hover:underline cursor-pointer"
              >
                החלף ספר
              </button>
            </div>
          )}

          {/* Rating */}
          <div>
            <label className="block text-sm font-semibold text-stone-800 mb-2">
              כמה אהבת את הספר?
            </label>
            <div className="flex items-center gap-3">
              <StarRating value={rating} onChange={setRating} size="lg" />
              <span className="text-sm font-medium text-amber-800">
                {rating === 5
                  ? "מדהים! חובה לקרוא"
                  : rating === 4
                    ? "אהבתי מאוד"
                    : rating === 3
                      ? "נחמד"
                      : rating === 2
                        ? "פחות התחברתי"
                        : "לא מומלץ"}
              </span>
            </div>
          </div>

          {/* Mood tags */}
          <div>
            <label className="block text-sm font-semibold text-stone-800 mb-2">
              תחושות ותגיות (עד 4)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {MOOD_OPTIONS.map((tag) => {
                const active = moodTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleMood(tag)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium transition cursor-pointer ${
                      active
                        ? "bg-amber-700 text-white"
                        : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                    }`}
                  >
                    {active && <Check className="w-3 h-3" />}
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Review */}
          <div>
            <label className="block text-sm font-semibold text-stone-800 mb-2">
              מה חשבת על הספר?
            </label>
            <textarea
              rows={3}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="שתף את החברים שלך — מה הכי תפס אותך? למי היית ממליץ עליו? (בלי ספוילרים 😉)"
              className="w-full rounded-xl border border-[#E8E2D9] bg-[#FAF8F5] p-3 text-sm focus:outline-none focus:border-amber-600 focus:bg-white resize-none"
            />
          </div>

          {error && (
            <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-medium text-stone-600 hover:bg-stone-100 cursor-pointer"
            >
              ביטול
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-sm font-semibold shadow-sm disabled:opacity-50 transition cursor-pointer"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              פרסם לפיד וסמן כנקרא
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
