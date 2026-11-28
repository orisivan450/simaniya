"use client";

import { useRef, useState } from "react";
import type { Book, ShelfStatus } from "@/lib/types";
import { BookCover } from "./BookCover";
import { StarRating } from "./StarRating";
import {
  Camera,
  Upload,
  X,
  Check,
  HelpCircle,
  Loader2,
  Sparkles,
  Pencil,
  Trash2,
  Plus,
  Search,
  AlertCircle,
  CheckCircle2,
  BookOpen,
  Bookmark,
} from "lucide-react";

interface ScannedItem {
  scanId: string;
  detectedTitle: string;
  detectedAuthor: string;
  confidence: "high" | "uncertain";
  spineHint: string;
  reason: string;
  matchedBook: Book | null;
  // User decision state:
  decision: "approved" | "pending_confirm" | "rejected";
  shelf: ShelfStatus;
  rating: number;
  editingManual?: boolean;
}

interface ScanShelfModalProps {
  open: boolean;
  onClose: () => void;
  userId: string;
  defaultShelf?: ShelfStatus;
  onImported: (addedCount: number) => Promise<void>;
}

const GENRE_OPTIONS = [
  "ספרות ישראלית",
  "מתח פסיכולוגי",
  "מותחן ריגול",
  "מדע בדיוני",
  "פנטזיה",
  "פסיכולוגיה וכלכלה",
  "התפתחות אישית",
  "רומן עכשווי",
  "רומן היסטורי",
  "היסטוריה",
  "עיון וטכנולוגיה",
  "עדות וביוגרפיה",
];

async function compressImageToBase64(
  file: File
): Promise<{ base64: string; previewUrl: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("שגיאה בקריאת הקובץ"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("פורמט תמונה לא נתמך"));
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
          previewUrl: dataUrl,
          mimeType: "image/jpeg",
        });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function ScanShelfModal({
  open,
  onClose,
  userId,
  defaultShelf = "want_to_read",
  onImported,
}: ScanShelfModalProps) {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  const [items, setItems] = useState<ScannedItem[]>([]);
  const [unreadableCount, setUnreadableCount] = useState(0);
  const [globalShelf, setGlobalShelf] = useState<ShelfStatus>(defaultShelf);
  const [savingAll, setSavingAll] = useState(false);

  // Manual replacement / addition search state
  const [manualQuery, setManualQuery] = useState("");
  const [manualResults, setManualResults] = useState<Book[]>([]);
  const [searchingManual, setSearchingManual] = useState(false);
  const [manualCustomAuthor, setManualCustomAuthor] = useState("");
  const [manualCustomGenre, setManualCustomGenre] = useState("ספרות ישראלית");
  const [addingExtraManual, setAddingExtraManual] = useState(false);

  if (!open) return null;

  function resetAll() {
    setPreviewUrl(null);
    setScanning(false);
    setScanError(null);
    setItems([]);
    setUnreadableCount(0);
    setAddingExtraManual(false);
    setManualQuery("");
    setManualResults([]);
  }

  function handleClose() {
    resetAll();
    onClose();
  }

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";

    setScanError(null);
    setItems([]);
    setUnreadableCount(0);
    setScanning(true);

    try {
      const { base64, previewUrl: pUrl, mimeType } =
        await compressImageToBase64(file);
      setPreviewUrl(pUrl);

      const res = await fetch("/api/books/scan-shelf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64: base64, mimeType }),
      });

      const data = (await res.json()) as {
        detected?: Omit<ScannedItem, "decision" | "shelf" | "rating">[];
        unreadableCount?: number;
        error?: string;
      };

      if (!res.ok) {
        setScanError(data.error || "שגיאה בסריקת התמונה");
        return;
      }

      const mapped: ScannedItem[] = (data.detected ?? []).map((d) => ({
        ...d,
        decision: d.confidence === "high" ? "approved" : "pending_confirm",
        shelf: globalShelf,
        rating: 5,
      }));
      setItems(mapped);
      setUnreadableCount(data.unreadableCount ?? 0);
    } catch {
      setScanError("לא הצלחתי לקרוא את התמונה. נסה תמונה אחרת (JPG / PNG).");
    } finally {
      setScanning(false);
    }
  }

  function updateItem(scanId: string, patch: Partial<ScannedItem>) {
    setItems((prev) =>
      prev.map((it) => (it.scanId === scanId ? { ...it, ...patch } : it))
    );
  }

  async function runManualSearch(q: string) {
    setManualQuery(q);
    if (q.trim().length < 2) {
      setManualResults([]);
      return;
    }
    setSearchingManual(true);
    try {
      const res = await fetch(
        `/api/books/search?q=${encodeURIComponent(q.trim())}&external=true`
      );
      const data = (await res.json()) as { local?: Book[]; external?: Book[] };
      setManualResults([...(data.local ?? []), ...(data.external ?? [])].slice(0, 6));
    } finally {
      setSearchingManual(false);
    }
  }

  function replaceItemWithBook(scanId: string, book: Book) {
    updateItem(scanId, {
      detectedTitle: book.title,
      detectedAuthor: book.author,
      matchedBook: book,
      confidence: "high",
      decision: "approved",
      editingManual: false,
    });
    setManualQuery("");
    setManualResults([]);
  }

  function addExtraBookToApproved(book: Book) {
    setItems((prev) => [
      ...prev,
      {
        scanId: `manual_${Date.now()}`,
        detectedTitle: book.title,
        detectedAuthor: book.author,
        confidence: "high",
        spineHint: "נוסף ידנית",
        reason: "",
        matchedBook: book,
        decision: "approved",
        shelf: globalShelf,
        rating: 5,
      },
    ]);
    setManualQuery("");
    setManualResults([]);
    setAddingExtraManual(false);
  }

  async function createCustomManualBook(targetScanId: string | null) {
    const title = manualQuery.trim();
    const author = manualCustomAuthor.trim() || "מחבר לא ידוע";
    if (title.length < 2) return;

    const res = await fetch("/api/books/custom", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        author,
        genre: manualCustomGenre,
      }),
    });
    const data = (await res.json()) as { book?: Book };
    if (res.ok && data.book) {
      if (targetScanId) {
        replaceItemWithBook(targetScanId, data.book);
      } else {
        addExtraBookToApproved(data.book);
      }
      setManualCustomAuthor("");
    }
  }

  const approvedItems = items.filter((it) => it.decision === "approved");
  const uncertainItems = items.filter((it) => it.decision === "pending_confirm");

  async function handleSaveApproved() {
    if (approvedItems.length === 0) return;
    setSavingAll(true);
    try {
      let savedCount = 0;
      for (const item of approvedItems) {
        let bookId = item.matchedBook?.id;

        if (item.matchedBook && item.matchedBook.source !== "local") {
          const impRes = await fetch("/api/books/import", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ book: item.matchedBook }),
          });
          const impData = (await impRes.json()) as { id?: string };
          bookId = impData.id;
        } else if (!bookId) {
          // Create custom book for clearly read title not in DB
          const createRes = await fetch("/api/books/custom", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: item.detectedTitle,
              author: item.detectedAuthor || "מחבר לא ידוע",
              genre: "ספרות ישראלית",
            }),
          });
          const createData = (await createRes.json()) as { book?: Book };
          bookId = createData.book?.id;
        }

        if (bookId) {
          await fetch("/api/books/shelf", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              userId,
              bookId,
              status: item.shelf,
              rating: item.shelf === "read" ? item.rating : null,
            }),
          });
          savedCount++;
        }
      }

      await onImported(savedCount);
      handleClose();
    } finally {
      setSavingAll(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-stone-950/55 backdrop-blur-xs p-0 sm:p-5"
      onClick={handleClose}
    >
      <div
        className="bg-white rounded-t-3xl sm:rounded-3xl border border-[#E8E2D9] shadow-2xl w-full max-w-2xl max-h-[88dvh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="border-b border-[#E8E2D9] px-5 py-4 flex items-center justify-between bg-white">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
              <Camera className="w-5 h-5" />
            </span>
            <div>
              <h2 className="font-bold text-stone-900 text-base">
                זיהוי ספרים מתמונה (AI)
              </h2>
              <p className="text-xs text-stone-500">
                צלם או העלה תמונה של המדף — אזהה ספרים ברורים ואשאל אותך על מה שלא בטוח
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Hidden Inputs */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={handleFileSelected}
        />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFileSelected}
        />

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Default Target Shelf Picker */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: "read" as const, label: "הוסף ל'קראתי'", icon: CheckCircle2 },
              { id: "reading" as const, label: "קורא עכשיו", icon: BookOpen },
              { id: "want_to_read" as const, label: "רוצה לקרוא", icon: Bookmark },
            ].map((opt) => {
              const Icon = opt.icon;
              const active = globalShelf === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setGlobalShelf(opt.id);
                    setItems((prev) =>
                      prev.map((it) => ({ ...it, shelf: opt.id }))
                    );
                  }}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                    active
                      ? "bg-amber-700 text-white border-amber-700"
                      : "bg-[#FAF8F5] border-[#E8E2D9] text-stone-700 hover:bg-stone-100"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Upload / Camera Area */}
          {!previewUrl ? (
            <div className="rounded-2xl border-2 border-dashed border-[#D8CFC2] bg-[#FAF8F5] p-8 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center mx-auto">
                <Camera className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <p className="font-bold text-stone-900">
                  צלם את מדף הספרים שלך או בחר תמונה
                </p>
                <p className="text-xs text-stone-500 max-w-sm mx-auto">
                  טיפ: תאורה טובה וצילום ישר מול שדרות הספרים ייתנו זיהוי מדויק במיוחד בעברית ובאנגלית.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-sm font-bold shadow-xs cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  צלם במצלמה
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white border border-[#E8E2D9] hover:bg-stone-50 text-stone-800 text-sm font-semibold cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  העלה תמונה מהגלריה
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Thumbnail + Re-upload */}
              <div className="flex items-center gap-3 rounded-2xl bg-[#FAF8F5] border border-[#E8E2D9] p-3">
                <img
                  src={previewUrl}
                  alt="תמונת מדף הספרים"
                  className="w-20 h-16 object-cover rounded-xl border border-black/10 shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-stone-900">
                    {scanning
                      ? "מנתח את התמונה ומצליב מול הספרייה הלאומית..."
                      : `נסרקה התמונה · זוהו ${items.length} ספרים`}
                  </p>
                  <p className="text-[11px] text-stone-500">
                    {scanning
                      ? "קורא את שדרות הספרים (בלי לנחש ספרים מטושטשים)"
                      : "בדוק את הרשימה למטה ואשר את הספרים שתרצה להוסיף"}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={scanning}
                  onClick={resetAll}
                  className="text-xs font-semibold text-amber-800 hover:underline shrink-0 cursor-pointer"
                >
                  החלף תמונה
                </button>
              </div>

              {scanning && (
                <div className="py-10 flex flex-col items-center justify-center gap-3 text-stone-600">
                  <Loader2 className="w-8 h-8 animate-spin text-amber-700" />
                  <p className="text-sm font-semibold">
                    סורק את שדרות הספרים בעזרת Gemini Vision...
                  </p>
                </div>
              )}

              {scanError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-800 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{scanError}</span>
                </div>
              )}

              {/* UNCERTAIN ITEMS — Ask user: "האם התכוונת לספר הזה?" */}
              {!scanning && uncertainItems.length > 0 && (
                <section className="space-y-2.5">
                  <div className="flex items-center gap-1.5 text-amber-900">
                    <HelpCircle className="w-4 h-4 text-amber-600" />
                    <h3 className="text-sm font-bold">
                      לא בטוח לגבי {uncertainItems.length} ספרים — האם התכוונת לאלה?
                    </h3>
                  </div>
                  <div className="space-y-2.5">
                    {uncertainItems.map((item) => (
                      <div
                        key={item.scanId}
                        className="rounded-2xl bg-amber-50/80 border border-amber-300 p-3.5 space-y-3"
                      >
                        <div className="flex items-start gap-3">
                          {item.matchedBook && (
                            <BookCover
                              book={item.matchedBook}
                              size="sm"
                              showNewBadge={false}
                            />
                          )}
                          <div className="flex-1 min-w-0 space-y-1">
                            <p className="text-xs font-bold text-amber-950">
                              האם התכוונת ל&quot;{item.detectedTitle}&quot;
                              {item.detectedAuthor ? ` (${item.detectedAuthor})` : ""}?
                            </p>
                            {item.spineHint && (
                              <p className="text-[11px] text-stone-600">
                                מיקום בתמונה: {item.spineHint}
                              </p>
                            )}
                            {item.reason && (
                              <p className="text-[11px] text-amber-800">
                                סיבת הספק: {item.reason}
                              </p>
                            )}
                          </div>
                        </div>

                        {!item.editingManual ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                updateItem(item.scanId, { decision: "approved" })
                              }
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              כן, זה הספר
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setManualQuery("");
                                setManualResults([]);
                                updateItem(item.scanId, { editingManual: true });
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-amber-300 hover:bg-amber-100 text-amber-950 text-xs font-semibold cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              לא — הזן ספר ידנית
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateItem(item.scanId, { decision: "rejected" })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-stone-500 hover:bg-stone-200/60 text-xs font-medium mr-auto cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              התעלם
                            </button>
                          </div>
                        ) : (
                          <div className="rounded-xl bg-white border border-amber-200 p-3 space-y-2.5">
                            <div className="relative">
                              <Search className="w-3.5 h-3.5 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2" />
                              <input
                                type="text"
                                value={manualQuery}
                                onChange={(e) => runManualSearch(e.target.value)}
                                placeholder="הקלד את שם הספר האמיתי לחיפוש או הוספה ידנית..."
                                className="w-full rounded-lg border border-[#E8E2D9] pr-8 pl-3 py-1.5 text-xs"
                              />
                              {searchingManual && (
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-700 absolute left-2.5 top-1/2 -translate-y-1/2" />
                              )}
                            </div>

                            {manualResults.length > 0 && (
                              <div className="space-y-1 max-h-36 overflow-y-auto">
                                {manualResults.map((b) => (
                                  <button
                                    key={b.id}
                                    type="button"
                                    onClick={() =>
                                      replaceItemWithBook(item.scanId, b)
                                    }
                                    className="w-full text-right px-2.5 py-1.5 rounded-lg hover:bg-amber-50 flex items-center justify-between gap-2 text-xs cursor-pointer"
                                  >
                                    <span className="font-bold text-stone-900 truncate">
                                      {b.title}
                                    </span>
                                    <span className="text-[11px] text-stone-500 shrink-0">
                                      {b.author}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            )}

                            {manualQuery.trim().length >= 2 && (
                              <div className="pt-2 border-t border-[#F0EBE3] flex flex-wrap items-center gap-2">
                                <input
                                  type="text"
                                  value={manualCustomAuthor}
                                  onChange={(e) =>
                                    setManualCustomAuthor(e.target.value)
                                  }
                                  placeholder="שם הסופר (אופציונלי)"
                                  className="flex-1 min-w-[120px] rounded-lg border border-[#E8E2D9] px-2.5 py-1 text-xs"
                                />
                                <select
                                  value={manualCustomGenre}
                                  onChange={(e) =>
                                    setManualCustomGenre(e.target.value)
                                  }
                                  className="rounded-lg border border-[#E8E2D9] px-2 py-1 text-xs"
                                >
                                  {GENRE_OPTIONS.map((g) => (
                                    <option key={g} value={g}>
                                      {g}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  onClick={() =>
                                    createCustomManualBook(item.scanId)
                                  }
                                  className="px-3 py-1 rounded-lg bg-stone-900 text-white text-xs font-semibold cursor-pointer"
                                >
                                  שמור ספר זה
                                </button>
                              </div>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                updateItem(item.scanId, { editingManual: false })
                              }
                              className="text-[11px] text-stone-500 hover:underline cursor-pointer"
                            >
                              ביטול עריכה
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* APPROVED / HIGH CONFIDENCE BOOKS */}
              {!scanning && approvedItems.length > 0 && (
                <section className="space-y-2.5">
                  <h3 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-emerald-700" />
                    ספרים מאושרים להוספה ({approvedItems.length})
                  </h3>
                  <div className="space-y-2">
                    {approvedItems.map((item) => (
                      <div
                        key={item.scanId}
                        className="rounded-xl bg-white border border-[#E8E2D9] p-3 flex items-center gap-3"
                      >
                        {item.matchedBook ? (
                          <BookCover
                            book={item.matchedBook}
                            size="sm"
                            showNewBadge={false}
                          />
                        ) : (
                          <div className="w-14 h-20 rounded-md bg-gradient-to-br from-amber-700 to-stone-900 text-white p-1.5 flex items-center justify-center text-[9px] text-center font-bold shrink-0">
                            {item.detectedTitle}
                          </div>
                        )}

                        <div className="flex-1 min-w-0 space-y-1">
                          <p className="font-serif font-bold text-sm text-stone-900 truncate">
                            {item.matchedBook?.title || item.detectedTitle}
                          </p>
                          <p className="text-xs text-stone-500 truncate">
                            {item.matchedBook?.author ||
                              item.detectedAuthor ||
                              "מחבר לא ידוע"}
                            {item.spineHint ? ` · ${item.spineHint}` : ""}
                          </p>
                          {item.shelf === "read" && (
                            <StarRating
                              value={item.rating}
                              onChange={(r) =>
                                updateItem(item.scanId, { rating: r })
                              }
                              size="sm"
                            />
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            updateItem(item.scanId, { decision: "rejected" })
                          }
                          className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                          title="הסר מרשימת ההוספה"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Unreadable count notice + Add missing book manually */}
              {!scanning && (unreadableCount > 0 || items.length > 0) && (
                <div className="rounded-xl bg-[#FAF8F5] border border-[#E8E2D9] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <p className="text-xs text-stone-600">
                      {unreadableCount > 0
                        ? `זיהיתי עוד כ-${unreadableCount} ספרים מטושטשים שלא ניחשתי כדי לא לטעות.`
                        : "חסר ספר שהיה על המדף ולא זוהה?"}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setAddingExtraManual((s) => !s);
                        setManualQuery("");
                        setManualResults([]);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-white border border-[#E8E2D9] hover:bg-amber-50 text-xs font-semibold text-amber-900 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      הוסף ספר ידנית
                    </button>
                  </div>

                  {addingExtraManual && (
                    <div className="rounded-xl bg-white border border-amber-200 p-3 space-y-2">
                      <input
                        type="text"
                        value={manualQuery}
                        onChange={(e) => runManualSearch(e.target.value)}
                        placeholder="חפש ספר להוספה או הקלד שם ספר חדש..."
                        className="w-full rounded-lg border border-[#E8E2D9] px-3 py-1.5 text-xs"
                      />
                      {manualResults.length > 0 && (
                        <div className="space-y-1 max-h-32 overflow-y-auto">
                          {manualResults.map((b) => (
                            <button
                              key={b.id}
                              type="button"
                              onClick={() => addExtraBookToApproved(b)}
                              className="w-full text-right px-2.5 py-1.5 rounded-lg hover:bg-amber-50 flex items-center justify-between gap-2 text-xs cursor-pointer"
                            >
                              <span className="font-bold text-stone-900 truncate">
                                {b.title}
                              </span>
                              <span className="text-[11px] text-stone-500 shrink-0">
                                {b.author}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                      {manualQuery.trim().length >= 2 && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <input
                            type="text"
                            value={manualCustomAuthor}
                            onChange={(e) =>
                              setManualCustomAuthor(e.target.value)
                            }
                            placeholder="שם הסופר"
                            className="flex-1 min-w-[110px] rounded-lg border border-[#E8E2D9] px-2.5 py-1 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => createCustomManualBook(null)}
                            className="px-3 py-1 rounded-lg bg-stone-900 text-white text-xs font-semibold cursor-pointer"
                          >
                            הוסף לרשימה
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {!scanning &&
                !scanError &&
                items.length === 0 &&
                previewUrl && (
                  <p className="text-xs text-stone-500 text-center py-4">
                    לא הצלחתי לקרוא שדרות ספרים ברורות בתמונה זו. נסה לצלם מקרוב יותר ובתאורה טובה.
                  </p>
                )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-[#E8E2D9] px-5 pt-3.5 safe-bottom-lg bg-white flex items-center justify-between gap-3 shrink-0">
          <span className="text-xs text-stone-500">
            {uncertainItems.length > 0
              ? `ממתינים לאישור שלך: ${uncertainItems.length} ספרים`
              : approvedItems.length > 0
                ? `${approvedItems.length} ספרים מוכנים להוספה`
                : "צלם מדף ספרים כדי להתחיל"}
          </span>
          <button
            type="button"
            disabled={approvedItems.length === 0 || savingAll || scanning}
            onClick={handleSaveApproved}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-sm font-bold shadow-xs disabled:opacity-40 cursor-pointer"
          >
            {savingAll ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Check className="w-4 h-4" />
            )}
            הוסף {approvedItems.length > 0 ? `${approvedItems.length} ` : ""}
            ספרים למדף
          </button>
        </div>
      </div>
    </div>
  );
}
