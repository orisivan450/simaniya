import { NextRequest, NextResponse } from "next/server";
import { dbGet, dbRun } from "@/lib/db";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id: postId } = await context.params;
  const { userId } = (await request.json()) as { userId: string };
  if (!userId) {
    return NextResponse.json({ error: "חסר מזהה משתמש" }, { status: 400 });
  }

  const existing = await dbGet<{ post_id: string }>(
    "SELECT post_id FROM post_likes WHERE post_id = ? AND user_id = ?",
    [postId, userId]
  );

  if (existing) {
    await dbRun("DELETE FROM post_likes WHERE post_id = ? AND user_id = ?", [
      postId,
      userId,
    ]);
    return NextResponse.json({ liked: false });
  }

  await dbRun(
    "INSERT INTO post_likes (post_id, user_id, created_at) VALUES (?, ?, ?)",
    [postId, userId, new Date().toISOString()]
  );

  return NextResponse.json({ liked: true });
}
