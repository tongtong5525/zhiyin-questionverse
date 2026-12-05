import type { NextRequest } from "next/server";
import { fetchZhihuQuestionAnswers } from "@/lib/zhihu-discovery";
import { zhihuDiscoveryFailure } from "@/lib/zhihu-discovery-http";

export async function GET(request: NextRequest) {
  const questionUrl = request.nextUrl.searchParams.get("questionUrl") ?? "";
  const offset = Number(request.nextUrl.searchParams.get("offset") ?? "0");
  const limit = Number(request.nextUrl.searchParams.get("limit") ?? "10");

  try {
    const result = await fetchZhihuQuestionAnswers({
      questionUrl,
      offset,
      limit,
    });
    return Response.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return zhihuDiscoveryFailure(error);
  }
}
