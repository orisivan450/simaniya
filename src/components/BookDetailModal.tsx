"use client";

import { useEffect, useState } from "react";
import type { Book, ShelfStatus } from "@/lib/types";
import { BookCover } from "./BookCover";
import { StarRating } from "./StarRating";
import {
  X,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  CheckCircle2,
  Sparkles,
  UserPen,
  Users,
  Calendar,
  FileText,
  ArrowRight,
  Loader2,
} from "lucide-react";

interface BookDetailResponse {
  book: Book;
  myShelfStatus: ShelfStatus | null;
  myRating: number | null;
  communityStats: {
    readsCount: number;
    averageRating: number | null;
    reviews: {
      userId: string;
      userName: string;
      avatarInitials: string;
      avatarColor: string;
      rating: number;
      review: string;
    }[];
  };
  bySameAuthor: Book[];
  similarBooks: {
    book: Book;
    similarityPercent: number;
    sharedThemes: string[];
  }[];
}

interface BookDetailModalProps {
  book: Book | null;
  userId: string;
  onClose: () => void;
  onSelectBook: (book: Book) => void;
  onUpdateShelf: (
    bookId: string,
    status: ShelfStatus | "remove"
  ) => Promise<void>;
  onFinishBook: (book: Book) => void;
}

export function BookDetailModal({
  book,
  userId,
  onClose,
  onSelectBook,
  onUpdateShelf,
  onFinishBook,
}: BookDetailModalProps) {
  const [details, setDetails] = useState<BookDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [importingBookId, setImportingBookId] = useState<string | null>(null);
  const [history, setHistory] = useState<Book[]>([]);
  const [busyAction, setBusyAction] = useState(false);

  useEffect(() => {
    if (!book) {
      setDetails(null);
      setHistory([]);
      return;
    }

    let cancelled = false;
    setLoading(true);
    fetch(`/api/books/${encodeURIComponent(book.id)}?userId=${userId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: BookDetailResponse | null) => {
        if (!cancelled) {
          setDetails(data);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [book, userId]);

  if (!book) return null;

  const displayBook = details?.book ?? book;
  const myStatus = details?.myShelfStatus ?? null;
  const isSaved = myStatus === "want_to_read";
  const isReading = myStatus === "reading";
  const isRead = myStatus === "read";

  async function handleDrillToBook(nextBook: Book) {
    if (book) {
      setHistory((prev) => [...prev, book]);
    }
    // If clicked book came live from NLI / Open Library / Google Books, import it automatically first!
    if (nextBook.source !== "local") {
      setImportingBookId(nextBook.id);
      try {
        const res = await fetch("/api/books/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ book: nextBook }),
        });
        const data = (await res.json()) as { id?: string };
        if (res.ok && data.id) {
          onSelectBook({ ...nextBook, id: data.id, source: "local" });
          return;
        }
      } finally {
        setImportingBookId(null);
      }
    }
    onSelectBook(nextBook);
  }

  function handleBack() {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    onSelectBook(prev);
  }

  async function handleShelfAction(status: ShelfStatus | "remove") {
    setBusyAction(true);
    try {
      await onUpdateShelf(displayBook.id, status);
      // Refresh details
      const r = await fetch(
        `/api/books/${encodeURIComponent(displayBook.id)}?userId=${userId}`
      );
      if (r.ok) {
        setDetails((await r.json()) as BookDetailResponse);
      }
    } finally {
      setBusyAction(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-stone-950/55 backdrop-blur-xs p-0 sm:p-5"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-t-3xl sm:rounded-3xl border border-[#E8E2D9] shadow-2xl w-full max-w-2xl max-h-[88dvh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-xs border-b border-[#E8E2D9] px-5 py-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {history.length > 0 && (
              <button
                type="button"
                onClick={handleBack}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FAF8F5] border border-[#E8E2D9] text-xs font-semibold text-stone-700 hover:bg-stone-100 cursor-pointer shrink-0"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                חזור
              </button>
            )}
            <span className="text-xs font-semibold text-stone-500 truncate">
              פרטי ספר · {displayBook.author}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
            aria-label="סגור"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-6 flex-1 overflow-y-auto safe-bottom-lg">
          {/* Book Hero */}
          <div className="flex flex-col sm:flex-row gap-5">
            <div className="mx-auto sm:mx-0">
              <BookCover book={displayBook} size="lg" />
            </div>

            <div className="flex-1 min-w-0 space-y-3">
              <div>
                <h2 className="font-serif font-bold text-2xl text-stone-900 leading-snug">
                  {displayBook.title}
                </h2>
                <p className="text-sm font-medium text-amber-800 mt-0.5">
                  {displayBook.author}
                </p>
              </div>

              {/* Meta Pills */}
              <div className="flex flex-wrap items-center gap-3 text-xs text-stone-500">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />
                  {displayBook.publishedYear}
                </span>
                <span className="inline-flex items-center gap-1">
                  <FileText className="w-3.5 h-3.5" />
                  {displayBook.pages} עמודים
                </span>
                {details?.communityStats.averageRating ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-stone-700">
                    <StarRating
                      value={Math.round(details.communityStats.averageRating)}
                      size="sm"
                    />
                    {details.communityStats.averageRating} (
                    {details.communityStats.readsCount} קראו)
                  </span>
                ) : null}
              </div>

              {/* Genres & Tags */}
              <div className="flex flex-wrap gap-1.5">
                {displayBook.genres.map((g) => (
                  <span
                    key={g}
                    className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900"
                  >
                    {g}
                  </span>
                ))}
                {displayBook.tags.map((t) => (
                  <span
                    key={t}
                    className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#FAF8F5] border border-[#E8E2D9] text-stone-600"
                  >
                    #{t}
                  </span>
                ))}
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() =>
                    handleShelfAction(isSaved ? "remove" : "want_to_read")
                  }
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                    isSaved
                      ? "bg-amber-100 text-amber-900 border border-amber-300"
                      : "bg-stone-900 text-white hover:bg-stone-800"
                  }`}
                >
                  {isSaved ? (
                    <>
                      <BookmarkCheck className="w-4 h-4" />
                      ברשימת הקריאה
                    </>
                  ) : (
                    <>
                      <Bookmark className="w-4 h-4" />
                      רוצה לקרוא
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() =>
                    handleShelfAction(isReading ? "remove" : "reading")
                  }
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                    isReading
                      ? "bg-emerald-50 text-emerald-900 border-emerald-300"
                      : "border-[#E8E2D9] text-stone-700 hover:bg-stone-50"
                  }`}
                >
                  <BookOpen className="w-4 h-4" />
                  {isReading ? "קורא עכשיו ✓" : "קורא עכשיו"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onFinishBook(displayBook);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold transition cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {isRead ? "דרג / שתף שוב" : "סיימתי ושתף"}
                </button>
              </div>
            </div>
          </div>

          {/* Synopsis */}
          <div className="rounded-2xl bg-[#FAF8F5] border border-[#E8E2D9] p-4 space-y-2">
            <h3 className="text-xs font-bold text-stone-500">תקציר מפורט ופרטים</h3>
            <p className="text-sm text-stone-800 leading-relaxed whitespace-pre-line">
              {displayBook.description ||
                "אין תקציר זמין כרגע עבור ספר זה במאגר."}
            </p>
            {displayBook.coverUrl?.includes("#cc-backdrop") && (
              <p className="text-[10px] text-stone-400 pt-1 border-t border-[#E8E2D9]">
                תמונת הכריכה מבוססת על צילום ברישיון חופשי (Creative Commons / Public Domain) מ-Wikimedia Commons.
              </p>
            )}
          </div>

          {/* Community Reviews if any */}
          {details && details.communityStats.reviews.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-emerald-700" />
                מה חשבו קוראים בסימנייה ({details.communityStats.reviews.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {details.communityStats.reviews.map((rev) => (
                  <div
                    key={rev.userId}
                    className="rounded-xl bg-[#FAF8F5] border border-[#E8E2D9] p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-6 h-6 rounded-full ${rev.avatarColor} text-white text-[10px] font-bold flex items-center justify-center`}
                        >
                          {rev.avatarInitials}
                        </span>
                        <span className="text-xs font-bold text-stone-900">
                          {rev.userName}
                        </span>
                      </div>
                      <StarRating value={rev.rating} size="sm" />
                    </div>
                    <p className="text-xs text-stone-600 line-clamp-2 italic">
                      &quot;{rev.review}&quot;
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-6 text-xs text-stone-500">
              <Loader2 className="w-4 h-4 animate-spin text-amber-700" />
              מחשב ספרים דומים וספרים נוספים של הסופר...
            </div>
          ) : details ? (
            <>
              {/* Section 1: More Books by the Same Author */}
              <section className="space-y-3 pt-2 border-t border-[#F0EBE3]">
                <h3 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
                  <UserPen className="w-4 h-4 text-amber-700" />
                  ספרים נוספים מאת {displayBook.author}
                </h3>

                {details.bySameAuthor.length === 0 ? (
                  <p className="text-xs text-stone-500 bg-[#FAF8F5] border border-[#E8E2D9] rounded-xl px-3.5 py-3">
                    לא נמצאו כרגע ספרים נוספים מאת {displayBook.author} בספרייה הלאומית או ב-Open Library.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {details.bySameAuthor.map((b) => {
                      const isImporting = importingBookId === b.id;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          disabled={isImporting}
                          onClick={() => handleDrillToBook(b)}
                          className="text-right rounded-xl bg-[#FAF8F5] hover:bg-amber-50/70 border border-[#E8E2D9] hover:border-amber-300 p-2.5 flex items-center gap-3 transition cursor-pointer"
                        >
                          <BookCover book={b} size="sm" showNewBadge={false} />
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="font-serif font-bold text-sm text-stone-900 truncate">
                              {b.title}
                            </p>
                            <p className="text-[11px] text-stone-500 flex items-center gap-1.5 flex-wrap">
                              <span>
                                {b.publishedYear} · {b.genres[0]}
                              </span>
                              {b.source !== "local" && (
                                <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200">
                                  {b.source === "nli"
                                    ? "הספרייה הלאומית"
                                    : b.source === "google_books"
                                      ? "Google Books"
                                      : "Open Library"}
                                </span>
                              )}
                            </p>
                          </div>
                          {isImporting && (
                            <Loader2 className="w-4 h-4 animate-spin text-amber-700 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Section 2: Algorithmically Similar Books (Item-to-Item for THIS book only!) */}
              <section className="space-y-3 pt-2 border-t border-[#F0EBE3]">
                <div>
                  <h3 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-emerald-700" />
                    ספרים דומים ל&quot;{displayBook.title}&quot; (לפי האלגוריתם)
                  </h3>
                  <p className="text-[11px] text-stone-500">
                    מחושב ספציפית לפי הז&apos;אנרים, הנושאים והאווירה של הספר הזה בלבד
                  </p>
                </div>

                {details.similarBooks.length === 0 ? (
                  <p className="text-xs text-stone-500">
                    לא נמצאו כרגע ספרים דומים מספיק במאגר.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {details.similarBooks.map((item) => (
                      <button
                        key={item.book.id}
                        type="button"
                        onClick={() => handleDrillToBook(item.book)}
                        className="text-right rounded-xl bg-[#FAF8F5] hover:bg-emerald-50/60 border border-[#E8E2D9] hover:border-emerald-300 p-2.5 flex items-center gap-3 transition cursor-pointer"
                      >
                        <BookCover
                          book={item.book}
                          size="sm"
                          showNewBadge={false}
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <p className="font-serif font-bold text-sm text-stone-900 truncate">
                              {item.book.title}
                            </p>
                            <span className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E6F4F0] text-[#1F5446]">
                              {item.similarityPercent}% דומה
                            </span>
                          </div>
                          <p className="text-[11px] text-stone-500 truncate">
                            {item.book.author} · {item.book.publishedYear}
                          </p>
                          {item.sharedThemes.length > 0 && (
                            <p className="text-[10px] text-stone-400 truncate">
                              משותף: {item.sharedThemes.join(" · ")}
                            </p>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
