"use client";

import { useEffect, useState } from "react";
import {
  announceFollowChange,
  loadFollows,
  setFollow,
  setFollowWithIdentity,
} from "@/lib/follow-client";
import { FOLLOW_CHANGE_EVENT } from "@/lib/follow-types";

type FavoriteButtonProps = {
  questionSlug: string;
  questionId?: string;
  compact?: boolean;
};

export function FavoriteButton({
  questionSlug,
  questionId,
  compact = false,
}: FavoriteButtonProps) {
  const [isFollowing, setIsFollowing] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    let active = true;

    async function sync() {
      try {
        const follows = await loadFollows();
        if (active) {
          setIsFollowing(follows.some((item) => item.slug === questionSlug));
          setLoadError("");
        }
      } catch (error) {
        if (active) {
          setLoadError(
            error instanceof Error ? error.message : "关注服务暂不可用。",
          );
        }
      }
    }

    sync();
    window.addEventListener(FOLLOW_CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);

    return () => {
      window.removeEventListener(FOLLOW_CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
      active = false;
    };
  }, [questionSlug]);

  async function toggleFollow() {
    setIsPending(true);
    setLoadError("");
    try {
      const shouldFollow = !isFollowing;
      const follows = questionId
        ? await setFollowWithIdentity(
            questionSlug,
            questionId,
            shouldFollow,
          )
        : await setFollow(questionSlug, shouldFollow);
      const followed = follows.some((item) => item.slug === questionSlug);
      setIsFollowing(followed);
      setAnnouncement(followed ? "已关注，后续可查看问题变化" : "已取消关注");
      announceFollowChange();
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "关注操作失败，请稍后重试。",
      );
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div className={compact ? "favorite-wrap compact" : "favorite-wrap"}>
      <button
        className={isFollowing ? "favorite-button is-following" : "favorite-button"}
        type="button"
        aria-pressed={isFollowing}
        disabled={isPending}
        onClick={toggleFollow}
        title={loadError || undefined}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 4.8c-4-4.7-10 .4-7.3 4.4L12 17l7.3-7.8C22 5.2 16 .1 12 4.8Z" />
        </svg>
        {isPending
          ? "保存中…"
          : isFollowing
            ? "已关注"
            : compact
              ? "关注"
              : "关注这个问题"}
      </button>
      {loadError && <span className="favorite-error">{loadError}</span>}
      <span className="sr-only" aria-live="polite">
        {announcement}
      </span>
    </div>
  );
}
