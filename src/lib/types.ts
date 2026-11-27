export type ShelfStatus = "read" | "reading" | "want_to_read";
export type ConnectionStatus =
  | "connected"
  | "pending_sent"
  | "pending_received"
  | "none";

export interface User {
  id: string;
  name: string;
  handle: string;
  email: string | null;
  onboardingCompleted: boolean;
  avatarColor: string;
  avatarInitials: string;
  bio: string;
  favoriteGenres: string[];
  readingGoal: number;
  createdAt: string;
}

export interface Book {
  id: string;
  externalId: string | null;
  title: string;
  author: string;
  publishedYear: number;
  isNewRelease: boolean;
  genres: string[];
  tags: string[];
  description: string;
  coverUrl: string | null;
  coverGradient: string;
  pages: number;
  language: string;
  source: "local" | "nli" | "google_books" | "open_library";
}

export interface UserBook {
  id: string;
  userId: string;
  bookId: string;
  status: ShelfStatus;
  rating: number | null;
  review: string | null;
  moodTags: string[];
  finishedAt: string | null;
  createdAt: string;
  book?: Book;
}

export interface RecommendationReason {
  type: "taste" | "new_release" | "friend_loved" | "friend_algo" | "author";
  label: string;
}

export interface RecommendationScoreBreakdown {
  contentScore: number; // 0-100
  newReleaseScore: number; // 0-100
  friendLovedScore: number; // 0-100
  friendAlgoScore: number; // 0-100
}

export interface BookRecommendation {
  book: Book;
  matchPercent: number;
  reasons: RecommendationReason[];
  breakdown: RecommendationScoreBreakdown;
  userShelfStatus: ShelfStatus | null;
  likedByFriends: {
    userId: string;
    name: string;
    avatarInitials: string;
    avatarColor: string;
    rating: number;
    similarity: number;
  }[];
  recommendedForFriends: {
    userId: string;
    name: string;
    similarity: number;
  }[];
}

export interface TasteSimilaritySummary {
  user: User;
  connectionStatus: ConnectionStatus;
  connectionId: string | null;
  similarityPercent: number;
  sharedGenres: string[];
  sharedBooksCount: number;
  booksReadCount: number;
  sharedBooks: {
    book: Book;
    myRating: number | null;
    theirRating: number | null;
  }[];
  booksTheyLoved: {
    book: Book;
    rating: number;
    review: string | null;
    myShelfStatus: ShelfStatus | null;
  }[];
  recommendedForThem: {
    book: Book;
    theirMatchPercent: number;
    myShelfStatus: ShelfStatus | null;
  }[];
}

export interface FeedComment {
  id: string;
  postId: string;
  userId: string;
  userName: string;
  userInitials: string;
  userAvatarColor: string;
  content: string;
  createdAt: string;
}

export interface FeedPost {
  id: string;
  user: User;
  book: Book;
  rating: number;
  content: string;
  moodTags: string[];
  postType: "finished" | "started" | "thought";
  createdAt: string;
  likesCount: number;
  isLikedByMe: boolean;
  comments: FeedComment[];
  authorSimilarity: number | null;
  authorConnectionStatus: ConnectionStatus | "self";
  myShelfStatus: ShelfStatus | null;
}

export interface TasteDNA {
  topGenres: { name: string; weight: number; percent: number }[];
  topTags: { name: string; weight: number }[];
  booksReadCount: number;
  averageRating: number;
}
