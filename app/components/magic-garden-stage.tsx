"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  DEFAULT_EMBEDDED_CHROME,
  EmbeddedTreaFrame,
} from "./embedded-trea-frame";
import "./magic-garden-stage.css";

export function MagicGardenStage({
  question,
  questionId,
  completionId,
  showCompletion,
}: {
  question?: string;
  questionId?: string;
  completionId?: string;
  showCompletion: boolean;
}) {
  const router = useRouter();
  const [treeReady, setTreeReady] = useState(false);
  const params = new URLSearchParams();
  if (!showCompletion) params.set("garden", "1");
  if (question) params.set("q", question);
  if (questionId) params.set("questionId", questionId);
  if (completionId) params.set("completionId", completionId);
  const query = params.toString();
  const source = `/trea/magic-garden-runtime/index.html${
    query ? `?${query}` : ""
  }`;

  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      const data = event.data as
        | { type?: string; href?: string }
        | undefined;
      if (data?.type === "zhiyin:garden-tree-ready") {
        setTreeReady(true);
        return;
      }
      if (
        data?.type !== "zhiyin:garden-navigate" ||
        (data.href !== "/" && data.href !== "/me")
      ) {
        return;
      }
      router.push(data.href);
    }

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [router]);

  const chromeSelectors = useMemo(
    () =>
      showCompletion && treeReady
        ? [...DEFAULT_EMBEDDED_CHROME, "#growBtn"]
        : undefined,
    [showCompletion, treeReady],
  );

  return (
    <main className="magic-garden-page">
      <EmbeddedTreaFrame
        className="magic-garden-frame"
        src={source}
        title={
          question
            ? `魔法庭院 · ${question}`
            : "魔法庭院 · 个人探索成长树"
        }
        allow="fullscreen"
        loading="eager"
        chromeSelectors={chromeSelectors}
      />
      {showCompletion && treeReady && (
        <nav
          className="magic-garden-complete-actions"
          aria-label="探索完成后的页面入口"
        >
          <Link href="/" target="_top">
            返回首页
          </Link>
          <Link className="is-primary" href="/me" target="_top">
            进入我的页面
          </Link>
        </nav>
      )}
    </main>
  );
}
