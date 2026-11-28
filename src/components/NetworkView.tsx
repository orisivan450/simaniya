"use client";

import { useState } from "react";
import type { Book, ShelfStatus, TasteSimilaritySummary } from "@/lib/types";
import { BookCover } from "./BookCover";
import { StarRating } from "./StarRating";
import {
  UserPlus,
  UserCheck,
  Clock,
  Check,
  X,
  Sparkles,
  BookHeart,
  Compass,
  Bookmark,
  BookmarkCheck,
  Users,
} from "lucide-react";

interface NetworkViewProps {
  network: TasteSimilaritySummary[];
  onConnectionAction: (
    action: "connect" | "accept" | "decline" | "remove",
    targetUserId: string
  ) => Promise<void>;
  onSaveBook: (bookId: string, status: ShelfStatus | "remove") => Promise<void>;
  onSelectBook: (book: Book) => void;
  loading?: boolean;
}

export function NetworkView({
  network,
  onConnectionAction,
  onSaveBook,
  onSelectBook,
  loading,
}: NetworkViewProps) {
  const [selectedReaderId, setSelectedReaderId] = useState<string | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  const selectedReader =
    network.find((n) => n.user.id === selectedReaderId) ?? null;

  const incomingRequests = network.filter(
    (n) => n.connectionStatus === "pending_received"
  );
  const connected = network.filter((n) => n.connectionStatus === "connected");
  const discover = network.filter(
    (n) =>
      n.connectionStatus === "none" || n.connectionStatus === "pending_sent"
  );

  async function handleAction(
    action: "connect" | "accept" | "decline" | "remove",
    targetUserId: string
  ) {
    setBusyUserId(targetUserId);
    try {
      await onConnectionAction(action, targetUserId);
    } finally {
      setBusyUserId(null);
    }
  }

  function renderSimilarityPill(percent: number) {
    const style =
      percent >= 75
        ? "bg-emerald-50 text-emerald-900 border-emerald-200"
        : percent >= 55
          ? "bg-amber-50 text-amber-900 border-amber-200"
          : "bg-stone-100 text-stone-700 border-stone-200";

    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${style}`}
      >
        <Sparkles className="w-3 h-3" />
        {percent}% דמיון טעם
      </span>
    );
  }

  function renderReaderCard(item: TasteSimilaritySummary) {
    const isBusy = busyUserId === item.user.id;
    return (
      <div
        key={item.user.id}
        className="rounded-2xl bg-white border border-[#E8E2D9] p-5 shadow-xs hover:shadow-md transition flex flex-col justify-between gap-4"
      >
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={`w-12 h-12 rounded-full ${item.user.avatarColor} text-white font-bold text-base flex items-center justify-center shrink-0`}
              >
                {item.user.avatarInitials}
              </div>
              <div>
                <h3 className="font-bold text-stone-900">{item.user.name}</h3>
                <p className="text-xs text-stone-500">
                  {item.user.handle} · {item.booksReadCount} ספרים נקראו
                </p>
              </div>
            </div>
            {renderSimilarityPill(item.similarityPercent)}
          </div>

          <p className="text-xs text-stone-600 leading-relaxed line-clamp-2">
            {item.user.bio}
          </p>

          {/* Shared genres */}
          {item.sharedGenres.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-stone-500">טעם משותף:</span>
              {item.sharedGenres.map((g) => (
                <span
                  key={g}
                  className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-[#FAF8F5] border border-[#E8E2D9] text-stone-700"
                >
                  {g}
                </span>
              ))}
            </div>
          )}

          {/* Quick preview of books they loved or algo recs */}
          <div className="rounded-xl bg-[#FAF8F5] border border-[#E8E2D9] p-3 text-xs space-y-1">
            {item.booksTheyLoved.length > 0 ? (
              <p className="text-stone-700 truncate">
                <span className="font-semibold text-stone-900">אהב/ה: </span>
                {item.booksTheyLoved
                  .slice(0, 2)
                  .map((b) => `"${b.book.title}"`)
                  .join(", ")}
              </p>
            ) : null}
            {item.recommendedForThem.length > 0 ? (
              <p className="text-stone-600 truncate">
                <span className="font-semibold text-teal-800">
                  מומלץ עבורו/ה:{" "}
                </span>
                {item.recommendedForThem
                  .slice(0, 2)
                  .map((b) => `"${b.book.title}"`)
                  .join(", ")}
              </p>
            ) : null}
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F0EBE3]">
          <button
            type="button"
            onClick={() => setSelectedReaderId(item.user.id)}
            className="text-xs font-semibold text-amber-800 hover:text-amber-950 hover:underline cursor-pointer"
          >
            השווה טעם והמלצות ←
          </button>

          {item.connectionStatus === "connected" && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleAction("remove", item.user.id)}
              title="הסר חיבור"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-xs font-semibold transition cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5" />
              מחובר
            </button>
          )}

          {item.connectionStatus === "none" && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleAction("connect", item.user.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-stone-900 text-white hover:bg-stone-800 text-xs font-semibold transition cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              התחבר (Connect)
            </button>
          )}

          {item.connectionStatus === "pending_sent" && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleAction("remove", item.user.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-100 text-stone-600 hover:bg-stone-200 text-xs font-semibold transition cursor-pointer"
            >
              <Clock className="w-3.5 h-3.5" />
              בקשה נשלחה
            </button>
          )}
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[1, 2, 3, 4].map((n) => (
          <div
            key={n}
            className="h-52 rounded-2xl bg-white border border-[#E8E2D9] animate-pulse"
          />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Incoming LinkedIn-style Connection Requests */}
      {incomingRequests.length > 0 && (
        <section className="rounded-2xl bg-amber-50/80 border border-amber-200 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-600 text-white text-xs font-bold">
              {incomingRequests.length}
            </span>
            <h2 className="font-bold text-stone-900">
              בקשות חיבור ממתינות לאישור
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {incomingRequests.map((req) => (
              <div
                key={req.user.id}
                className="rounded-xl bg-white border border-amber-200/80 p-4 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-11 h-11 rounded-full ${req.user.avatarColor} text-white font-bold text-sm flex items-center justify-center shrink-0`}
                  >
                    {req.user.avatarInitials}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-bold text-stone-900 text-sm">
                        {req.user.name}
                      </p>
                      {renderSimilarityPill(req.similarityPercent)}
                    </div>
                    <p className="text-xs text-stone-500 truncate mt-0.5">
                      {req.user.bio}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={busyUserId === req.user.id}
                    onClick={() => handleAction("accept", req.user.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    אשר
                  </button>
                  <button
                    type="button"
                    disabled={busyUserId === req.user.id}
                    onClick={() => handleAction("decline", req.user.id)}
                    className="p-1.5 rounded-xl border border-stone-200 text-stone-500 hover:bg-stone-100 cursor-pointer"
                    aria-label="דחה בקשה"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Connected Friends */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
              <Users className="w-5 h-5 text-emerald-700" />
              החיבורים שלך ({connected.length})
            </h2>
            <p className="text-xs text-stone-500">
              ממוינים לפי אחוז דמיון הטעם שלך איתם — לחץ על כל חבר כדי לראות ספרים שאהב או שהאפליקציה ממליצה לו
            </p>
          </div>
        </div>

        {connected.length === 0 ? (
          <div className="rounded-2xl bg-white border border-[#E8E2D9] p-8 text-center text-sm text-stone-500">
            עדיין אין לך חיבורים מאושרים. שלח בקשת Connect לקוראים למטה!
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {connected.map(renderReaderCard)}
          </div>
        )}
      </section>

      {/* People to Connect With */}
      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-bold text-stone-900">
            קוראים שאולי תרצה להתחבר אליהם
          </h2>
          <p className="text-xs text-stone-500">
            התחברות לקוראים עם טעם דומה משפרת מיידית את אלגוריתם ההמלצות שלך
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {discover.map(renderReaderCard)}
        </div>
      </section>

      {/* Taste Match & Friend Recommendations Modal */}
      {selectedReader && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-stone-950/50 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setSelectedReaderId(null)}
        >
          <div
            className="bg-white rounded-t-3xl sm:rounded-2xl border border-[#E8E2D9] shadow-2xl w-full max-w-2xl max-h-[88dvh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 bg-white/95 backdrop-blur-xs border-b border-[#E8E2D9] px-5 py-4 flex items-center justify-between z-10">
              <div className="flex items-center gap-3">
                <div
                  className={`w-11 h-11 rounded-full ${selectedReader.user.avatarColor} text-white font-bold text-sm flex items-center justify-center`}
                >
                  {selectedReader.user.avatarInitials}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-stone-900 text-base">
                      {selectedReader.user.name}
                    </h3>
                    {renderSimilarityPill(selectedReader.similarityPercent)}
                  </div>
                  <p className="text-xs text-stone-500">
                    {selectedReader.sharedGenres.length > 0
                      ? `ז'אנרים משותפים: ${selectedReader.sharedGenres.join(" · ")}`
                      : selectedReader.user.handle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReaderId(null)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-6 flex-1 overflow-y-auto safe-bottom-lg">
              {/* Shared Books */}
              {selectedReader.sharedBooks.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-sm font-bold text-stone-900">
                    ספרים ששניכם קראתם ({selectedReader.sharedBooks.length})
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {selectedReader.sharedBooks.map((sb) => (
                      <button
                        key={sb.book.id}
                        type="button"
                        onClick={() => onSelectBook(sb.book)}
                        className="text-right rounded-xl bg-[#FAF8F5] hover:bg-amber-50/70 border border-[#E8E2D9] p-3 flex items-center gap-3 transition cursor-pointer"
                      >
                        <BookCover book={sb.book} size="sm" showNewBadge={false} />
                        <div className="min-w-0 flex-1 text-xs space-y-1">
                          <p className="font-bold text-stone-900 truncate">
                            {sb.book.title}
                          </p>
                          <div className="flex items-center justify-between text-stone-600">
                            <span>הדירוג שלך: {sb.myRating ?? "—"}★</span>
                            <span>
                              {selectedReader.user.name.split(" ")[0]}:{" "}
                              {sb.theirRating ?? "—"}★
                            </span>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Books They Loved */}
              <div className="space-y-2.5">
                <h4 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
                  <BookHeart className="w-4 h-4 text-rose-600" />
                  ספרים ש{selectedReader.user.name.split(" ")[0]} אהב/ה ועדיין לא קראת
                </h4>
                {selectedReader.booksTheyLoved.length === 0 ? (
                  <p className="text-xs text-stone-500">
                    כבר קראת את כל הספרים האהובים של{" "}
                    {selectedReader.user.name.split(" ")[0]}!
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {selectedReader.booksTheyLoved.map((item) => {
                      const isSaved = item.myShelfStatus === "want_to_read";
                      return (
                        <div
                          key={item.book.id}
                          className="rounded-xl border border-[#E8E2D9] p-3.5 flex items-start gap-3"
                        >
                          <button
                            type="button"
                            onClick={() => onSelectBook(item.book)}
                            className="shrink-0 cursor-pointer hover:scale-[1.03] transition"
                          >
                            <BookCover book={item.book} size="sm" />
                          </button>
                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => onSelectBook(item.book)}
                                className="font-serif font-bold text-stone-900 hover:text-amber-800 transition text-sm cursor-pointer text-right"
                              >
                                {item.book.title}
                              </button>
                              <StarRating value={item.rating} size="sm" />
                            </div>
                            <p className="text-xs text-stone-500">
                              {item.book.author} · {item.book.publishedYear}
                            </p>
                            {item.review && (
                              <p className="text-xs text-stone-600 italic bg-[#FAF8F5] rounded-lg px-2.5 py-1.5">
                                &quot;{item.review}&quot;
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              onSaveBook(
                                item.book.id,
                                isSaved ? "remove" : "want_to_read"
                              )
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer ${
                              isSaved
                                ? "bg-amber-100 text-amber-900"
                                : "bg-stone-900 text-white hover:bg-stone-800"
                            }`}
                          >
                            {isSaved ? (
                              <>
                                <BookmarkCheck className="w-3.5 h-3.5" />
                                נשמר
                              </>
                            ) : (
                              <>
                                <Bookmark className="w-3.5 h-3.5" />
                                שמור
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Books Recommended BY THE APP for this friend */}
              <div className="space-y-2.5">
                <h4 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
                  <Compass className="w-4 h-4 text-teal-700" />
                  ספרים שהאפליקציה ממליצה ל
                  {selectedReader.user.name.split(" ")[0]}
                </h4>
                <p className="text-xs text-stone-500">
                  מבוסס על הטעם של {selectedReader.user.name.split(" ")[0]} — יכול להיות שגם אתה תאהב אותם!
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {selectedReader.recommendedForThem.map((rec) => {
                    const isSaved = rec.myShelfStatus === "want_to_read";
                    return (
                      <div
                        key={rec.book.id}
                        className="rounded-xl bg-[#FAF8F5] border border-[#E8E2D9] p-3 flex items-center gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectBook(rec.book)}
                          className="shrink-0 cursor-pointer hover:scale-[1.03] transition"
                        >
                          <BookCover book={rec.book} size="sm" />
                        </button>
                        <div className="flex-1 min-w-0 space-y-1">
                          <button
                            type="button"
                            onClick={() => onSelectBook(rec.book)}
                            className="font-serif font-bold text-stone-900 hover:text-amber-800 transition text-sm truncate block w-full text-right cursor-pointer"
                          >
                            {rec.book.title}
                          </button>
                          <p className="text-[11px] text-stone-500 truncate">
                            {rec.book.author}
                          </p>
                          <span className="inline-block text-[10px] font-bold text-teal-800 bg-teal-50 border border-teal-200 rounded-full px-2 py-0.5">
                            {rec.theirMatchPercent}% התאמה ל
                            {selectedReader.user.name.split(" ")[0]}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onSaveBook(
                              rec.book.id,
                              isSaved ? "remove" : "want_to_read"
                            )
                          }
                          className={`p-2 rounded-xl transition cursor-pointer shrink-0 ${
                            isSaved
                              ? "bg-amber-100 text-amber-900"
                              : "bg-white border border-[#E8E2D9] text-stone-700 hover:bg-stone-100"
                          }`}
                          title={isSaved ? "הסר מרשימת קריאה" : "הוסף לרוצה לקרוא"}
                        >
                          {isSaved ? (
                            <BookmarkCheck className="w-4 h-4" />
                          ) : (
                            <Bookmark className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
