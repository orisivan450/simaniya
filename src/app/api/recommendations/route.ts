import { NextRequest, NextResponse } from "next/server";
import { getHybridRecommendations } from "@/lib/recommendations";

export async function GET(request: NextRequest) {
  const userId = request.nextUrl.searchParams.get("userId") || "u1";
  const filter = request.nextUrl.searchParams.get("filter") || "all";

  let recommendations = await getHybridRecommendations(userId);

  if (filter === "new") {
    recommendations = recommendations.filter((r) => r.book.isNewRelease);
  } else if (filter === "friends") {
    recommendations = recommendations.filter(
      (r) => r.likedByFriends.length > 0 || r.recommendedForFriends.length > 0
    );
  }

  return NextResponse.json({ recommendations });
}
