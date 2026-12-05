const trailingPunctuation = /[\s，,、；;：:.。!?！？…·]+$/u;

export function normalizeQuestionText(value?: string | null) {
  const normalized = (value ?? "")
    .normalize("NFKC")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return normalized.replace(trailingPunctuation, "").trim();
}

export function questionIdentityKey(value?: string | null) {
  return normalizeQuestionText(value).toLocaleLowerCase("zh-CN");
}

export function isQuestionId(value?: string | null): value is string {
  return Boolean(
    value &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        value.trim(),
      ),
  );
}

export function questionStorageIdentity(
  question?: string | null,
  questionId?: string | null,
) {
  if (isQuestionId(questionId)) return questionId!.trim().toLowerCase();
  return `question:${questionIdentityKey(question)}`;
}

export function questionStorageKey(
  prefix: string,
  question?: string | null,
  questionId?: string | null,
) {
  const identity = isQuestionId(questionId)
    ? `id:${questionId!.trim().toLowerCase()}`
    : `q:${questionIdentityKey(question)}`;
  return `${prefix}:${identity}`;
}

export function readSearchParam(value?: string | string[]) {
  const first = Array.isArray(value) ? value[0] : value;
  return first?.trim() || undefined;
}

export type QuestionNavigationContext = {
  q?: string;
  questionId?: string;
};

export function readQuestionNavigationContext(params: {
  q?: string | string[];
  questionId?: string | string[];
}): QuestionNavigationContext {
  const q = normalizeQuestionText(readSearchParam(params.q)) || undefined;
  const rawQuestionId = readSearchParam(params.questionId);
  return {
    q,
    questionId: isQuestionId(rawQuestionId) ? rawQuestionId : undefined,
  };
}
