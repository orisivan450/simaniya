"use client";

import { useState } from "react";
import type { Book, FeedPost, ShelfStatus } from "@/lib/types";
import { BookCover } from "./BookCover";
import { StarRating } from "./StarRating";
import {
  Heart,
  MessageCircle,
  Bookmark,
  BookmarkCheck,
  Send,
  Sparkles,
  UserPlus,
  Clock,
  Check,
  Globe,
  Users,
} from "lucide-react";

interface FeedViewProps {
  posts: FeedPost[];
  scope: "friends" | "all";
  onScopeChange: (s: "friends" | "all") => void;
  onToggleLike: (postId: string) => Promise<void>;
  onAddComment: (postId: string, content: string) => Promise<void>;
  onSaveBook: (bookId: string, status: ShelfStatus | "remove") => Promise<void>;
  onConnect: (targetUserId: string) => Promise<void>;
  onOpenShareModal: () => void;
  onSelectBook: (book: Book) => void;
  loading?: boolean;
}

function formatRelativeHebrew(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 2) return "ממש עכשיו";
  if (mins < 60) return `לפני ${mins} דקות`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `לפני ${hours} שעות`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "אתמול";
  return `לפני ${days} ימים`;
}

export function FeedView({
  posts,
  scope,
  onScopeChange,
  onToggleLike,
  onAddComment,
  onSaveBook,
  onConnect,
  onOpenShareModal,
  onSelectBook,
  loading,
}: FeedViewProps) {
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [submittingComment, setSubmittingComment] = useState<string | null>(null);

  async function handleCommentSubmit(postId: string, e: React.FormEvent) {
    e.preventDefault();
    const text = (commentDrafts[postId] || "").trim();
    if (!text) return;
    setSubmittingComment(postId);
    try {
      await onAddComment(postId, text);
      setCommentDrafts((prev) => ({ ...prev, [postId]: "" }));
      setOpenComments((prev) => ({ ...prev, [postId]: true }));
    } finally {
      setSubmittingComment(null);
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {/* Quick Share Bar */}
      <div className="rounded-2xl bg-white border border-[#E8E2D9] p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-bold text-stone-900">סיימת ספר לאחרונה?</h2>
          <p className="text-xs text-stone-500">
            שתף את החברים שלך מה חשבת עליו וקבל המלצות מדויקות יותר
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenShareModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-sm font-semibold shadow-sm transition cursor-pointer shrink-0"
        >
          <Sparkles className="w-4 h-4" />
          שתף שסיימתי ספר
        </button>
      </div>

      {/* Scope Toggle */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onScopeChange("friends")}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium transition cursor-pointer ${
            scope === "friends"
              ? "bg-stone-900 text-white"
              : "bg-white text-stone-700 border border-[#E8E2D9] hover:bg-stone-50"
          }`}
        >
          <Users className="w-4 h-4" />
          החיבורים שלי
        </button>
        <button
          type="button"
          onClick={() => onScopeChange("all")}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium transition cursor-pointer ${
            scope === "all"
              ? "bg-stone-900 text-white"
              : "bg-white text-stone-700 border border-[#E8E2D9] hover:bg-stone-50"
          }`}
        >
          <Globe className="w-4 h-4" />
          כל הקהילה
        </button>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-48 rounded-2xl bg-white border border-[#E8E2D9] animate-pulse"
            />
          ))}
        </div>
      ) : posts.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#E8E2D9] p-10 text-center space-y-2">
          <p className="font-semibold text-stone-800">הפיד שלך עדיין שקט</p>
          <p className="text-sm text-stone-500">
            עבור ל&quot;כל הקהילה&quot; או התחבר לקוראים נוספים כדי לראות מה הם סיימו לקרוא.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {posts.map((post) => {
            const isSaved = post.myShelfStatus === "want_to_read";
            const isRead = post.myShelfStatus === "read";
            const showComments =
              openComments[post.id] ?? post.comments.length > 0;

            return (
              <article
                key={post.id}
                className="rounded-2xl bg-white border border-[#E8E2D9] p-5 shadow-xs space-y-4"
              >
                {/* Author Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-full ${post.user.avatarColor} text-white font-bold text-sm flex items-center justify-center shrink-0`}
                    >
                      {post.user.avatarInitials}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-stone-900 text-sm">
                          {post.user.name}
                        </span>
                        <span className="text-xs text-stone-500">
                          סיימ/ה לקרוא ספר
                        </span>
                        {post.authorSimilarity !== null && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F4F0] text-[#1F5446] px-2 py-0.5 text-[11px] font-semibold">
                            {post.authorSimilarity}% טעם דומה
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-stone-400">
                        {post.user.handle} · {formatRelativeHebrew(post.createdAt)}
                      </p>
                    </div>
                  </div>

                  {/* Quick Connect if viewing community post */}
                  {post.authorConnectionStatus === "none" && (
                    <button
                      type="button"
                      onClick={() => onConnect(post.user.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-amber-700 text-amber-800 hover:bg-amber-50 text-xs font-semibold transition cursor-pointer shrink-0"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      התחבר
                    </button>
                  )}
                  {post.authorConnectionStatus === "pending_sent" && (
                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-stone-100 text-stone-500 text-xs font-medium">
                      <Clock className="w-3 h-3" />
                      ממתין
                    </span>
                  )}
                </div>

                {/* Review Content */}
                <p className="text-sm text-stone-800 leading-relaxed whitespace-pre-line">
                  {post.content}
                </p>

                {/* Mood tags */}
                {post.moodTags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {post.moodTags.map((tag) => (
                      <span
                        key={tag}
                        className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-200/70"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}

                {/* Book Card inside Post */}
                <div className="rounded-xl bg-[#FAF8F5] border border-[#E8E2D9] p-3.5 flex items-center gap-3.5">
                  <button
                    type="button"
                    onClick={() => onSelectBook(post.book)}
                    className="shrink-0 cursor-pointer hover:scale-[1.03] transition"
                  >
                    <BookCover book={post.book} size="sm" />
                  </button>
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => onSelectBook(post.book)}
                        className="font-serif font-bold text-stone-900 hover:text-amber-800 transition text-base truncate cursor-pointer text-right"
                      >
                        {post.book.title}
                      </button>
                      {post.book.isNewRelease && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-200 text-amber-950">
                          חדש {post.book.publishedYear}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-stone-500">
                      {post.book.author} · {post.book.genres.join(" · ")}
                    </p>
                    <div className="flex items-center gap-2 pt-0.5">
                      <StarRating value={post.rating} size="sm" />
                      <span className="text-xs font-semibold text-stone-700">
                        {post.rating}/5
                      </span>
                    </div>
                  </div>

                  {!isRead ? (
                    <button
                      type="button"
                      onClick={() =>
                        onSaveBook(
                          post.book.id,
                          isSaved ? "remove" : "want_to_read"
                        )
                      }
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer shrink-0 ${
                        isSaved
                          ? "bg-amber-100 text-amber-900 border border-amber-300"
                          : "bg-white border border-[#E8E2D9] text-stone-700 hover:bg-stone-100"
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
                          רוצה לקרוא
                        </>
                      )}
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-medium shrink-0">
                      <Check className="w-3.5 h-3.5" />
                      קראת
                    </span>
                  )}
                </div>

                {/* Likes & Comments Bar */}
                <div className="flex items-center gap-4 pt-1 border-t border-[#F0EBE3]">
                  <button
                    type="button"
                    onClick={() => onToggleLike(post.id)}
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold py-1 px-2 rounded-lg transition cursor-pointer ${
                      post.isLikedByMe
                        ? "text-rose-600 bg-rose-50"
                        : "text-stone-500 hover:bg-stone-100"
                    }`}
                  >
                    <Heart
                      className={`w-4 h-4 ${
                        post.isLikedByMe ? "fill-rose-600" : ""
                      }`}
                    />
                    {post.likesCount > 0 ? post.likesCount : "אהבתי"}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setOpenComments((prev) => ({
                        ...prev,
                        [post.id]: !showComments,
                      }))
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-500 hover:bg-stone-100 py-1 px-2 rounded-lg transition cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4" />
                    {post.comments.length > 0
                      ? `${post.comments.length} תגובות`
                      : "הגב"}
                  </button>
                </div>

                {/* Comments List + Input */}
                {showComments && (
                  <div className="space-y-2.5 pt-1">
                    {post.comments.map((cm) => (
                      <div
                        key={cm.id}
                        className="flex items-start gap-2.5 bg-[#FAF8F5] rounded-xl px-3 py-2"
                      >
                        <div
                          className={`w-6 h-6 rounded-full ${cm.userAvatarColor} text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5`}
                        >
                          {cm.userInitials}
                        </div>
                        <div className="min-w-0 flex-1">
                          <span className="text-xs font-bold text-stone-900 ml-2">
                            {cm.userName}
                          </span>
                          <span className="text-xs text-stone-700">
                            {cm.content}
                          </span>
                        </div>
                      </div>
                    ))}

                    <form
                      onSubmit={(e) => handleCommentSubmit(post.id, e)}
                      className="flex items-center gap-2"
                    >
                      <input
                        type="text"
                        value={commentDrafts[post.id] || ""}
                        onChange={(e) =>
                          setCommentDrafts((prev) => ({
                            ...prev,
                            [post.id]: e.target.value,
                          }))
                        }
                        placeholder="כתוב תגובה..."
                        className="flex-1 rounded-xl border border-[#E8E2D9] bg-[#FAF8F5] px-3 py-1.5 text-xs focus:outline-none focus:border-amber-600 focus:bg-white"
                      />
                      <button
                        type="submit"
                        disabled={
                          submittingComment === post.id ||
                          !(commentDrafts[post.id] || "").trim()
                        }
                        className="p-2 rounded-xl bg-stone-900 text-white hover:bg-stone-800 disabled:opacity-40 cursor-pointer"
                        aria-label="שלח תגובה"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
