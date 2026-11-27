import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { dbRun } from "@/lib/db";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id: postId } = await context.params;
  const { userId, content } = (await request.json()) as {
    userId: string;
    content: string;
  };

  if (!userId || !content?.trim()) {
    return NextResponse.json({ error: "תגובה ריקה" }, { status: 400 });
  }

  const id = `cm_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();

  await dbRun(
    "INSERT INTO post_comments (id, post_id, user_id, content, created_at) VALUES (?, ?, ?, ?, ?)",
    [id, postId, userId, content.trim(), now]
  );

  return NextResponse.json({ id, ok: true });
}
