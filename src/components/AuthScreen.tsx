"use client";

import { useState } from "react";
import type { User } from "@/lib/types";
import {
  BookMarked,
  Mail,
  Lock,
  User as UserIcon,
  Sparkles,
  Users,
  Compass,
  Loader2,
  ArrowLeft,
} from "lucide-react";

interface AuthScreenProps {
  onAuthenticated: (user: User) => void;
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<"register" | "login">("register");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loadingTarget, setLoadingTarget] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isBusy = loadingTarget !== null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoadingTarget("submit");
    try {
      const endpoint =
        mode === "register" ? "/api/auth/register" : "/api/auth/login";
      const payload =
        mode === "register" ? { name, email, password } : { email, password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { user?: User; error?: string };

      if (!res.ok || !data.user) {
        setError(data.error || "אירעה שגיאה, נסה שוב");
        return;
      }

      onAuthenticated(data.user);
    } catch {
      setError("שגיאת תקשורת, נסה שוב");
    } finally {
      setLoadingTarget(null);
    }
  }

  async function handleDemoLogin(demoEmail: string) {
    setError(null);
    setLoadingTarget(demoEmail);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: demoEmail, password: "123456" }),
      });
      const data = (await res.json()) as { user?: User; error?: string };
      if (res.ok && data.user) {
        onAuthenticated(data.user);
      } else {
        setError(data.error || "לא ניתן להתחבר לחשבון ההדגמה");
      }
    } finally {
      setLoadingTarget(null);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-4">
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 rounded-3xl overflow-hidden bg-white border border-[#E8E2D9] shadow-xl">
        {/* Right side (RTL): Literary Brand Story */}
        <div className="bg-gradient-to-br from-stone-900 via-stone-800 to-amber-950 text-white p-8 md:p-10 flex flex-col justify-between gap-8">
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <img
                src="/simaniya-logo.png"
                alt="סימנייה"
                className="w-12 h-12 rounded-2xl object-cover shadow-md ring-1 ring-white/20"
              />
              <div>
                <h1 className="font-serif font-bold text-2xl leading-none">
                  סימנייה
                </h1>
                <p className="text-xs text-amber-200/80 mt-0.5">
                  הרשת החברתית לקוראי ספרים בישראל
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <h2 className="font-serif font-bold text-3xl leading-snug">
                גלה את הספר הבא שלך לפי הטעם שלך ושל החברים שלך
              </h2>
              <p className="text-sm text-stone-300 leading-relaxed">
                הירשם עם אימייל, בחר 3–5 ספרים שכבר קראת, ותן לאלגוריתם ההיברידי שלנו לחבר אותך לספרים חדשים בשוק ולקוראים בעלי טעם זהה לשלך.
              </p>
            </div>

            <div className="space-y-3 pt-2">
              {[
                {
                  icon: Sparkles,
                  text: "המלצות מותאמות אישית מספרים חדשים ומהמדף שלך",
                },
                {
                  icon: Users,
                  text: "חיבורים (Connect) ומדד דמיון טעם אמיתי עם חברים",
                },
                {
                  icon: Compass,
                  text: "מאגר עשיר של ספרים בעברית ורבי-מכר + חיפוש חי",
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.text}
                    className="flex items-center gap-2.5 text-xs text-stone-200"
                  >
                    <span className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center shrink-0 text-amber-300">
                      <Icon className="w-4 h-4" />
                    </span>
                    <span>{item.text}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <p className="text-[11px] text-stone-400">
            טיפ: במשתמש חדש תתבקש לבחור לפחות 3 ספרים (מומלץ 5) כדי לכייל את אלגוריתם ההמלצות הראשוני שלך.
          </p>
        </div>

        {/* Left side (RTL): Auth Form */}
        <div className="p-8 md:p-10 flex flex-col justify-center space-y-6">
          {/* Tabs */}
          <div className="grid grid-cols-2 rounded-2xl bg-[#FAF8F5] border border-[#E8E2D9] p-1">
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError(null);
              }}
              className={`py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                mode === "register"
                  ? "bg-white text-stone-900 shadow-xs"
                  : "text-stone-500 hover:text-stone-800"
              }`}
            >
              הרשמה חדשה
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
              }}
              className={`py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                mode === "login"
                  ? "bg-white text-stone-900 shadow-xs"
                  : "text-stone-500 hover:text-stone-800"
              }`}
            >
              התחברות
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "register" && (
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-stone-700">
                  שם מלא
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="למשל: יעל כהן"
                    className="w-full rounded-xl border border-[#E8E2D9] bg-[#FAF8F5] pr-10 pl-3 py-2.5 text-sm focus:outline-none focus:border-amber-600 focus:bg-white"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-stone-700">
                כתובת אימייל
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  dir="ltr"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full rounded-xl border border-[#E8E2D9] bg-[#FAF8F5] pr-10 pl-3 py-2.5 text-sm text-left focus:outline-none focus:border-amber-600 focus:bg-white"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-stone-700">
                סיסמה
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  dir="ltr"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="לפחות 6 תווים"
                  className="w-full rounded-xl border border-[#E8E2D9] bg-[#FAF8F5] pr-10 pl-3 py-2.5 text-sm text-left focus:outline-none focus:border-amber-600 focus:bg-white"
                />
              </div>
            </div>

            {error && (
              <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={isBusy}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-sm font-bold shadow-sm disabled:opacity-50 transition cursor-pointer"
            >
              {loadingTarget === "submit" ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ArrowLeft className="w-4 h-4" />
              )}
              {loadingTarget === "submit"
                ? mode === "register"
                  ? "יוצר חשבון..."
                  : "מתחבר..."
                : mode === "register"
                  ? "צור חשבון ובחר ספרים שאהבת"
                  : "התחבר לסימנייה"}
            </button>
          </form>

          {/* Divider + Demo Account Shortcut */}
          <div className="pt-4 border-t border-[#F0EBE3] space-y-2.5">
            <p className="text-[11px] text-center text-stone-500">
              או התחבר מיד לאחד מחשבונות ההדגמה (סיסמה: <code className="font-mono">123456</code>):
            </p>
            <div className="grid grid-cols-2 gap-2">
              {[
                { email: "ori@simaniya.co.il", label: "אורי לוי (דמו)" },
                { email: "noa@simaniya.co.il", label: "נועה כהן (דמו)" },
              ].map((demo) => {
                const isThisLoading = loadingTarget === demo.email;
                return (
                  <button
                    key={demo.email}
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleDemoLogin(demo.email)}
                    className={`inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                      isThisLoading
                        ? "border-amber-600 bg-amber-50 text-amber-900 ring-2 ring-amber-500/30 scale-[0.98]"
                        : "border-[#E8E2D9] bg-[#FAF8F5] hover:bg-amber-50 text-stone-700 disabled:opacity-50"
                    }`}
                  >
                    {isThisLoading && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-700" />
                    )}
                    {isThisLoading ? "מתחבר..." : demo.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
