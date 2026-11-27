import { NextRequest, NextResponse } from "next/server";
import { dbAll, safeJsonParse } from "@/lib/db";
import {
  computePairwiseSimilarityForFeed,
  mapBook,
  mapUser,
} from "@/lib/recommendations";
import type { FeedComment, FeedPost, ShelfStatus } from "@/lib/types";

interface RawPostRow {
  id: string;
  user_id: string;
  book_id: string;
  rating: number;
  content: string;
  mood_tags: string;
  post_type: "finished" | "started" | "thought";
  created_at: string;
}

interface RawCommentRow {
  id: string;
  post_id: string;
  user_id: string;
  content: string;
  created_at: string;
  user_name: string;
  user_initials: string;
  user_avatar_color: string;
}

export async function GET(request: NextRequest) {
  const userId = request.nextUrl.searchParams.get("userId") || "u1";
  const scope = request.nextUrl.searchParams.get("scope") || "friends";

  const [
    connRows,
    rawPosts,
    rawUsers,
    rawBooks,
    myShelfRows,
    allLikes,
    allComments,
  ] = await Promise.all([
    dbAll<{ requester_id: string; addressee_id: string }>(
      `SELECT requester_id, addressee_id FROM connections
       WHERE (requester_id = ? OR addressee_id = ?) AND status = 'accepted'`,
      [userId, userId]
    ),
    dbAll<RawPostRow>("SELECT * FROM posts ORDER BY created_at DESC LIMIT 40"),
    dbAll<Parameters<typeof mapUser>[0]>("SELECT * FROM users"),
    dbAll<Parameters<typeof mapBook>[0]>("SELECT * FROM books"),
    dbAll<{ book_id: string; status: ShelfStatus }>(
      "SELECT book_id, status FROM user_books WHERE user_id = ?",
      [userId]
    ),
    dbAll<{ post_id: string; user_id: string }>(
      "SELECT post_id, user_id FROM post_likes"
    ),
    dbAll<RawCommentRow>(
      `SELECT pc.*, u.name as user_name, u.avatar_initials as user_initials, u.avatar_color as user_avatar_color
       FROM post_comments pc
       JOIN users u ON u.id = pc.user_id
       ORDER BY pc.created_at ASC`
    ),
  ]);

  const allowedUserIds = new Set<string>([userId]);
  for (const c of connRows) {
    allowedUserIds.add(c.requester_id === userId ? c.addressee_id : c.requester_id);
  }

  const filteredPosts =
    scope === "friends"
      ? rawPosts.filter((p) => allowedUserIds.has(p.user_id))
      : rawPosts;

  const userMap = new Map(rawUsers.map(mapUser).map((u) => [u.id, u]));
  const bookMap = new Map(rawBooks.map(mapBook).map((b) => [b.id, b]));
  const myShelfMap = new Map(myShelfRows.map((r) => [r.book_id, r.status]));

  const feed: FeedPost[] = [];

  for (const p of filteredPosts) {
    const author = userMap.get(p.user_id);
    const book = bookMap.get(p.book_id);
    if (!author || !book) continue;

    const likesForPost = allLikes.filter((l) => l.post_id === p.id);
    const commentsForPost: FeedComment[] = allComments
      .filter((c) => c.post_id === p.id)
      .map((c) => ({
        id: c.id,
        postId: c.post_id,
        userId: c.user_id,
        userName: c.user_name,
        userInitials: c.user_initials,
        userAvatarColor: c.user_avatar_color,
        content: c.content,
        createdAt: c.created_at,
      }));

    const { similarity, connectionStatus } =
      await computePairwiseSimilarityForFeed(userId, author.id);

    feed.push({
      id: p.id,
      user: author,
      book,
      rating: p.rating,
      content: p.content,
      moodTags: safeJsonParse<string[]>(p.mood_tags, []),
      postType: p.post_type,
      createdAt: p.created_at,
      likesCount: likesForPost.length,
      isLikedByMe: likesForPost.some((l) => l.user_id === userId),
      comments: commentsForPost,
      authorSimilarity: similarity,
      authorConnectionStatus: connectionStatus,
      myShelfStatus: myShelfMap.get(book.id) ?? null,
    });
  }

  return NextResponse.json({ posts: feed });
}
