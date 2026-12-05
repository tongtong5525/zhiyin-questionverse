"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { appendJourneyQuestion } from "@/lib/journey-query";
import { normalizeQuestionText } from "@/lib/question-identity";

const quickSearches = [
  "AI 会取代教师吗",
  "教育公平",
  "个性化学习",
];

export function QuestionSearch({ labelId }: { labelId?: string }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function openQuestion(value: string) {
    const normalized = normalizeQuestionText(value);

    if (!normalized) {
      setMessage("先写下一个你真正想探索的问题。");
      return;
    }

    setPending(true);
    setMessage("正在确认当前问题身份…");
    try {
      const response = await fetch("/api/questions/resolve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ q: normalized }),
        cache: "no-store",
      });
      const payload = (await response.json()) as
        | {
            ok: true;
            questionId: string;
            title: string;
          }
        | {
            ok: false;
            error?: { message?: string };
          };

      if (!payload.ok) {
        throw new Error(
          payload.error?.message || "暂时无法确认当前问题。",
        );
      }

      router.push(
        appendJourneyQuestion(
          "/explore",
          payload.title,
          payload.questionId,
        ),
      );
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "暂时无法确认当前问题，请稍后重试。",
      );
    } finally {
      setPending(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pending) void openQuestion(query);
  }

  return (
    <div className="search-shell">
      <form className="question-search" onSubmit={handleSubmit}>
        <span className="search-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <circle cx="11" cy="11" r="6.5" />
            <path d="m16 16 4 4" />
          </svg>
        </span>
        <label className="question-search-label" htmlFor="question-search">
          问题
        </label>
        <input
          id="question-search"
          aria-labelledby={labelId}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setMessage("");
          }}
          disabled={pending}
          placeholder="搜索一个问题，或写下一个困惑……"
          autoComplete="off"
        />
        <button
          className="search-submit btn"
          type="submit"
          aria-label="进入探索"
          aria-busy={pending}
          disabled={pending}
        >
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <circle cx="8.5" cy="8.5" r="4.5" />
            <path d="m12 12 4 4" />
          </svg>
        </button>
        <p className="sr-only" role="status" aria-live="polite">
          {message}
        </p>
      </form>

      <div className="quick-searches" aria-label="推荐搜索">
        <span>试试：</span>
        {quickSearches.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => {
              setQuery(item);
              setMessage("");
            }}
          >
            {item}
          </button>
        ))}
      </div>

      {message && (
        <div className="search-message" role="status">
          <span>{message}</span>
        </div>
      )}
    </div>
  );
}
