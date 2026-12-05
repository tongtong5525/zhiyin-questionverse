import * as THREE from 'three';

/** Deterministic pseudo-random generator so the tree has a stable, hand-tuned silhouette. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const randRange = (rng, min, max) => min + rng() * (max - min);

export function createGlowTexture({ r = 210, g = 225, b = 255 } = {}) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, `rgba(${r}, ${g}, ${b}, 0.95)`);
  grad.addColorStop(0.12, `rgba(${r}, ${g}, ${b}, 0.62)`);
  grad.addColorStop(0.3, `rgba(${r}, ${g}, ${b}, 0.24)`);
  grad.addColorStop(0.58, `rgba(${r}, ${g}, ${b}, 0.06)`);
  grad.addColorStop(1.0, `rgba(${r}, ${g}, ${b}, 0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Painterly nebula wisps rendered once to a transparent canvas.
 * Used on large additive planes far behind the tree.
 */
export function createNebulaTexture(seed = 17) {
  const size = 768;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(seed);

  ctx.globalCompositeOperation = 'lighter';
  const palette = [
    [92, 64, 190],
    [54, 86, 200],
    [128, 64, 168],
    [38, 58, 130],
    [150, 100, 190],
  ];

  for (let i = 0; i < 90; i += 1) {
    const cx = size * (0.12 + rng() * 0.76);
    const cy = size * (0.12 + rng() * 0.56);
    const radius = size * (0.04 + rng() * 0.18);
    const color = palette[Math.floor(rng() * palette.length)];
    const alpha = 0.018 + rng() * 0.05;

    const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    gradient.addColorStop(0, `rgba(${color[0]}, ${color[1]}, ${color[2]}, ${alpha})`);
    gradient.addColorStop(0.55, `rgba(${color[0]}, ${color[1]}, ${color[2]}, ${alpha * 0.45})`);
    gradient.addColorStop(1, `rgba(${color[0]}, ${color[1]}, ${color[2]}, 0)`);
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createRingTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.translate(size / 2, size / 2);
  ctx.strokeStyle = 'rgba(255, 235, 200, 0.9)';
  ctx.lineWidth = 2.5;
  ctx.shadowColor = 'rgba(255, 218, 160, 0.95)';
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.36, 0, Math.PI * 2);
  ctx.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * A ring of hand-drawn rune-like glyphs. Drawn to canvas once and used as an
 * additive plane on the ground, slowly rotating around the tree.
 */
export function createRuneTexture({ count = 30, radius = 0.78, inner = false } = {}) {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;
  const rng = mulberry32(inner ? 9137 : 4471);
  const R = (size / 2) * radius;

  ctx.translate(cx, cy);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.03;
    const glyphR = R + (rng() - 0.5) * 12;
    const glyphSize = inner ? 10 : 15;

    ctx.save();
    ctx.rotate(angle);
    ctx.translate(glyphR, 0);
    ctx.rotate(Math.PI / 2);

    const gold = rng() > 0.34;
    ctx.strokeStyle = gold
      ? `rgba(255, 223, 176, ${0.55 + rng() * 0.35})`
      : `rgba(163, 190, 255, ${0.4 + rng() * 0.3})`;
    ctx.shadowColor = gold ? 'rgba(255, 214, 155, 0.85)' : 'rgba(120, 160, 255, 0.8)';
    ctx.shadowBlur = inner ? 3 : 6;
    ctx.lineWidth = inner ? 1.1 : 1.6;

    const strokes = 2 + Math.floor(rng() * 3);
    for (let s = 0; s < strokes; s += 1) {
      ctx.beginPath();
      const x1 = (rng() - 0.5) * glyphSize * 1.1;
      const y1 = (rng() - 0.5) * glyphSize * 1.6;
      const x2 = (rng() - 0.5) * glyphSize * 1.1;
      const y2 = (rng() - 0.5) * glyphSize * 1.6;
      ctx.moveTo(x1, y1);
      if (rng() > 0.5) {
        ctx.lineTo((x1 + x2) * 0.5, y2);
        ctx.lineTo(x2, y1);
      } else {
        ctx.lineTo(x2, y2);
      }
      ctx.stroke();
    }

    if (rng() > 0.55) {
      ctx.beginPath();
      ctx.arc(0, 0, glyphSize * 0.42, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    if (!inner && i % 3 === 0) {
      const dotAngle = angle + Math.PI / count;
      ctx.save();
      ctx.rotate(dotAngle);
      ctx.fillStyle = `rgba(255, 226, 178, ${0.35 + rng() * 0.3})`;
      ctx.shadowColor = 'rgba(255, 214, 155, 0.9)';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(R + 34, 0, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export const smoothstep = (min, max, value) => {
  const x = clamp((value - min) / (max - min), 0, 1);
  return x * x * (3 - 2 * x);
};
