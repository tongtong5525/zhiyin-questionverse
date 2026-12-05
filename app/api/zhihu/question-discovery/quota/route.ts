import { getQuestionDiscoveryQuota } from "@/lib/zhihu-discovery";
import { zhihuDiscoveryFailure } from "@/lib/zhihu-discovery-http";

export async function GET() {
  try {
    const result = await getQuestionDiscoveryQuota();
    return Response.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return zhihuDiscoveryFailure(error);
  }
}
