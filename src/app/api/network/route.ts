import { NextRequest, NextResponse } from "next/server";
import { getNetworkWithSimilarity } from "@/lib/recommendations";

export async function GET(request: NextRequest) {
  const userId = request.nextUrl.searchParams.get("userId") || "u1";
  const network = await getNetworkWithSimilarity(userId);
  return NextResponse.json({ network });
}
