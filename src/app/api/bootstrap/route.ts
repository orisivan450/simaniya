import { NextRequest, NextResponse } from "next/server";
import { dbAll, dbGet } from "@/lib/db";
import { computeTasteDNA, mapUser } from "@/lib/recommendations";

export async function GET(request: NextRequest) {
  const userId = request.nextUrl.searchParams.get("userId") || "u1";

  const rawUsers = await dbAll<Parameters<typeof mapUser>[0]>(
    "SELECT * FROM users ORDER BY id ASC"
  );
  const users = rawUsers.map(mapUser);
  const currentUser = users.find((u) => u.id === userId) ?? users[0];

  const [pendingRow, connectedRow, tasteDNA] = await Promise.all([
    dbGet<{ count: number }>(
      "SELECT COUNT(*) as count FROM connections WHERE addressee_id = ? AND status = 'pending'",
      [currentUser.id]
    ),
    dbGet<{ count: number }>(
      "SELECT COUNT(*) as count FROM connections WHERE (requester_id = ? OR addressee_id = ?) AND status = 'accepted'",
      [currentUser.id, currentUser.id]
    ),
    computeTasteDNA(currentUser.id),
  ]);

  return NextResponse.json({
    currentUser,
    users,
    pendingRequestsCount: Number(pendingRow?.count ?? 0),
    connectedCount: Number(connectedRow?.count ?? 0),
    tasteDNA,
  });
}
