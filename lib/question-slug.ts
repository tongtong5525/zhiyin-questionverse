import { createHash } from "node:crypto";
import { questionIdentityKey } from "./question-identity";

export function liveQuestionSlug(question: string) {
  const key = questionIdentityKey(question);
  return `live-${createHash("sha256").update(key).digest("hex").slice(0, 16)}`;
}
