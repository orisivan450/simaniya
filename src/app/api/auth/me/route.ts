import { NextResponse } from "next/server";
import { dbGet } from "@/lib/db";
import { getSessionUserId } from "@/lib/auth";
import { mapUser } from "@/lib/recommendations";

export async function GET() {
  const sessionUserId = await getSessionUserId();

  if (!sessionUserId) {
    return NextResponse.json({ user: null });
  }

  const rawUser = await dbGet<Parameters<typeof mapUser>[0]>(
    "SELECT * FROM users WHERE id = ?",
    [sessionUserId]
  );

  if (!rawUser) {
    return NextResponse.json({ user: null });
  }

  return NextResponse.json({ user: mapUser(rawUser) });
}
