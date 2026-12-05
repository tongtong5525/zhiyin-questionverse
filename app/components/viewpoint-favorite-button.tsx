"use client";

import { useEffect, useState } from "react";
import {
  isViewpointFavorite,
  toggleViewpointFavorite,
  VIEWPOINT_FAVORITES_EVENT,
  viewpointFavoritesStorageKey,
} from "@/lib/viewpoint-favorites";

export function ViewpointFavoriteButton({
  question,
  questionId,
  viewpointId,
  title,
  compact = false,
  appearance = "dark",
}: {
  question: string;
  questionId?: string;
  viewpointId: string;
  title?: string;
  compact?: boolean;
  appearance?: "dark" | "light";
}) {
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    const key = viewpointFavoritesStorageKey(question, questionId);
    const sync = () => {
      setSaved(isViewpointFavorite(question, questionId, viewpointId));
    };
    const handleStorage = (event: StorageEvent) => {
      if (!event.key || event.key === key) sync();
    };
    const handleLocal = (event: Event) => {
      const detail = (event as CustomEvent<{ key?: string }>).detail;
      if (!detail?.key || detail.key === key) sync();
    };

    sync();
    window.addEventListener("storage", handleStorage);
    window.addEventListener(VIEWPOINT_FAVORITES_EVENT, handleLocal);
    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener(VIEWPOINT_FAVORITES_EVENT, handleLocal);
    };
  }, [question, questionId, viewpointId]);

  function toggle() {
    setError("");
    try {
      const nextSaved = toggleViewpointFavorite(
        question,
        questionId,
        viewpointId,
      );
      setSaved(nextSaved);
      setAnnouncement(
        nextSaved
          ? "已收藏这个观点，可在我的收藏中查看"
          : "已取消收藏这个观点",
      );
    } catch {
      setError("浏览器存储不可用，暂时无法收藏。");
    }
  }

  return (
    <span className="viewpoint-favorite-control">
      <button
        className={[
          "viewpoint-favorite-button",
          compact ? "is-compact" : "",
          appearance === "light" ? "is-light" : "",
          saved ? "is-saved" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        type="button"
        aria-pressed={saved}
        aria-label={`${saved ? "取消收藏" : "收藏"}观点${
          title?.trim() ? `：${title.trim()}` : ""
        }`}
        title={error || undefined}
        onClick={toggle}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3.8l2.55 5.17 5.7.83-4.13 4.02.98 5.68L12 16.82 6.9 19.5l.98-5.68L3.75 9.8l5.7-.83L12 3.8Z" />
        </svg>
        <span>
          {saved
            ? compact
              ? "已收藏"
              : "已收藏观点"
            : compact
              ? "收藏"
              : "收藏观点"}
        </span>
      </button>
      {error && <span className="viewpoint-favorite-error">{error}</span>}
      <span className="sr-only" aria-live="polite">
        {announcement}
      </span>
    </span>
  );
}
