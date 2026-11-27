import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { dbGet, dbRun } from "@/lib/db";

export async function POST(request: NextRequest) {
  const body = (await request.json()) as {
    action: "connect" | "accept" | "decline" | "remove";
    userId: string;
    targetUserId: string;
  };

  const { action, userId, targetUserId } = body;
  if (!action || !userId || !targetUserId || userId === targetUserId) {
    return NextResponse.json({ error: "פרמטרים לא תקינים" }, { status: 400 });
  }

  const now = new Date().toISOString();

  if (action === "connect") {
    const existing = await dbGet<{
      id: string;
      requester_id: string;
      addressee_id: string;
      status: string;
    }>(
      `SELECT * FROM connections
       WHERE (requester_id = ? AND addressee_id = ?)
          OR (requester_id = ? AND addressee_id = ?)`,
      [userId, targetUserId, targetUserId, userId]
    );

    if (existing) {
      if (existing.status === "pending" && existing.addressee_id === userId) {
        await dbRun(
          "UPDATE connections SET status = 'accepted', updated_at = ? WHERE id = ?",
          [now, existing.id]
        );
        return NextResponse.json({ status: "connected" });
      }
      if (existing.status === "declined") {
        await dbRun(
          "UPDATE connections SET requester_id = ?, addressee_id = ?, status = 'pending', updated_at = ? WHERE id = ?",
          [userId, targetUserId, now, existing.id]
        );
        return NextResponse.json({ status: "pending_sent" });
      }
      return NextResponse.json({ status: existing.status });
    }

    const id = `c_${crypto.randomUUID().slice(0, 8)}`;
    await dbRun(
      `INSERT INTO connections (id, requester_id, addressee_id, status, created_at, updated_at)
       VALUES (?, ?, ?, 'pending', ?, ?)`,
      [id, userId, targetUserId, now, now]
    );

    return NextResponse.json({ status: "pending_sent", id });
  }

  if (action === "accept") {
    await dbRun(
      `UPDATE connections SET status = 'accepted', updated_at = ?
       WHERE requester_id = ? AND addressee_id = ? AND status = 'pending'`,
      [now, targetUserId, userId]
    );
    return NextResponse.json({ status: "connected" });
  }

  if (action === "decline") {
    await dbRun(
      `DELETE FROM connections
       WHERE requester_id = ? AND addressee_id = ? AND status = 'pending'`,
      [targetUserId, userId]
    );
    return NextResponse.json({ status: "none" });
  }

  if (action === "remove") {
    await dbRun(
      `DELETE FROM connections
       WHERE (requester_id = ? AND addressee_id = ?)
          OR (requester_id = ? AND addressee_id = ?)`,
      [userId, targetUserId, targetUserId, userId]
    );
    return NextResponse.json({ status: "none" });
  }

  return NextResponse.json({ error: "פעולה לא מוכרת" }, { status: 400 });
}
