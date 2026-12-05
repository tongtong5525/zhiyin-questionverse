import type { NextRequest } from "next/server";
import {
  fetchZhihuQuestionRecommendations,
} from "@/lib/zhihu-discovery";
import { zhihuDiscoveryFailure } from "@/lib/zhihu-discovery-http";

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q") ?? "";
  const rawCount = request.nextUrl.searchParams.get("count") ?? "5";
  const count = Number(rawCount);

  try {
    const result = await fetchZhihuQuestionRecommendations({ query, count });
    return Response.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return zhihuDiscoveryFailure(error);
  }
}
