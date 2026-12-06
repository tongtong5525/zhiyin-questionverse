"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { ZhihuOAuthSession } from "@/lib/zhihu-oauth-types";

type SessionState =
  | { status: "loading" }
  | { status: "anonymous" }
  | {
      status: "authenticated";
      profile: Extract<
        ZhihuOAuthSession,
        { ok: true; authenticated: true }
      >["profile"];
    };

export function ZhihuAccountControl() {
  const router = useRouter();
  const [session, setSession] = useState<SessionState>({ status: "loading" });
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/auth/zhihu/session", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const payload = (await response.json()) as ZhihuOAuthSession;
        if (payload.ok && payload.authenticated) {
          setSession({ status: "authenticated", profile: payload.profile });
        } else {
          setSession({ status: "anonymous" });
        }
      })
      .catch((error) => {
        if ((error as Error).name !== "AbortError") {
          setSession({ status: "anonymous" });
        }
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [menuOpen]);

  async function logout() {
    setLoggingOut(true);
    try {
      const response = await fetch("/api/auth/zhihu/logout", {
        method: "POST",
        cache: "no-store",
      });
      if (!response.ok) throw new Error("logout failed");
      router.push("/");
      router.refresh();
    } catch {
      setLoggingOut(false);
    }
  }

  if (session.status === "loading") {
    return <span className="zhihu-account-skeleton" aria-hidden="true" />;
  }

  if (session.status === "anonymous") {
    return (
      <Link
        className="zhihu-login-link"
        href="/login"
        aria-label="使用知乎账号登录"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="8" r="3.1" />
          <path d="M5.5 19c.8-3.4 3-5.2 6.5-5.2s5.7 1.8 6.5 5.2" />
        </svg>
        <span>知乎登录</span>
      </Link>
    );
  }

  const { profile } = session;
  return (
    <div className="zhihu-account-control" ref={containerRef}>
      <button
        type="button"
        className="header-profile zhihu-account-button"
        aria-label={`${profile.fullname}，打开知乎账号菜单`}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((open) => !open)}
      >
        <span
          className={
            profile.avatarUrl
              ? "zhihu-account-avatar has-image"
              : "zhihu-account-avatar"
          }
          style={
            profile.avatarUrl
              ? { backgroundImage: `url("${profile.avatarUrl}")` }
              : undefined
          }
          aria-hidden="true"
        >
          {profile.avatarUrl ? null : profile.fullname.slice(0, 1)}
        </span>
      </button>

      {menuOpen && (
        <div className="zhihu-account-popover" role="menu">
          <div className="zhihu-account-summary">
            <span
              className={
                profile.avatarUrl
                  ? "zhihu-account-avatar has-image"
                  : "zhihu-account-avatar"
              }
              style={
                profile.avatarUrl
                  ? { backgroundImage: `url("${profile.avatarUrl}")` }
                  : undefined
              }
              aria-hidden="true"
            >
              {profile.avatarUrl ? null : profile.fullname.slice(0, 1)}
            </span>
            <div>
              <strong>{profile.fullname}</strong>
              <span>{profile.headline || "知乎账号已连接"}</span>
            </div>
          </div>
          <Link href="/me" role="menuitem" onClick={() => setMenuOpen(false)}>
            进入我的观测站
          </Link>
          <button
            type="button"
            role="menuitem"
            onClick={logout}
            disabled={loggingOut}
          >
            {loggingOut ? "正在退出..." : "退出知乎登录"}
          </button>
        </div>
      )}
    </div>
  );
}
