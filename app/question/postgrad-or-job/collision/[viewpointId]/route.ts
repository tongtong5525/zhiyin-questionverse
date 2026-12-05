import type { NextRequest } from "next/server";
import { redirectLegacyQuestion } from "@/lib/legacy-question-route";

export function GET(request: NextRequest) {
  return redirectLegacyQuestion(
    request,
    "/question/postgrad-or-job/collision",
  );
}
