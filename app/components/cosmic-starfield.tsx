"use client";

import { useEffect, useRef } from "react";

type Star = {
  x: number;
  y: number;
  radius: number;
  alpha: number;
  speed: number;
  phase: number;
  depth: number;
};

export function CosmicStarfield() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const parent = canvas?.parentElement;
    if (!canvas || !parent) {
      return;
    }

    const context = canvas.getContext("2d");
    if (!context) {
      return;
    }
    const canvasNode = canvas;
    const parentNode = parent;
    const drawingContext = context;

    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let stars: Star[] = [];
    let frame = 0;
    let pointerX = 0;
    let pointerY = 0;
    let targetX = 0;
    let targetY = 0;

    function build() {
      const rect = parentNode.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      canvasNode.width = Math.floor(width * dpr);
      canvasNode.height = Math.floor(height * dpr);
      canvasNode.style.width = `${width}px`;
      canvasNode.style.height = `${height}px`;

      const count = width < 700 ? 105 : 220;
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * width * dpr,
        y: Math.random() * height * dpr,
        radius: (Math.random() * 1.1 + 0.25) * dpr,
        alpha: Math.random() * 0.52 + 0.16,
        speed: (Math.random() * 0.17 + 0.02) * dpr,
        phase: Math.random() * Math.PI * 2,
        depth: Math.random() * 0.82 + 0.18,
      }));
    }

    function paint(time: number) {
      drawingContext.clearRect(0, 0, canvasNode.width, canvasNode.height);
      pointerX += (targetX - pointerX) * 0.045;
      pointerY += (targetY - pointerY) * 0.045;

      for (const star of stars) {
        if (!reduceMotion) {
          star.y += star.speed * 0.38;
          if (star.y > height * dpr + 3) {
            star.y = -3;
            star.x = Math.random() * width * dpr;
          }
        }

        const twinkle =
          star.alpha *
          (0.55 + 0.45 * Math.sin(time / 1450 + star.phase));
        drawingContext.beginPath();
        drawingContext.arc(
          star.x + pointerX * star.depth * 22 * dpr,
          star.y + pointerY * star.depth * 22 * dpr,
          star.radius,
          0,
          Math.PI * 2,
        );
        drawingContext.fillStyle = `rgba(255,248,232,${twinkle.toFixed(3)})`;
        drawingContext.fill();
      }

      if (!reduceMotion) {
        frame = window.requestAnimationFrame(paint);
      }
    }

    function handlePointerMove(event: PointerEvent) {
      targetX = event.clientX / window.innerWidth - 0.5;
      targetY = event.clientY / window.innerHeight - 0.5;
    }

    const observer = new ResizeObserver(build);
    observer.observe(parentNode);
    window.addEventListener("pointermove", handlePointerMove, {
      passive: true,
    });
    build();
    paint(0);

    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("pointermove", handlePointerMove);
    };
  }, []);

  return <canvas ref={canvasRef} className="cosmic-starfield" aria-hidden="true" />;
}
