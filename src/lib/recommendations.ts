import { dbAll, safeJsonParse } from "./db";
import type {
  Book,
  BookRecommendation,
  ConnectionStatus,
  RecommendationReason,
  ShelfStatus,
  TasteDNA,
  TasteSimilaritySummary,
  User,
  UserBook,
} from "./types";

interface DbUserRow {
  id: string;
  name: string;
  handle: string;
  email: string | null;
  onboarding_completed: number;
  avatar_color: string;
  avatar_initials: string;
  bio: string;
  favorite_genres: string;
  reading_goal: number;
  created_at: string;
}

interface DbBookRow {
  id: string;
  external_id: string | null;
  title: string;
  author: string;
  published_year: number;
  is_new_release: number;
  genres: string;
  tags: string;
  description: string;
  cover_url: string | null;
  cover_gradient: string;
  pages: number;
  language: string;
  source: "local" | "nli" | "google_books" | "open_library";
  created_at: string;
}

interface DbUserBookRow {
  id: string;
  user_id: string;
  book_id: string;
  status: ShelfStatus;
  rating: number | null;
  review: string | null;
  mood_tags: string;
  finished_at: string | null;
  created_at: string;
}

interface DbConnectionRow {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: "pending" | "accepted" | "declined";
  created_at: string;
  updated_at: string;
}

export function mapUser(row: DbUserRow): User {
  return {
    id: row.id,
    name: row.name,
    handle: row.handle,
    email: row.email ?? null,
    onboardingCompleted: Boolean(row.onboarding_completed),
    avatarColor: row.avatar_color,
    avatarInitials: row.avatar_initials,
    bio: row.bio,
    favoriteGenres: safeJsonParse<string[]>(row.favorite_genres, []),
    readingGoal: row.reading_goal,
    createdAt: row.created_at,
  };
}

export function mapBook(row: DbBookRow): Book {
  return {
    id: row.id,
    externalId: row.external_id,
    title: row.title,
    author: row.author,
    publishedYear: row.published_year,
    isNewRelease: Boolean(row.is_new_release) || row.published_year >= 2025,
    genres: safeJsonParse<string[]>(row.genres, []),
    tags: safeJsonParse<string[]>(row.tags, []),
    description: row.description,
    coverUrl: row.cover_url,
    coverGradient: row.cover_gradient,
    pages: row.pages,
    language: row.language,
    source: row.source,
  };
}

export function mapUserBook(row: DbUserBookRow): UserBook {
  return {
    id: row.id,
    userId: row.user_id,
    bookId: row.book_id,
    status: row.status,
    rating: row.rating,
    review: row.review,
    moodTags: safeJsonParse<string[]>(row.mood_tags, []),
    finishedAt: row.finished_at,
    createdAt: row.created_at,
  };
}

interface TasteProfile {
  genreWeights: Map<string, number>;
  tagWeights: Map<string, number>;
  authorWeights: Map<string, number>;
  readBookIds: Set<string>;
  shelfByBookId: Map<string, UserBook>;
  lovedBooks: { book: Book; rating: number }[];
}

async function loadContext() {
  const [rawUsers, rawBooks, rawUserBooks, connections] = await Promise.all([
    dbAll<DbUserRow>("SELECT * FROM users"),
    dbAll<DbBookRow>("SELECT * FROM books"),
    dbAll<DbUserBookRow>("SELECT * FROM user_books"),
    dbAll<DbConnectionRow>(
      "SELECT * FROM connections WHERE status != 'declined'"
    ),
  ]);

  const users = rawUsers.map(mapUser);
  const books = rawBooks.map(mapBook);
  const userBooks = rawUserBooks.map(mapUserBook);

  const userMap = new Map(users.map((u) => [u.id, u]));
  const bookMap = new Map(books.map((b) => [b.id, b]));

  return { users, books, userBooks, connections, userMap, bookMap };
}

function buildTasteProfile(
  userId: string,
  userMap: Map<string, User>,
  bookMap: Map<string, Book>,
  allUserBooks: UserBook[]
): TasteProfile {
  const user = userMap.get(userId);
  const genreWeights = new Map<string, number>();
  const tagWeights = new Map<string, number>();
  const authorWeights = new Map<string, number>();
  const readBookIds = new Set<string>();
  const shelfByBookId = new Map<string, UserBook>();
  const lovedBooks: { book: Book; rating: number }[] = [];

  if (user) {
    for (const g of user.favoriteGenres) {
      genreWeights.set(g, (genreWeights.get(g) ?? 0) + 1.5);
    }
  }

  for (const ub of allUserBooks) {
    if (ub.userId !== userId) continue;
    shelfByBookId.set(ub.bookId, ub);
    const book = bookMap.get(ub.bookId);
    if (!book) continue;

    if (ub.status === "read") {
      readBookIds.add(ub.bookId);
    }

    let weight = 0;
    if (ub.status === "read") {
      const r = ub.rating ?? 4;
      // 5★ -> +3.0, 4★ -> +1.8, 3★ -> +0.4, 2★ -> -0.8, 1★ -> -1.5
      if (r === 5) weight = 3.0;
      else if (r === 4) weight = 1.8;
      else if (r === 3) weight = 0.4;
      else if (r === 2) weight = -0.8;
      else weight = -1.5;

      if (r >= 4) {
        lovedBooks.push({ book, rating: r });
      }
    } else if (ub.status === "reading") {
      weight = 1.2;
    } else if (ub.status === "want_to_read") {
      weight = 0.7;
    }

    for (const g of book.genres) {
      genreWeights.set(g, (genreWeights.get(g) ?? 0) + weight);
    }
    for (const t of book.tags) {
      tagWeights.set(t, (tagWeights.get(t) ?? 0) + weight * 0.75);
    }
    if (weight > 0) {
      authorWeights.set(book.author, (authorWeights.get(book.author) ?? 0) + weight);
    }
  }

  return {
    genreWeights,
    tagWeights,
    authorWeights,
    readBookIds,
    shelfByBookId,
    lovedBooks,
  };
}

function cosineSimilarity(mapA: Map<string, number>, mapB: Map<string, number>): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (const [k, vA] of mapA.entries()) {
    const posA = Math.max(0, vA);
    normA += posA * posA;
    const vB = mapB.get(k);
    if (vB !== undefined) {
      dot += posA * Math.max(0, vB);
    }
  }

  for (const vB of mapB.values()) {
    const posB = Math.max(0, vB);
    normB += posB * posB;
  }

  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function computeSimilarityBetweenProfiles(
  profileA: TasteProfile,
  profileB: TasteProfile,
  bookMap: Map<string, Book>
) {
  const genreSim = cosineSimilarity(profileA.genreWeights, profileB.genreWeights);
  const tagSim = cosineSimilarity(profileA.tagWeights, profileB.tagWeights);

  // Shared read books & rating agreement
  const sharedBooks: {
    book: Book;
    myRating: number | null;
    theirRating: number | null;
  }[] = [];

  let agreementSum = 0;
  let ratedSharedCount = 0;

  for (const bookId of profileA.readBookIds) {
    if (profileB.readBookIds.has(bookId)) {
      const book = bookMap.get(bookId);
      if (!book) continue;
      const myUb = profileA.shelfByBookId.get(bookId);
      const theirUb = profileB.shelfByBookId.get(bookId);
      sharedBooks.push({
        book,
        myRating: myUb?.rating ?? null,
        theirRating: theirUb?.rating ?? null,
      });

      if (myUb?.rating && theirUb?.rating) {
        const diff = Math.abs(myUb.rating - theirUb.rating);
        agreementSum += 1 - diff / 4;
        ratedSharedCount++;
      }
    }
  }

  const sharedRatingSim = ratedSharedCount > 0 ? agreementSum / ratedSharedCount : 0;
  const sharedBookBonus = Math.min(1, sharedBooks.length / 3);

  // Weighted similarity formula
  const rawSim =
    ratedSharedCount > 0
      ? genreSim * 0.42 + tagSim * 0.28 + sharedRatingSim * 0.2 + sharedBookBonus * 0.1
      : genreSim * 0.58 + tagSim * 0.42;

  const similarityPercent = Math.min(99, Math.max(12, Math.round(rawSim * 100)));

  // Top shared genres
  const sharedGenres: { name: string; score: number }[] = [];
  for (const [g, wA] of profileA.genreWeights.entries()) {
    const wB = profileB.genreWeights.get(g) ?? 0;
    if (wA > 0 && wB > 0) {
      sharedGenres.push({ name: g, score: Math.min(wA, wB) });
    }
  }
  sharedGenres.sort((a, b) => b.score - a.score);

  return {
    similarityPercent,
    sharedGenres: sharedGenres.slice(0, 3).map((g) => g.name),
    sharedBooks,
  };
}

function scoreBookContentForProfile(book: Book, profile: TasteProfile) {
  // Build unit vector for the book's genres & tags
  const bookGenreVec = new Map<string, number>();
  for (const g of book.genres) bookGenreVec.set(g, 1);

  const bookTagVec = new Map<string, number>();
  for (const t of book.tags) bookTagVec.set(t, 1);

  const genreSim = cosineSimilarity(profile.genreWeights, bookGenreVec);
  const tagSim = cosineSimilarity(profile.tagWeights, bookTagVec);
  const authorAffinity = (profile.authorWeights.get(book.author) ?? 0) > 0 ? 1 : 0;

  // Find closest loved book for explainability
  let bestLovedBook: Book | null = null;
  let bestOverlap = 0;
  for (const { book: loved } of profile.lovedBooks) {
    if (loved.id === book.id) continue;
    const sharedG = loved.genres.filter((g) => book.genres.includes(g)).length;
    const sharedT = loved.tags.filter((t) => book.tags.includes(t)).length;
    const sameAuthor = loved.author === book.author ? 3 : 0;
    const overlap = sharedG * 2 + sharedT + sameAuthor;
    if (overlap > bestOverlap) {
      bestOverlap = overlap;
      bestLovedBook = loved;
    }
  }

  const rawContent = Math.min(
    1,
    genreSim * 0.52 + tagSim * 0.36 + authorAffinity * 0.25
  );

  // New release freshness boost (2025-2026) gated by baseline relevance
  const isVeryNew = book.publishedYear >= 2026;
  const isNew = book.isNewRelease || book.publishedYear >= 2025;
  const newReleaseScore = isVeryNew
    ? 0.65 + rawContent * 0.35
    : isNew
      ? 0.45 + rawContent * 0.35
      : 0;

  return {
    contentScore: rawContent,
    newReleaseScore,
    authorAffinity: authorAffinity > 0,
    bestLovedBook: bestOverlap >= 2 ? bestLovedBook : null,
  };
}

export function getConnectionStatus(
  userId: string,
  otherUserId: string,
  connections: DbConnectionRow[]
): { status: ConnectionStatus; connectionId: string | null } {
  const conn = connections.find(
    (c) =>
      (c.requester_id === userId && c.addressee_id === otherUserId) ||
      (c.requester_id === otherUserId && c.addressee_id === userId)
  );
  if (!conn) return { status: "none", connectionId: null };
  if (conn.status === "accepted") {
    return { status: "connected", connectionId: conn.id };
  }
  if (conn.requester_id === userId) {
    return { status: "pending_sent", connectionId: conn.id };
  }
  return { status: "pending_received", connectionId: conn.id };
}

export async function getHybridRecommendations(
  userId: string
): Promise<BookRecommendation[]> {
  const { users, books, userBooks, connections, userMap, bookMap } =
    await loadContext();
  const myProfile = buildTasteProfile(userId, userMap, bookMap, userBooks);

  // Build profiles and similarity for all connected friends
  const connectedFriends: {
    user: User;
    profile: TasteProfile;
    similarity: number;
    topAlgoRecs: Set<string>;
  }[] = [];

  for (const other of users) {
    if (other.id === userId) continue;
    const { status } = getConnectionStatus(userId, other.id, connections);
    if (status !== "connected") continue;

    const friendProfile = buildTasteProfile(other.id, userMap, bookMap, userBooks);
    const { similarityPercent } = computeSimilarityBetweenProfiles(
      myProfile,
      friendProfile,
      bookMap
    );

    // Compute top 5 personal algorithm recommendations for this friend
    const friendUnreadScores = books
      .filter((b) => !friendProfile.readBookIds.has(b.id))
      .map((b) => {
        const s = scoreBookContentForProfile(b, friendProfile);
        return {
          bookId: b.id,
          score: s.contentScore * 0.72 + s.newReleaseScore * 0.28,
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);

    connectedFriends.push({
      user: other,
      profile: friendProfile,
      similarity: similarityPercent,
      topAlgoRecs: new Set(friendUnreadScores.map((x) => x.bookId)),
    });
  }

  const recommendations: BookRecommendation[] = [];

  for (const book of books) {
    // Skip books the user already read or is currently reading
    const myUb = myProfile.shelfByBookId.get(book.id);
    if (myUb && (myUb.status === "read" || myUb.status === "reading")) {
      continue;
    }

    const { contentScore, newReleaseScore, authorAffinity, bestLovedBook } =
      scoreBookContentForProfile(book, myProfile);

    // Signal 3: Connected friends with similar taste who loved this book
    const likedByFriends: BookRecommendation["likedByFriends"] = [];
    let friendLovedSignal = 0;

    // Signal 4: Connected friends with similar taste for whom the algorithm recommends this book
    const recommendedForFriends: BookRecommendation["recommendedForFriends"] = [];
    let friendAlgoSignal = 0;

    for (const f of connectedFriends) {
      const fUb = f.profile.shelfByBookId.get(book.id);
      if (fUb && fUb.status === "read" && (fUb.rating ?? 0) >= 4) {
        const rating = fUb.rating ?? 4;
        likedByFriends.push({
          userId: f.user.id,
          name: f.user.name,
          avatarInitials: f.user.avatarInitials,
          avatarColor: f.user.avatarColor,
          rating,
          similarity: f.similarity,
        });
        const contribution = (f.similarity / 100) * (rating / 5);
        friendLovedSignal = Math.max(friendLovedSignal, contribution);
      } else if (f.topAlgoRecs.has(book.id) && f.similarity >= 55) {
        recommendedForFriends.push({
          userId: f.user.id,
          name: f.user.name,
          similarity: f.similarity,
        });
        friendAlgoSignal = Math.max(friendAlgoSignal, (f.similarity / 100) * 0.9);
      }
    }

    likedByFriends.sort((a, b) => b.similarity - a.similarity);
    recommendedForFriends.sort((a, b) => b.similarity - a.similarity);

    // Combine 4 weighted signals
    const weightedTotal =
      contentScore * 0.48 +
      newReleaseScore * 0.2 +
      friendLovedSignal * 0.22 +
      friendAlgoSignal * 0.1;

    // Normalize into an intuitive 45% - 99% match score
    const matchPercent = Math.min(
      99,
      Math.max(42, Math.round(40 + weightedTotal * 65))
    );

    const reasons: RecommendationReason[] = [];

    if (book.isNewRelease) {
      reasons.push({
        type: "new_release",
        label: `חדש על המדף (${book.publishedYear})`,
      });
    }

    if (likedByFriends.length > 0) {
      const topFriend = likedByFriends[0];
      reasons.push({
        type: "friend_loved",
        label: `${topFriend.name} (${topFriend.similarity}% התאמה) דירג/ה ${topFriend.rating}★`,
      });
    }

    if (authorAffinity) {
      reasons.push({
        type: "author",
        label: `מאת ${book.author} שכבר אהבת`,
      });
    } else if (bestLovedBook) {
      reasons.push({
        type: "taste",
        label: `דומה ל"${bestLovedBook.title}" שאהבת`,
      });
    }

    if (recommendedForFriends.length > 0 && reasons.length < 3) {
      const topRecFriend = recommendedForFriends[0];
      reasons.push({
        type: "friend_algo",
        label: `מומלץ גם ל${topRecFriend.name} (${topRecFriend.similarity}% התאמה)`,
      });
    }

    if (reasons.length === 0 && book.genres.length > 0) {
      reasons.push({
        type: "taste",
        label: `מתאים לטעם שלך ב${book.genres[0]}`,
      });
    }

    recommendations.push({
      book,
      matchPercent,
      reasons: reasons.slice(0, 3),
      breakdown: {
        contentScore: Math.round(contentScore * 100),
        newReleaseScore: Math.round(newReleaseScore * 100),
        friendLovedScore: Math.round(friendLovedSignal * 100),
        friendAlgoScore: Math.round(friendAlgoSignal * 100),
      },
      userShelfStatus: myUb?.status ?? null,
      likedByFriends,
      recommendedForFriends,
    });
  }

  recommendations.sort((a, b) => b.matchPercent - a.matchPercent);
  return recommendations;
}

export async function getNetworkWithSimilarity(
  userId: string
): Promise<TasteSimilaritySummary[]> {
  const { users, books, userBooks, connections, userMap, bookMap } =
    await loadContext();
  const myProfile = buildTasteProfile(userId, userMap, bookMap, userBooks);

  const results: TasteSimilaritySummary[] = [];

  for (const other of users) {
    if (other.id === userId) continue;

    const { status, connectionId } = getConnectionStatus(
      userId,
      other.id,
      connections
    );
    const theirProfile = buildTasteProfile(other.id, userMap, bookMap, userBooks);
    const { similarityPercent, sharedGenres, sharedBooks } =
      computeSimilarityBetweenProfiles(myProfile, theirProfile, bookMap);

    // Books they loved (4-5★) that I haven't read yet
    const booksTheyLoved = theirProfile.lovedBooks
      .filter(({ book }) => !myProfile.readBookIds.has(book.id))
      .sort((a, b) => b.rating - a.rating)
      .slice(0, 4)
      .map(({ book, rating }) => {
        const theirUb = theirProfile.shelfByBookId.get(book.id);
        const myUb = myProfile.shelfByBookId.get(book.id);
        return {
          book,
          rating,
          review: theirUb?.review ?? null,
          myShelfStatus: myUb?.status ?? null,
        };
      });

    // Books the algorithm recommends for THEM (that I also haven't read yet)
    const recommendedForThem = books
      .filter(
        (b) => !theirProfile.readBookIds.has(b.id) && !myProfile.readBookIds.has(b.id)
      )
      .map((b) => {
        const s = scoreBookContentForProfile(b, theirProfile);
        const total = s.contentScore * 0.72 + s.newReleaseScore * 0.28;
        const match = Math.min(99, Math.max(48, Math.round(44 + total * 60)));
        const myUb = myProfile.shelfByBookId.get(b.id);
        return {
          book: b,
          theirMatchPercent: match,
          myShelfStatus: myUb?.status ?? null,
        };
      })
      .sort((a, b) => b.theirMatchPercent - a.theirMatchPercent)
      .slice(0, 4);

    results.push({
      user: other,
      connectionStatus: status,
      connectionId,
      similarityPercent,
      sharedGenres,
      sharedBooksCount: sharedBooks.length,
      booksReadCount: theirProfile.readBookIds.size,
      sharedBooks,
      booksTheyLoved,
      recommendedForThem,
    });
  }

  // Sort: pending_received first, then connected by similarity, then others by similarity
  const orderWeight: Record<ConnectionStatus, number> = {
    pending_received: 0,
    connected: 1,
    pending_sent: 2,
    none: 3,
  };

  results.sort((a, b) => {
    if (orderWeight[a.connectionStatus] !== orderWeight[b.connectionStatus]) {
      return orderWeight[a.connectionStatus] - orderWeight[b.connectionStatus];
    }
    return b.similarityPercent - a.similarityPercent;
  });

  return results;
}

export async function computePairwiseSimilarityForFeed(
  viewerId: string,
  authorId: string
): Promise<{
  similarity: number | null;
  connectionStatus: ConnectionStatus | "self";
}> {
  if (viewerId === authorId) {
    return { similarity: null, connectionStatus: "self" };
  }
  const { userBooks, connections, userMap, bookMap } = await loadContext();
  const viewerProfile = buildTasteProfile(viewerId, userMap, bookMap, userBooks);
  const authorProfile = buildTasteProfile(authorId, userMap, bookMap, userBooks);
  const { similarityPercent } = computeSimilarityBetweenProfiles(
    viewerProfile,
    authorProfile,
    bookMap
  );
  const { status } = getConnectionStatus(viewerId, authorId, connections);
  return { similarity: similarityPercent, connectionStatus: status };
}

export async function computeTasteDNA(userId: string): Promise<TasteDNA> {
  const { userBooks, userMap, bookMap } = await loadContext();
  const profile = buildTasteProfile(userId, userMap, bookMap, userBooks);

  const genreEntries = Array.from(profile.genreWeights.entries())
    .filter(([, w]) => w > 0)
    .sort((a, b) => b[1] - a[1]);

  const totalGenreWeight = genreEntries.reduce((acc, [, w]) => acc + w, 0) || 1;
  const topGenres = genreEntries.slice(0, 5).map(([name, weight]) => ({
    name,
    weight: Math.round(weight * 10) / 10,
    percent: Math.round((weight / totalGenreWeight) * 100),
  }));

  const topTags = Array.from(profile.tagWeights.entries())
    .filter(([, w]) => w > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([name, weight]) => ({ name, weight: Math.round(weight * 10) / 10 }));

  const readBooks = Array.from(profile.shelfByBookId.values()).filter(
    (ub) => ub.status === "read"
  );
  const rated = readBooks.filter((ub) => ub.rating !== null);
  const averageRating =
    rated.length > 0
      ? Math.round(
          (rated.reduce((sum, ub) => sum + (ub.rating ?? 0), 0) / rated.length) * 10
        ) / 10
      : 0;

  return {
    topGenres,
    topTags,
    booksReadCount: readBooks.length,
    averageRating,
  };
}

function normalizeAuthorName(name: string): string {
  return name
    .toLowerCase()
    .replace(/["'״׳.\-()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function getBookDetailsWithSimilar(
  bookId: string,
  userId: string
) {
  const { books, userBooks, userMap, bookMap } = await loadContext();
  const book = bookMap.get(bookId);
  if (!book) return null;

  // Viewer's shelf status for this book
  const myUb = userBooks.find(
    (ub) => ub.userId === userId && ub.bookId === bookId
  );

  // Community stats & reviews for this book
  const bookReads = userBooks.filter(
    (ub) => ub.bookId === bookId && ub.status === "read"
  );
  const ratedReads = bookReads.filter((ub) => ub.rating !== null);
  const avgRating =
    ratedReads.length > 0
      ? Math.round(
          (ratedReads.reduce((sum, ub) => sum + (ub.rating ?? 0), 0) /
            ratedReads.length) *
            10
        ) / 10
      : null;

  const readerReviews = bookReads
    .filter((ub) => ub.review && ub.review.trim().length > 0)
    .map((ub) => {
      const u = userMap.get(ub.userId);
      return u
        ? {
            userId: u.id,
            userName: u.name,
            avatarInitials: u.avatarInitials,
            avatarColor: u.avatarColor,
            rating: ub.rating ?? 4,
            review: ub.review!,
          }
        : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .slice(0, 4);

  // 1. Books by the same author
  const normAuthor = normalizeAuthorName(book.author);
  const bySameAuthor = books
    .filter(
      (b) =>
        b.id !== book.id &&
        normAuthor.length > 2 &&
        normalizeAuthorName(b.author) === normAuthor
    )
    .sort((a, b) => b.publishedYear - a.publishedYear)
    .slice(0, 6);

  const sameAuthorIds = new Set(bySameAuthor.map((b) => b.id));

  // 2. Item-to-item algorithmically similar books (strictly based on THIS book's genres & tags!)
  const targetGenreVec = new Map<string, number>();
  for (const g of book.genres) targetGenreVec.set(g, 1);

  const targetTagVec = new Map<string, number>();
  for (const t of book.tags) targetTagVec.set(t, 1);

  const similarBooks = books
    .filter((b) => b.id !== book.id && !sameAuthorIds.has(b.id))
    .map((candidate) => {
      const candGenreVec = new Map<string, number>();
      for (const g of candidate.genres) candGenreVec.set(g, 1);

      const candTagVec = new Map<string, number>();
      for (const t of candidate.tags) candTagVec.set(t, 1);

      const gSim = cosineSimilarity(targetGenreVec, candGenreVec);
      const tSim = cosineSimilarity(targetTagVec, candTagVec);

      // Pure item-to-item similarity score
      const rawSim = gSim * 0.58 + tSim * 0.42;
      const similarityPercent = Math.min(
        98,
        Math.max(35, Math.round(28 + rawSim * 70))
      );

      const sharedThemes = [
        ...candidate.genres.filter((g) => book.genres.includes(g)),
        ...candidate.tags.filter((t) => book.tags.includes(t)),
      ].slice(0, 3);

      return {
        book: candidate,
        rawSim,
        similarityPercent,
        sharedThemes,
      };
    })
    .filter((item) => item.rawSim > 0.15)
    .sort((a, b) => b.rawSim - a.rawSim)
    .slice(0, 6)
    .map(({ book: b, similarityPercent, sharedThemes }) => ({
      book: b,
      similarityPercent,
      sharedThemes,
    }));

  return {
    book,
    myShelfStatus: myUb?.status ?? null,
    myRating: myUb?.rating ?? null,
    communityStats: {
      readsCount: bookReads.length,
      averageRating: avgRating,
      reviews: readerReviews,
    },
    bySameAuthor,
    similarBooks,
  };
}
