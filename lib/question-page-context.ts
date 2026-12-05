import "server-only";

import {
  isQuestionId,
  normalizeQuestionText,
} from "./question-identity";
import {
  findOrCreateQuestion,
  findStoredQuestion,
  type StoredQuestion,
  validateStoredQuestion,
} from "./question-service";
import { getSupabaseAdmin } from "./supabase-admin";

export type QuestionIdentityError = {
  code: "QUESTION_NOT_FOUND" | "QUESTION_ID_MISMATCH" | "DATABASE_UNAVAILABLE";
  message: string;
};

export type ResolvedQuestionPage = {
  question?: StoredQuestion;
  q?: string;
  questionId?: string;
  error?: QuestionIdentityError;
};

export async function resolveQuestionPageContext({
  q: rawQ,
  questionId: rawQuestionId,
  slug,
  expectedSlug,
  createWhenNoId = false,
}: {
  q?: string;
  questionId?: string;
  slug?: string;
  expectedSlug?: string;
  createWhenNoId?: boolean;
}): Promise<ResolvedQuestionPage> {
  const q = normalizeQuestionText(rawQ) || undefined;
  const questionId = rawQuestionId?.trim() || undefined;

  if (questionId && !isQuestionId(questionId)) {
    return {
      q,
      error: {
        code: "QUESTION_ID_MISMATCH",
        message: "链接中的 questionId 格式无效。",
      },
    };
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return {
      q,
      questionId,
      error: {
        code: "DATABASE_UNAVAILABLE",
        message: "Supabase 服务端配置不可用，暂时无法校验问题身份。",
      },
    };
  }

  try {
    if (questionId) {
      const validated = await validateStoredQuestion(supabase, {
        questionId,
        q,
        slug: expectedSlug ?? slug,
      });
      if (!validated.ok) {
        return {
          q,
          questionId,
          error: {
            code:
              validated.reason === "not-found"
                ? "QUESTION_NOT_FOUND"
                : "QUESTION_ID_MISMATCH",
            message:
              validated.reason === "not-found"
                ? "没有找到 questionId 对应的已发布问题。"
                : "当前问题文本或 slug 与 questionId 不一致。",
          },
        };
      }
      return {
        question: validated.question,
        q: validated.question.title,
        questionId: validated.question.id,
      };
    }

    const existing = await findStoredQuestion(supabase, { q, slug });
    if (existing) {
      if (expectedSlug && existing.slug !== expectedSlug) {
        return {
          q,
          questionId: existing.id,
          error: {
            code: "QUESTION_ID_MISMATCH",
            message: "当前问题与这个兼容入口对应的固定展厅不一致。",
          },
        };
      }
      return {
        question: existing,
        q: existing.title,
        questionId: existing.id,
      };
    }

    if (q && createWhenNoId) {
      const created = await findOrCreateQuestion(supabase, q);
      if (expectedSlug && created.question.slug !== expectedSlug) {
        return {
          q,
          questionId: created.question.id,
          error: {
            code: "QUESTION_ID_MISMATCH",
            message: "当前问题与这个兼容入口对应的固定展厅不一致。",
          },
        };
      }
      return {
        question: created.question,
        q: created.question.title,
        questionId: created.question.id,
      };
    }

    return { q, questionId };
  } catch {
    return {
      q,
      questionId,
      error: {
        code: "DATABASE_UNAVAILABLE",
        message: "暂时无法读取问题身份，请稍后重试。",
      },
    };
  }
}
