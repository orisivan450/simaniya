import type { Book } from "./types";
import { pickCopyrightSafeBackdrop } from "./coversAndSynopsis";

const GRADIENTS = [
  "from-amber-700 via-orange-800 to-stone-900",
  "from-emerald-700 via-teal-900 to-slate-950",
  "from-indigo-700 via-slate-900 to-zinc-950",
  "from-rose-800 via-stone-900 to-neutral-950",
  "from-sky-700 via-blue-900 to-slate-950",
  "from-violet-700 via-purple-900 to-stone-950",
];

function pickGradient(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return GRADIENTS[Math.abs(hash) % GRADIENTS.length];
}

export function containsHebrew(text: string): boolean {
  return /[\u0590-\u05FF]/.test(text);
}

/**
 * Normalizes Hebrew text for forgiving matching:
 * - strips punctuation & hyphens ("בית-הספר" -> "בית הספר")
 * - collapses Hebrew double-yod/vav spelling variations ("מינייה" == "מיניה", "הייל" == "היל")
 * - strips common Hebrew single-letter prefixes (ה, ו, ב, ל, מ, ש) on words >= 3 chars
 */
export function normalizeHebrewText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u0591-\u05C7]/g, "") // strip niqqud
    .replace(/["'״׳.,\-:;!?()־/]/g, " ")
    .replace(/יי/g, "י")
    .replace(/וו/g, "ו")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) =>
      word.length >= 3 && /^[הובלמש]/.test(word) ? word.slice(1) : word
    )
    .join(" ");
}

/**
 * Maps Hebrew word to a phonetic skeleton so common Hebrew homophone typos match:
 * ט<->ת, כ/ך/ח<->ק, א<->ע, ס<->ש, final letters, double י/ו.
 * Example: "התרמפיסת" -> "טרמפיסט" (exact phonetic match with "הטרמפיסט"!)
 */
export function phoneticHebrew(word: string): string {
  return word
    .replace(/ך/g, "כ")
    .replace(/ם/g, "מ")
    .replace(/ן/g, "נ")
    .replace(/ף/g, "פ")
    .replace(/ץ/g, "צ")
    .replace(/ת/g, "ט")
    .replace(/[קח]/g, "כ")
    .replace(/ע/g, "א")
    .replace(/ש/g, "ס")
    .replace(/יי/g, "י")
    .replace(/וו/g, "ו");
}

function editDistance(a: string, b: string, maxDist = 2): number {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxDist) return maxDist + 1;

  let prev = new Array<number>(lb + 1);
  let curr = new Array<number>(lb + 1);
  for (let j = 0; j <= lb; j++) prev[j] = j;

  for (let i = 1; i <= la; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > maxDist) return maxDist + 1;
    [prev, curr] = [curr, prev];
  }
  return prev[lb];
}

function tokenMatchesHaystack(
  token: string,
  haystackWords: string[],
  fullHaystack: string
): boolean {
  if (fullHaystack.includes(token)) return true;
  const phToken = phoneticHebrew(token);
  if (phToken.length >= 3 && phoneticHebrew(fullHaystack).includes(phToken)) {
    return true;
  }
  if (token.length < 3) return false;
  const maxAllowed = token.length >= 6 ? 2 : 1;
  return haystackWords.some((w) => {
    if (w.startsWith(token)) return true;
    const phW = phoneticHebrew(w);
    if (phW.startsWith(phToken)) return true;
    if (phW.length >= 3 && editDistance(phToken, phW, maxAllowed) <= maxAllowed) {
      return true;
    }
    return false;
  });
}

/**
 * Matches a book's author against an author query with full Hebrew typo tolerance:
 * - phonetic homophones (ט<->ת, א<->ע, כ/ק/ח, ס<->ש, יי/וו)
 * - Levenshtein edit distance (e.g. "דויד"/"דוד", "שליו"/"שלו", "גרוסמן"/"גרוסמאן")
 * - reversed word order ("גרוסמן דויד" == "דויד גרוסמן")
 */
export function matchesAuthorQuery(bookAuthor: string, authorQuery: string): boolean {
  const trimmed = authorQuery.trim();
  if (!trimmed) return true;
  if (!bookAuthor || bookAuthor === "מחבר לא ידוע") return false;

  const lower = trimmed.toLowerCase();
  if (bookAuthor.toLowerCase().includes(lower)) return true;

  const qTokens = normalizeHebrewText(trimmed).split(" ").filter(Boolean);
  if (qTokens.length === 0) return true;

  const normAuthor = normalizeHebrewText(bookAuthor);
  const authorWords = normAuthor.split(" ").filter(Boolean);

  const matched = qTokens.filter((tok) =>
    tokenMatchesHaystack(tok, authorWords, normAuthor)
  ).length;

  const required =
    qTokens.length <= 2 ? qTokens.length : Math.ceil(qTokens.length * 0.65);

  return matched >= required;
}

/**
 * Automatic Hebrew spell-correction using Wikipedia's Hebrew search suggestion engine.
 * Example: "מדריך הטרפיסת" -> "מדריך הטרמפיסט"
 */
export async function suggestHebrewSpelling(query: string): Promise<string | null> {
  const trimmed = query.trim();
  if (!trimmed || !containsHebrew(trimmed) || trimmed.length < 3) return null;
  try {
    const url = `https://he.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      trimmed
    )}&srinfo=suggestion&srlimit=1&format=json`;
    const res = await fetch(url, {
      headers: { "User-Agent": "SimaniyaBookApp/1.0" },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      query?: { searchinfo?: { suggestion?: string } };
    };
    const suggestion = data.query?.searchinfo?.suggestion?.trim();
    if (!suggestion) return null;
    if (normalizeHebrewText(suggestion) === normalizeHebrewText(trimmed)) {
      return null;
    }
    return suggestion;
  } catch {
    return null;
  }
}

/**
 * Automatic Hebrew author spell-correction:
 * 1. Checks known local authors for phonetic / fuzzy typo match (instant, 0ms).
 * 2. Falls back to Hebrew Wikipedia search suggestion + close author article title
 *    (handles cases like "אתגר קרט" -> "אתגר קרת", "אשקול נבו" -> "אשכול נבו",
 *    "מאיר שליו" -> "מאיר שלו", "עמוס אוז" -> "עמוס עוז").
 */
export async function suggestHebrewAuthorSpelling(
  authorQuery: string,
  knownAuthors: string[] = []
): Promise<string | null> {
  const trimmed = authorQuery.trim();
  if (!trimmed || trimmed.length < 2) return null;

  const normQ = normalizeHebrewText(trimmed);
  const qTokens = normQ.split(" ").filter(Boolean);
  if (qTokens.length === 0) return null;

  // 1. Check known local authors first for exact match (no correction needed) or close typo match
  for (const author of knownAuthors) {
    if (!author || author === "מחבר לא ידוע") continue;
    const normA = normalizeHebrewText(author);
    if (normA === normQ || author.toLowerCase().includes(trimmed.toLowerCase())) {
      return null; // Already spelled accurately for a known author
    }
  }

  let bestLocalMatch: { author: string; dist: number } | null = null;
  for (const author of knownAuthors) {
    if (!author || author === "מחבר לא ידוע") continue;
    if (!matchesAuthorQuery(author, trimmed)) continue;
    const normA = normalizeHebrewText(author);
    const aTokens = normA.split(" ").filter(Boolean);
    // Prefer same-ish word count so a single first-name doesn't auto-rewrite to a random full name unless close
    if (qTokens.length >= 2 || aTokens.length === qTokens.length) {
      const dist = editDistance(normQ, normA, 4);
      if (dist > 0 && (!bestLocalMatch || dist < bestLocalMatch.dist)) {
        bestLocalMatch = { author, dist };
      }
    }
  }
  if (bestLocalMatch) {
    return bestLocalMatch.author;
  }

  // 2. Hebrew Wikipedia suggestion + top author title check
  if (!containsHebrew(trimmed) || trimmed.length < 3) return null;
  try {
    const url = `https://he.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      trimmed
    )}&srinfo=suggestion&srlimit=3&format=json`;
    const res = await fetch(url, {
      headers: { "User-Agent": "SimaniyaBookApp/1.0" },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      query?: {
        searchinfo?: { suggestion?: string };
        search?: { title?: string; snippet?: string }[];
      };
    };

    const suggestion = data.query?.searchinfo?.suggestion?.trim();
    if (
      suggestion &&
      normalizeHebrewText(suggestion) !== normQ
    ) {
      return suggestion;
    }

    // Helper to check if a Wikipedia search hit title is a close phonetic/fuzzy match for the author query
    const findCloseWikiTitle = (
      hits: { title?: string; snippet?: string }[]
    ): string | null => {
      for (const hit of hits) {
        const cleanTitle = (hit.title || "").replace(/\s*\(.*?\)\s*/g, "").trim();
        if (!cleanTitle || !containsHebrew(cleanTitle)) continue;
        const normTitle = normalizeHebrewText(cleanTitle);
        if (normTitle === normQ) return null; // Already spelled accurately!
        const titleTokens = normTitle.split(" ").filter(Boolean);
        if (titleTokens.length !== qTokens.length) continue;

        const allClose = qTokens.every((qt, idx) => {
          const tt = titleTokens[idx];
          const phQ = phoneticHebrew(qt);
          const phT = phoneticHebrew(tt);
          return phQ === phT || editDistance(phQ, phT, 2) <= 2;
        });
        if (allClose) {
          return cleanTitle;
        }
      }
      return null;
    };

    const directHit = findCloseWikiTitle(data.query?.search ?? []);
    if (directHit) return directHit;

    // 3. Fallback: Wikipedia CirrusSearch `intitle:word~` catches Hebrew author typos
    // where Wikipedia doesn't emit a `suggestion` (e.g. "אתגר קרט" -> "אתגר קרת", "יוכי ברנדז" -> "יוכי ברנדס")
    const fuzzyQuery = trimmed
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => (w.length >= 2 ? `intitle:${w}~` : w))
      .join(" ");
    const fuzzyUrl = `https://he.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      fuzzyQuery
    )}&srlimit=5&format=json`;
    const fuzzyRes = await fetch(fuzzyUrl, {
      headers: { "User-Agent": "SimaniyaBookApp/1.0" },
      signal: AbortSignal.timeout(3000),
    });
    if (fuzzyRes.ok) {
      const fuzzyData = (await fuzzyRes.json()) as {
        query?: { search?: { title?: string; snippet?: string }[] };
      };
      const fuzzyHit = findCloseWikiTitle(fuzzyData.query?.search ?? []);
      if (fuzzyHit) return fuzzyHit;
    }
  } catch {
    return null;
  }

  return null;
}

export function scoreSearchRelevance(
  book: Book,
  query: string,
  authorQuery?: string
): number {
  const trimmed = query.trim();
  const trimmedAuthor = (authorQuery || "").trim();
  if (!trimmed && !trimmedAuthor) return 0;

  const normTitle = normalizeHebrewText(book.title);
  const normAuthor = normalizeHebrewText(book.author);
  const titleWords = normTitle.split(" ").filter(Boolean);
  const authorWords = normAuthor.split(" ").filter(Boolean);

  let score = 0;

  if (trimmed) {
    const normQ = normalizeHebrewText(trimmed);
    const qTokens = normQ.split(" ").filter(Boolean);

    if (normTitle === normQ) {
      score += 1000;
    } else if (normTitle.startsWith(normQ)) {
      score += 680;
    } else if (normTitle.includes(normQ)) {
      score += 500;
    }

    if (qTokens.length > 0) {
      const matchedInTitle = qTokens.filter((t) =>
        tokenMatchesHaystack(t, titleWords, normTitle)
      ).length;
      if (matchedInTitle === qTokens.length) {
        score += 360;
      } else {
        score += matchedInTitle * 85;
      }

      const matchedInAuthor = qTokens.filter((t) =>
        tokenMatchesHaystack(t, authorWords, normAuthor)
      ).length;
      if (matchedInAuthor === qTokens.length && normAuthor !== "מחבר לא ידוע") {
        score += 240;
      } else {
        score += matchedInAuthor * 60;
      }
    }
  }

  if (trimmedAuthor) {
    const normAQ = normalizeHebrewText(trimmedAuthor);
    const aqTokens = normAQ.split(" ").filter(Boolean);

    if (normAuthor === normAQ) {
      score += 700;
    } else if (normAuthor.includes(normAQ)) {
      score += 540;
    }

    if (aqTokens.length > 0) {
      const matchedAuthorTokens = aqTokens.filter((t) =>
        tokenMatchesHaystack(t, authorWords, normAuthor)
      ).length;
      if (matchedAuthorTokens === aqTokens.length) {
        score += 420;
      } else if (matchedAuthorTokens > 0) {
        score += matchedAuthorTokens * 140;
      } else {
        score -= 220;
      }
    }
  }

  // Quality & book-ness signals (demotes archival photos / missing author records)
  if (book.author === "מחבר לא ידוע" || !book.author.trim()) {
    score -= 140;
  }
  if (book.title.length > 75) {
    score -= 60;
  }
  if (
    book.coverUrl &&
    !book.coverUrl.includes("rosetta.nli.org.il") &&
    !book.coverUrl.includes("#cc-backdrop")
  ) {
    score += 35;
  }
  if (
    (containsHebrew(trimmed) || containsHebrew(trimmedAuthor)) &&
    containsHebrew(book.title)
  ) {
    score += 60;
  }

  return score;
}

export function matchesBookQuery(
  book: Book,
  query: string,
  authorQuery?: string
): boolean {
  const trimmed = query.trim();
  const trimmedAuthor = (authorQuery || "").trim();

  if (trimmedAuthor && !matchesAuthorQuery(book.author, trimmedAuthor)) {
    return false;
  }

  if (!trimmed) return true;

  const lower = trimmed.toLowerCase();
  const directMatch =
    book.title.toLowerCase().includes(lower) ||
    book.author.toLowerCase().includes(lower) ||
    book.genres.some((g) => g.toLowerCase().includes(lower)) ||
    book.tags.some((t) => t.toLowerCase().includes(lower));

  if (directMatch) return true;

  const normQueryTokens = normalizeHebrewText(trimmed).split(" ").filter(Boolean);
  if (normQueryTokens.length === 0) return true;

  const haystack = normalizeHebrewText(
    `${book.title} ${book.author} ${book.genres.join(" ")} ${book.tags.join(" ")}`
  );
  const haystackWords = haystack.split(" ").filter(Boolean);

  const matchedCount = normQueryTokens.filter((tok) =>
    tokenMatchesHaystack(tok, haystackWords, haystack)
  ).length;

  // Require all tokens for 1-2 word queries, or >= 65% of tokens for 3+ word queries
  const required =
    normQueryTokens.length <= 2
      ? normQueryTokens.length
      : Math.ceil(normQueryTokens.length * 0.65);

  return matchedCount >= required;
}

function mapCategoryToHebrewGenres(
  categories: string[] = [],
  fallbackGenre?: string,
  titleHint?: string
): string[] {
  const joined = `${categories.join(" ")} ${titleHint || ""}`.toLowerCase();
  const genres = new Set<string>();

  if (
    joined.includes("science fiction") ||
    joined.includes("sci-fi") ||
    joined.includes("מדע בדיוני") ||
    joined.includes("חלל")
  ) {
    genres.add("מדע בדיוני");
  }
  if (
    joined.includes("spy") ||
    joined.includes("espionage") ||
    joined.includes("ריגול") ||
    joined.includes("מרגל") ||
    joined.includes("מוסד")
  ) {
    genres.add("מותחן ריגול");
  }
  if (
    joined.includes("thriller") ||
    joined.includes("mystery") ||
    joined.includes("suspense") ||
    joined.includes("detective") ||
    joined.includes("crime") ||
    joined.includes("murder") ||
    joined.includes("מתח") ||
    joined.includes("סודות") ||
    joined.includes("רצח") ||
    joined.includes("פשע") ||
    joined.includes("בלש")
  ) {
    genres.add("מתח פסיכולוגי");
  }
  if (
    joined.includes("fantasy") ||
    joined.includes("פנטזיה") ||
    joined.includes("דרקון") ||
    joined.includes("קסם")
  ) {
    genres.add("פנטזיה");
  }
  if (joined.includes("israeli") || joined.includes("hebrew fiction") || joined.includes("ספרות ישראלית")) {
    genres.add("ספרות ישראלית");
  }
  if (joined.includes("history") || joined.includes("historical") || joined.includes("היסטוריה")) {
    genres.add("היסטוריה");
  }
  if (
    joined.includes("biography") ||
    joined.includes("memoir") ||
    joined.includes("autobiography") ||
    joined.includes("ביוגרפיה")
  ) {
    genres.add("עדות וביוגרפיה");
  }
  if (
    joined.includes("self-help") ||
    joined.includes("התפתחות אישית") ||
    joined.includes("הצלחה") ||
    joined.includes("פרארי")
  ) {
    genres.add("התפתחות אישית");
  }
  if (
    joined.includes("psychology") ||
    joined.includes("economics") ||
    joined.includes("business") ||
    joined.includes("פסיכולוגיה") ||
    joined.includes("כלכלה") ||
    joined.includes("השקעות")
  ) {
    genres.add("פסיכולוגיה וכלכלה");
  }
  if (
    joined.includes("computer") ||
    joined.includes("technology") ||
    joined.includes("science") ||
    joined.includes("טכנולוגיה")
  ) {
    genres.add("עיון וטכנולוגיה");
  }
  if (joined.includes("fiction") && genres.size === 0) {
    genres.add("רומן עכשווי");
  }
  if (genres.size === 0) {
    genres.add(fallbackGenre || "ספרות ישראלית");
  }

  return Array.from(genres);
}

function extractTagsFromBook(
  title: string,
  description: string,
  categories: string[]
): string[] {
  const text = `${title} ${description} ${categories.join(" ")}`.toLowerCase();
  const tags = new Set<string>();

  if (text.includes("ai") || text.includes("בינה")) tags.add("בינה מלאכותית");
  if (text.includes("spy") || text.includes("ריגול") || text.includes("מוסד"))
    tags.add("ריגול");
  if (text.includes("space") || text.includes("חלל")) tags.add("חלל");
  if (text.includes("time") || text.includes("זמן")) tags.add("מסע בזמן");
  if (text.includes("memory") || text.includes("זיכרון")) tags.add("זיכרון");
  if (
    text.includes("murder") ||
    text.includes("secret") ||
    text.includes("מסתורין") ||
    text.includes("חקירה")
  ) {
    tags.add("מסתורין");
  }
  if (text.includes("love") || text.includes("אהבה") || text.includes("משפחה"))
    tags.add("משפחה");
  if (text.includes("history") || text.includes("היסטוריה"))
    tags.add("היסטוריה");
  if (text.includes("israel") || text.includes("ישראל") || text.includes("ירושלים") || text.includes("תל אביב"))
    tags.add("ישראל");

  if (tags.size === 0) {
    tags.add("קריאה סוחפת");
    tags.add("מומלץ");
  }

  return Array.from(tags).slice(0, 5);
}

interface OpenLibraryDoc {
  key: string;
  title?: string;
  author_name?: string[];
  first_publish_year?: number;
  subject?: string[];
  number_of_pages_median?: number;
  cover_i?: number;
  language?: string[];
  editions?: {
    docs?: { title?: string; language?: string[] }[];
  };
}

interface GoogleBooksVolume {
  id: string;
  volumeInfo?: {
    title?: string;
    authors?: string[];
    publishedDate?: string;
    description?: string;
    categories?: string[];
    pageCount?: number;
    language?: string;
    imageLinks?: {
      thumbnail?: string;
      smallThumbnail?: string;
    };
  };
}

function mapOpenLibraryDoc(doc: OpenLibraryDoc, fallbackGenre?: string): Book {
  // Prefer Hebrew edition title if available
  const hebrewEditionTitle = doc.editions?.docs?.find(
    (ed) => ed.title && containsHebrew(ed.title)
  )?.title;

  const title = hebrewEditionTitle || doc.title || "ללא כותרת";
  const publishedYear =
    doc.first_publish_year && doc.first_publish_year >= 1900 && doc.first_publish_year <= 2026
      ? doc.first_publish_year
      : 2022;
  const subjects = (doc.subject ?? []).slice(0, 8);
  const genres = mapCategoryToHebrewGenres(subjects, fallbackGenre);
  const coverUrl = doc.cover_i
    ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`
    : null;
  const cleanKey = doc.key.replace(/[^a-zA-Z0-9_-]/g, "_");
  const isHe = containsHebrew(title) || (doc.language ?? []).includes("heb");

  return {
    id: `ol_${cleanKey}`,
    externalId: `ol_${cleanKey}`,
    title,
    author: doc.author_name?.slice(0, 2).join(", ") || "מחבר לא ידוע",
    publishedYear,
    isNewRelease: publishedYear >= 2025,
    genres,
    tags: extractTagsFromBook(title, "", subjects),
    description:
      subjects.length > 0
        ? `נושאים: ${subjects.slice(0, 4).join(" · ")} (ממאגר Open Library)`
        : "ספר שנטען בזמן אמת ממאגר Open Library העולמי (378,000+ ספרים בעברית).",
    coverUrl,
    coverGradient: pickGradient(cleanKey),
    pages: doc.number_of_pages_median || 280,
    language: isHe ? "he" : doc.language?.[0] || "en",
    source: "open_library",
  };
}

async function searchOpenLibrary(
  query: string,
  options?: { newOnly?: boolean; limit?: number; fallbackGenre?: string; author?: string }
): Promise<Book[]> {
  const limit = options?.limit ?? 12;
  const trimmedQ = query.trim();
  const trimmedAuthor = (options?.author || "").trim();
  if (!trimmedQ && !trimmedAuthor) return [];

  const fields =
    "key,title,author_name,first_publish_year,subject,cover_i,number_of_pages_median,language,editions,editions.title,editions.language";

  const params = new URLSearchParams();
  if (trimmedQ && trimmedAuthor) {
    params.set("title", trimmedQ);
    params.set("author", trimmedAuthor);
  } else if (trimmedAuthor) {
    params.set("author", trimmedAuthor);
  } else {
    const qStr = options?.newOnly
      ? `${trimmedQ} first_publish_year:[2023 TO 2026]`
      : trimmedQ;
    params.set("q", qStr);
  }
  params.set("limit", String(limit));
  params.set("fields", fields);

  const url = `https://openlibrary.org/search.json?${params.toString()}`;

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) return [];
    const data = (await res.json()) as { docs?: OpenLibraryDoc[] };
    const docs = data.docs ?? [];

    // Fallback to broad `q` search if strict title+author returned 0 results
    if (docs.length === 0 && trimmedAuthor) {
      const combined = [trimmedQ, trimmedAuthor].filter(Boolean).join(" ");
      const fallbackUrl = `https://openlibrary.org/search.json?q=${encodeURIComponent(
        combined
      )}&limit=${limit}&fields=${fields}`;
      const fbRes = await fetch(fallbackUrl, { signal: AbortSignal.timeout(5000) });
      if (!fbRes.ok) return [];
      const fbData = (await fbRes.json()) as { docs?: OpenLibraryDoc[] };
      return (fbData.docs ?? [])
        .filter((d) => d.title && d.title.trim().length > 1)
        .map((d) => mapOpenLibraryDoc(d, options?.fallbackGenre));
    }

    return docs
      .filter((d) => d.title && d.title.trim().length > 1)
      .map((d) => mapOpenLibraryDoc(d, options?.fallbackGenre));
  } catch {
    return [];
  }
}

async function searchGoogleBooks(
  query: string,
  options?: { newOnly?: boolean; limit?: number; author?: string }
): Promise<Book[]> {
  const apiKey = process.env.GOOGLE_BOOKS_API_KEY;
  const limit = options?.limit ?? 8;
  const trimmedQ = query.trim();
  const trimmedAuthor = (options?.author || "").trim();
  if (!trimmedQ && !trimmedAuthor) return [];

  const isHe = containsHebrew(trimmedQ) || containsHebrew(trimmedAuthor);
  let qParam = trimmedQ;
  if (trimmedAuthor) {
    qParam = trimmedQ
      ? `${trimmedQ} inauthor:${trimmedAuthor}`
      : `inauthor:${trimmedAuthor}`;
  }
  if (options?.newOnly) {
    qParam = `${qParam} 2025 OR 2026`;
  }
  const url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(
    qParam
  )}${isHe ? "&langRestrict=he" : ""}&maxResults=${limit}${
    apiKey ? `&key=${encodeURIComponent(apiKey)}` : ""
  }`;

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return [];
    const data = (await res.json()) as { items?: GoogleBooksVolume[] };
    if (!data.items) return [];

    return data.items
      .filter((item) => item.volumeInfo?.title)
      .map((item) => {
        const info = item.volumeInfo!;
        const yearMatch = info.publishedDate?.match(/\d{4}/);
        const publishedYear = yearMatch ? parseInt(yearMatch[0], 10) : 2024;
        const rawThumb =
          info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail || null;
        const coverUrl = rawThumb ? rawThumb.replace(/^http:/, "https:") : null;
        const genres = mapCategoryToHebrewGenres(info.categories);
        const description =
          info.description?.slice(0, 320) ||
          "ספר שנטען בזמן אמת מ-Google Books API.";

        return {
          id: `gb_${item.id}`,
          externalId: `gb_${item.id}`,
          title: info.title!,
          author: info.authors?.join(", ") || "מחבר לא ידוע",
          publishedYear,
          isNewRelease: publishedYear >= 2025,
          genres,
          tags: extractTagsFromBook(
            info.title!,
            description,
            info.categories ?? []
          ),
          description,
          coverUrl,
          coverGradient: pickGradient(item.id),
          pages: info.pageCount || 300,
          language: info.language || (containsHebrew(info.title!) ? "he" : "en"),
          source: "google_books" as const,
        };
      });
  } catch {
    return [];
  }
}

function cleanNliTitle(rawTitle: string): string {
  // NLI titles often look like: "בית-הספר לקסם אישי / נלסון דה-מיל ; מאנגלית: ..."
  return rawTitle
    .split("/")[0]
    .replace(/\s*:\s*$/, "")
    .replace(/\s*\.\s*$/, "")
    .trim();
}

function cleanNliCreator(rawCreator: string): string {
  if (!rawCreator) return "מחבר לא ידוע";
  const cleaned = rawCreator
    .split("$$")[0]
    .replace(/\b\d{4}-\d{0,4}\b/g, "")
    .replace(/\(.*?\)/g, "")
    .replace(/(מחבר|עורך|מתרגם|סופר)/g, "")
    .replace(/[.,]+$/g, "")
    .trim();

  // Flip "Last, First" -> "First Last"
  if (cleaned.includes(",")) {
    const parts = cleaned
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[1]} ${parts[0]}`.trim();
    }
  }
  return cleaned || "מחבר לא ידוע";
}

function parseNliPages(rawFormat: string): number {
  const m = rawFormat.match(/(\d{2,4})\s*(עמוד|עמ'|p\.|pages)/i);
  return m ? parseInt(m[1], 10) : 300;
}

async function fetchNliQuery(
  field: "title" | "creator" | "any",
  query: string,
  limit: number,
  fallbackGenre?: string
): Promise<Book[]> {
  const apiKey = process.env.NLI_API_KEY;
  if (!apiKey) return [];
  const buildUrl = (n: number) =>
    `https://api.nli.org.il/openlibrary/search?api_key=${encodeURIComponent(
      apiKey
    )}&query=${field},contains,${encodeURIComponent(query)}&material_type=books&items_per_page=${n}`;

  try {
    let res = await fetch(buildUrl(limit), { signal: AbortSignal.timeout(9000) });
    if (res.status >= 500) {
      await new Promise((r) => setTimeout(r, 250));
      // NLI proxy can 502 on large page sizes for prolific authors — retry with smaller page size
      res = await fetch(buildUrl(Math.min(limit, 12)), {
        signal: AbortSignal.timeout(9000),
      });
    }
    if (!res.ok) return [];
    const data = (await res.json()) as Record<string, unknown>[];
    if (!Array.isArray(data)) return [];

    const readVal = (item: Record<string, unknown>, key: string): string => {
      const entry = item[key];
      if (!Array.isArray(entry) || entry.length === 0) return "";
      const first = entry[0] as { "@value"?: string } | string;
      return typeof first === "string" ? first : first?.["@value"] || "";
    };

    const results: Book[] = [];
    for (let idx = 0; idx < data.length; idx++) {
      const item = data[idx];
      const rawTitle = readVal(item, "http://purl.org/dc/elements/1.1/title");
      const title = cleanNliTitle(rawTitle);
      if (!title || title.length < 2) continue;

      const rawLang = readVal(item, "http://purl.org/dc/elements/1.1/language");
      const isHe = rawLang === "heb" || containsHebrew(title);
      if (containsHebrew(query) && !isHe) continue;

      const rawCreator = readVal(item, "http://purl.org/dc/elements/1.1/creator");
      const author = cleanNliCreator(rawCreator);
      const rawDate = readVal(item, "http://purl.org/dc/elements/1.1/date");
      const yearMatch = rawDate.match(/\d{4}/);
      const publishedYear = yearMatch ? parseInt(yearMatch[0], 10) : 2024;
      const subject = readVal(item, "http://purl.org/dc/elements/1.1/subject");
      const nliDesc = readVal(item, "http://purl.org/dc/elements/1.1/description");
      const publisher = readVal(item, "http://purl.org/dc/elements/1.1/publisher")
        .replace(/[\[\]]/g, "")
        .trim();
      const format = readVal(item, "http://purl.org/dc/elements/1.1/format");
      const rawThumb =
        readVal(item, "http://purl.org/dc/elements/1.1/thumbnail") || null;
      // Ignore Rosetta archival photo thumbnails when they have no book author
      const thumbnail =
        rawThumb && rawThumb.includes("rosetta.nli.org.il") && author === "מחבר לא ידוע"
          ? null
          : rawThumb;

      const recordId =
        readVal(item, "http://purl.org/dc/elements/1.1/recordid") ||
        (typeof item["@id"] === "string" ? item["@id"] : "") ||
        `nli_${idx}_${title.slice(0, 10)}`;
      const cleanId = recordId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(-32);

      let description = "";
      if (nliDesc && nliDesc.length >= 40) {
        description = nliDesc.trim();
      } else {
        const descParts: string[] = [];
        if (publisher) descParts.push(`הוצאה: ${publisher}`);
        if (subject) descParts.push(subject.split(";").slice(0, 3).join(" · "));
        description =
          descParts.length > 0
            ? `${descParts.join(" | ")} (הספרייה הלאומית של ישראל)`
            : "";
      }

      results.push({
        id: `nli_${cleanId}`,
        externalId: `nli_${cleanId}`,
        title,
        author,
        publishedYear,
        isNewRelease: publishedYear >= 2025,
        genres: mapCategoryToHebrewGenres(
          subject ? [subject] : [],
          fallbackGenre || "ספרות ישראלית",
          title
        ),
        tags: extractTagsFromBook(title, subject, subject ? [subject] : []),
        description,
        coverUrl: thumbnail,
        coverGradient: pickGradient(cleanId),
        pages: parseNliPages(format),
        language: isHe ? "he" : rawLang || "en",
        source: "nli",
      });
    }
    return results;
  } catch {
    return [];
  }
}

async function searchNationalLibraryOfIsrael(
  query: string,
  options?: { limit?: number; fallbackGenre?: string; author?: string }
): Promise<Book[]> {
  // Always fetch 25 candidates from NLI so exact matches aren't cut off before relevance sorting
  const fetchLimit = Math.max(25, options?.limit ?? 25);
  const trimmedQ = query.trim();
  const trimmedAuthor = (options?.author || "").trim();

  if (!trimmedQ && trimmedAuthor) {
    const creatorLimit = Math.min(15, Math.max(12, options?.limit ?? 12));
    const creatorMatches = await fetchNliQuery(
      "creator",
      trimmedAuthor,
      creatorLimit,
      options?.fallbackGenre
    );
    if (creatorMatches.length >= 6) {
      return creatorMatches;
    }
    const anyMatches = await fetchNliQuery(
      "any",
      trimmedAuthor,
      creatorLimit,
      options?.fallbackGenre
    );
    const seen = new Set(creatorMatches.map((b) => b.id));
    return [...creatorMatches, ...anyMatches.filter((b) => !seen.has(b.id))];
  }

  if (trimmedQ && trimmedAuthor) {
    const [titleMatches, combinedMatches] = await Promise.all([
      fetchNliQuery("title", trimmedQ, fetchLimit, options?.fallbackGenre),
      fetchNliQuery(
        "any",
        `${trimmedQ} ${trimmedAuthor}`,
        fetchLimit,
        options?.fallbackGenre
      ),
    ]);
    const seen = new Set(titleMatches.map((b) => b.id));
    return [...titleMatches, ...combinedMatches.filter((b) => !seen.has(b.id))];
  }

  const titleMatches = await fetchNliQuery("title", trimmedQ, fetchLimit, options?.fallbackGenre);
  if (titleMatches.length >= 4) {
    return titleMatches;
  }
  const anyMatches = await fetchNliQuery("any", trimmedQ, fetchLimit, options?.fallbackGenre);
  const seen = new Set(titleMatches.map((b) => b.id));
  return [...titleMatches, ...anyMatches.filter((b) => !seen.has(b.id))];
}

export type BookSearchSource =
  | "all"
  | "local"
  | "nli"
  | "google_books"
  | "open_library";

const externalSearchCache = new Map<string, { ts: number; books: Book[] }>();
const CACHE_TTL_MS = 5 * 60 * 1000;

/**
 * Live search across National Library of Israel (when NLI_API_KEY is set),
 * Google Books (when GOOGLE_BOOKS_API_KEY is set), and Open Library (378,000+ Hebrew books).
 */
export async function searchExternalBooks(
  query: string,
  options?: {
    newOnly?: boolean;
    limit?: number;
    source?: BookSearchSource;
    author?: string;
  }
): Promise<Book[]> {
  const trimmed = query.trim();
  const trimmedAuthor = (options?.author || "").trim();
  if (!trimmed && !trimmedAuthor) return [];
  const limit = options?.limit ?? 12;
  const source = options?.source ?? "all";

  if (source === "local") return [];

  const cacheKey = `${source}::${options?.newOnly ? "new" : "all"}::${trimmed.toLowerCase()}::${trimmedAuthor.toLowerCase()}`;
  const cached = externalSearchCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.books.slice(0, limit);
  }

  const [nliResults, olResults, gbResults] = await Promise.all([
    source === "all" || source === "nli"
      ? searchNationalLibraryOfIsrael(trimmed, { limit, author: trimmedAuthor })
      : Promise.resolve([]),
    source === "all" || source === "open_library"
      ? searchOpenLibrary(trimmed, {
          newOnly: options?.newOnly,
          limit,
          author: trimmedAuthor,
        })
      : Promise.resolve([]),
    source === "all" || source === "google_books"
      ? searchGoogleBooks(trimmed, {
          newOnly: options?.newOnly,
          limit,
          author: trimmedAuthor,
        })
      : Promise.resolve([]),
  ]);

  const merged = new Map<string, Book>();
  for (const b of [...nliResults, ...gbResults, ...olResults]) {
    const dedupeKey = `${normalizeHebrewText(b.title)}__${normalizeHebrewText(b.author)}`;
    if (!merged.has(dedupeKey)) {
      // Ensure every external result has a copyright-safe cover image immediately in search results
      const withCover: Book = b.coverUrl
        ? b
        : {
            ...b,
            coverUrl: pickCopyrightSafeBackdrop(b.genres, b.tags, b.title),
          };
      merged.set(dedupeKey, withCover);
    }
  }

  let results = Array.from(merged.values());

  // When searching by author, filter out unrelated records that don't match the author (unless none match)
  if (trimmedAuthor) {
    const authorFiltered = results.filter((b) =>
      matchesAuthorQuery(b.author, trimmedAuthor)
    );
    if (authorFiltered.length > 0) {
      results = authorFiltered;
    }
  }

  results.sort(
    (a, b) =>
      scoreSearchRelevance(b, trimmed, trimmedAuthor) -
      scoreSearchRelevance(a, trimmed, trimmedAuthor)
  );

  if (results.length > 0) {
    externalSearchCache.set(cacheKey, { ts: Date.now(), books: results });
  }

  return results.slice(0, limit);
}

/**
 * Smart in-app book enrichment: searches NLI + Open Library + Hebrew Wikipedia
 * to automatically assemble title, author, cover image, Hebrew genres, tags, and description.
 */
async function fetchHebrewWikipediaBookHint(query: string): Promise<{
  extract?: string;
  thumbnail?: string;
  categories?: string[];
} | null> {
  try {
    const url = `https://he.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
      `${query} ספר`
    )}&gsrlimit=3&prop=extracts|pageimages|categories&exintro=1&explaintext=1&exchars=320&pithumbsize=320&cllimit=12&format=json`;
    const res = await fetch(url, {
      headers: { "User-Agent": "SimaniyaBookApp/1.0" },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            title?: string;
            extract?: string;
            thumbnail?: { source?: string };
            categories?: { title?: string }[];
          }
        >;
      };
    };
    const pages = Object.values(data.query?.pages ?? {});
    const normQ = normalizeHebrewText(query);
    const best = pages.find((p) => {
      const t = normalizeHebrewText(p.title || "");
      const ex = (p.extract || "").toLowerCase();
      return (
        (t.includes(normQ) || normQ.includes(t)) &&
        (ex.includes("ספר") || ex.includes("רומן") || ex.includes("מותחן") || ex.includes("סופר"))
      );
    });
    if (!best) return null;
    return {
      extract: best.extract,
      thumbnail: best.thumbnail?.source,
      categories: (best.categories ?? []).map((c) => c.title || ""),
    };
  } catch {
    return null;
  }
}

/**
 * Resolves a real book cover URL using Hebrew Wikipedia (great for Israeli/Hebrew covers)
 * and Open Library Covers CDN (great for international/translated books).
 */
export async function resolveBookCoverUrl(
  title: string,
  author?: string
): Promise<string | null> {
  const cleanTitle = title.split(":")[0].split("(")[0].trim();
  if (!cleanTitle) return null;

  // 1. Try Hebrew Wikipedia exact title match for Hebrew books
  if (containsHebrew(cleanTitle)) {
    try {
      const url = `https://he.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(
        cleanTitle
      )}&prop=pageimages&pithumbsize=320&redirects=1&format=json`;
      const res = await fetch(url, {
        headers: { "User-Agent": "SimaniyaBookApp/1.0" },
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          query?: { pages?: Record<string, { thumbnail?: { source?: string } }> };
        };
        const page = Object.values(data.query?.pages ?? {})[0];
        if (page?.thumbnail?.source) {
          return page.thumbnail.source;
        }
      }
    } catch {
      // continue to Open Library
    }
  }

  // 2. Try Open Library search for cover_i
  try {
    const q = author && author !== "מחבר לא ידוע" ? `${cleanTitle} ${author}` : cleanTitle;
    const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(
      q
    )}&limit=4&fields=title,cover_i`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4500) });
    if (res.ok) {
      const data = (await res.json()) as { docs?: { cover_i?: number }[] };
      const hit = (data.docs ?? []).find((d) => d.cover_i);
      if (hit?.cover_i) {
        return `https://covers.openlibrary.org/b/id/${hit.cover_i}-M.jpg`;
      }
    }
  } catch {
    // ignore
  }

  return null;
}

function cleanWikiExtract(raw: string, maxChars = 1500): string {
  // Cut off before references/external links/see also sections
  const stopSections = [
    "== קישורים חיצוניים ==",
    "== הערות שוליים ==",
    "== ראו גם ==",
    "== לקריאה נוספת ==",
    "== פרסים ==",
    "== עיבודים ==",
  ];
  let text = raw;
  for (const marker of stopSections) {
    const idx = text.indexOf(marker);
    if (idx !== -1) {
      text = text.slice(0, idx);
    }
  }

  // Format Wikipedia headings cleanly (e.g. "== עלילה ==" -> "עלילה:")
  text = text
    .replace(/={2,4}\s*([^=\n]+?)\s*={2,4}/g, "\n$1:")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  // Trim cleanly at the last full sentence boundary within maxChars
  if (text.length > maxChars) {
    const sliced = text.slice(0, maxChars);
    const lastPeriod = Math.max(
      sliced.lastIndexOf("."),
      sliced.lastIndexOf("!"),
      sliced.lastIndexOf("?")
    );
    text = lastPeriod > 400 ? sliced.slice(0, lastPeriod + 1) : sliced;
  }

  return text.trim();
}

async function extractMarc520FromUrl(marcUrl: string): Promise<string | null> {
  try {
    const res = await fetch(marcUrl, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const xml = await res.text();
    const matches = [...xml.matchAll(/<datafield[^>]*tag="520"[^>]*>([\s\S]*?)<\/datafield>/g)];
    if (matches.length === 0) return null;

    const parts = matches
      .map((m) =>
        m[1]
          .replace(/<[^>]+>/g, " ")
          .replace(/&quot;/g, '"')
          .replace(/&apos;/g, "'")
          .replace(/&amp;/g, "&")
          .replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">")
          .replace(/\s+/g, " ")
          .trim()
      )
      .filter((t) => t.length >= 40);

    if (parts.length === 0) return null;
    // Prefer Hebrew back-cover summary
    const hebrewSummary = parts.find((p) => containsHebrew(p)) || parts[0];
    return hebrewSummary.replace(/\s*--\s*מן המעטפת האחורית\.?$/, "").trim();
  } catch {
    return null;
  }
}

async function fetchNliBackCoverSynopsis(
  title: string,
  externalId?: string | null
): Promise<string | null> {
  // 1. Direct MARC fetch if we already have the NLI numeric recordId (fast, 0 API quota!)
  const directMatch = externalId?.match(/^nli_(\d{10,25})$/);
  if (directMatch) {
    const summary = await extractMarc520FromUrl(
      `https://iiif.nli.org.il/IIIFv21/marc/bib/${directMatch[1]}`
    );
    if (summary) return summary;
  }

  // 2. Otherwise search NLI by title to find the recordid(s) with MARC 520
  const apiKey = process.env.NLI_API_KEY;
  if (!apiKey) return null;

  const cleanTitle = title.split(":")[0].split("(")[0].trim();
  const url = `https://api.nli.org.il/openlibrary/search?api_key=${encodeURIComponent(
    apiKey
  )}&query=title,contains,${encodeURIComponent(cleanTitle)}&material_type=books&items_per_page=8`;

  try {
    let res = await fetch(url, { signal: AbortSignal.timeout(7000) });
    if (res.status >= 500) {
      await new Promise((r) => setTimeout(r, 250));
      res = await fetch(url, { signal: AbortSignal.timeout(7000) });
    }
    if (!res.ok) return null;
    const data = (await res.json()) as Record<string, unknown>[];
    if (!Array.isArray(data)) return null;

    const normTarget = normalizeHebrewText(cleanTitle);
    const matchingMarcUrls: string[] = [];

    for (const item of data) {
      const titleArr = item["http://purl.org/dc/elements/1.1/title"] as
        | { "@value"?: string }[]
        | undefined;
      const rawT = cleanNliTitle(titleArr?.[0]?.["@value"] || "");
      const normT = normalizeHebrewText(rawT);
      if (!normT) continue;
      if (normT === normTarget || normT.includes(normTarget) || normTarget.includes(normT)) {
        const marcArr = item["http://purl.org/dc/elements/1.1/linkToMarc"] as
          | { "@id"?: string }[]
          | undefined;
        const marcUrl = marcArr?.[0]?.["@id"];
        if (marcUrl) matchingMarcUrls.push(marcUrl);
      }
    }

    // Check up to 3 matching NLI editions for MARC 520 back-cover synopsis
    for (const marcUrl of matchingMarcUrls.slice(0, 3)) {
      const summary = await extractMarc520FromUrl(marcUrl);
      if (summary) return summary;
    }
  } catch {
    // fall through to Wikipedia
  }

  return null;
}

/**
 * Fetches a REAL, detailed book synopsis (10+ lines when available) from external sources:
 * 1. National Library of Israel MARC Field 520 (official Hebrew back-cover publisher synopsis!)
 * 2. Hebrew Wikipedia (full intro + עלילה/plot section)
 * 3. Open Library Works API (full publisher description)
 * 4. Google Books API (full publisher description)
 */
export async function fetchRealBookSynopsis(
  title: string,
  author?: string,
  externalId?: string | null
): Promise<string | null> {
  const cleanTitle = title.split(":")[0].split("(")[0].trim();
  if (!cleanTitle) return null;

  // 1. NLI MARC Field 520 — Official Hebrew Back-Cover Synopsis!
  const nliBackCover = await fetchNliBackCoverSynopsis(cleanTitle, externalId);
  if (nliBackCover && nliBackCover.length >= 100) {
    return nliBackCover;
  }

  // 2. Hebrew Wikipedia — full intro + plot section (no exintro=1!)
  if (containsHebrew(cleanTitle)) {
    const candidateTitles = [
      cleanTitle,
      `${cleanTitle} (ספר)`,
      `${cleanTitle} (רומן)`,
    ];
    try {
      const url = `https://he.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(
        candidateTitles.join("|")
      )}&prop=extracts&explaintext=1&redirects=1&format=json`;
      const res = await fetch(url, {
        headers: { "User-Agent": "SimaniyaBookApp/1.0" },
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          query?: {
            pages?: Record<
              string,
              { pageid?: number; title?: string; extract?: string }
            >;
          };
        };
        const pages = Object.values(data.query?.pages ?? {}).filter(
          (p) => p.pageid && p.extract && p.extract.trim().length >= 100
        );
        const bookPage = pages.find((p) => {
          const ex = p.extract!;
          return (
            ex.includes("ספר") ||
            ex.includes("רומן") ||
            ex.includes("מותחן") ||
            ex.includes("סופר") ||
            ex.includes("מחבר") ||
            ex.includes("יצא לאור") ||
            ex.includes("הוצאת")
          );
        });
        if (bookPage?.extract) {
          return cleanWikiExtract(bookPage.extract, 1600);
        }
      }
    } catch {
      // continue to Open Library
    }
  }

  // 2. Open Library Works API (real publisher description)
  try {
    let workKey: string | null = null;
    if (externalId?.startsWith("ol__works_")) {
      workKey = `/works/${externalId.replace("ol__works_", "")}`;
    } else {
      const q =
        author && author !== "מחבר לא ידוע" ? `${cleanTitle} ${author}` : cleanTitle;
      const sr = await fetch(
        `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=3&fields=key,title`,
        { signal: AbortSignal.timeout(4500) }
      );
      if (sr.ok) {
        const sd = (await sr.json()) as { docs?: { key?: string; title?: string }[] };
        const hit = sd.docs?.find((d) => d.key?.startsWith("/works/"));
        if (hit?.key) workKey = hit.key;
      }
    }

    if (workKey) {
      const wr = await fetch(`https://openlibrary.org${workKey}.json`, {
        signal: AbortSignal.timeout(4500),
      });
      if (wr.ok) {
        const wd = (await wr.json()) as {
          description?: string | { value?: string };
        };
        const rawDesc =
          typeof wd.description === "string"
            ? wd.description
            : wd.description?.value;
        if (rawDesc && rawDesc.trim().length >= 60) {
          return cleanWikiExtract(rawDesc, 1600);
        }
      }
    }
  } catch {
    // continue
  }

  // 3. Google Books API (if key or quota available)
  try {
    const gb = await searchGoogleBooks(
      author && author !== "מחבר לא ידוע" ? `${cleanTitle} ${author}` : cleanTitle,
      { limit: 3 }
    );
    const hit = gb.find(
      (b) =>
        b.description &&
        b.description.length >= 80 &&
        !b.description.includes("נטען בזמן אמת")
    );
    if (hit?.description) {
      return hit.description;
    }
  } catch {
    // ignore
  }

  return null;
}

const authorSearchCache = new Map<string, { ts: number; books: Book[] }>();

/**
 * Searches external big catalogs (NLI, Open Library, Google Books) for other books by the same author.
 */
export async function searchBooksByAuthorExternal(
  author: string,
  excludeTitle: string,
  limit = 6
): Promise<Book[]> {
  const cleanAuthor = author.replace(/[-־]/g, " ").trim();
  if (!cleanAuthor || cleanAuthor === "מחבר לא ידוע" || cleanAuthor.length < 2) {
    return [];
  }

  const cacheKey = `${cleanAuthor.toLowerCase()}::${normalizeHebrewText(excludeTitle)}`;
  const cached = authorSearchCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.books.slice(0, limit);
  }

  const [nliBooks, olBooks, gbBooks] = await Promise.all([
    fetchNliQuery("any", cleanAuthor, 20),
    searchOpenLibrary(cleanAuthor, { limit: 12 }),
    searchGoogleBooks(`inauthor:${cleanAuthor}`, { limit: 6 }),
  ]);

  const normExclude = normalizeHebrewText(excludeTitle);
  const authorTokens = normalizeHebrewText(cleanAuthor)
    .split(" ")
    .filter((t) => t.length >= 2);
  const lastToken = authorTokens[authorTokens.length - 1] || "";

  const merged = new Map<string, Book>();
  for (const b of [...nliBooks, ...gbBooks, ...olBooks]) {
    const normTitle = normalizeHebrewText(b.title);
    if (!normTitle || normTitle === normExclude) continue;
    if (normTitle.includes(normExclude) && normExclude.length >= 6) continue;

    // Confirm the candidate actually belongs to this author (last name matches phonetically or directly)
    const normBookAuthor = normalizeHebrewText(b.author);
    const phBookAuthor = phoneticHebrew(normBookAuthor);
    const phLast = phoneticHebrew(lastToken);
    if (
      lastToken &&
      !normBookAuthor.includes(lastToken) &&
      !phBookAuthor.includes(phLast) &&
      containsHebrew(cleanAuthor) === containsHebrew(b.author)
    ) {
      continue;
    }

    if (!merged.has(normTitle)) {
      const withCover: Book = b.coverUrl
        ? b
        : {
            ...b,
            coverUrl: pickCopyrightSafeBackdrop(b.genres, b.tags, b.title),
          };
      merged.set(normTitle, withCover);
    }
  }

  const results = Array.from(merged.values())
    .sort((a, b) => {
      // Prefer Hebrew titles first, then newer publications
      const aHe = containsHebrew(a.title) ? 1 : 0;
      const bHe = containsHebrew(b.title) ? 1 : 0;
      if (aHe !== bHe) return bHe - aHe;
      return b.publishedYear - a.publishedYear;
    })
    .slice(0, limit);

  if (results.length > 0) {
    authorSearchCache.set(cacheKey, { ts: Date.now(), books: results });
  }

  return results;
}

export async function enrichBookByQuery(query: string): Promise<Book | null> {
  const trimmed = query.trim();
  if (!trimmed) return null;

  const [externalBooks, wikiHint] = await Promise.all([
    searchExternalBooks(trimmed, { limit: 10, source: "all" }),
    fetchHebrewWikipediaBookHint(trimmed),
  ]);

  const top = externalBooks[0];
  if (!top && !wikiHint) return null;

  const base: Book = top ?? {
    id: `enrich_${Date.now()}`,
    externalId: `enrich_${Date.now()}`,
    title: trimmed,
    author: "מחבר לא ידוע",
    publishedYear: 2024,
    isNewRelease: false,
    genres: ["ספרות ישראלית"],
    tags: ["מומלץ"],
    description: wikiHint?.extract || "",
    coverUrl: wikiHint?.thumbnail || null,
    coverGradient: pickGradient(trimmed),
    pages: 300,
    language: containsHebrew(trimmed) ? "he" : "en",
    source: "nli",
  };

  // Cross-enrich cover & genres from secondary results, Hebrew Wikipedia, and Open Library Covers
  let coverUrl = base.coverUrl;
  if (!coverUrl || coverUrl.includes("nli.alma.exlibrisgroup.com")) {
    const resolved = await resolveBookCoverUrl(base.title, base.author);
    if (resolved) {
      coverUrl = resolved;
    } else if (!coverUrl) {
      const withCover = externalBooks.find(
        (b) => b.coverUrl && scoreSearchRelevance(b, trimmed) >= 250
      );
      coverUrl = withCover?.coverUrl || wikiHint?.thumbnail || null;
    }
  }

  // Also query Open Library by author if we got a clean author from NLI and want richer genres
  const extraCategories: string[] = [...(wikiHint?.categories ?? [])];
  for (const other of externalBooks.slice(1, 4)) {
    if (scoreSearchRelevance(other, trimmed) >= 300) {
      extraCategories.push(...other.genres, ...other.tags);
    }
  }

  const enrichedGenres = Array.from(
    new Set([
      ...base.genres,
      ...mapCategoryToHebrewGenres(extraCategories, base.genres[0], base.title),
    ])
  ).slice(0, 3);

  const enrichedTags = Array.from(
    new Set([
      ...base.tags,
      ...extractTagsFromBook(
        base.title,
        wikiHint?.extract || base.description,
        extraCategories
      ),
    ])
  ).slice(0, 5);

  const description =
    wikiHint?.extract && wikiHint.extract.length > 40
      ? wikiHint.extract
      : base.description;

  return {
    ...base,
    coverUrl,
    genres: enrichedGenres,
    tags: enrichedTags,
    description,
  };
}

/**
 * Pulls a batch of real Hebrew books from Open Library's 378,000+ Hebrew index
 * across popular Israeli authors and Hebrew literary topics.
 */
const HEBREW_SYNC_BATCHES: { query: string; fallbackGenre: string }[] = [
  { query: "עמוס עוז", fallbackGenre: "ספרות ישראלית" },
  { query: "דויד גרוסמן", fallbackGenre: "ספרות ישראלית" },
  { query: "אשכול נבו", fallbackGenre: "ספרות ישראלית" },
  { query: "מאיר שלו", fallbackGenre: "ספרות ישראלית" },
  { query: "א.ב. יהושע", fallbackGenre: "ספרות ישראלית" },
  { query: "צרויה שלו", fallbackGenre: "ספרות ישראלית" },
  { query: "אתגר קרת", fallbackGenre: "ספרות ישראלית" },
  { query: "שפרה הורן", fallbackGenre: "ספרות ישראלית" },
  { query: "דרור משעני", fallbackGenre: "מתח פסיכולוגי" },
  { query: "יובל נח הררי", fallbackGenre: "היסטוריה" },
  { query: "יוכי ברנדס", fallbackGenre: "רומן היסטורי" },
  { query: "סמי מיכאל", fallbackGenre: "ספרות ישראלית" },
  { query: "אורי אדלמן", fallbackGenre: "מתח פסיכולוגי" },
  { query: "מתח", fallbackGenre: "מתח פסיכולוגי" },
  { query: "פסיכולוגיה", fallbackGenre: "פסיכולוגיה וכלכלה" },
  { query: "היסטוריה ישראל", fallbackGenre: "היסטוריה" },
];

export async function fetchHebrewSyncBatch(batchIndex = 0): Promise<{
  books: Book[];
  nextBatchIndex: number;
  totalBatches: number;
}> {
  const start = (batchIndex * 4) % HEBREW_SYNC_BATCHES.length;
  const slice = HEBREW_SYNC_BATCHES.slice(start, start + 4);

  const lists: Book[][] = [];
  for (const item of slice) {
    let fetched: Book[] = [];
    if (process.env.NLI_API_KEY) {
      fetched = await searchNationalLibraryOfIsrael(item.query, {
        limit: 15,
        fallbackGenre: item.fallbackGenre,
      });
    }
    if (fetched.length === 0) {
      fetched = await searchOpenLibrary(item.query, {
        limit: 15,
        fallbackGenre: item.fallbackGenre,
      });
    }
    lists.push(fetched);
  }

  const hebrewBooks: Book[] = [];
  const seen = new Set<string>();

  for (const list of lists) {
    for (const book of list) {
      // Keep books with clean Hebrew titles
      if (!containsHebrew(book.title)) continue;
      if (book.title.length > 85) continue;
      if (seen.has(book.externalId || book.title)) continue;
      seen.add(book.externalId || book.title);
      hebrewBooks.push(book);
    }
  }

  return {
    books: hebrewBooks,
    nextBatchIndex: (batchIndex + 1) % Math.ceil(HEBREW_SYNC_BATCHES.length / 4),
    totalBatches: Math.ceil(HEBREW_SYNC_BATCHES.length / 4),
  };
}
