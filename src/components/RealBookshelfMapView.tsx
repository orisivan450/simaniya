"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Book } from "@/lib/types";
import {
  Camera,
  Upload,
  Search,
  MapPin,
  CheckCircle2,
  Loader2,
  Trash2,
  HelpCircle,
  Check,
  Pencil,
  Sparkles,
  LayoutGrid,
  List,
  Plus,
  RefreshCw,
} from "lucide-react";

interface BookcaseSection {
  row: number;
  col: number;
  label: string;
  instruction: string;
  scanned: boolean;
}

interface BookcaseMap {
  id: string;
  userId: string;
  name: string;
  rowsCount: number;
  colsCount: number;
  sections: BookcaseSection[];
}

interface BookcaseSlot {
  id: string;
  mapId: string;
  shelfRow: number;
  shelfCol: number;
  positionIndex: number;
  bookId: string | null;
  title: string;
  author: string;
  spineColor: string;
  book: Book | null;
}

interface ScannedSectionBook {
  scanId: string;
  positionIndex: number;
  title: string;
  author: string;
  spineColor: string;
  confidence: "high" | "uncertain";
  reason: string;
  matchedBook: Book | null;
  approved: boolean;
  editing?: boolean;
}

interface RealBookshelfMapViewProps {
  userId: string;
  onSelectBook: (book: Book) => void;
  onShelfUpdated: () => Promise<void>;
}

async function compressPhoto(
  file: File
): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("שגיאה בקריאת הקובץ"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("קובץ לא תקין"));
      img.onload = () => {
        const maxDim = 1600;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas unavailable"));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
        resolve({
          base64: dataUrl.replace(/^data:image\/jpeg;base64,/, ""),
          mimeType: "image/jpeg",
        });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function RealBookshelfMapView({
  userId,
  onSelectBook,
  onShelfUpdated,
}: RealBookshelfMapViewProps) {
  const overviewCameraRef = useRef<HTMLInputElement>(null);
  const overviewFileRef = useRef<HTMLInputElement>(null);
  const sectionCameraRef = useRef<HTMLInputElement>(null);
  const sectionFileRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(true);
  const [map, setMap] = useState<BookcaseMap | null>(null);
  const [slots, setSlots] = useState<BookcaseSlot[]>([]);

  // Overview creation
  const [analyzingOverview, setAnalyzingOverview] = useState(false);
  const [manualRows, setManualRows] = useState(4);
  const [manualCols, setManualCols] = useState(2);

  // Active section being scanned/edited
  const [activeSection, setActiveSection] = useState<BookcaseSection | null>(
    null
  );
  const [scanningSection, setScanningSection] = useState(false);
  const [sectionDraft, setSectionDraft] = useState<ScannedSectionBook[]>([]);
  const [sectionError, setSectionError] = useState<string | null>(null);
  const [alsoAddToRead, setAlsoAddToRead] = useState(true);
  const [savingSection, setSavingSection] = useState(false);

  // Quick manual add book to current section draft
  const [newManualTitle, setNewManualTitle] = useState("");
  const [newManualAuthor, setNewManualAuthor] = useState("");

  // Search "איפה הספר בארון?" + display mode (wooden shelf vs ordered list)
  const [findQuery, setFindQuery] = useState("");
  const [mapViewMode, setMapViewMode] = useState<"wooden" | "list">("wooden");

  const loadMap = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/bookshelf-map?userId=${userId}`);
      const data = (await res.json()) as {
        map: BookcaseMap | null;
        slots: BookcaseSlot[];
      };
      setMap(data.map);
      setSlots(data.slots ?? []);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    loadMap();
  }, [loadMap]);

  async function handleOverviewPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    setAnalyzingOverview(true);
    setSectionError(null);
    try {
      const { base64, mimeType } = await compressPhoto(file);
      const res = await fetch("/api/bookshelf-map/analyze-overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, imageBase64: base64, mimeType }),
      });
      const data = (await res.json()) as { map?: BookcaseMap };
      if (res.ok && data.map) {
        setMap(data.map);
        setSlots([]);
        const firstUnscanned = data.map.sections[0] ?? null;
        setActiveSection(firstUnscanned);
      }
    } finally {
      setAnalyzingOverview(false);
    }
  }

  async function handleCreateManualGrid() {
    setAnalyzingOverview(true);
    try {
      const res = await fetch("/api/bookshelf-map/analyze-overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId,
          manualRows,
          manualCols,
          name: `ארון הספרים שלי (${manualRows} מדפים)`,
        }),
      });
      const data = (await res.json()) as { map?: BookcaseMap };
      if (res.ok && data.map) {
        setMap(data.map);
        setSlots([]);
        setActiveSection(data.map.sections[0] ?? null);
      }
    } finally {
      setAnalyzingOverview(false);
    }
  }

  async function handleSectionPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !activeSection) return;
    e.target.value = "";
    setScanningSection(true);
    setSectionError(null);
    setSectionDraft([]);
    try {
      const { base64, mimeType } = await compressPhoto(file);
      const res = await fetch("/api/bookshelf-map/scan-section", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: base64,
          mimeType,
          sectionLabel: activeSection.label,
        }),
      });
      const data = (await res.json()) as {
        detected?: Omit<ScannedSectionBook, "approved">[];
        error?: string;
      };
      if (!res.ok) {
        setSectionError(data.error || "שגיאה בסריקת החלק");
        return;
      }
      setSectionDraft(
        (data.detected ?? []).map((d) => ({
          ...d,
          approved: d.confidence === "high",
        }))
      );
    } catch {
      setSectionError("שגיאה בקריאת התמונה");
    } finally {
      setScanningSection(false);
    }
  }

  async function handleSaveActiveSection() {
    if (!map || !activeSection) return;
    const confirmed = sectionDraft.filter((b) => b.approved);
    setSavingSection(true);
    try {
      const booksToSave: {
        positionIndex: number;
        bookId: string | null;
        title: string;
        author: string;
        spineColor: string;
      }[] = [];

      for (let i = 0; i < confirmed.length; i++) {
        const item = confirmed[i];
        let bookId = item.matchedBook?.id ?? null;

        if (item.matchedBook && item.matchedBook.source !== "local") {
          const impRes = await fetch("/api/books/import", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ book: item.matchedBook }),
          });
          const impData = (await impRes.json()) as { id?: string };
          if (impData.id) bookId = impData.id;
        }

        if (alsoAddToRead && bookId) {
          await fetch("/api/books/shelf", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              userId,
              bookId,
              status: "read",
              rating: 4,
            }),
          });
        }

        booksToSave.push({
          positionIndex: i + 1,
          bookId,
          title: item.title,
          author: item.author,
          spineColor: item.spineColor,
        });
      }

      const saveRes = await fetch("/api/bookshelf-map/save-section", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId,
          mapId: map.id,
          shelfRow: activeSection.row,
          shelfCol: activeSection.col,
          books: booksToSave,
        }),
      });
      const saveData = (await saveRes.json()) as {
        sections?: BookcaseSection[];
      };

      setSectionDraft([]);
      await loadMap();
      if (alsoAddToRead) {
        await onShelfUpdated();
      }

      // Auto-advance to the next unscanned section!
      const nextSections = saveData.sections ?? [];
      const nextUnscanned = nextSections.find((s) => !s.scanned) ?? null;
      setActiveSection(nextUnscanned);
    } finally {
      setSavingSection(false);
    }
  }

  async function handleResetMap() {
    if (!confirm("למחוק את מפת הארון הנוכחית ולהתחיל מיפוי חדש?")) return;
    await fetch(`/api/bookshelf-map?userId=${userId}`, { method: "DELETE" });
    setMap(null);
    setSlots([]);
    setActiveSection(null);
    setSectionDraft([]);
  }

  function handleAddManualBookToDraft() {
    if (newManualTitle.trim().length < 2) return;
    setSectionDraft((prev) => [
      ...prev,
      {
        scanId: `man_${Date.now()}`,
        positionIndex: prev.length + 1,
        title: newManualTitle.trim(),
        author: newManualAuthor.trim(),
        spineColor: "#78350F",
        confidence: "high",
        reason: "",
        matchedBook: null,
        approved: true,
      },
    ]);
    setNewManualTitle("");
    setNewManualAuthor("");
  }

  if (loading) {
    return (
      <div className="rounded-2xl bg-white border border-[#E8E2D9] p-12 flex items-center justify-center gap-2 text-sm text-stone-500">
        <Loader2 className="w-5 h-5 animate-spin text-amber-700" />
        טוען את מפת הארון שלך...
      </div>
    );
  }

  // === STEP 1: No bookcase map yet ===
  if (!map) {
    return (
      <div className="rounded-2xl bg-white border border-[#E8E2D9] p-6 sm:p-8 space-y-6 shadow-xs">
        <input
          ref={overviewCameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={handleOverviewPhoto}
        />
        <input
          ref={overviewFileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleOverviewPhoto}
        />

        <div className="max-w-2xl space-y-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-bold text-amber-900">
            <MapPin className="w-3.5 h-3.5" />
            מפת הארון האמיתי (לארונות ספרים גדולים)
          </span>
          <h2 className="font-serif font-bold text-2xl text-stone-900">
            מפה את ארון הספרים האמיתי שלך לפי הסדר
          </h2>
          <p className="text-sm text-stone-600 leading-relaxed">
            <strong>שלב 1:</strong> צלם תמונה אחת רחבה של כל הארון. האפליקציה תזהה אוטומטית כמה מדפים וחלקים יש בו.{" "}
            <strong>שלב 2:</strong> האפליקציה תנחה אותך צעד-אחר-צעד איזה חלק לצלם מקרוב כדי למפות כל ספר במיקום המדויק שלו — ואחר כך תוכל לחפש כל ספר ולדעת מיד באיזה מדף הוא נמצא!
          </p>
        </div>

        {analyzingOverview ? (
          <div className="py-10 flex flex-col items-center justify-center gap-3 text-stone-600">
            <Loader2 className="w-8 h-8 animate-spin text-amber-700" />
            <p className="text-sm font-semibold">
              מנתח את מבנה ארון הספרים שלך ומחלק לאזורי צילום...
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Option A: Wide Overview Photo */}
            <div className="rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50/40 p-6 flex flex-col justify-between gap-4">
              <div className="space-y-1.5">
                <h3 className="font-bold text-stone-900 flex items-center gap-2">
                  <Camera className="w-5 h-5 text-amber-700" />
                  שלב 1: צלם את כל הארון (מומלץ)
                </h3>
                <p className="text-xs text-stone-600">
                  עמוד צעד אחורה וצלם את כל הארון בתמונה אחת. ה-AI יחלק אותו אוטומטית למדפים ואזורי צילום.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => overviewCameraRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold shadow-xs cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  צלם את כל הארון
                </button>
                <button
                  type="button"
                  onClick={() => overviewFileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-[#E8E2D9] hover:bg-stone-50 text-stone-700 text-xs font-semibold cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  העלה תמונה
                </button>
              </div>
            </div>

            {/* Option B: Manual Grid Setup */}
            <div className="rounded-2xl border border-[#E8E2D9] bg-[#FAF8F5] p-6 flex flex-col justify-between gap-4">
              <div className="space-y-1.5">
                <h3 className="font-bold text-stone-900 flex items-center gap-2">
                  <LayoutGrid className="w-5 h-5 text-stone-700" />
                  או הגדר את מבנה הארון ידנית
                </h3>
                <p className="text-xs text-stone-600">
                  בחר כמה מדפים (מלמעלה למטה) וכמה אזורי צילום בכל מדף (מימין לשמאל).
                </p>
              </div>
              <div className="flex items-center gap-3">
                <label className="text-xs font-semibold text-stone-700 flex items-center gap-1.5">
                  מדפים:
                  <select
                    value={manualRows}
                    onChange={(e) => setManualRows(Number(e.target.value))}
                    className="rounded-lg border border-[#E8E2D9] bg-white px-2.5 py-1.5 text-xs"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-semibold text-stone-700 flex items-center gap-1.5">
                  חלקים במדף:
                  <select
                    value={manualCols}
                    onChange={(e) => setManualCols(Number(e.target.value))}
                    className="rounded-lg border border-[#E8E2D9] bg-white px-2.5 py-1.5 text-xs"
                  >
                    {[1, 2, 3, 4].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  onClick={handleCreateManualGrid}
                  className="mr-auto px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold cursor-pointer"
                >
                  צור מפה
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // === STEP 2 & 3: Interactive Bookcase Map + Guided Section Scanner + Find Book ===
  const scannedCount = map.sections.filter((s) => s.scanned).length;
  const totalSections = map.sections.length;
  const nextUnscanned = map.sections.find((s) => !s.scanned) ?? null;

  const findTrimmed = findQuery.trim().toLowerCase();
  const matchedSlots = findTrimmed
    ? slots.filter(
        (s) =>
          s.title.toLowerCase().includes(findTrimmed) ||
          s.author.toLowerCase().includes(findTrimmed)
      )
    : [];
  const matchedSlotIds = new Set(matchedSlots.map((s) => s.id));

  return (
    <div className="space-y-5">
      <input
        ref={sectionCameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleSectionPhoto}
      />
      <input
        ref={sectionFileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleSectionPhoto}
      />

      {/* Top Status + "Where is my book?" Search Bar */}
      <div className="rounded-2xl bg-white border border-[#E8E2D9] p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif font-bold text-xl text-stone-900 flex items-center gap-2">
              <MapPin className="w-5 h-5 text-amber-700" />
              {map.name}
            </h2>
            <p className="text-xs text-stone-500">
              מופו {scannedCount} מתוך {totalSections} אזורים · סה&quot;כ{" "}
              <strong>{slots.length}</strong> ספרים ממופים לפי הסדר האמיתי
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* Wooden Shelf vs Ordered List Toggle */}
            <div className="inline-flex items-center rounded-xl bg-[#FAF8F5] border border-[#E8E2D9] p-0.5">
              <button
                type="button"
                onClick={() => setMapViewMode("wooden")}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  mapViewMode === "wooden"
                    ? "bg-stone-900 text-white"
                    : "text-stone-600 hover:bg-stone-100"
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                מדף עץ
              </button>
              <button
                type="button"
                onClick={() => setMapViewMode("list")}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  mapViewMode === "list"
                    ? "bg-stone-900 text-white"
                    : "text-stone-600 hover:bg-stone-100"
                }`}
              >
                <List className="w-3.5 h-3.5" />
                רשימה
              </button>
            </div>
            {nextUnscanned && !activeSection && (
              <button
                type="button"
                onClick={() => setActiveSection(nextUnscanned)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                המשך מיפוי ({nextUnscanned.label})
              </button>
            )}
            <button
              type="button"
              onClick={handleResetMap}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[#E8E2D9] text-xs font-medium text-stone-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              מפה ארון מחדש
            </button>
          </div>
        </div>

        {/* Find a book on the shelf */}
        <div className="relative">
          <Search className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={findQuery}
            onChange={(e) => setFindQuery(e.target.value)}
            placeholder="איפה הספר שלי בארון? הקלד שם ספר או סופר כדי להאיר את המיקום המדויק שלו..."
            className="w-full rounded-xl border border-[#E8E2D9] bg-[#FAF8F5] pr-10 pl-3 py-2.5 text-sm focus:outline-none focus:border-amber-600 focus:bg-white"
          />
        </div>

        {findTrimmed && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs">
            {matchedSlots.length === 0 ? (
              <span className="text-stone-600">
                לא נמצא &quot;{findQuery}&quot; בין הספרים שמופו עד כה בארון.
              </span>
            ) : (
              <div className="space-y-1">
                <p className="font-bold text-amber-950">
                  נמצא בארון ({matchedSlots.length}):
                </p>
                {matchedSlots.map((ms) => {
                  const sec = map.sections.find(
                    (s) => s.row === ms.shelfRow && s.col === ms.shelfCol
                  );
                  return (
                    <p key={ms.id} className="text-amber-900">
                      📍 <strong>{ms.title}</strong> ←{" "}
                      {sec?.label || `מדף ${ms.shelfRow}`} ·{" "}
                      <strong>ספר #{ms.positionIndex} מימין</strong>
                    </p>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* GUIDED SECTION SCANNER PANEL */}
      {activeSection && (
        <div className="rounded-2xl bg-amber-50/80 border-2 border-amber-400 p-5 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-700 text-white px-2.5 py-0.5 text-[11px] font-bold">
                <Sparkles className="w-3 h-3" />
                מיפוי מודרך · {activeSection.label}
              </span>
              <h3 className="font-bold text-stone-900 text-base">
                {activeSection.instruction}
              </h3>
              <p className="text-xs text-stone-600">
                צלם מקרוב את החלק הזה כך ששדרות הספרים יהיו קריאות — האפליקציה תמפה אותם אוטומטית לפי הסדר מימין לשמאל.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveSection(null);
                setSectionDraft([]);
              }}
              className="text-xs font-semibold text-stone-500 hover:text-stone-800 cursor-pointer"
            >
              סגור פאנל צילום ✕
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={scanningSection}
              onClick={() => sectionCameraRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold shadow-xs cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              צלם חלק זה במצלמה
            </button>
            <button
              type="button"
              disabled={scanningSection}
              onClick={() => sectionFileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-amber-300 hover:bg-amber-100 text-amber-950 text-xs font-semibold cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              העלה תמונה של חלק זה
            </button>
          </div>

          {scanningSection && (
            <div className="py-6 flex items-center justify-center gap-2 text-xs font-semibold text-amber-950">
              <Loader2 className="w-5 h-5 animate-spin text-amber-700" />
              קורא את הספרים בחלק הזה לפי הסדר מימין לשמאל...
            </div>
          )}

          {sectionError && (
            <p className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
              {sectionError}
            </p>
          )}

          {/* Ordered Draft List */}
          {!scanningSection && (
            <div className="space-y-3">
              {sectionDraft.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-stone-800">
                    ספרים שזוהו בחלק זה לפי הסדר (מימין לשמאל):
                  </p>
                  {sectionDraft.map((item, idx) => (
                    <div
                      key={item.scanId}
                      className={`rounded-xl border p-3 flex flex-wrap items-center gap-2.5 ${
                        item.approved
                          ? "bg-white border-emerald-200"
                          : "bg-amber-100/70 border-amber-300"
                      }`}
                    >
                      <span
                        className="w-6 h-8 rounded-md text-white text-[10px] font-bold flex items-center justify-center shrink-0 shadow-xs"
                        style={{ backgroundColor: item.spineColor }}
                      >
                        #{idx + 1}
                      </span>

                      {item.editing ? (
                        <div className="flex-1 flex flex-wrap gap-1.5">
                          <input
                            type="text"
                            value={item.title}
                            onChange={(e) =>
                              setSectionDraft((prev) =>
                                prev.map((x) =>
                                  x.scanId === item.scanId
                                    ? { ...x, title: e.target.value }
                                    : x
                                )
                              )
                            }
                            className="flex-1 min-w-[140px] rounded-lg border border-[#E8E2D9] px-2 py-1 text-xs"
                          />
                          <input
                            type="text"
                            value={item.author}
                            onChange={(e) =>
                              setSectionDraft((prev) =>
                                prev.map((x) =>
                                  x.scanId === item.scanId
                                    ? { ...x, author: e.target.value }
                                    : x
                                )
                              )
                            }
                            placeholder="סופר"
                            className="w-32 rounded-lg border border-[#E8E2D9] px-2 py-1 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setSectionDraft((prev) =>
                                prev.map((x) =>
                                  x.scanId === item.scanId
                                    ? { ...x, editing: false, approved: true }
                                    : x
                                )
                              )
                            }
                            className="px-2.5 py-1 rounded-lg bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            אשר
                          </button>
                        </div>
                      ) : (
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold text-stone-900 truncate">
                            {!item.approved && (
                              <HelpCircle className="w-3.5 h-3.5 inline ml-1 text-amber-700" />
                            )}
                            {item.title}
                          </p>
                          <p className="text-[11px] text-stone-500 truncate">
                            {item.author || "מחבר לא ידוע"}
                            {item.reason ? ` · ${item.reason}` : ""}
                          </p>
                        </div>
                      )}

                      <div className="flex items-center gap-1 shrink-0">
                        {!item.approved && !item.editing && (
                          <button
                            type="button"
                            onClick={() =>
                              setSectionDraft((prev) =>
                                prev.map((x) =>
                                  x.scanId === item.scanId
                                    ? { ...x, approved: true }
                                    : x
                                )
                              )
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            <Check className="w-3 h-3" />
                            כן
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setSectionDraft((prev) =>
                              prev.map((x) =>
                                x.scanId === item.scanId
                                  ? { ...x, editing: !x.editing }
                                  : x
                              )
                            )
                          }
                          className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-100 cursor-pointer"
                          title="ערוך שם ספר"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setSectionDraft((prev) =>
                              prev.filter((x) => x.scanId !== item.scanId)
                            )
                          }
                          className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="הסר"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Quick manual add to this section */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="text"
                  value={newManualTitle}
                  onChange={(e) => setNewManualTitle(e.target.value)}
                  placeholder="הוסף ספר ידנית לחלק זה..."
                  className="flex-1 min-w-[160px] rounded-xl border border-[#E8E2D9] bg-white px-3 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={newManualAuthor}
                  onChange={(e) => setNewManualAuthor(e.target.value)}
                  placeholder="סופר (אופציונלי)"
                  className="w-36 rounded-xl border border-[#E8E2D9] bg-white px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={handleAddManualBookToDraft}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-[#E8E2D9] text-xs font-semibold text-stone-700 hover:bg-stone-100 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  הוסף
                </button>
              </div>

              {sectionDraft.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-amber-200">
                  <label className="inline-flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={alsoAddToRead}
                      onChange={(e) => setAlsoAddToRead(e.target.checked)}
                      className="accent-amber-700"
                    />
                    הוסף גם למדף &quot;קראתי&quot; שלי (לשיפור ההמלצות)
                  </label>
                  <button
                    type="button"
                    disabled={savingSection}
                    onClick={handleSaveActiveSection}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-xs cursor-pointer"
                  >
                    {savingSection ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    שמור חלק זה ועבור לבא ←
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* VISUAL BOOKCASE SHELVES (Interactive Real Shelf Representation) */}
      <div className="space-y-4">
        {Array.from({ length: map.rowsCount }, (_, rIdx) => {
          const rowNum = rIdx + 1;
          const rowSections = map.sections
            .filter((s) => s.row === rowNum)
            .sort((a, b) => a.col - b.col);

          return (
            <div
              key={rowNum}
              className="rounded-2xl bg-white border border-[#E8E2D9] overflow-hidden shadow-xs"
            >
              <div className="px-4 py-2 bg-[#FAF8F5] border-b border-[#E8E2D9] flex items-center justify-between">
                <span className="text-xs font-bold text-stone-700">
                  מדף {rowNum}
                  {rowNum === 1
                    ? " (עליון)"
                    : rowNum === map.rowsCount && map.rowsCount > 1
                      ? " (תחתון)"
                      : ""}
                </span>
                <span className="text-[11px] text-stone-400">
                  סדר הספרים: מימין לשמאל
                </span>
              </div>

              {/* Columns inside this shelf row */}
              <div
                className="grid divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-[#E8E2D9]"
                style={{
                  gridTemplateColumns: `repeat(${Math.max(1, rowSections.length)}, minmax(0, 1fr))`,
                }}
              >
                {rowSections.map((sec) => {
                  const secSlots = slots.filter(
                    (s) => s.shelfRow === sec.row && s.shelfCol === sec.col
                  );
                  const isActive =
                    activeSection?.row === sec.row &&
                    activeSection?.col === sec.col;

                  return (
                    <div
                      key={`${sec.row}-${sec.col}`}
                      className={`p-3.5 flex flex-col justify-between gap-3 transition ${
                        isActive ? "bg-amber-50/50" : ""
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-stone-600 flex items-center gap-1">
                          {sec.scanned ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <span className="w-2 h-2 rounded-full bg-amber-500" />
                          )}
                          {sec.label.split("·")[1]?.trim() || sec.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSection(sec);
                            setSectionDraft([]);
                            setSectionError(null);
                          }}
                          className="text-[11px] font-semibold text-amber-800 hover:underline cursor-pointer"
                        >
                          {sec.scanned ? "עדכן / סרוק מחדש" : "צלם חלק זה 📸"}
                        </button>
                      </div>

                      {/* Visual Wooden Shelf OR Ordered List */}
                      {secSlots.length === 0 ? (
                        <button
                          type="button"
                          onClick={() => setActiveSection(sec)}
                          className="h-28 rounded-xl border border-dashed border-[#D6CFC5] bg-[#FAF8F5] hover:bg-amber-50/50 flex flex-col items-center justify-center gap-1 text-xs text-stone-400 cursor-pointer transition"
                        >
                          <Camera className="w-4 h-4" />
                          <span>לחץ לצילום ומיפוי חלק זה</span>
                        </button>
                      ) : mapViewMode === "list" ? (
                        <div className="space-y-1.5">
                          {secSlots.map((slot) => {
                            const isHighlighted = matchedSlotIds.has(slot.id);
                            return (
                              <button
                                key={slot.id}
                                type="button"
                                onClick={() => {
                                  if (slot.book) onSelectBook(slot.book);
                                }}
                                className={`w-full text-right rounded-xl border px-3 py-2 flex items-center gap-2.5 transition cursor-pointer ${
                                  isHighlighted
                                    ? "bg-amber-50 border-amber-400 ring-2 ring-amber-400/40"
                                    : "bg-[#FAF8F5] border-[#E8E2D9] hover:bg-amber-50/60"
                                }`}
                              >
                                <span
                                  className="w-6 h-7 rounded-md text-white text-[10px] font-bold flex items-center justify-center shrink-0"
                                  style={{ backgroundColor: slot.spineColor }}
                                >
                                  #{slot.positionIndex}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <p className="font-serif font-bold text-xs text-stone-900 truncate">
                                    {slot.title}
                                  </p>
                                  {slot.author && (
                                    <p className="text-[11px] text-stone-500 truncate">
                                      {slot.author}
                                    </p>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="space-y-0">
                          <div className="flex items-end gap-1.5 overflow-x-auto pb-1 min-h-[124px] px-1">
                            {secSlots.map((slot) => {
                              const isHighlighted = matchedSlotIds.has(slot.id);
                              return (
                                <button
                                  key={slot.id}
                                  type="button"
                                  onClick={() => {
                                    if (slot.book) onSelectBook(slot.book);
                                  }}
                                  title={`${slot.title}${slot.author ? ` · ${slot.author}` : ""} (מיקום #${slot.positionIndex} מימין)`}
                                  style={{ backgroundColor: slot.spineColor }}
                                  className={`relative w-10 h-28 rounded-t-md rounded-b-xs text-white px-1 py-1.5 flex flex-col items-center justify-between shadow-md shrink-0 transition cursor-pointer hover:-translate-y-1.5 ${
                                    isHighlighted
                                      ? "ring-4 ring-amber-400 -translate-y-2 scale-105 z-10 animate-pulse"
                                      : "ring-1 ring-black/15"
                                  }`}
                                >
                                  <span className="text-[8px] font-bold opacity-75">
                                    #{slot.positionIndex}
                                  </span>
                                  <span
                                    className="text-[10px] font-bold leading-tight overflow-hidden text-ellipsis max-h-20 text-center"
                                    style={{
                                      writingMode: "vertical-rl",
                                      textOrientation: "mixed",
                                    }}
                                  >
                                    {slot.title}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                          {/* Realistic 3D Wooden Shelf Plank */}
                          <div className="h-3 rounded-t-sm rounded-b-md bg-gradient-to-b from-[#C69763] via-[#9C6B3B] to-[#734A22] shadow-[0_6px_12px_-3px_rgba(68,40,15,0.45)] border-t border-[#DFB786]/60" />
                          <div className="h-1 mx-2 bg-gradient-to-b from-black/15 to-transparent rounded-b-full" />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
