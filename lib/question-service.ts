import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  isQuestionId,
  normalizeQuestionText,
  questionIdentityKey,
} from "./question-identity";
import { liveQuestionSlug } from "./question-slug";

export type StoredQuestion = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  last_checked_at: string | null;
};

type QuestionReference = {
  q?: string;
  questionId?: string;
  slug?: string;
};

const questionColumns = "id,slug,title,summary,last_checked_at";

function normalizedTitleMatches(
  row: Pick<StoredQuestion, "title">,
  question: string,
) {
  return questionIdentityKey(row.title) === questionIdentityKey(question);
}

async function allQuestions(supabase: SupabaseClient) {
  const { data, error } = await supabase
    .from("questions")
    .select(questionColumns)
    .eq("status", "published")
    .order("updated_at", { ascending: false })
    .limit(1_000);

  if (error) {
    throw new Error("无法读取问题索引。");
  }

  return (data ?? []) as StoredQuestion[];
}

export async function findStoredQuestion(
  supabase: SupabaseClient,
  reference: QuestionReference,
): Promise<StoredQuestion | null> {
  if (isQuestionId(reference.questionId)) {
    const { data, error } = await supabase
      .from("questions")
      .select(questionColumns)
      .eq("id", reference.questionId!.trim())
      .eq("status", "published")
      .maybeSingle();

    if (error) {
      throw new Error("无法读取 questionId 对应的问题。");
    }
    if (data) return data as StoredQuestion;
  }

  const question = normalizeQuestionText(reference.q);
  if (question) {
    const { data: deterministicMatch, error: deterministicError } =
      await supabase
        .from("questions")
        .select(questionColumns)
        .eq("slug", liveQuestionSlug(question))
        .eq("status", "published")
        .maybeSingle();

    if (deterministicError) {
      throw new Error("无法读取规范化问题记录。");
    }
    if (
      deterministicMatch &&
      normalizedTitleMatches(deterministicMatch, question)
    ) {
      return deterministicMatch as StoredQuestion;
    }

    const match = (await allQuestions(supabase)).find((row) =>
      normalizedTitleMatches(row, question),
    );
    if (match) return match;
  }

  const slug = reference.slug?.trim();
  if (slug) {
    const { data, error } = await supabase
      .from("questions")
      .select(questionColumns)
      .eq("slug", slug)
      .eq("status", "published")
      .maybeSingle();

    if (error) {
      throw new Error("无法读取问题记录。");
    }
    if (data) return data as StoredQuestion;
  }

  return null;
}

export async function validateStoredQuestion(
  supabase: SupabaseClient,
  {
    questionId,
    q,
    slug,
  }: {
    questionId: string;
    q?: string;
    slug?: string;
  },
): Promise<
  | { ok: true; question: StoredQuestion }
  | { ok: false; reason: "not-found" | "mismatch" }
> {
  const question = await findStoredQuestion(supabase, { questionId });
  if (!question) {
    return { ok: false, reason: "not-found" };
  }
  if (
    q &&
    !normalizedTitleMatches(question, normalizeQuestionText(q))
  ) {
    return { ok: false, reason: "mismatch" };
  }
  if (slug && question.slug !== slug) {
    return { ok: false, reason: "mismatch" };
  }
  return { ok: true, question };
}

export async function findOrCreateQuestion(
  supabase: SupabaseClient,
  question: string,
): Promise<{ question: StoredQuestion; created: boolean }> {
  const normalized = normalizeQuestionText(question);
  if (!normalized) {
    throw new Error("问题文本为空。");
  }

  const existing = await findStoredQuestion(supabase, { q: normalized });
  if (existing) {
    return { question: existing, created: false };
  }

  const slug = liveQuestionSlug(normalized);
  const { data, error } = await supabase
    .from("questions")
    .insert({
      slug,
      title: normalized,
      summary:
        "由知乎实时搜索整理的来源展厅。观点归纳需经过来源校验后才能发布。",
      category: "实时来源 · 用户探索",
      status: "published",
    })
    .select(questionColumns)
    .single();

  if (!error && data) {
    return { question: data as StoredQuestion, created: true };
  }

  if (error?.code === "23505") {
    const { data: concurrent, error: concurrentError } = await supabase
      .from("questions")
      .select(questionColumns)
      .eq("slug", slug)
      .eq("status", "published")
      .single();

    if (!concurrentError && concurrent) {
      return { question: concurrent as StoredQuestion, created: false };
    }
  }

  throw new Error("暂时无法创建问题记录。");
}
