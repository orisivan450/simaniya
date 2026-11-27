import type { Book } from "./types";

/**
 * 100% copyright-safe (Public Domain / CC0 / CC-BY) photographs from Wikimedia Commons.
 * Used as editorial book-cover backdrops when no official Open Library / Wikipedia cover exists.
 */
const COMMONS_BACKDROPS: Record<string, string[]> = {
  scifi: [
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7f/Comets_Kick_up_Dust_in_Helix_Nebula_%28PIA09178%29.jpg/500px-Comets_Kick_up_Dust_in_Helix_Nebula_%28PIA09178%29.jpg#cc-backdrop",
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9e/A_New_View_of_the_Tarantula_Nebula.jpg/500px-A_New_View_of_the_Tarantula_Nebula.jpg#cc-backdrop",
  ],
  spy: [
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/50/SonyCenterAtNight.jpg/500px-SonyCenterAtNight.jpg#cc-backdrop",
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/34/150524_Konzerthaus_Berlin_%28Nacht%29_-_clone.jpg/500px-150524_Konzerthaus_Berlin_%28Nacht%29_-_clone.jpg#cc-backdrop",
  ],
  thriller: [
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/00/Fog_covered_mountain_forest_%28Unsplash%29.jpg/500px-Fog_covered_mountain_forest_%28Unsplash%29.jpg#cc-backdrop",
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/44/Winter_Fog_%28133376207%29.jpeg/500px-Winter_Fog_%28133376207%29.jpeg#cc-backdrop",
  ],
  israel: [
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ac/PikiWiki_Israel_14284_Jerusalem_Wall.jpg/500px-PikiWiki_Israel_14284_Jerusalem_Wall.jpg#cc-backdrop",
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3e/PikiWiki_Israel_35499_Old_City_Walls_Jerusalem.jpg/500px-PikiWiki_Israel_35499_Old_City_Walls_Jerusalem.jpg#cc-backdrop",
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/58/Bauhaus_Tel-Aviv_museum.jpg/500px-Bauhaus_Tel-Aviv_museum.jpg#cc-backdrop",
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fa/Bauhaus_Tel_Aviv-01.jpg/500px-Bauhaus_Tel_Aviv-01.jpg#cc-backdrop",
  ],
  history: [
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/87/Old_book_bindings.jpg/500px-Old_book_bindings.jpg#cc-backdrop",
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/01/Halki_Seminary_library_old_books_Heybeliada_2024.jpg/500px-Halki_Seminary_library_old_books_Heybeliada_2024.jpg#cc-backdrop",
  ],
  psych: [
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1a/Chess_and_backgammon_board_MET_145452.jpg/500px-Chess_and_backgammon_board_MET_145452.jpg#cc-backdrop",
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/47/Chess_and_backgammon_board_MET_223566.jpg/500px-Chess_and_backgammon_board_MET_223566.jpg#cc-backdrop",
  ],
  tech: [
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c4/Macro_circuit_board.JPG/500px-Macro_circuit_board.JPG#cc-backdrop",
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/13/Circuit_Board_%28260854457%29.jpeg/500px-Circuit_Board_%28260854457%29.jpeg#cc-backdrop",
  ],
  fantasy: [
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/32/MOKM01.jpg/500px-MOKM01.jpg#cc-backdrop",
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/00/Fog_covered_mountain_forest_%28Unsplash%29.jpg/500px-Fog_covered_mountain_forest_%28Unsplash%29.jpg#cc-backdrop",
  ],
  romance: [
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/63/Bulbs_and_seeds_-_autumn_1914_%281914%29_%2820233281679%29.jpg/500px-Bulbs_and_seeds_-_autumn_1914_%281914%29_%2820233281679%29.jpg#cc-backdrop",
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/87/Old_book_bindings.jpg/500px-Old_book_bindings.jpg#cc-backdrop",
  ],
};

function hashString(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

export function pickCopyrightSafeBackdrop(
  genres: string[],
  tags: string[],
  seed: string
): string {
  const joined = `${genres.join(" ")} ${tags.join(" ")}`.toLowerCase();
  let bucket = "history";

  if (joined.includes("מדע בדיוני") || joined.includes("חלל")) {
    bucket = "scifi";
  } else if (joined.includes("ריגול") || joined.includes("מודיעין")) {
    bucket = "spy";
  } else if (joined.includes("מתח") || joined.includes("מסתורין") || joined.includes("שלג")) {
    bucket = "thriller";
  } else if (joined.includes("טכנולוגיה") || joined.includes("בינה מלאכותית")) {
    bucket = "tech";
  } else if (joined.includes("פסיכולוגיה") || joined.includes("כלכלה") || joined.includes("התפתחות")) {
    bucket = "psych";
  } else if (joined.includes("פנטזיה")) {
    bucket = "fantasy";
  } else if (joined.includes("ישראלית") || joined.includes("ירושלים") || joined.includes("תל אביב")) {
    bucket = "israel";
  } else if (joined.includes("רומן")) {
    bucket = "romance";
  }

  const list = COMMONS_BACKDROPS[bucket] ?? COMMONS_BACKDROPS.history;
  return list[hashString(seed) % list.length];
}

export function buildExpandedHebrewSynopsis(
  book: Pick<
    Book,
    "title" | "author" | "publishedYear" | "genres" | "tags" | "pages" | "description" | "isNewRelease"
  >
): string {
  const base = (book.description || "").trim();
  // If already rich (2+ paragraphs or >= 320 chars), keep as-is
  if (base.length >= 320 && !base.includes("ממאגר Open Library")) {
    return base;
  }

  const mainGenre = book.genres[0] || "ספרות עכשווית";
  const allGenres = book.genres.join(" ו");
  const topTags = book.tags
    .filter((t) => t !== "מומלץ" && t !== "קהילה" && t !== "קריאה סוחפת")
    .slice(0, 4);

  const cleanBase =
    base &&
    !base.startsWith("נושאים:") &&
    !base.includes("ממאגר Open Library") &&
    !base.includes("הספרייה הלאומית של ישראל")
      ? base
      : `"${book.title}" מאת ${book.author} (${book.publishedYear}) הוא ספר בולט בז'אנר ${allGenres} שמושך קוראים בזכות שילוב מדויק של עומק עלילתי, דמויות אמינות וכתיבה סוחפת.`;

  const themeSentence =
    topTags.length > 0
      ? `לאורך ${book.pages} עמודי הספר שוזר ${book.author} נושאים מרכזיים כמו ${topTags.join(", ")}, ובונה עולם עשיר שמזמין את הקורא להישאב פנימה כבר מהפרקים הראשונים ולהמשיך לחשוב על הסיפור גם זמן רב לאחר הסיום.`
      : `לאורך ${book.pages} עמודי הספר מציע ${book.author} חוויית קריאה מעמיקה ומעוררת מחשבה המשלבת קצב נעים עם רגעים בלתי נשכחים.`;

  const audienceSentence = book.isNewRelease
    ? `כאחד הספרים החדשים והמדוברים של ${book.publishedYear} בקטגוריית ${mainGenre}, הוא מומלץ במיוחד לקוראים שמחפשים כותר עדכני ורענן שמתאים בול לטעם של חובבי ${allGenres}.`
    : `הספר מומלץ במיוחד לאוהבי ${allGenres} ולמי שמחפש חוויית קריאה איכותית שתשדרג את המדף האישי ותפתח דלת להמלצות דומות נוספות באלגוריתם של סימנייה.`;

  return `${cleanBase}\n\n${themeSentence}\n\n${audienceSentence}`;
}
