"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  Book,
  BookRecommendation,
  FeedPost,
  ShelfStatus,
  TasteDNA,
  TasteSimilaritySummary,
  User,
  UserBook,
} from "@/lib/types";
import { RecommendationsView } from "./RecommendationsView";
import { FeedView } from "./FeedView";
import { NetworkView } from "./NetworkView";
import { ShelfView } from "./ShelfView";
import { DiscoverView } from "./DiscoverView";
import { ShareFinishedBookModal } from "./ShareFinishedBookModal";
import { BookDetailModal } from "./BookDetailModal";
import { AuthScreen } from "./AuthScreen";
import { OnboardingView } from "./OnboardingView";
import {
  SettingsModal,
  DEFAULT_APP_SETTINGS,
  applyAppSettings,
  type AppSettings,
} from "./SettingsModal";
import {
  BookMarked,
  Sparkles,
  MessageSquareText,
  Users,
  Library,
  Compass,
  Plus,
  ChevronDown,
  CheckCircle2,
  LogOut,
  Loader2,
  Settings,
} from "lucide-react";

type TabId = "recommendations" | "feed" | "network" | "shelf" | "discover";

export function SimaniyaApp() {
  const [authChecked, setAuthChecked] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);

  const [activeTab, setActiveTab] = useState<TabId>("recommendations");
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [pendingRequestsCount, setPendingRequestsCount] = useState(0);
  const [tasteDNA, setTasteDNA] = useState<TasteDNA>({
    topGenres: [],
    topTags: [],
    booksReadCount: 0,
    averageRating: 0,
  });

  const [recommendations, setRecommendations] = useState<BookRecommendation[]>([]);
  const [recFilter, setRecFilter] = useState<"all" | "new" | "friends">("all");
  const [loadingRecs, setLoadingRecs] = useState(true);

  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [feedScope, setFeedScope] = useState<"friends" | "all">("friends");
  const [loadingFeed, setLoadingFeed] = useState(false);

  const [network, setNetwork] = useState<TasteSimilaritySummary[]>([]);
  const [loadingNetwork, setLoadingNetwork] = useState(false);

  const [localBooks, setLocalBooks] = useState<Book[]>([]);
  const [shelf, setShelf] = useState<UserBook[]>([]);

  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [preselectedBook, setPreselectedBook] = useState<Book | null>(null);
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [appSettings, setAppSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [toast, setToast] = useState<string | null>(null);

  // Load persisted display settings on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem("simaniya_settings_v1");
      if (saved) {
        const parsed = { ...DEFAULT_APP_SETTINGS, ...JSON.parse(saved) } as AppSettings;
        setAppSettings(parsed);
        applyAppSettings(parsed);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  function handleUpdateSettings(next: AppSettings) {
    setAppSettings(next);
    applyAppSettings(next);
    try {
      localStorage.setItem("simaniya_settings_v1", JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  // 1. Check real email session on mount
  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((data: { user: User | null }) => {
        setAuthUser(data.user ?? null);
        setCurrentUser(data.user ?? null);
      })
      .finally(() => setAuthChecked(true));
  }, []);

  const userId = authUser?.id ?? null;

  const loadBootstrap = useCallback(async (uid: string) => {
    const res = await fetch(`/api/bootstrap?userId=${uid}`);
    const data = (await res.json()) as {
      currentUser: User;
      users: User[];
      pendingRequestsCount: number;
      tasteDNA: TasteDNA;
    };
    setCurrentUser(data.currentUser);
    setAllUsers(data.users);
    setPendingRequestsCount(data.pendingRequestsCount);
    setTasteDNA(data.tasteDNA);
  }, []);

  const loadRecommendations = useCallback(
    async (uid: string, filter: "all" | "new" | "friends") => {
      setLoadingRecs(true);
      try {
        const res = await fetch(
          `/api/recommendations?userId=${uid}&filter=${filter}`
        );
        const data = (await res.json()) as {
          recommendations: BookRecommendation[];
        };
        setRecommendations(data.recommendations ?? []);
      } finally {
        setLoadingRecs(false);
      }
    },
    []
  );

  const loadFeed = useCallback(async (uid: string, scope: "friends" | "all") => {
    setLoadingFeed(true);
    try {
      const res = await fetch(`/api/feed?userId=${uid}&scope=${scope}`);
      const data = (await res.json()) as { posts: FeedPost[] };
      setPosts(data.posts ?? []);
    } finally {
      setLoadingFeed(false);
    }
  }, []);

  const loadNetwork = useCallback(async (uid: string) => {
    setLoadingNetwork(true);
    try {
      const res = await fetch(`/api/network?userId=${uid}`);
      const data = (await res.json()) as { network: TasteSimilaritySummary[] };
      setNetwork(data.network ?? []);
    } finally {
      setLoadingNetwork(false);
    }
  }, []);

  const loadBooks = useCallback(async (uid: string) => {
    const res = await fetch(`/api/books?userId=${uid}`);
    const data = (await res.json()) as { books: Book[]; shelf: UserBook[] };
    setLocalBooks(data.books ?? []);
    setShelf(data.shelf ?? []);
  }, []);

  const refreshAll = useCallback(
    async (uid: string) => {
      await Promise.all([
        loadBootstrap(uid),
        loadRecommendations(uid, recFilter),
        loadFeed(uid, feedScope),
        loadNetwork(uid),
        loadBooks(uid),
      ]);
    },
    [
      loadBootstrap,
      loadRecommendations,
      loadFeed,
      loadNetwork,
      loadBooks,
      recFilter,
      feedScope,
    ]
  );

  useEffect(() => {
    if (userId && authUser?.onboardingCompleted) {
      refreshAll(userId);
    }
  }, [userId, authUser?.onboardingCompleted, refreshAll]);

  useEffect(() => {
    if (userId && authUser?.onboardingCompleted) {
      loadRecommendations(userId, recFilter);
    }
  }, [userId, authUser?.onboardingCompleted, recFilter, loadRecommendations]);

  useEffect(() => {
    if (userId && authUser?.onboardingCompleted) {
      loadFeed(userId, feedScope);
    }
  }, [userId, authUser?.onboardingCompleted, feedScope, loadFeed]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUserMenuOpen(false);
    setAuthUser(null);
    setCurrentUser(null);
  }

  async function handleSwitchDemoAccount(email: string) {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: "123456" }),
    });
    const data = (await res.json()) as { user?: User };
    if (res.ok && data.user) {
      setAuthUser(data.user);
      setCurrentUser(data.user);
      setUserMenuOpen(false);
      showToast(`התחברת כ-${data.user.name}`);
    }
  }

  // Loading auth state
  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF8F5]">
        <div className="flex items-center gap-2 text-stone-600 text-sm font-medium">
          <Loader2 className="w-5 h-5 animate-spin text-amber-700" />
          טוען את סימנייה...
        </div>
      </div>
    );
  }

  // Not authenticated -> Email Sign Up / Sign In Screen
  if (!authUser) {
    return (
      <AuthScreen
        onAuthenticated={(user) => {
          setAuthUser(user);
          setCurrentUser(user);
          setActiveTab("recommendations");
        }}
      />
    );
  }

  // New user who hasn't added their initial 3-5 books -> Mandatory Onboarding
  if (!authUser.onboardingCompleted) {
    return (
      <OnboardingView
        user={authUser}
        onComplete={(updatedUser) => {
          setAuthUser(updatedUser);
          setCurrentUser(updatedUser);
          setActiveTab("recommendations");
          showToast("הטעם שלך נשמר! הנה ההמלצות הראשונות שלך.");
        }}
        onLogout={handleLogout}
      />
    );
  }

  const activeUserId = authUser.id;

  async function handleUpdateShelf(
    bookId: string,
    status: ShelfStatus | "remove",
    rating?: number
  ) {
    await fetch("/api/books/shelf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: activeUserId, bookId, status, rating }),
    });

    if (status === "want_to_read") showToast("הספר נוסף לרשימת 'רוצה לקרוא'");
    else if (status === "reading") showToast("הספר הועבר למדף 'קורא עכשיו'");
    else if (status === "read") showToast("הדירוג עודכן והאלגוריתם חושב מחדש");
    else showToast("הספר הוסר מהמדף");

    await refreshAll(activeUserId);
  }

  async function handleImportExternalBook(book: Book, status?: ShelfStatus) {
    await fetch("/api/books/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ book, userId: activeUserId, shelfStatus: status }),
    });
    showToast(`"${book.title}" יובא למאגר סימנייה!`);
    await refreshAll(activeUserId);
  }

  async function handleConnectionAction(
    action: "connect" | "accept" | "decline" | "remove",
    targetUserId: string
  ) {
    await fetch("/api/connections", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, userId: activeUserId, targetUserId }),
    });

    if (action === "connect") showToast("בקשת חיבור נשלחה!");
    else if (action === "accept")
      showToast("החיבור אושר! המלצות הטעם המשותף עודכנו.");
    else if (action === "decline") showToast("הבקשה נדחתה.");
    else showToast("החיבור הוסר.");

    await refreshAll(activeUserId);
  }

  async function handleToggleLike(postId: string) {
    await fetch(`/api/posts/${postId}/like`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: activeUserId }),
    });
    await loadFeed(activeUserId, feedScope);
  }

  async function handleAddComment(postId: string, content: string) {
    await fetch(`/api/posts/${postId}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: activeUserId, content }),
    });
    await loadFeed(activeUserId, feedScope);
  }

  function openFinishBookModal(book?: Book) {
    setPreselectedBook(book ?? null);
    setShareModalOpen(true);
  }

  const shelfStatusByBookId: Record<string, ShelfStatus> = {};
  for (const item of shelf) {
    shelfStatusByBookId[item.bookId] = item.status;
  }

  const navItems: {
    id: TabId;
    label: string;
    icon: typeof Sparkles;
    badge?: number;
  }[] = [
    { id: "recommendations", label: "המלצות עבורי", icon: Sparkles },
    { id: "feed", label: "פיד חברתי", icon: MessageSquareText },
    {
      id: "network",
      label: "רשת וטעם דומה",
      icon: Users,
      badge: pendingRequestsCount,
    },
    { id: "shelf", label: "המדף שלי", icon: Library },
    { id: "discover", label: "גילוי וחיפוש", icon: Compass },
  ];

  const demoUsers = allUsers.filter((u) => u.email?.endsWith("@simaniya.co.il"));

  return (
    <div className="min-h-[100dvh] flex flex-col pb-28 md:pb-10 overflow-x-hidden">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-[#E8E2D9] safe-top">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          {/* Logo */}
          <button
            type="button"
            onClick={() => setActiveTab("recommendations")}
            className="flex items-center gap-2.5 cursor-pointer shrink-0"
          >
            <img
              src="/simaniya-logo.png"
              alt="סימנייה"
              className="w-10 h-10 rounded-xl object-cover shadow-sm ring-1 ring-black/10"
            />
            <div className="text-right">
              <span className="font-serif font-bold text-xl text-stone-900 leading-none block">
                סימנייה
              </span>
              <span className="text-[10px] text-stone-500 hidden sm:block">
                קוראים ביחד · ממליצים חכם
              </span>
            </div>
          </button>

          {/* Desktop Tabs */}
          <nav className="hidden md:flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-medium transition cursor-pointer ${
                    active
                      ? "bg-amber-50 text-amber-900 font-semibold"
                      : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                  {item.badge ? (
                    <span className="inline-flex items-center justify-center min-w-5 h-5 px-1 rounded-full bg-amber-600 text-white text-[10px] font-bold">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>

          {/* Right Actions: Share Book + Settings + User Account Menu */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openFinishBookModal()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs sm:text-sm font-semibold shadow-xs transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">סיימתי ספר!</span>
              <span className="sm:hidden">שתף</span>
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="p-2 rounded-xl border border-[#E8E2D9] bg-[#FAF8F5] hover:bg-stone-100 text-stone-700 transition cursor-pointer"
              title="הגדרות תצוגה (Dark Mode, צבעים, גופן)"
              aria-label="הגדרות תצוגה"
            >
              <Settings className="w-4 h-4" />
            </button>

            {currentUser && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setUserMenuOpen((o) => !o)}
                  className="inline-flex items-center gap-2 pl-2.5 pr-1.5 py-1.5 rounded-xl border border-[#E8E2D9] bg-[#FAF8F5] hover:bg-stone-100 transition cursor-pointer"
                >
                  <div
                    className={`w-7 h-7 rounded-full ${currentUser.avatarColor} text-white text-xs font-bold flex items-center justify-center`}
                  >
                    {currentUser.avatarInitials}
                  </div>
                  <span className="text-xs font-semibold text-stone-800 hidden sm:inline">
                    {currentUser.name.split(" ")[0]}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-stone-500" />
                </button>

                {userMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setUserMenuOpen(false)}
                    />
                    <div className="absolute left-0 mt-2 w-64 rounded-2xl bg-white border border-[#E8E2D9] shadow-xl p-2 z-50 space-y-1">
                      <div className="px-2.5 py-2 border-b border-[#F0EBE3]">
                        <p className="text-xs font-bold text-stone-900">
                          {currentUser.name}
                        </p>
                        <p className="text-[11px] text-stone-500 truncate" dir="ltr">
                          {currentUser.email || currentUser.handle}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-rose-700 hover:bg-rose-50 transition cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                        התנתק / החלף חשבון אימייל
                      </button>

                      {demoUsers.length > 0 && (
                        <div className="pt-1 border-t border-[#F0EBE3]">
                          <p className="text-[10px] font-semibold text-stone-400 px-2.5 py-1">
                            מעבר מהיר לחשבונות הדגמה (לבדיקת Connect):
                          </p>
                          {demoUsers.slice(0, 4).map((u) => {
                            const isCurrent = u.id === currentUser.id;
                            return (
                              <button
                                key={u.id}
                                type="button"
                                onClick={() =>
                                  u.email && handleSwitchDemoAccount(u.email)
                                }
                                className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-right text-xs transition cursor-pointer ${
                                  isCurrent
                                    ? "bg-amber-50 text-amber-950 font-semibold"
                                    : "hover:bg-stone-50 text-stone-700"
                                }`}
                              >
                                <div
                                  className={`w-6 h-6 rounded-full ${u.avatarColor} text-white text-[10px] font-bold flex items-center justify-center shrink-0`}
                                >
                                  {u.avatarInitials}
                                </div>
                                <span className="truncate flex-1">{u.name}</span>
                                {isCurrent && (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6">
        {activeTab === "recommendations" && (
          <RecommendationsView
            recommendations={recommendations}
            filter={recFilter}
            onFilterChange={setRecFilter}
            onUpdateShelf={(bookId, status) => handleUpdateShelf(bookId, status)}
            onFinishBook={(book) => openFinishBookModal(book)}
            onSelectBook={(book) => setSelectedBook(book)}
            loading={loadingRecs}
          />
        )}

        {activeTab === "feed" && (
          <FeedView
            posts={posts}
            scope={feedScope}
            onScopeChange={setFeedScope}
            onToggleLike={handleToggleLike}
            onAddComment={handleAddComment}
            onSaveBook={(bookId, status) => handleUpdateShelf(bookId, status)}
            onConnect={(targetId) => handleConnectionAction("connect", targetId)}
            onOpenShareModal={() => openFinishBookModal()}
            onSelectBook={(book) => setSelectedBook(book)}
            loading={loadingFeed}
          />
        )}

        {activeTab === "network" && (
          <NetworkView
            network={network}
            onConnectionAction={handleConnectionAction}
            onSaveBook={(bookId, status) => handleUpdateShelf(bookId, status)}
            onSelectBook={(book) => setSelectedBook(book)}
            loading={loadingNetwork}
          />
        )}

        {activeTab === "shelf" && currentUser && (
          <ShelfView
            user={currentUser}
            shelf={shelf}
            localBooks={localBooks}
            tasteDNA={tasteDNA}
            onUpdateShelf={handleUpdateShelf}
            onFinishBook={(book) => openFinishBookModal(book)}
            onSelectBook={(book) => setSelectedBook(book)}
            onRefresh={async () => {
              showToast("הספרים נוספו והמלצותיך עודכנו!");
              await refreshAll(activeUserId);
            }}
          />
        )}

        {activeTab === "discover" && (
          <DiscoverView
            localBooks={localBooks}
            shelfStatusByBookId={shelfStatusByBookId}
            onUpdateShelf={(bookId, status) => handleUpdateShelf(bookId, status)}
            onImportExternalBook={handleImportExternalBook}
            onFinishBook={(book) => openFinishBookModal(book)}
            onSelectBook={(book) => setSelectedBook(book)}
            onSyncComplete={async (added, total) => {
              showToast(
                added > 0
                  ? `סונכרנו ${added} ספרים חדשים בעברית! (סה"כ ${total} ספרים במאגר)`
                  : `המאגר מעודכן (${total} ספרים במאגר)`
              );
              await refreshAll(activeUserId);
            }}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation (iOS Frosted Glass + Safe Area) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/92 backdrop-blur-xl border-t border-[#E8E2D9] px-2 pt-2 safe-bottom flex items-center justify-around shadow-[0_-4px_20px_rgba(0,0,0,0.05)]">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 min-w-[56px] min-h-[44px] px-2 py-1 rounded-xl text-[11px] font-medium cursor-pointer ${
                active
                  ? "text-amber-800 font-bold bg-amber-50/80"
                  : "text-stone-500"
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{item.label.split(" ")[0]}</span>
              {item.badge ? (
                <span className="absolute top-0.5 left-1.5 inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-amber-600 text-white text-[9px] font-bold">
                  {item.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      {/* Share Finished Book Modal */}
      <ShareFinishedBookModal
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        userId={activeUserId}
        localBooks={localBooks}
        preselectedBook={preselectedBook}
        onPublished={() => {
          showToast("הפוסט פורסם והמלצותיך עודכנו!");
          refreshAll(activeUserId);
        }}
      />

      {/* Book Detail Modal (accessible from every tab) */}
      <BookDetailModal
        book={selectedBook}
        userId={activeUserId}
        onClose={() => setSelectedBook(null)}
        onSelectBook={(book) => setSelectedBook(book)}
        onUpdateShelf={(bookId, status) => handleUpdateShelf(bookId, status)}
        onFinishBook={(book) => openFinishBookModal(book)}
      />

      {/* Settings Modal */}
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={appSettings}
        onChange={handleUpdateSettings}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-24 md:bottom-6 left-1/2 -translate-x-1/2 z-50 bg-stone-900 text-white px-4 py-2.5 rounded-full shadow-lg text-xs font-medium flex items-center gap-2 whitespace-nowrap max-w-[92vw]">
          <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="truncate">{toast}</span>
        </div>
      )}
    </div>
  );
}
