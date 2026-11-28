"use client";

import { useState } from "react";
import type { Book, ShelfStatus, TasteDNA, User, UserBook } from "@/lib/types";
import { BookCover } from "./BookCover";
import { StarRating } from "./StarRating";
import { BulkAddReadBooksModal } from "./BulkAddReadBooksModal";
import { ScanShelfModal } from "./ScanShelfModal";
import { RealBookshelfMapView } from "./RealBookshelfMapView";
import {
  BookOpen,
  CheckCircle2,
  Bookmark,
  Sparkles,
  Trash2,
  Plus,
  Camera,
  MapPin,
  LayoutGrid,
  List,
  Star,
} from "lucide-react";

interface ShelfViewProps {
  user: User;
  shelf: UserBook[];
  localBooks: Book[];
  tasteDNA: TasteDNA;
  onUpdateShelf: (
    bookId: string,
    status: ShelfStatus | "remove",
    rating?: number
  ) => Promise<void>;
  onFinishBook: (book: Book) => void;
  onSelectBook: (book: Book) => void;
  onRefresh: () => Promise<void>;
}

export function ShelfView({
  user,
  shelf,
  localBooks,
  tasteDNA,
  onUpdateShelf,
  onFinishBook,
  onSelectBook,
  onRefresh,
}: ShelfViewProps) {
  const [activeShelf, setActiveShelf] = useState<ShelfStatus | "real_map">("read");
  const [viewMode, setViewMode] = useState<"bookshelf" | "cards">("bookshelf");
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [scanModalOpen, setScanModalOpen] = useState(false);

  const readList = shelf.filter((s) => s.status === "read");
  const readingList = shelf.filter((s) => s.status === "reading");
  const wantList = shelf.filter((s) => s.status === "want_to_read");
  const shelfStatusByBookId: Record<string, ShelfStatus> = {};
  for (const s of shelf) {
    shelfStatusByBookId[s.bookId] = s.status;
  }

  const currentList =
    activeShelf === "read"
      ? readList
      : activeShelf === "reading"
        ? readingList
        : wantList;

  const goalPercent = Math.min(
    100,
    Math.round((readList.length / Math.max(1, user.readingGoal)) * 100)
  );

  return (
    <div className="space-y-6">
      {/* Profile + Taste DNA Card */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white border border-[#E8E2D9] p-5 space-y-4">
          <div className="flex items-center gap-3">
            <div
              className={`w-12 h-12 rounded-full ${user.avatarColor} text-white font-bold text-base flex items-center justify-center`}
            >
              {user.avatarInitials}
            </div>
            <div>
              <h2 className="font-bold text-stone-900">{user.name}</h2>
              <p className="text-xs text-stone-500">{user.handle}</p>
            </div>
          </div>
          <p className="text-xs text-stone-600 leading-relaxed">{user.bio}</p>

          {/* Reading goal */}
          <div className="rounded-xl bg-[#FAF8F5] border border-[#E8E2D9] p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-stone-800">
                יעד קריאה שנתי
              </span>
              <span className="font-bold text-amber-800">
                {readList.length} / {user.readingGoal} ספרים
              </span>
            </div>
            <div className="h-2 rounded-full bg-stone-200 overflow-hidden">
              <div
                className="h-full rounded-full bg-amber-600 transition-all"
                style={{ width: `${Math.max(6, goalPercent)}%` }}
              />
            </div>
            <p className="text-[11px] text-stone-500">
              דירוג ממוצע שלך: {tasteDNA.averageRating || "—"}★
            </p>
          </div>
        </div>

        {/* Taste DNA */}
        <div className="lg:col-span-2 rounded-2xl bg-white border border-[#E8E2D9] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-stone-900 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-amber-600" />
              פרופיל הטעם שלך (DNA ספרותי)
            </h3>
            <span className="text-[11px] text-stone-500">
              מתעדכן אוטומטית עם כל ספר ודירוג
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-stone-600">
                ז&apos;אנרים מובילים
              </p>
              {tasteDNA.topGenres.map((g) => (
                <div key={g.name} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-stone-800">{g.name}</span>
                    <span className="text-stone-500">{g.percent}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-stone-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-600"
                      style={{ width: `${Math.max(8, g.percent)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-stone-600">
                נושאים ותגיות שאתה נמשך אליהם
              </p>
              <div className="flex flex-wrap gap-1.5">
                {tasteDNA.topTags.map((t) => (
                  <span
                    key={t.name}
                    className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200/80 text-amber-950 text-xs font-medium"
                  >
                    #{t.name}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Shelf Tabs + Bulk Add Read Books CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            {
              id: "read" as const,
              label: `קראתי (${readList.length})`,
              icon: CheckCircle2,
            },
            {
              id: "reading" as const,
              label: `קורא עכשיו (${readingList.length})`,
              icon: BookOpen,
            },
            {
              id: "want_to_read" as const,
              label: `רוצה לקרוא (${wantList.length})`,
              icon: Bookmark,
            },
            {
              id: "real_map" as const,
              label: "מפת הארון האמיתי",
              icon: MapPin,
            },
          ].map((t) => {
            const Icon = t.icon;
            const active = activeShelf === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveShelf(t.id)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium transition cursor-pointer ${
                  active
                    ? "bg-stone-900 text-white"
                    : "bg-white text-stone-700 border border-[#E8E2D9] hover:bg-stone-50"
                }`}
              >
                <Icon className="w-4 h-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeShelf !== "real_map" && (
            <div className="inline-flex items-center rounded-xl bg-white border border-[#E8E2D9] p-0.5 shadow-xs">
              <button
                type="button"
                onClick={() => setViewMode("bookshelf")}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  viewMode === "bookshelf"
                    ? "bg-stone-900 text-white"
                    : "text-stone-600 hover:bg-stone-100"
                }`}
                title="תצוגת מדף עץ חזותי"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                מדף עץ
              </button>
              <button
                type="button"
                onClick={() => setViewMode("cards")}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  viewMode === "cards"
                    ? "bg-stone-900 text-white"
                    : "text-stone-600 hover:bg-stone-100"
                }`}
                title="תצוגת כרטיסים מפורטים"
              >
                <List className="w-3.5 h-3.5" />
                רשימה
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => setScanModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-amber-300 hover:bg-amber-50 text-amber-900 text-sm font-semibold shadow-xs transition cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            זיהוי ספרים מתמונה
          </button>
          <button
            type="button"
            onClick={() => setBulkModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-sm font-semibold shadow-xs transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            הוספת ספרים
          </button>
        </div>
      </div>

      {/* Books Grid OR Real Bookshelf Map */}
      {activeShelf === "real_map" ? (
        <RealBookshelfMapView
          userId={user.id}
          onSelectBook={onSelectBook}
          onShelfUpdated={onRefresh}
        />
      ) : currentList.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#E8E2D9] p-10 text-center text-sm text-stone-500">
          אין עדיין ספרים במדף הזה.
        </div>
      ) : viewMode === "bookshelf" ? (
        /* Visual Wooden Bookshelf View */
        <div className="rounded-3xl bg-white border border-[#E8E2D9] p-4 sm:p-6 shadow-xs space-y-8">
          {Array.from(
            { length: Math.ceil(currentList.length / 5) },
            (_, rowIdx) => {
              const rowBooks = currentList.slice(rowIdx * 5, rowIdx * 5 + 5);
              return (
                <div key={rowIdx} className="space-y-0">
                  {/* Books standing on the wooden plank */}
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3 sm:gap-5 px-2 sm:px-4 items-end">
                    {rowBooks.map((ub) => {
                      if (!ub.book) return null;
                      const book = ub.book;
                      return (
                        <button
                          key={ub.id}
                          type="button"
                          onClick={() => onSelectBook(book)}
                          className="group flex flex-col items-center text-center focus:outline-none cursor-pointer"
                        >
                          <div className="relative transition-transform duration-200 group-hover:-translate-y-2 group-hover:scale-[1.03] drop-shadow-[0_10px_10px_rgba(28,25,23,0.28)]">
                            <BookCover book={book} size="md" showNewBadge={false} />
                            {/* Rating Pill Badge on Corner */}
                            {ub.rating ? (
                              <span className="absolute -top-2 -right-2 inline-flex items-center gap-0.5 rounded-full bg-stone-900 text-amber-400 px-2 py-0.5 text-[11px] font-extrabold shadow-md ring-2 ring-white">
                                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                                {ub.rating}
                              </span>
                            ) : null}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Realistic 3D Wooden Shelf Plank */}
                  <div className="relative mt-1">
                    <div className="h-3.5 rounded-t-sm rounded-b-md bg-gradient-to-b from-[#C69763] via-[#9C6B3B] to-[#734A22] shadow-[0_8px_16px_-4px_rgba(68,40,15,0.45)] border-t border-[#DFB786]/60" />
                    <div className="h-1.5 mx-3 bg-gradient-to-b from-black/15 to-transparent rounded-b-full" />
                  </div>

                  {/* Subtle titles row below the plank */}
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3 sm:gap-5 px-2 sm:px-4 pt-1.5">
                    {rowBooks.map((ub) =>
                      ub.book ? (
                        <div key={`t-${ub.id}`} className="text-center min-w-0">
                          <p className="text-[11px] font-bold text-stone-800 truncate">
                            {ub.book.title}
                          </p>
                          <p className="text-[10px] text-stone-400 truncate">
                            {ub.book.author}
                          </p>
                        </div>
                      ) : null
                    )}
                  </div>
                </div>
              );
            }
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {currentList.map((ub) => {
            if (!ub.book) return null;
            const book = ub.book;
            return (
              <div
                key={ub.id}
                className="rounded-2xl bg-white border border-[#E8E2D9] p-4 flex gap-4 shadow-xs hover:shadow-md transition"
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
                      className="text-right font-serif font-bold text-stone-900 hover:text-amber-800 transition text-base cursor-pointer"
                    >
                      {book.title}
                    </button>
                    <p className="text-xs text-stone-500">
                      {book.author} · {book.publishedYear}
                    </p>

                    {activeShelf === "read" && (
                      <div className="pt-1 flex items-center gap-2">
                        <StarRating
                          value={ub.rating ?? 0}
                          onChange={(r) => onUpdateShelf(book.id, "read", r)}
                          size="sm"
                        />
                        <span className="text-[11px] text-stone-400">
                          לחץ לשינוי דירוג
                        </span>
                      </div>
                    )}

                    {ub.review && (
                      <p className="text-xs text-stone-600 line-clamp-2 pt-1">
                        &quot;{ub.review}&quot;
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-[#F0EBE3]">
                    {activeShelf !== "read" && (
                      <button
                        type="button"
                        onClick={() => onFinishBook(book)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        סיימתי ושתף
                      </button>
                    )}
                    {activeShelf === "want_to_read" && (
                      <button
                        type="button"
                        onClick={() => onUpdateShelf(book.id, "reading")}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#E8E2D9] text-stone-700 hover:bg-stone-50 text-xs font-medium cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        התחל לקרוא
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onUpdateShelf(book.id, "remove")}
                      className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 mr-auto cursor-pointer"
                      title="הסר מהמדף"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <BulkAddReadBooksModal
        open={bulkModalOpen}
        onClose={() => setBulkModalOpen(false)}
        userId={user.id}
        initialShelf={activeShelf === "real_map" ? "read" : activeShelf}
        shelfStatusByBookId={shelfStatusByBookId}
        localBooks={localBooks}
        onBooksAdded={onRefresh}
      />

      <ScanShelfModal
        open={scanModalOpen}
        onClose={() => setScanModalOpen(false)}
        userId={user.id}
        defaultShelf={activeShelf === "real_map" ? "read" : activeShelf}
        onImported={async () => {
          await onRefresh();
        }}
      />
    </div>
  );
}
