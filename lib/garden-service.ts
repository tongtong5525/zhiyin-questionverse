import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  GardenApiError,
  GardenExploration,
} from "./garden-types";
import {
  findOrCreateQuestion,
  validateStoredQuestion,
} from "./question-service";

type GardenRow = {
  id: string;
  question_id: string;
  question_title: string;
  completed_at: string;
  growth_triggered_at: string | null;
};

const gardenColumns =
  "id,question_id,question_title,completed_at,growth_triggered_at";

export class GardenServiceError extends Error {
  code: GardenApiError["code"];

  constructor(code: GardenApiError["code"], message: string) {
    super(message);
    this.name = "GardenServiceError";
    this.code = code;
  }
}

function sortedRows(rows: GardenRow[]) {
  return [...rows].sort((left, right) => {
    const time = left.completed_at.localeCompare(right.completed_at);
    return time || left.id.localeCompare(right.id);
  });
}

function toExploration(row: GardenRow, index: number): GardenExploration {
  return {
    id: row.id,
    questionId: row.question_id,
    questionTitle: row.question_title,
    completedAt: row.completed_at,
    growthTriggeredAt: row.growth_triggered_at,
    ordinal: index + 1,
  };
}

async function readRows(supabase: SupabaseClient, visitorId: string) {
  const { data, error } = await supabase
    .from("garden_explorations")
    .select(gardenColumns)
    .eq("visitor_id", visitorId)
    .order("completed_at", { ascending: true })
    .order("id", { ascending: true })
    .limit(1_000);

  if (error) {
    throw new GardenServiceError(
      "DATABASE_ERROR",
      "暂时无法读取你的庭院成长记录。",
    );
  }

  return sortedRows((data ?? []) as unknown as GardenRow[]);
}

export async function getGardenState(
  supabase: SupabaseClient,
  visitorId: string,
) {
  const rows = await readRows(supabase, visitorId);
  const { count, error } = await supabase
    .from("garden_explorations")
    .select("id", { count: "exact", head: true })
    .eq("visitor_id", visitorId);
  if (error) {
    throw new GardenServiceError(
      "DATABASE_ERROR",
      "暂时无法统计你的庭院成长次数。",
    );
  }
  const completions = rows.map(toExploration);
  return {
    completions,
    growthCount: count ?? completions.length,
    pendingGrowthCount: completions.filter(
      (completion) => !completion.growthTriggeredAt,
    ).length,
  };
}

async function findExistingRun(
  supabase: SupabaseClient,
  visitorId: string,
  runId: string,
) {
  const { data, error } = await supabase
    .from("garden_explorations")
    .select(gardenColumns)
    .eq("visitor_id", visitorId)
    .eq("run_id", runId)
    .maybeSingle();

  if (error) {
    throw new GardenServiceError(
      "DATABASE_ERROR",
      "暂时无法核对这次探索记录。",
    );
  }

  return data as GardenRow | null;
}

export async function completeGardenExploration(
  supabase: SupabaseClient,
  {
    visitorId,
    runId,
    question,
    questionId,
  }: {
    visitorId: string;
    runId: string;
    question: string;
    questionId?: string;
  },
) {
  const existing = await findExistingRun(supabase, visitorId, runId);
  if (existing) {
    const state = await getGardenState(supabase, visitorId);
    const completion = state.completions.find(
      (item) => item.id === existing.id,
    );
    if (!completion) {
      throw new GardenServiceError(
        "DATABASE_ERROR",
        "探索记录存在，但累计状态读取失败。",
      );
    }
    return { completion, created: false, growthCount: state.growthCount };
  }

  let storedQuestion;
  try {
    if (questionId) {
      const validated = await validateStoredQuestion(supabase, {
        questionId,
        q: question,
      });
      if (!validated.ok) {
        throw new GardenServiceError(
          validated.reason === "not-found"
            ? "QUESTION_NOT_FOUND"
            : "QUESTION_ID_MISMATCH",
          validated.reason === "not-found"
            ? "没有找到 questionId 对应的问题。"
            : "问题文本与 questionId 不匹配。",
        );
      }
      storedQuestion = validated.question;
    } else {
      storedQuestion = (await findOrCreateQuestion(supabase, question))
        .question;
    }
  } catch (error) {
    if (error instanceof GardenServiceError) throw error;
    throw new GardenServiceError(
      "DATABASE_ERROR",
      "暂时无法保存本次问题记录。",
    );
  }

  const { data, error } = await supabase
    .from("garden_explorations")
    .insert({
      visitor_id: visitorId,
      run_id: runId,
      question_id: storedQuestion.id,
      question_title: storedQuestion.title,
    })
    .select(gardenColumns)
    .single();

  if (error?.code === "23505") {
    const concurrent = await findExistingRun(supabase, visitorId, runId);
    if (!concurrent) {
      throw new GardenServiceError(
        "DATABASE_ERROR",
        "探索记录已写入，但暂时无法重新读取。",
      );
    }
    const state = await getGardenState(supabase, visitorId);
    const completion = state.completions.find(
      (item) => item.id === concurrent.id,
    );
    if (!completion) {
      throw new GardenServiceError(
        "DATABASE_ERROR",
        "探索记录已写入，但累计状态读取失败。",
      );
    }
    return { completion, created: false, growthCount: state.growthCount };
  }

  if (error || !data) {
    throw new GardenServiceError(
      "DATABASE_ERROR",
      "本次完整探索暂时没有保存。",
    );
  }

  const state = await getGardenState(supabase, visitorId);
  const completion = state.completions.find(
    (item) => item.id === (data as GardenRow).id,
  );
  if (!completion) {
    throw new GardenServiceError(
      "DATABASE_ERROR",
      "探索记录已保存，但累计状态读取失败。",
    );
  }

  return { completion, created: true, growthCount: state.growthCount };
}

export async function claimGardenGrowth(
  supabase: SupabaseClient,
  visitorId: string,
  completionId: string,
) {
  const now = new Date().toISOString();
  const { data: claimedRow, error: claimError } = await supabase
    .from("garden_explorations")
    .update({ growth_triggered_at: now })
    .eq("id", completionId)
    .eq("visitor_id", visitorId)
    .is("growth_triggered_at", null)
    .select(gardenColumns)
    .maybeSingle();

  if (claimError) {
    throw new GardenServiceError(
      "DATABASE_ERROR",
      "暂时无法认领这次成长动画。",
    );
  }

  const state = await getGardenState(supabase, visitorId);
  const completion = state.completions.find(
    (item) => item.id === completionId,
  );
  if (!completion) {
    throw new GardenServiceError(
      "COMPLETION_NOT_FOUND",
      "没有找到属于当前访客的这次探索记录。",
    );
  }

  return {
    completion,
    claimed: Boolean(claimedRow),
  };
}
