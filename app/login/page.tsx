import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import {
  ZHIHU_OAUTH_SESSION_COOKIE,
  getZhihuOAuthSession,
  isZhihuOAuthConfigured,
} from "@/lib/zhihu-oauth-service";
import { Brand } from "@/app/components/brand";
import "./login.css";

export const metadata: Metadata = {
  title: "知乎登录",
  description: "使用知乎账号连接知因，并继续你的问题探索。",
};

type LoginPageProps = {
  searchParams: Promise<{
    error?: string | string[];
  }>;
};

const errorMessages: Record<string, string> = {
  access_denied: "你取消了知乎授权，当前仍可继续匿名探索。",
  authorization_failed: "知乎授权没有完成，请重新尝试。",
  database_error: "登录会话暂时无法保存，请稍后再试。",
  database_unavailable: "登录服务尚未就绪，请稍后再试。",
  invalid_state: "授权请求校验失败，请重新发起登录。",
  missing_attempt: "登录请求已失效，请从本页重新开始。",
  missing_code: "知乎没有返回授权码，请重新尝试。",
  not_configured: "知乎登录正在配置中，当前匿名探索仍可正常使用。",
  profile_failed: "暂时无法读取知乎账号资料，请重新尝试。",
  session_failed: "登录成功但会话保存失败，请稍后重试。",
  token_exchange_failed: "知乎授权凭证交换失败，请重新尝试。",
  unknown_attempt: "这次登录请求已经失效或重复使用，请重新开始。",
};

type LoginContentProps = {
  searchParams: LoginPageProps["searchParams"];
  configured: boolean;
};

async function LoginContent({ searchParams, configured }: LoginContentProps) {
  const params = await searchParams;
  const errorParam = Array.isArray(params.error)
    ? params.error[0]
    : params.error;
  const error = errorParam ? errorMessages[errorParam] : "";
  const cookieStore = await cookies();
  const session = await getZhihuOAuthSession(
    cookieStore.get(ZHIHU_OAUTH_SESSION_COOKIE)?.value,
  );
  const authenticated = session.ok && session.authenticated;
  return (
    <section className="login-panel" aria-labelledby="login-title">
        <Brand compact />
        <p className="login-kicker">CONNECT WITH ZHIHU</p>
        <h1 id="login-title">让探索记录属于你</h1>
        <p className="login-lead">
          使用知乎账号登录后，知因可以显示你的昵称与头像。OAuth
          凭证只保存在服务端，浏览器仅持有知因自己的随机会话标识。
        </p>

        {authenticated ? (
          <p className="login-connected" role="status">
            已连接知乎账号：{session.profile.fullname}
          </p>
        ) : error ? (
          <p className="login-notice" role="status">
            {error}
          </p>
        ) : null}

        {authenticated ? (
          <Link className="login-primary" href="/me">
            进入我的观测站
            <span aria-hidden="true">→</span>
          </Link>
        ) : configured ? (
          <Link
            className="login-primary"
            href="/api/auth/zhihu/start?returnTo=/me"
          >
            使用知乎账号继续
            <span aria-hidden="true">→</span>
          </Link>
        ) : (
          <span className="login-primary is-disabled" aria-disabled="true">
            知乎登录正在配置中
          </span>
        )}

        <ul className="login-boundaries">
          <li>只请求授权用户的基础公开资料</li>
          <li>不会把知乎 Token 写入浏览器存储</li>
          <li>退出登录会撤销知因侧会话</li>
        </ul>

        <div className="login-actions">
          <Link href="/">返回首页，继续匿名探索</Link>
          <Link href="/explore">直接搜索问题</Link>
        </div>
    </section>
  );
}

function LoginFallback() {
  return (
    <section className="login-panel" aria-label="正在加载知乎登录">
      <Brand compact />
      <p className="login-kicker">CONNECT WITH ZHIHU</p>
      <h1>让探索记录属于你</h1>
      <p className="login-lead">正在检查知乎登录状态...</p>
    </section>
  );
}

export default function LoginPage({ searchParams }: LoginPageProps) {
  const configured = isZhihuOAuthConfigured();
  return (
    <main className="login-page">
      <div className="login-orbit login-orbit-one" aria-hidden="true" />
      <div className="login-orbit login-orbit-two" aria-hidden="true" />
      <Suspense fallback={<LoginFallback />}>
        <LoginContent searchParams={searchParams} configured={configured} />
      </Suspense>
    </main>
  );
}
