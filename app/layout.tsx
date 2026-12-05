import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Brand } from "./components/brand";
import { JourneyTransitionDirector } from "./components/journey-transition-director";
import { SiteHeader } from "./components/site-header";
import "./globals.css";
import "./deep-journey.css";
import "./topic-world.css";
import "./knowledge-home.css";
import "./glass-system.css";

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  ),
  title: {
    default: "知因 · 问题探索树",
    template: "%s｜知因",
  },
  icons: {
    icon: "/brand/zhiyin-orb-mark.png",
  },
  other: {
    "page-type": "software",
    "site-kind": "software",
  },
  openGraph: {
    title: "知因 · 问题探索殿堂",
    description: "从一个问题出发，沿真实讨论、观点与来源持续探索。",
    type: "website",
    images: ["/celestial/knowledge-tree.png"],
  },
  twitter: {
    card: "summary_large_image",
    title: "知因 · 问题探索殿堂",
    description: "从一个问题出发，沿真实讨论、观点与来源持续探索。",
    images: ["/celestial/knowledge-tree.png"],
  },
  description:
    "沿一个问题追问它的来处与变化：拆解概念、比较观点、验证证据，并持续追踪新的讨论。",
};

export const viewport: Viewport = {
  themeColor: "#f7f6fd",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN" data-type="software" data-radius="soft">
      <body>
        <Suspense fallback={null}>
          <JourneyTransitionDirector />
        </Suspense>
        <Suspense fallback={<div className="site-header-spacer" />}>
          <SiteHeader />
        </Suspense>
        {children}
        <footer className="site-footer closing">
          <div className="site-footer-inner">
            <Brand compact />
            <p>沿着一个问题，追问它的来处与变化。</p>
            <div>
              <span>知乎黑客松 S3 · AI × 知识与探索</span>
              <span>产品演示版本 · 2026</span>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
