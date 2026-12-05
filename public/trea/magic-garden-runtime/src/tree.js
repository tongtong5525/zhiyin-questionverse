import * as THREE from 'three';
import { createParticleMaterial } from './particles.js';
import { emitOakLeaf, OAK_GREENS, OAK_HIGHLIGHTS } from './oakleaf.js';
import { mulberry32, randRange, createGlowTexture } from './utils.js';

const BARK = {
  crevice: [0.075, 0.05, 0.035],
  dark: [0.145, 0.09, 0.06],
  mid: [0.24, 0.15, 0.09],
  warm: [0.34, 0.22, 0.13],
  light: [0.46, 0.33, 0.2],
  gray: [0.29, 0.24, 0.19],
  twig: [0.46, 0.33, 0.17],
};

const MAGIC = {
  gold: [1.0, 0.8, 0.46],
  blue: [0.55, 0.64, 1.0],
  white: [0.84, 0.9, 1.0],
};

/**
 * 生成橡树骨架：短而粗的树干、向外舒展的主枝、层层分叉的次级枝，
 * 末端形成宽阔而不规则的树冠。
 */
function buildSkeleton(rng) {
  const branches = [];
  const tips = [];
  const up = new THREE.Vector3(0, 1, 0);

  function grow(start, dir, length, radius, level, parent, parentT) {
    const segments = level === 0 ? 12 : level === 1 ? 7 : 4;
    const points = [start.clone()];
    let point = start.clone();
    let direction = dir.clone().normalize();

    for (let i = 0; i < segments; i += 1) {
      const axis = new THREE.Vector3(
        rng() * 2 - 1,
        (rng() - 0.5) * 0.5,
        rng() * 2 - 1
      ).normalize();

      const bend = level === 0 ? 0.1 : level === 1 ? 0.26 : 0.42;
      direction.applyAxisAngle(axis, (rng() - 0.5) * bend).normalize();

      if (direction.y < -0.16) {
        direction.y = -0.16 + rng() * 0.08;
        direction.normalize();
      }

      point = point
        .clone()
        .addScaledVector(direction, (length / segments) * (0.86 + rng() * 0.28));
      points.push(point.clone());
    }

    const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.5);
    curve.updateArcLengths();

    const branch = { curve, radius, level, parent, parentT, length };
    branches.push(branch);

    if (level >= 5) {
      tips.push({
        pos: curve.getPoint(1),
        dir: curve.getTangent(1).normalize(),
        branch,
      });
      return;
    }

    const counts = [6, 3, 2, 2, 2];
    let count = counts[level];
    if (level === 2 && rng() > 0.62) count += 1;

    const childLengths = [2.35, 1.65, 1.2, 0.82, 0.54];
    const tStart = level === 0 ? 0.48 : 0.4;
    const baseAzimuth = rng() * Math.PI * 2;

    for (let i = 0; i < count; i += 1) {
      const t = THREE.MathUtils.lerp(
        tStart,
        0.982,
        (i + 0.35 + rng() * 0.4) / count
      );
      const anchor = curve.getPointAt(t);
      const tangent = curve.getTangentAt(t).normalize();

      const normal = new THREE.Vector3().crossVectors(
        tangent,
        Math.abs(tangent.y) > 0.92 ? new THREE.Vector3(1, 0, 0) : up
      );
      if (normal.lengthSq() < 1e-5) normal.set(1, 0, 0);
      normal.normalize();
      const binormal = new THREE.Vector3().crossVectors(tangent, normal).normalize();

      const azimuth =
        baseAzimuth + (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.9;
      const tilt = (level === 0 ? 0.8 : 0.78) + rng() * 0.3;

      const childDir = new THREE.Vector3()
        .addScaledVector(tangent, Math.cos(tilt))
        .addScaledVector(normal, Math.sin(tilt) * Math.cos(azimuth))
        .addScaledVector(binormal, Math.sin(tilt) * Math.sin(azimuth));
      childDir.y += level === 0 ? 0.3 : 0.2;
      childDir.normalize();

      const childLength = childLengths[level] * (0.78 + rng() * 0.42);
      const childRadius = radius * (level === 0 ? 0.4 : 0.5);

      grow(anchor, childDir, childLength, childRadius, level + 1, branch, t);
    }

    // 橡树需要一条向上的主导枝，避免树冠过于扁平。
    if (level === 0) {
      const t = 0.84;
      const anchor = curve.getPointAt(t);
      const leaderDir = curve.getTangentAt(t).normalize();
      leaderDir.y += 0.4;
      leaderDir.normalize();
      grow(anchor, leaderDir, 2.5, radius * 0.46, 1, branch, t);
    }
  }

  grow(
    new THREE.Vector3(0, 0.08, 0),
    new THREE.Vector3(0.03, 1, 0.02),
    2.5,
    0.66,
    0,
    null,
    0
  );

  return { branches, tips };
}

function pickBarkColor(rng, level, ridge) {
  const roll = rng();

  if (roll < 0.008) return MAGIC.gold;
  if (roll < 0.014) return MAGIC.blue;
  if (roll < 0.017) return MAGIC.white;

  let base;
  if (level === 0) {
    base = roll < 0.46 ? BARK.dark : roll < 0.72 ? BARK.mid : roll < 0.88 ? BARK.warm : roll < 0.95 ? BARK.crevice : BARK.gray;
  } else if (level === 1) {
    base = roll < 0.3 ? BARK.mid : roll < 0.62 ? BARK.warm : roll < 0.82 ? BARK.dark : BARK.light;
  } else if (level === 2) {
    base = roll < 0.36 ? BARK.warm : roll < 0.68 ? BARK.mid : roll < 0.86 ? BARK.twig : BARK.light;
  } else {
    base = roll < 0.4 ? BARK.twig : roll < 0.7 ? BARK.light : roll < 0.88 ? BARK.warm : BARK.mid;
  }

  const shade = 0.62 + ridge * 0.42 + rng() * 0.18;
  return [base[0] * shade, base[1] * shade, base[2] * shade];
}

function pushParticle(store, x, y, z, color, size, rng) {
  store.positions.push(x, Math.max(0.035, y), z);
  store.colors.push(color[0], color[1], color[2]);
  store.sizes.push(size);
  store.phases.push(rng());
  store.seeds.push(0.35 + rng() * 0.8);
}

function createStore() {
  return {
    positions: [],
    colors: [],
    sizes: [],
    phases: [],
    seeds: [],
  };
}

function buildPoints(store, material) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(store.positions, 3)
  );
  geometry.setAttribute('aColor', new THREE.Float32BufferAttribute(store.colors, 3));
  geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(store.sizes, 1));
  geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(store.phases, 1));
  geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(store.seeds, 1));

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 5;
  return points;
}

export function createTree({ timeUniform, viewUniform, seed = 20261120 }) {
  const rng = mulberry32(seed);
  const group = new THREE.Group();

  const { branches, tips } = buildSkeleton(rng);

  branches.forEach((branch) => {
    branch.samples = branch.curve.getSpacedPoints(56);
  });

  // ------------------------------------------------------------------
  // 木质部分：树干、主枝、次级枝、细枝
  // ------------------------------------------------------------------
  const woodStore = createStore();
  const woodCounts = [4200, 540, 175, 68, 30, 15];
  const woodSizes = [0.09, 0.06, 0.042, 0.031, 0.024, 0.018];

  branches.forEach((branch) => {
    const count = Math.round(
      woodCounts[branch.level] * (0.82 + rng() * 0.36)
    );

    for (let i = 0; i < count; i += 1) {
      const t = rng();
      const point = branch.curve.getPointAt(t);
      const tangent = branch.curve.getTangentAt(t).normalize();

      let normal = new THREE.Vector3().crossVectors(
        tangent,
        Math.abs(tangent.y) > 0.94 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)
      );
      if (normal.lengthSq() < 1e-5) normal.set(1, 0, 0);
      normal.normalize();
      const binormal = new THREE.Vector3().crossVectors(tangent, normal).normalize();

      const angle = rng() * Math.PI * 2;
      const ridge = 0.5 + 0.5 * Math.sin(angle * 6.2 + t * 9.0 + branch.level * 1.7);
      const taper = 1 - t * 0.52;

      // 树皮沟壑：一部分粒子贴近表面，形成纵向起伏。
      const surface = rng() < (branch.level === 0 ? 0.62 : 0.5);
      const radial = surface
        ? branch.radius * taper * (0.76 + ridge * 0.28)
        : branch.radius * taper * Math.pow(rng(), 0.7) * 0.72;

      const x = point.x + (normal.x * Math.cos(angle) + binormal.x * Math.sin(angle)) * radial;
      const y = point.y + (normal.y * Math.cos(angle) + binormal.y * Math.sin(angle)) * radial;
      const z = point.z + (normal.z * Math.cos(angle) + binormal.z * Math.sin(angle)) * radial;

      let size =
        woodSizes[branch.level] *
        (branch.level === 0 ? 0.55 + rng() * 0.8 : 0.6 + rng() * 0.75) *
        (surface ? 1 : 0.8);

      let color = pickBarkColor(rng, branch.level, ridge);

      // 少量较大的深色树皮片，让粗壮树干有真实的粗糙起伏。
      if (branch.level === 0 && surface && rng() < 0.08) {
        size *= 1.55;
        color = [
          BARK.crevice[0] * 0.9,
          BARK.crevice[1] * 0.9,
          BARK.crevice[2] * 0.9,
        ];
      }

      pushParticle(woodStore, x, y, z, color, size, rng);
    }
  });

  // 树根向石台外扩散，增加落地感。
  const rootCurves = [];
  const rootCount = 7;
  for (let i = 0; i < rootCount; i += 1) {
    const angle = (i / rootCount) * Math.PI * 2 + randRange(rng, -0.25, 0.25);
    const reach = randRange(rng, 1.15, 1.85);
    const points = [
      new THREE.Vector3(0, 0.18, 0),
      new THREE.Vector3(Math.cos(angle) * reach * 0.32, 0.12, Math.sin(angle) * reach * 0.32),
      new THREE.Vector3(Math.cos(angle) * reach * 0.68, 0.06, Math.sin(angle) * reach * 0.68),
      new THREE.Vector3(Math.cos(angle) * reach, 0.035, Math.sin(angle) * reach),
    ];
    const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.5);
    rootCurves.push(curve);

    for (let j = 0; j < 70; j += 1) {
      const t = rng();
      const point = curve.getPointAt(t);
      const spread = 0.05 * (1 - t * 0.6);
      const x = point.x + (rng() - 0.5) * spread * 2;
      const y = point.y + rng() * 0.035;
      const z = point.z + (rng() - 0.5) * spread * 2;
      const color = rng() < 0.16 ? MAGIC.gold : pickBarkColor(rng, 1, 0.4 + rng() * 0.6);
      pushParticle(
        woodStore,
        x,
        y,
        z,
        color,
        0.018 + rng() * 0.032,
        rng
      );
    }
  }

  const woodMaterial = createParticleMaterial({
    timeUniform,
    viewUniform,
    opacity: 1.2,
    sizeScale: 1.08,
    blending: THREE.NormalBlending,
    natural: true,
  });
  const woodPoints = buildPoints(woodStore, woodMaterial);
  woodPoints.renderOrder = 6;
  group.add(woodPoints);

  // ------------------------------------------------------------------
  // 叶片部分：末端成簇的橡树叶 + 树冠外缘的细小叶尘
  // ------------------------------------------------------------------
  const leafStore = createStore();
  const emitLeafParticle = (x, y, z, color, size) => {
    pushParticle(leafStore, x, y, z, color, size, rng);
  };

  const addLeafCluster = (tip, amount = 3) => {
    for (let i = 0; i < amount; i += 1) {
      const outward = tip.dir
        .clone()
        .multiplyScalar(0.9)
        .add(new THREE.Vector3(rng() - 0.5, 0.35 + rng() * 0.5, rng() - 0.5))
        .normalize();

      const forward = tip.dir
        .clone()
        .add(new THREE.Vector3(rng() - 0.5, rng() * 0.4, rng() - 0.5))
        .normalize();

      const center = tip.pos
        .clone()
        .add(
          new THREE.Vector3(
            (rng() - 0.5) * 0.18,
            (rng() - 0.5) * 0.14,
            (rng() - 0.5) * 0.18
          )
        );

      emitOakLeaf(emitLeafParticle, {
        center,
        normal: outward,
        forward,
        length: 0.56 + rng() * 0.2,
        width: 0.36 + rng() * 0.12,
        rng,
        count: 44,
      });
    }
  };

  // 成团的树冠叶簇，让橡树真正拥有厚实、饱满的叶冠体积。
  const addFoliageClump = (center, radius, density = 130) => {
    for (let i = 0; i < density; i += 1) {
      const theta = rng() * Math.PI * 2;
      const vertical = rng() * 2 - 1;
      const ring = Math.sqrt(1 - vertical * vertical);
      const direction = new THREE.Vector3(
        ring * Math.cos(theta),
        vertical * 0.72,
        ring * Math.sin(theta)
      );

      const wobble = 0.78 + 0.22 * Math.sin(theta * 3.0 + vertical * 5.0);
      const distance = Math.pow(rng(), 0.55) * radius * wobble;

      const x = center.x + direction.x * distance;
      const y = center.y + direction.y * distance + distance * 0.18;
      const z = center.z + direction.z * distance;

      const roll = rng();
      let color;
      if (roll < 0.74) {
        color = OAK_GREENS[Math.floor(rng() * OAK_GREENS.length)];
      } else if (roll < 0.9) {
        color = OAK_HIGHLIGHTS[Math.floor(rng() * OAK_HIGHLIGHTS.length)];
      } else if (roll < 0.985) {
        color = OAK_GREENS[3];
      } else {
        color = MAGIC.gold;
      }

      // 顶部略亮、底部略暗，给叶团体积感。
      const light = 0.62 + 0.38 * Math.max(0, direction.y + 0.2);
      const bright = light * (0.78 + rng() * 0.36);

      pushParticle(
        leafStore,
        x,
        y,
        z,
        [color[0] * bright, color[1] * bright, color[2] * bright],
        0.03 + rng() * 0.028,
        rng
      );
    }
  };

  tips.forEach((tip) => {
    addFoliageClump(
      tip.pos.clone().addScaledVector(tip.dir, 0.1),
      0.62 + rng() * 0.3,
      110
    );
    addLeafCluster(tip, 2);

    // 树冠外缘留出几片更大的橡树叶，让裂叶轮廓清晰可见。
    const edgeLeafCount = rng() < 0.55 ? 2 : 1;
    for (let i = 0; i < edgeLeafCount; i += 1) {
      const normal = tip.dir
        .clone()
        .addScaledVector(new THREE.Vector3(0, 1, 0), 0.25)
        .add(
          new THREE.Vector3(
            (rng() - 0.5) * 0.7,
            (rng() - 0.5) * 0.3,
            (rng() - 0.5) * 0.7
          )
        )
        .normalize();
      const forward = tip.dir
        .clone()
        .add(
          new THREE.Vector3(
            (rng() - 0.5) * 0.4,
            (rng() - 0.5) * 0.3,
            (rng() - 0.5) * 0.4
          )
        )
        .normalize();
      const center = tip.pos
        .clone()
        .addScaledVector(tip.dir, 0.16 + rng() * 0.16);

      emitOakLeaf(emitLeafParticle, {
        center,
        normal,
        forward,
        length: 0.72 + rng() * 0.2,
        width: 0.44 + rng() * 0.12,
        rng,
        count: 48,
      });
    }
  });

  // 末级细枝中段也挂少量叶片，填补树冠内部空隙。
  branches.forEach((branch) => {
    if (branch.level !== 5 || rng() > 0.5) return;
    const t = randRange(rng, 0.5, 0.78);
    addLeafCluster(
      {
        pos: branch.curve.getPointAt(t),
        dir: branch.curve.getTangentAt(t).normalize(),
      },
      1
    );
  });

  // 在多个层级的枝条上补叶团，让树冠内部也有厚度，而不是只有外层轮廓。
  branches.forEach((branch) => {
    if (branch.level === 4 && rng() < 0.92) {
      const point = branch.curve.getPointAt(randRange(rng, 0.68, 0.92));
      addFoliageClump(point, 0.9 + rng() * 0.4, 130);
      if (rng() < 0.5) {
        addLeafCluster(
          {
            pos: point,
            dir: branch.curve.getTangentAt(0.85).normalize(),
          },
          1
        );
      }
    }

    if (branch.level === 3 && rng() < 0.9) {
      const point = branch.curve.getPointAt(randRange(rng, 0.7, 0.94));
      addFoliageClump(point, 1.0 + rng() * 0.4, 160);
    }

    if (branch.level === 2 && rng() < 0.85) {
      const point = branch.curve.getPointAt(randRange(rng, 0.68, 0.9));
      addFoliageClump(point, 1.1 + rng() * 0.4, 200);
    }
  });

  // 树冠外缘的绿色叶尘，柔化轮廓。
  const canopyBox = new THREE.Box3();
  tips.forEach((tip) => canopyBox.expandByPoint(tip.pos));
  const canopyCenter = canopyBox.getCenter(new THREE.Vector3());
  const canopySize = canopyBox.getSize(new THREE.Vector3());

  const dustCount = 380;
  for (let i = 0; i < dustCount; i += 1) {
    const theta = rng() * Math.PI * 2;
    const phi = Math.acos(randRange(rng, -0.55, 1));
    const shell = 0.82 + rng() * 0.28;
    const dir = new THREE.Vector3(
      Math.sin(phi) * Math.cos(theta),
      Math.cos(phi) * 0.8,
      Math.sin(phi) * Math.sin(theta)
    );

    const x = canopyCenter.x + dir.x * canopySize.x * 0.58 * shell;
    const y = canopyCenter.y + dir.y * canopySize.y * 0.62 * shell;
    const z = canopyCenter.z + dir.z * canopySize.z * 0.58 * shell;

    const color =
      rng() < 0.18
        ? MAGIC.gold
        : rng() < 0.5
          ? OAK_GREENS[Math.floor(rng() * OAK_GREENS.length)]
          : OAK_HIGHLIGHTS[Math.floor(rng() * OAK_HIGHLIGHTS.length)];
    const bright = 0.6 + rng() * 0.5;

    pushParticle(
      leafStore,
      x,
      y,
      z,
      [color[0] * bright, color[1] * bright, color[2] * bright],
      0.01 + rng() * 0.013,
      rng
    );
  }

  const leafMaterial = createParticleMaterial({
    timeUniform,
    viewUniform,
    opacity: 1.35,
    sizeScale: 1.12,
    blending: THREE.NormalBlending,
    natural: true,
  });
  const leafPoints = buildPoints(leafStore, leafMaterial);
  group.add(leafPoints);

  // ------------------------------------------------------------------
  // 星尘点缀：少量蓝白与香槟金粒子，保留知因原本的宇宙质感
  // ------------------------------------------------------------------
  const sparkleStore = createStore();
  const sparkleCount = 95;

  for (let i = 0; i < sparkleCount; i += 1) {
    const theta = rng() * Math.PI * 2;
    const phi = Math.acos(randRange(rng, -0.45, 1));
    const radius = randRange(rng, 0.5, 1.35);
    const dir = new THREE.Vector3(
      Math.sin(phi) * Math.cos(theta),
      Math.cos(phi),
      Math.sin(phi) * Math.sin(theta)
    );

    const base =
      rng() < 0.5
        ? MAGIC.blue
        : rng() < 0.7
          ? MAGIC.white
          : MAGIC.gold;
    const intensity = 0.55 + rng() * 0.5;

    pushParticle(
      sparkleStore,
      canopyCenter.x + dir.x * canopySize.x * radius * 0.7,
      canopyCenter.y + dir.y * canopySize.y * radius * 0.62,
      canopyCenter.z + dir.z * canopySize.z * radius * 0.7,
      [base[0] * intensity, base[1] * intensity, base[2] * intensity],
      0.014 + rng() * 0.022,
      rng
    );
  }

  const sparkleMaterial = createParticleMaterial({
    timeUniform,
    viewUniform,
    opacity: 0.42,
    sizeScale: 0.9,
  });
  const sparklePoints = buildPoints(sparkleStore, sparkleMaterial);
  sparklePoints.renderOrder = 6;
  group.add(sparklePoints);

  const particleCount =
    woodStore.sizes.length + leafStore.sizes.length + sparkleStore.sizes.length;

  // ------------------------------------------------------------------
  // 树干内部流动的树液星光
  // ------------------------------------------------------------------
  const flowBranches = branches.filter((branch) => branch.level <= 2);
  const flowCount = 260;
  const flowPositions = new Float32Array(flowCount * 3);
  const flowColors = new Float32Array(flowCount * 3);
  const flowSizes = new Float32Array(flowCount);
  const flowPhases = new Float32Array(flowCount);
  const flowSeeds = new Float32Array(flowCount);
  const flowData = [];

  for (let i = 0; i < flowCount; i += 1) {
    const branch = flowBranches[Math.floor(rng() * flowBranches.length)];
    const roll = rng();
    const base =
      roll < 0.5
        ? MAGIC.gold
        : roll < 0.8
          ? [0.72, 0.68, 0.34]
          : MAGIC.blue;
    const intensity = 0.6 + rng() * 0.55;

    flowData.push({
      branch,
      t: rng(),
      speed: randRange(rng, 0.016, 0.05),
      offset: new THREE.Vector3(
        randRange(rng, -0.03, 0.03),
        randRange(rng, -0.03, 0.03),
        randRange(rng, -0.03, 0.03)
      ),
    });

    flowColors[i * 3] = base[0] * intensity;
    flowColors[i * 3 + 1] = base[1] * intensity;
    flowColors[i * 3 + 2] = base[2] * intensity;
    flowSizes[i] = 0.011 + rng() * 0.018;
    flowPhases[i] = rng();
    flowSeeds[i] = 0.3 + rng() * 0.5;
  }

  const flowGeometry = new THREE.BufferGeometry();
  flowGeometry.setAttribute('position', new THREE.BufferAttribute(flowPositions, 3));
  flowGeometry.setAttribute('aColor', new THREE.BufferAttribute(flowColors, 3));
  flowGeometry.setAttribute('aSize', new THREE.BufferAttribute(flowSizes, 1));
  flowGeometry.setAttribute('aPhase', new THREE.BufferAttribute(flowPhases, 1));
  flowGeometry.setAttribute('aSeed', new THREE.BufferAttribute(flowSeeds, 1));

  const flowMaterial = createParticleMaterial({
    timeUniform,
    viewUniform,
    opacity: 0.3,
    sizeScale: 0.66,
  });
  const flowPoints = new THREE.Points(flowGeometry, flowMaterial);
  flowPoints.frustumCulled = false;
  flowPoints.renderOrder = 6;
  group.add(flowPoints);

  // ------------------------------------------------------------------
  // 树根周围的金色、绿色、蓝紫色尘埃
  // ------------------------------------------------------------------
  const rootDustCount = 300;
  const dustPositions = new Float32Array(rootDustCount * 3);
  const dustColors = new Float32Array(rootDustCount * 3);
  const dustSizes = new Float32Array(rootDustCount);
  const dustPhases = new Float32Array(rootDustCount);
  const dustSeeds = new Float32Array(rootDustCount);
  const dustData = [];

  for (let i = 0; i < rootDustCount; i += 1) {
    const roll = rng();
    const base =
      roll < 0.46
        ? MAGIC.gold
        : roll < 0.7
          ? [0.5, 0.62, 0.36]
          : roll < 0.9
            ? MAGIC.blue
            : MAGIC.white;
    const intensity = 0.55 + rng() * 0.6;

    dustData.push({
      angle: rng() * Math.PI * 2,
      radius: randRange(rng, 0.45, 2.6),
      height: randRange(rng, 0.02, 0.55),
      speed: randRange(rng, 0.05, 0.28) * (rng() < 0.5 ? -1 : 1),
      bob: rng() * Math.PI * 2,
    });

    dustColors[i * 3] = base[0] * intensity;
    dustColors[i * 3 + 1] = base[1] * intensity;
    dustColors[i * 3 + 2] = base[2] * intensity;
    dustSizes[i] = 0.012 + rng() * 0.025;
    dustPhases[i] = rng();
    dustSeeds[i] = 0.4 + rng() * 0.7;
  }

  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  dustGeometry.setAttribute('aColor', new THREE.BufferAttribute(dustColors, 3));
  dustGeometry.setAttribute('aSize', new THREE.BufferAttribute(dustSizes, 1));
  dustGeometry.setAttribute('aPhase', new THREE.BufferAttribute(dustPhases, 1));
  dustGeometry.setAttribute('aSeed', new THREE.BufferAttribute(dustSeeds, 1));

  const dustMaterial = createParticleMaterial({
    timeUniform,
    viewUniform,
    opacity: 0.95,
    sizeScale: 0.9,
  });
  const dustPoints = new THREE.Points(dustGeometry, dustMaterial);
  dustPoints.frustumCulled = false;
  dustPoints.renderOrder = 6;
  group.add(dustPoints);

  // ------------------------------------------------------------------
  // 示例星辰的候选点：树冠外缘、偏上方
  // ------------------------------------------------------------------
  const starCandidates = tips.filter(
    (tip) =>
      tip.pos.y > 4.1 && Math.hypot(tip.pos.x, tip.pos.z) > 1.7
  );
  const chosen = [];

  const projectTip = (position) => {
    const denom = Math.max(3.5, 13.0 - position.z);
    return { x: position.x / denom, y: (position.y - 3.5) / denom };
  };

  if (starCandidates.length) {
    const sorted = [...starCandidates].sort((a, b) => {
      const radialA = Math.hypot(a.pos.x, a.pos.z);
      const radialB = Math.hypot(b.pos.x, b.pos.z);
      return b.pos.y + radialB * 0.3 - (a.pos.y + radialA * 0.3);
    });
    chosen.push(sorted[0]);

    while (chosen.length < 4 && chosen.length < sorted.length) {
      let best = null;
      let bestScore = -Infinity;

      sorted.forEach((candidate) => {
        if (chosen.includes(candidate)) return;
        const projected = projectTip(candidate.pos);
        let minDistance = Infinity;
        chosen.forEach((item) => {
          const other = projectTip(item.pos);
          minDistance = Math.min(
            minDistance,
            Math.hypot(projected.x - other.x, projected.y - other.y)
          );
        });
        const score = minDistance + candidate.pos.y * 0.004;
        if (score > bestScore) {
          bestScore = score;
          best = candidate;
        }
      });

      if (!best) break;
      chosen.push(best);
    }
  }

  const starAnchors = chosen.map((tip) => {
    const position = tip.pos.clone().addScaledVector(tip.dir, 0.16);
    position.y += 0.08;
    return position;
  });

  // ------------------------------------------------------------------
  // 生长锚点：树冠中上部的主枝/次级枝
  // ------------------------------------------------------------------
  const growthCandidates = [];
  branches.forEach((branch) => {
    if (branch.level !== 1 && branch.level !== 2) return;
    const t = randRange(rng, 0.68, 0.9);
    const point = branch.curve.getPointAt(t);
    if (point.y < 3.1) return;
    growthCandidates.push({
      branch,
      t,
      angle: Math.atan2(point.z, point.x),
    });
  });

  growthCandidates.sort((a, b) => a.angle - b.angle);

  const growthAnchors = [];
  const wanted = 10;
  const step = Math.max(1, Math.floor(growthCandidates.length / wanted));
  for (
    let i = 0;
    i < growthCandidates.length && growthAnchors.length < wanted;
    i += step
  ) {
    growthAnchors.push({
      branch: growthCandidates[i].branch,
      t: growthCandidates[i].t,
    });
  }

  // ------------------------------------------------------------------
  // 树根与树冠的柔光
  // ------------------------------------------------------------------
  const baseGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createGlowTexture({ r: 255, g: 206, b: 158 }),
      color: 0xffc78c,
      transparent: true,
      opacity: 0.09,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  baseGlow.position.set(0, 0.42, 0);
  baseGlow.scale.setScalar(4.8);
  baseGlow.renderOrder = 4;
  group.add(baseGlow);

  const canopyGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createGlowTexture({ r: 190, g: 210, b: 150 }),
      color: 0xa8bc6e,
      transparent: true,
      opacity: 0.09,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  canopyGlow.position.set(
    canopyCenter.x,
    canopyCenter.y + 0.35,
    canopyCenter.z - 0.8
  );
  canopyGlow.scale.set(
    Math.max(canopySize.x * 1.1, 4.5),
    Math.max(canopySize.y * 1.25, 4),
    1
  );
  canopyGlow.renderOrder = 4;
  group.add(canopyGlow);

  const tempVector = new THREE.Vector3();

  function sampleBranch(branch, t) {
    const samples = branch.samples;
    const f = Math.min(0.9999, Math.max(0, t)) * (samples.length - 1);
    const index = Math.floor(f);
    const next = Math.min(samples.length - 1, index + 1);
    const local = f - index;
    return tempVector.copy(samples[index]).lerp(samples[next], local);
  }

  function update(time) {
    for (let i = 0; i < flowCount; i += 1) {
      const data = flowData[i];
      const t = (data.t + time * data.speed) % 1;
      const point = sampleBranch(data.branch, t);
      flowPositions[i * 3] = point.x + data.offset.x;
      flowPositions[i * 3 + 1] = point.y + data.offset.y;
      flowPositions[i * 3 + 2] = point.z + data.offset.z;
    }
    flowGeometry.attributes.position.needsUpdate = true;

    for (let i = 0; i < rootDustCount; i += 1) {
      const data = dustData[i];
      const angle = data.angle + time * data.speed;
      const radius = data.radius + Math.sin(time * 0.3 + data.bob) * 0.08;
      dustPositions[i * 3] = Math.cos(angle) * radius;
      dustPositions[i * 3 + 1] =
        data.height + Math.sin(time * 0.45 + data.bob) * 0.09 + 0.02;
      dustPositions[i * 3 + 2] = Math.sin(angle) * radius;
    }
    dustGeometry.attributes.position.needsUpdate = true;
  }

  update(0);

  return {
    group,
    branches,
    tips,
    starAnchors,
    growthAnchors,
    particleCount,
    update,
  };
}
