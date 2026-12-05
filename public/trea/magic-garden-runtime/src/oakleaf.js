import * as THREE from 'three';

export const OAK_GREENS = [
  [0.07, 0.17, 0.055],
  [0.10, 0.23, 0.075],
  [0.13, 0.29, 0.095],
  [0.18, 0.35, 0.12],
  [0.25, 0.41, 0.15],
  [0.11, 0.21, 0.065],
];

export const OAK_HIGHLIGHTS = [
  [0.36, 0.42, 0.16],
  [0.48, 0.49, 0.2],
  [0.6, 0.54, 0.24],
];

const MAGIC = [
  [0.52, 0.62, 1.0],
  [0.82, 0.9, 1.0],
  [1.0, 0.82, 0.48],
];

/**
 * 用粒子生成一片带深裂与波浪叶缘的橡树叶。
 * 叶片沿 forward 方向生长，normal 决定叶面朝向。
 */
export function emitOakLeaf(
  emit,
  {
    center,
    normal,
    forward,
    length = 0.5,
    width = 0.34,
    rng,
    count = 40,
    magicChance = 0.006,
  }
) {
  const n = normal.clone().normalize();

  let u = forward.clone().addScaledVector(n, -forward.dot(n));
  if (u.lengthSq() < 1e-5) {
    u = new THREE.Vector3(rng() - 0.5, 0.4, rng() - 0.5).cross(n);
  }
  if (u.lengthSq() < 1e-5) u.set(0, 1, 0);
  u.normalize();

  const v = new THREE.Vector3().crossVectors(n, u).normalize();

  const roll = rng();
  const base =
    roll < 0.05
      ? OAK_HIGHLIGHTS[Math.floor(rng() * OAK_HIGHLIGHTS.length)]
      : OAK_GREENS[Math.floor(rng() * OAK_GREENS.length)];
  const baseVariation = 0.82 + rng() * 0.38;

  // 叶柄
  for (let i = 0; i < 5; i += 1) {
    const t = -0.12 + i * 0.032;
    const point = center.clone().addScaledVector(u, t * length);
    emit(point.x, point.y, point.z, [0.31, 0.22, 0.11], 0.011 + rng() * 0.006);
  }

  for (let i = 0; i < count; i += 1) {
    const t = 0.05 + Math.pow(rng(), 0.9) * 0.93;

    // 4~5 组深裂叶缘：横向包络在裂片处鼓起、在缺刻处收窄。
    const taper = Math.pow(Math.sin(Math.PI * t), 0.56);
    const lobes = 0.42 + 0.58 * Math.abs(Math.sin(t * Math.PI * 4.6 + 0.35));
    const halfWidth = Math.max(0.003, width * 0.5 * taper * lobes);

    const across = (rng() * 2 - 1) * halfWidth;
    const cup = across / halfWidth;
    const lift =
      (rng() - 0.5) * 0.012 + 0.018 * length * cup * cup * (0.5 + rng() * 0.5);

    const x = center.x + u.x * t * length + v.x * across + n.x * lift;
    const y = center.y + u.y * t * length + v.y * across + n.y * lift;
    const z = center.z + u.z * t * length + v.z * across + n.z * lift;

    const edge = Math.abs(cup) > 0.72;
    let color;

    if (rng() < magicChance) {
      color = MAGIC[Math.floor(rng() * MAGIC.length)];
    } else if (edge && rng() < 0.12) {
      color = OAK_HIGHLIGHTS[Math.floor(rng() * OAK_HIGHLIGHTS.length)];
    } else {
      color = base;
    }

    const bright = baseVariation * (0.8 + rng() * 0.42) * (edge ? 1.14 : 1);
    const size = (0.028 + rng() * 0.02) * (edge ? 1.08 : 0.92);

    emit(x, y, z, [color[0] * bright, color[1] * bright, color[2] * bright], size);
  }
}
