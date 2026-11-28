"use client";

import {
  X,
  Sun,
  Moon,
  BookOpen,
  Palette,
  Type,
  LayoutGrid,
  RotateCcw,
  Settings,
} from "lucide-react";

export interface AppSettings {
  theme: "light" | "dark" | "sepia";
  accent: "amber" | "emerald" | "indigo" | "rose";
  fontSize: "normal" | "large" | "xlarge";
  density: "comfortable" | "compact";
  headingFont: "serif" | "sans";
  bodyFont: "rubik" | "assistant" | "serif";
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  theme: "light",
  accent: "amber",
  fontSize: "normal",
  density: "comfortable",
  headingFont: "serif",
  bodyFont: "rubik",
};

export function applyAppSettings(settings: AppSettings) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.theme = settings.theme;
  root.dataset.accent = settings.accent;
  root.dataset.fontSize = settings.fontSize;
  root.dataset.density = settings.density;
  root.dataset.headingFont = settings.headingFont;
  root.dataset.bodyFont = settings.bodyFont || "rubik";
}

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  onChange: (next: AppSettings) => void;
}

export function SettingsModal({
  open,
  onClose,
  settings,
  onChange,
}: SettingsModalProps) {
  if (!open) return null;

  function update<K extends keyof AppSettings>(key: K, val: AppSettings[K]) {
    onChange({ ...settings, [key]: val });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-stone-950/50 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-t-3xl sm:rounded-2xl border border-[#E8E2D9] shadow-2xl w-full max-w-lg max-h-[88dvh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 bg-white/95 backdrop-blur-xs border-b border-[#E8E2D9] px-5 py-4 flex items-center justify-between z-10">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
              <Settings className="w-5 h-5" />
            </span>
            <div>
              <h2 className="font-bold text-stone-900 text-base">
                הגדרות תצוגה ומראה
              </h2>
              <p className="text-xs text-stone-500">
                התאם את חוויית הקריאה שלך בסימנייה — נשמר אוטומטית בדפדפן
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-6 flex-1 overflow-y-auto">
          {/* Theme Mode */}
          <div className="space-y-2.5">
            <label className="text-xs font-bold text-stone-800 flex items-center gap-1.5">
              <Moon className="w-4 h-4 text-amber-700" />
              מצב תאורה (Theme)
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              {[
                {
                  id: "light" as const,
                  label: "בהיר",
                  desc: "נייר חם",
                  icon: Sun,
                  preview: "bg-[#FAF8F5] border-[#E8E2D9] text-stone-900",
                },
                {
                  id: "dark" as const,
                  label: "כהה",
                  desc: "Dark Mode",
                  icon: Moon,
                  preview: "bg-[#181614] border-[#332F2B] text-stone-100",
                },
                {
                  id: "sepia" as const,
                  label: "מצב ספר (E-Ink)",
                  desc: "קריאה נעימה לעין",
                  icon: BookOpen,
                  preview: "bg-[#F3EAD8] border-[#D8C5A3] text-[#2B2118]",
                },
              ].map((t) => {
                const Icon = t.icon;
                const active = settings.theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => update("theme", t.id)}
                    className={`rounded-2xl border p-3 text-right transition cursor-pointer flex flex-col gap-2 ${
                      active
                        ? "border-amber-600 ring-2 ring-amber-500/30"
                        : "border-[#E8E2D9] hover:border-amber-300"
                    }`}
                  >
                    <div
                      className={`h-8 rounded-lg border flex items-center justify-center ${t.preview}`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-stone-900">
                        {t.label}
                      </p>
                      <p className="text-[10px] text-stone-500">{t.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Accent Color */}
          <div className="space-y-2.5">
            <label className="text-xs font-bold text-stone-800 flex items-center gap-1.5">
              <Palette className="w-4 h-4 text-amber-700" />
              צבע הדגשה ראשי
            </label>
            <div className="grid grid-cols-4 gap-2">
              {[
                { id: "amber" as const, label: "ענבר", swatch: "bg-[#B45309]" },
                {
                  id: "emerald" as const,
                  label: "אזמרגד",
                  swatch: "bg-[#047857]",
                },
                {
                  id: "indigo" as const,
                  label: "אינדיגו",
                  swatch: "bg-[#4338CA]",
                },
                { id: "rose" as const, label: "בורדו", swatch: "bg-[#BE123C]" },
              ].map((c) => {
                const active = settings.accent === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => update("accent", c.id)}
                    className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                      active
                        ? "border-stone-900 bg-[#FAF8F5] text-stone-900"
                        : "border-[#E8E2D9] text-stone-600 hover:bg-stone-50"
                    }`}
                  >
                    <span
                      className={`w-3.5 h-3.5 rounded-full ${c.swatch} shrink-0`}
                    />
                    {c.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Hebrew Font Family */}
          <div className="space-y-2.5">
            <label className="text-xs font-bold text-stone-800 flex items-center gap-1.5">
              <Type className="w-4 h-4 text-amber-700" />
              גופן עברי ראשי
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: "rubik" as const, label: "עגול ונעים (Rubik)" },
                { id: "assistant" as const, label: "נקי (Assistant)" },
                { id: "serif" as const, label: "ספרותי (Frank Ruhl)" },
              ].map((f) => {
                const active = (settings.bodyFont || "rubik") === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => update("bodyFont", f.id)}
                    className={`py-2 px-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                      active
                        ? "bg-stone-900 text-white border-stone-900"
                        : "border-[#E8E2D9] text-stone-700 hover:bg-stone-50"
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Font Size */}
          <div className="space-y-2.5">
            <label className="text-xs font-bold text-stone-800 flex items-center gap-1.5">
              <Type className="w-4 h-4 text-amber-700" />
              גודל טקסט
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: "normal" as const, label: "רגיל (100%)" },
                { id: "large" as const, label: "גדול (108%)" },
                { id: "xlarge" as const, label: "גדול מאוד (116%)" },
              ].map((f) => {
                const active = settings.fontSize === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => update("fontSize", f.id)}
                    className={`py-2 px-3 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                      active
                        ? "bg-stone-900 text-white border-stone-900"
                        : "border-[#E8E2D9] text-stone-700 hover:bg-stone-50"
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Heading Style & Layout Density */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-bold text-stone-800 block">
                סגנון כותרות ספרים
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: "serif" as const, label: "ספרותי" },
                  { id: "sans" as const, label: "מודרני" },
                ].map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => update("headingFont", h.id)}
                    className={`py-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                      settings.headingFont === h.id
                        ? "bg-stone-900 text-white border-stone-900"
                        : "border-[#E8E2D9] text-stone-700 hover:bg-stone-50"
                    }`}
                  >
                    {h.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-stone-800 flex items-center gap-1">
                <LayoutGrid className="w-3.5 h-3.5 text-amber-700" />
                צפיפות כרטיסים
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: "comfortable" as const, label: "מרווח" },
                  { id: "compact" as const, label: "צפוף" },
                ].map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => update("density", d.id)}
                    className={`py-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                      settings.density === d.id
                        ? "bg-stone-900 text-white border-stone-900"
                        : "border-[#E8E2D9] text-stone-700 hover:bg-stone-50"
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-[#E8E2D9] px-5 pt-3.5 safe-bottom-lg flex items-center justify-between bg-white shrink-0">
          <button
            type="button"
            onClick={() => onChange(DEFAULT_APP_SETTINGS)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-500 hover:text-stone-800 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            אפס לברירת מחדל
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-sm font-bold cursor-pointer"
          >
            סיום
          </button>
        </div>
      </div>
    </div>
  );
}
