"use client";

import { useState } from "react";
import type { Book, BookRecommendation, ShelfStatus } from "@/lib/types";
import { BookCover } from "./BookCover";
import {
  Sparkles,
  Users,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  CheckCircle2,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  Flame,
} from "lucide-react";

interface RecommendationsViewProps {
  recommendations: BookRecommendation[];
  filter: "all" | "new" | "friends";
  onFilterChange: (f: "all" | "new" | "friends") => void;
  onUpdateShelf: (bookId: string, status: ShelfStatus | "remove") => Promise<void>;
  onFinishBook: (book: Book) => void;
  onSelectBook: (book: Book) => void;
  loading?: boolean;
}

export function RecommendationsView({
  recommendations,
  filter,
  onFilterChange,
  onUpdateShelf,
  onFinishBook,
  onSelectBook,
  loading,
}: RecommendationsViewProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [busyBookId, setBusyBookId] = useState<string | null>(null);

  async function handleShelfClick(bookId: string, target: ShelfStatus | "remove") {
    setBusyBookId(bookId);
    try {
      await onUpdateShelf(bookId, target);
    } finally {
      setBusyBookId(null);
    }
  }

  const reasonBadgeStyle: Record<string, string> = {
    new_release: "bg-amber-50 text-amber-900 border-amber-200",
    friend_loved: "bg-emerald-50 text-emerald-900 border-emerald-200",
    friend_algo: "bg-teal-50 text-teal-900 border-teal-200",
    author: "bg-indigo-50 text-indigo-900 border-indigo-200",
    taste: "bg-stone-100 text-stone-800 border-stone-200",
  };

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="rounded-2xl bg-gradient-to-l from-stone-900 via-stone-800 to-amber-950 text-white p-6 shadow-md relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 border border-amber-300/30 px-3 py-0.5 text-xs font-medium text-amber-200">
              <Sparkles className="w-3.5 h-3.5" />
              מנוע המלצות היברידי חכם
            </div>
            <h1 className="text-2xl font-serif font-bold tracking-tight">
              הספרים המומלצים ביותר עבורך עכשיו
            </h1>
            <p className="text-sm text-stone-300 leading-relaxed">
              ההמלצות מותאמות אישית לטעם שלך — לפי ספרים קודמים שקראת ודירגת, ספרים חדשים שיוצאים לשוק, וחברים בעלי טעם דומה לשלך.
            </p>
          </div>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: "all" as const, label: "הכל עבורך", icon: Sparkles },
          { id: "new" as const, label: "חדשים בשוק (2025–2026)", icon: Flame },
          { id: "friends" as const, label: "ספרים מחברים בעלי טעם דומה", icon: Users },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onFilterChange(tab.id)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium transition cursor-pointer ${
                active
                  ? "bg-stone-900 text-white shadow-sm"
                  : "bg-white text-stone-700 border border-[#E8E2D9] hover:bg-stone-50"
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-52 rounded-2xl bg-white border border-[#E8E2D9] animate-pulse"
            />
          ))}
        </div>
      ) : recommendations.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#E8E2D9] p-10 text-center space-y-2">
          <p className="font-semibold text-stone-800">
            אין כרגע המלצות בסינון הזה
          </p>
          <p className="text-sm text-stone-500">
            נסה לעבור ל&quot;הכל עבורך&quot; או להתחבר לעוד קוראים בלשונית הרשת.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Featured #1 Top Pick Spotlight Card */}
          {recommendations[0] && (
            <div className="rounded-3xl spotlight-card bg-gradient-to-l from-orange-100/90 via-orange-50/80 to-amber-50/60 border-2 border-orange-300/90 p-5 sm:p-6 shadow-md hover:shadow-lg transition">
              <div className="flex flex-col sm:flex-row gap-5 items-center sm:items-start">
                <button
                  type="button"
                  onClick={() => onSelectBook(recommendations[0].book)}
                  className="shrink-0 cursor-pointer focus:outline-none"
                >
                  <BookCover book={recommendations[0].book} size="lg" />
                </button>
                <div className="flex-1 min-w-0 space-y-2.5 text-center sm:text-right">
                  <div className="flex flex-wrap items-center justify-center sm:justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-600 text-white px-3.5 py-1 text-xs font-bold shadow-sm">
                      <Sparkles className="w-3.5 h-3.5" />
                      הבחירה המושלמת עבורך (#1)
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F4F0] border border-[#C3E4DA] px-3 py-1 text-xs font-extrabold text-[#1F5446]">
                      {recommendations[0].matchPercent}% התאמה לטעם שלך
                    </span>
                  </div>

                  <div>
                    <button
                      type="button"
                      onClick={() => onSelectBook(recommendations[0].book)}
                      className="font-serif font-bold text-2xl text-stone-900 hover:text-amber-800 transition cursor-pointer"
                    >
                      {recommendations[0].book.title}
                    </button>
                    <p className="text-xs text-stone-500 mt-0.5">
                      {recommendations[0].book.author} ·{" "}
                      {recommendations[0].book.publishedYear} ·{" "}
                      {recommendations[0].book.pages} עמ&apos;
                    </p>
                  </div>

                  <p className="text-sm text-stone-600 line-clamp-2 leading-relaxed">
                    {recommendations[0].book.description}
                  </p>

                  <div className="flex flex-wrap justify-center sm:justify-start gap-1.5">
                    {recommendations[0].reasons.map((r, idx) => (
                      <span
                        key={idx}
                        className={`inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-full border ${
                          reasonBadgeStyle[r.type] || reasonBadgeStyle.taste
                        }`}
                      >
                        {r.label}
                      </span>
                    ))}
                  </div>

                  {/* Algorithm Breakdown Toggle for #1 Spotlight */}
                  <div className="space-y-2 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedId(
                          expandedId === recommendations[0].book.id
                            ? null
                            : recommendations[0].book.id
                        )
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-stone-600 hover:text-stone-900 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3 h-3" />
                      איך האלגוריתם חישב את ההתאמה?
                      {expandedId === recommendations[0].book.id ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {expandedId === recommendations[0].book.id && (
                      <div className="rounded-xl bg-white/85 border border-orange-200 p-3 space-y-2 text-xs">
                        {[
                          {
                            label: "התאמה לטעם ולספרים שקראת",
                            val: recommendations[0].breakdown.contentScore,
                            color: "bg-amber-600",
                          },
                          {
                            label: "חדש בשוק (2025–2026)",
                            val: recommendations[0].breakdown.newReleaseScore,
                            color: "bg-orange-500",
                          },
                          {
                            label: "חברים בעלי טעם דומה שאהבו",
                            val: recommendations[0].breakdown.friendLovedScore,
                            color: "bg-emerald-600",
                          },
                          {
                            label: "מומלץ לחברים בעלי טעם דומה",
                            val: recommendations[0].breakdown.friendAlgoScore,
                            color: "bg-teal-600",
                          },
                        ].map((row) => (
                          <div key={row.label} className="space-y-1">
                            <div className="flex justify-between text-[11px] text-stone-600">
                              <span>{row.label}</span>
                              <span className="font-semibold">{row.val}%</span>
                            </div>
                            <div className="h-1.5 rounded-full bg-stone-200 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${row.color}`}
                                style={{ width: `${Math.max(4, row.val)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        handleShelfClick(
                          recommendations[0].book.id,
                          recommendations[0].userShelfStatus === "want_to_read"
                            ? "remove"
                            : "want_to_read"
                        )
                      }
                      className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                        recommendations[0].userShelfStatus === "want_to_read"
                          ? "bg-amber-100 text-amber-900 border border-amber-300"
                          : "bg-stone-900 text-white hover:bg-stone-800"
                      }`}
                    >
                      {recommendations[0].userShelfStatus === "want_to_read" ? (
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
                      onClick={() => onSelectBook(recommendations[0].book)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-[#E8E2D9] hover:bg-stone-50 text-stone-700 text-xs font-semibold cursor-pointer"
                    >
                      קרא תקציר וספרים דומים
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {recommendations.slice(1).map((rec) => {
            const { book, matchPercent, reasons, breakdown, userShelfStatus } = rec;
            const isExpanded = expandedId === book.id;
            const isSaved = userShelfStatus === "want_to_read";
            const isBusy = busyBookId === book.id;

            return (
              <article
                key={book.id}
                className="rounded-2xl bg-white border border-[#E8E2D9] p-5 shadow-xs hover:shadow-md transition flex flex-col justify-between gap-4"
              >
                <div className="flex gap-4">
                  <button
                    type="button"
                    onClick={() => onSelectBook(book)}
                    className="shrink-0 cursor-pointer transition hover:scale-[1.03] focus:outline-none"
                    title="לחץ לפרטי הספר, ספרים דומים ועוד"
                  >
                    <BookCover book={book} size="md" />
                  </button>
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onSelectBook(book)}
                          className="text-right font-serif font-bold text-lg text-stone-900 hover:text-amber-800 transition leading-snug cursor-pointer"
                        >
                          {book.title}
                        </button>
                        <p className="text-xs text-stone-500">
                          {book.author} · {book.publishedYear} · {book.pages} עמ&apos;
                        </p>
                      </div>

                      {/* Match Score Badge */}
                      <div className="shrink-0 flex flex-col items-center justify-center rounded-xl bg-[#E6F4F0] border border-[#C3E4DA] px-2.5 py-1.5 text-[#1F5446]">
                        <span className="text-base font-extrabold leading-none">
                          {matchPercent}%
                        </span>
                        <span className="text-[10px] font-medium mt-0.5">התאמה</span>
                      </div>
                    </div>

                    {/* Genres */}
                    <div className="flex flex-wrap gap-1">
                      {book.genres.map((g) => (
                        <span
                          key={g}
                          className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-[#FAF8F5] border border-[#E8E2D9] text-stone-600"
                        >
                          {g}
                        </span>
                      ))}
                    </div>

                    <p className="text-xs text-stone-600 line-clamp-2 leading-relaxed">
                      {book.description}
                    </p>
                  </div>
                </div>

                {/* Explainable Reasons */}
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    {reasons.map((r, idx) => (
                      <span
                        key={idx}
                        className={`inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-full border ${
                          reasonBadgeStyle[r.type] || reasonBadgeStyle.taste
                        }`}
                      >
                        {r.label}
                      </span>
                    ))}
                  </div>

                  {/* Algorithm Breakdown Toggle */}
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : book.id)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-stone-500 hover:text-stone-800 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    איך האלגוריתם חישב את ההתאמה?
                    {isExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>

                  {isExpanded && (
                    <div className="rounded-xl bg-[#FAF8F5] border border-[#E8E2D9] p-3 space-y-2 text-xs">
                      {[
                        {
                          label: "התאמה לטעם ולספרים שקראת",
                          val: breakdown.contentScore,
                          color: "bg-amber-600",
                        },
                        {
                          label: "חדש בשוק (2025–2026)",
                          val: breakdown.newReleaseScore,
                          color: "bg-orange-500",
                        },
                        {
                          label: "חברים בעלי טעם דומה שאהבו",
                          val: breakdown.friendLovedScore,
                          color: "bg-emerald-600",
                        },
                        {
                          label: "מומלץ לחברים בעלי טעם דומה",
                          val: breakdown.friendAlgoScore,
                          color: "bg-teal-600",
                        },
                      ].map((row) => (
                        <div key={row.label} className="space-y-1">
                          <div className="flex justify-between text-[11px] text-stone-600">
                            <span>{row.label}</span>
                            <span className="font-semibold">{row.val}%</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-stone-200 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${row.color}`}
                              style={{ width: `${Math.max(4, row.val)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#F0EBE3]">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      handleShelfClick(
                        book.id,
                        isSaved ? "remove" : "want_to_read"
                      )
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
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

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleShelfClick(book.id, "reading")}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-[#E8E2D9] text-stone-700 hover:bg-stone-50 transition cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    מתחיל לקרוא
                  </button>

                  <button
                    type="button"
                    onClick={() => onFinishBook(book)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-amber-800 hover:bg-amber-50 transition mr-auto cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    סיימתי ושתף
                  </button>
                </div>
              </article>
            );
          })}
          </div>
        </div>
      )}
    </div>
  );
}
