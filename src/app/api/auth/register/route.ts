import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { dbGet, dbRun } from "@/lib/db";
import { buildSessionCookie, hashPassword } from "@/lib/auth";
import { mapUser } from "@/lib/recommendations";

const AVATAR_COLORS = [
  "bg-amber-700",
  "bg-emerald-700",
  "bg-sky-700",
  "bg-rose-700",
  "bg-indigo-700",
  "bg-teal-700",
  "bg-purple-700",
];

function computeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`;
  }
  return name.trim().slice(0, 2) || "קו";
}

export async function POST(request: NextRequest) {
  const body = (await request.json()) as {
    name?: string;
    email?: string;
    password?: string;
    bio?: string;
  };

  const name = body.name?.trim() || "";
  const email = body.email?.trim().toLowerCase() || "";
  const password = body.password || "";
  const bio = body.bio?.trim() || "קורא/ת חדש/ה בסימנייה.";

  if (name.length < 2) {
    return NextResponse.json(
      { error: "יש להזין שם מלא (לפחות 2 תווים)" },
      { status: 400 }
    );
  }
  if (!email.includes("@") || !email.includes(".")) {
    return NextResponse.json(
      { error: "כתובת אימייל לא תקינה" },
      { status: 400 }
    );
  }
  if (password.length < 6) {
    return NextResponse.json(
      { error: "הסיסמה חייבת להכיל לפחות 6 תווים" },
      { status: 400 }
    );
  }

  const existing = await dbGet<{ id: string }>(
    "SELECT id FROM users WHERE LOWER(email) = ?",
    [email]
  );
  if (existing) {
    return NextResponse.json(
      { error: "כבר קיים חשבון עם כתובת האימייל הזו" },
      { status: 409 }
    );
  }

  const id = `u_${crypto.randomUUID().slice(0, 8)}`;
  const emailPrefix = email
    .split("@")[0]
    .replace(/[^a-zA-Z0-9_]/g, "")
    .slice(0, 14);
  const handle = `@${emailPrefix || "reader"}_${id.slice(-3)}`;
  const avatarColor =
    AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
  const avatarInitials = computeInitials(name);
  const passwordHash = hashPassword(password);
  const now = new Date().toISOString();

  await dbRun(
    `INSERT INTO users (
      id, name, handle, email, password_hash, onboarding_completed,
      avatar_color, avatar_initials, bio, favorite_genres, reading_goal, created_at
    ) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, '[]', 20, ?)`,
    [
      id,
      name,
      handle,
      email,
      passwordHash,
      avatarColor,
      avatarInitials,
      bio,
      now,
    ]
  );

  const rawUser = await dbGet<Parameters<typeof mapUser>[0]>(
    "SELECT * FROM users WHERE id = ?",
    [id]
  );

  const response = NextResponse.json({ user: mapUser(rawUser!) });
  response.cookies.set(buildSessionCookie(id));
  return response;
}
