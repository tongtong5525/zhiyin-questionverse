"use client";

import Link from "next/link";
import { type CSSProperties, useEffect, useState } from "react";
import {
  loadExplorations,
  type ExplorationVisit,
} from "@/lib/exploration-client";

type PositionedVisit = ExplorationVisit & {
  x: number;
  y: number;
  size: number;
};

function positionVisits(visits: ExplorationVisit[]): PositionedVisit[] {
  const count = Math.max(visits.length, 1);

  return visits.map((visit, index) => {
    const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
    const radius = index % 2 === 0 ? 36 : 29;
    return {
      ...visit,
      x: 50 + Math.cos(angle) * radius,
      y: 50 + Math.sin(angle) * radius,
      size: [74, 62, 68, 56][index % 4],
    };
  });
}

export function JourneyMap() {
  const [visits, setVisits] = useState<PositionedVisit[] | null>(null);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setVisits(positionVisits(loadExplorations()));
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  return (
    <main className="journey-page">
      <section className="journey-hero">
        <div className="page-shell">
          <div className="cosmic-kicker">
            <span>PERSONAL CONSTELLATION</span>
            <i />
            <span>探索者档案</span>
          </div>
          <h1>
            你推开的每一扇门，
            <span>都在这里留下一颗星。</span>
          </h1>
          <p>
            这不是收藏列表，而是你的问题星图。每进入一个未知世界，
            探索轨迹就会重新连接。
          </p>
        </div>
      </section>

      <section className="page-shell journey-stage">
        {visits === null && <div className="journey-loading">正在读取星图…</div>}

        {visits?.length === 0 && (
          <div className="journey-empty">
            <div className="journey-empty-orbit" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <span className="cosmic-overline">YOUR FIRST CONSTELLATION</span>
            <h2>星图还在等待第一颗星</h2>
            <p>回到任意门大厅，选择一扇让你好奇的门。</p>
            <Link className="cosmic-button cosmic-button-primary" href="/">
              返回任意门大厅
            </Link>
          </div>
        )}

        {visits && visits.length > 0 && (
          <>
            <div className="journey-map-heading">
              <span className="cosmic-overline">
                {visits.length} 个已抵达的问题世界
              </span>
              <p>星点之间的连线表示你的访问顺序。</p>
            </div>
            <div className="journey-canvas">
              <svg viewBox="0 0 100 100" aria-hidden="true">
                {visits.slice(1).map((visit, index) => {
                  const previous = visits[index];
                  return (
                    <line
                      key={`${previous.id}-${visit.id}`}
                      x1={previous.x}
                      y1={previous.y}
                      x2={visit.x}
                      y2={visit.y}
                    />
                  );
                })}
              </svg>
              <span className="journey-core" aria-hidden="true">
                <i>知因</i>
              </span>

              {visits.map((visit, index) => (
                <Link
                  className="journey-node"
                  href={visit.href}
                  key={visit.id}
                  style={
                    {
                      "--node-x": `${visit.x}%`,
                      "--node-y": `${visit.y}%`,
                      "--node-size": `${visit.size}px`,
                      "--node-delay": `${index * -0.7}s`,
                    } as CSSProperties
                  }
                >
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <strong>{visit.question}</strong>
                  <small>{visit.eyebrow}</small>
                </Link>
              ))}
            </div>
          </>
        )}
      </section>
    </main>
  );
}
