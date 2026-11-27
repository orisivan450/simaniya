import { NextRequest, NextResponse } from "next/server";
import { dbGet } from "@/lib/db";
import { buildSessionCookie, verifyPassword } from "@/lib/auth";
import { mapUser } from "@/lib/recommendations";

export async function POST(request: NextRequest) {
  const body = (await request.json()) as {
    email?: string;
    password?: string;
  };

  const email = body.email?.trim().toLowerCase() || "";
  const password = body.password || "";

  if (!email || !password) {
    return NextResponse.json(
      { error: "יש להזין אימייל וסיסמה" },
      { status: 400 }
    );
  }

  const rawUser = await dbGet<
    Parameters<typeof mapUser>[0] & { password_hash: string | null }
  >("SELECT * FROM users WHERE LOWER(email) = ?", [email]);

  if (!rawUser || !verifyPassword(password, rawUser.password_hash)) {
    return NextResponse.json(
      { error: "אימייל או סיסמה שגויים" },
      { status: 401 }
    );
  }

  const response = NextResponse.json({ user: mapUser(rawUser) });
  response.cookies.set(buildSessionCookie(rawUser.id));
  return response;
}
