import * as THREE from 'three';
import { createParticleMaterial, createRevealMaterial } from './particles.js';
import { emitOakLeaf } from './oakleaf.js';
import { Star } from './star.js';
import {
  mulberry32,
  randRange,
  clamp,
  smoothstep,
  createGlowTexture,
  createRingTexture,
} from './utils.js';

const STREAM_COUNT = 430;
const MAX_BRANCH_GROWTHS = 48;

let cachedRing = null;
let cachedGlow = null;

export class GrowthSystem {
  /**
   * The growth is entirely particle-driven: a golden stream climbs the trunk,
   * then settles into a newly revealed twig before condensing into a star.
   */
  constructor({
    tree,
    world,
    camera,
    timeUniform,
    viewUniform,
    nextMeta,
    onStarFormed,
  }) {
    this.tree = tree;
    this.world = world;
    this.camera = camera;
    this.timeUniform = timeUniform;
    this.viewUniform = viewUniform;
    this.nextMeta = nextMeta;
    this.onStarFormed = onStarFormed;

    this.group = new THREE.Group();
    world.add(this.group);

    this.growing = false;
    this.anchorIndex = 0;
    this.flowState = { value: 0 };
    this.activeStar = null;
    this.currentBranchMaterial = null;
    this.currentRoute = null;
    this.routeSamples = [];
    this.currentTip = new THREE.Vector3();
    this.pendingResolve = null;
    this.timeline = null;
    this.maxBranchGrowths = MAX_BRANCH_GROWTHS;

    if (!cachedRing) cachedRing = createRingTexture();
    if (!cachedGlow) cachedGlow = createGlowTexture({ r: 255, g: 218, b: 170 });

    this.setupStream();
    this.setupRootFlare();
  }

  setupStream() {
    const rng = mulberry32(9527);
    this.streamPositions = new Float32Array(STREAM_COUNT * 3);
    this.streamColors = new Float32Array(STREAM_COUNT * 3);
    this.streamSizes = new Float32Array(STREAM_COUNT);
    this.streamPhases = new Float32Array(STREAM_COUNT);
    this.streamSeeds = new Float32Array(STREAM_COUNT);
    this.streamData = [];

    const palette = [
      [1.0, 0.83, 0.55],
      [1.0, 0.92, 0.72],
      [1.0, 0.97, 0.88],
      [0.72, 0.82, 1.0],
    ];

    for (let i = 0; i < STREAM_COUNT; i += 1) {
      const base =
        palette[rng() < 0.62 ? 0 : rng() < 0.7 ? 1 : rng() < 0.75 ? 2 : 3];
      const intensity = 0.9 + rng() * 0.7;
      this.streamColors[i * 3] = base[0] * intensity;
      this.streamColors[i * 3 + 1] = base[1] * intensity;
      this.streamColors[i * 3 + 2] = base[2] * intensity;
      this.streamSizes[i] = 0.012 + rng() * 0.022;
      this.streamPhases[i] = rng();
      this.streamSeeds[i] = 0.4 + rng() * 0.8;

      this.streamData.push({
        angle: rng() * Math.PI * 2,
        ringRadius: randRange(rng, 0.35, 1.55),
        delay: rng() * 0.85,
        speed: randRange(rng, 0.6, 1.25),
        phase: rng(),
        swirl: randRange(rng, 0.015, 0.06),
      });
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.streamPositions, 3));
    geometry.setAttribute('aColor', new THREE.BufferAttribute(this.streamColors, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(this.streamSizes, 1));
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(this.streamPhases, 1));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(this.streamSeeds, 1));

    this.streamMaterial = createParticleMaterial({
      timeUniform: this.timeUniform,
      viewUniform: this.viewUniform,
      opacity: 0,
      sizeScale: 0.9,
    });

    this.streamPoints = new THREE.Points(geometry, this.streamMaterial);
    this.streamPoints.frustumCulled = false;
    this.streamPoints.renderOrder = 6;
    this.streamPoints.visible = false;
    this.group.add(this.streamPoints);
  }

  setupRootFlare() {
    this.rootFlare = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: cachedGlow,
        color: 0xffc98a,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.rootFlare.position.set(0, 0.3, 0);
    this.rootFlare.scale.setScalar(3.2);
    this.rootFlare.renderOrder = 4;
    this.group.add(this.rootFlare);
  }

  canopyPosition(ordinal) {
    const anchors = this.tree.growthAnchors;
    if (!anchors.length) return new THREE.Vector3(0, 4.4, 0);
    const anchor = anchors[ordinal % anchors.length];
    const rng = mulberry32(51000 + ordinal * 193);
    const position = anchor.branch.curve.getPointAt(anchor.t);
    return position.add(
      new THREE.Vector3(
        randRange(rng, -0.42, 0.42),
        randRange(rng, 0.08, 0.5),
        randRange(rng, -0.42, 0.42),
      ),
    );
  }

  createStar(position, meta, form = 1) {
    return new Star({
      position,
      color: meta.color ?? 0xc3d6ff,
      size: meta.size ?? 1,
      meta,
      timeUniform: this.timeUniform,
      viewUniform: this.viewUniform,
      form,
      seed: 6100 + (meta.index ?? 1) * 131,
    });
  }

  sampleRoute(t) {
    const samples = this.routeSamples;
    if (!samples.length) return new THREE.Vector3();
    const f = clamp(t, 0, 1) * (samples.length - 1);
    const index = Math.floor(f);
    const next = Math.min(samples.length - 1, index + 1);
    return samples[index].clone().lerp(samples[next], f - index);
  }

  buildNewBranch(anchor) {
    const branch = anchor.branch;
    const t = anchor.t;
    const start = branch.curve.getPointAt(t);
    const tangent = branch.curve.getTangentAt(t).normalize();
    const rng = mulberry32(3300 + this.anchorIndex * 977);

    const radial = new THREE.Vector3(start.x, 0, start.z);
    if (radial.lengthSq() < 0.04) radial.set(rng() - 0.5, 0, rng() - 0.5);
    radial.normalize();

    const side = new THREE.Vector3().crossVectors(tangent, new THREE.Vector3(0, 1, 0));
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    side.normalize();

    const direction = tangent
      .clone()
      .multiplyScalar(0.25)
      .addScaledVector(radial, 0.72)
      .addScaledVector(new THREE.Vector3(0, 1, 0), 0.78)
      .addScaledVector(side, randRange(rng, -0.38, 0.38))
      .normalize();

    const length = randRange(rng, 0.92, 1.18);
    const points = [start.clone()];
    let point = start.clone();
    let dir = direction.clone();

    for (let i = 0; i < 5; i += 1) {
      dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), randRange(rng, -0.18, 0.18));
      dir.y += 0.075;
      dir.normalize();
      point = point.clone().addScaledVector(dir, length / 5);
      points.push(point.clone());
    }

    const main = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.5);
    main.updateArcLengths();

    const up = new THREE.Vector3(0, 1, 0);
    const twigCurves = [main];

    // 两段侧向小枝，让新增区域具有橡树自然分叉，而不是一根发光线条。
    const forkBases = [0.56, 0.79];
    forkBases.forEach((forkT, index) => {
      const forkStart = main.getPointAt(forkT);
      const forkTangent = main.getTangentAt(forkT).normalize();
      const sideAxis = new THREE.Vector3().crossVectors(forkTangent, up);
      if (sideAxis.lengthSq() < 1e-4) sideAxis.set(1, 0, 0);
      sideAxis.normalize();

      const sideSign = index === 0 ? 1 : -1;
      const forkDir = forkTangent
        .clone()
        .addScaledVector(sideAxis, sideSign * randRange(rng, 0.75, 1.15))
        .addScaledVector(up, 0.55)
        .normalize();

      const forkLength = randRange(rng, 0.48, 0.72);
      const forkPoints = [forkStart.clone()];
      let forkPoint = forkStart.clone();
      let forkDirection = forkDir.clone();

      for (let i = 0; i < 3; i += 1) {
        forkDirection.y += 0.06;
        forkDirection.normalize();
        forkPoint = forkPoint
          .clone()
          .addScaledVector(forkDirection, forkLength / 3);
        forkPoints.push(forkPoint.clone());
      }

      const forkCurve = new THREE.CatmullRomCurve3(
        forkPoints,
        false,
        'catmullrom',
        0.5
      );
      forkCurve.updateArcLengths();
      twigCurves.push(forkCurve);
    });

    return {
      start,
      main,
      branches: twigCurves,
      tip: main.getPoint(1),
      dir: main.getTangent(1).normalize(),
    };
  }

  buildRoute(anchor, newBranch) {
    const chain = [];
    let branch = anchor.branch;
    while (branch) {
      chain.unshift(branch);
      branch = branch.parent;
    }

    const points = [];
    for (let i = 0; i < chain.length; i += 1) {
      const current = chain[i];
      const isLast = i === chain.length - 1;
      const endT = isLast ? anchor.t : chain[i + 1].parentT;
      const steps = Math.max(8, Math.round(endT * 34));

      for (let j = 0; j <= steps; j += 1) {
        if (i > 0 && j === 0) continue;
        points.push(current.curve.getPointAt((endT * j) / steps));
      }
    }

    // 金色树液流入新枝前段，其余部分由棕色枝条与绿色叶片粒子逐步显形。
    const twigSamples = newBranch.main.getSpacedPoints(46);
    twigSamples.slice(0, 32).forEach((p, index) => {
      if (index === 0) return;
      points.push(p.clone());
    });

    const route = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.5);
    route.updateArcLengths();
    this.routeSamples = route.getSpacedPoints(640);
    this.currentRoute = route;
  }

  buildTwigParticles(branchSystem) {
    const rng = mulberry32(7717);
    const positions = [];
    const colors = [];
    const sizes = [];
    const phases = [];
    const seeds = [];
    const reveals = [];
    const up = new THREE.Vector3(0, 1, 0);

    const barkPalette = [
      [0.34, 0.22, 0.12],
      [0.46, 0.31, 0.16],
      [0.56, 0.4, 0.2],
      [0.28, 0.18, 0.1],
      [0.95, 0.74, 0.38],
      [0.62, 0.68, 1.0],
    ];

    branchSystem.branches.forEach((curve, curveIndex) => {
      const count = curveIndex === 0 ? 150 : 80;

      for (let i = 0; i < count; i += 1) {
        const t = rng();
        const point = curve.getPointAt(t);
        const tangent = curve.getTangentAt(t).normalize();

        let normal = new THREE.Vector3().crossVectors(tangent, up);
        if (normal.lengthSq() < 1e-4) normal.set(1, 0, 0);
        normal.normalize();
        const binormal = new THREE.Vector3().crossVectors(tangent, normal).normalize();

        const spread =
          (curveIndex === 0 ? 0.028 : 0.02) * (1 - t * 0.25) * (0.38 + rng());
        const angle = rng() * Math.PI * 2;

        positions.push(
          point.x + (Math.cos(angle) * normal.x + Math.sin(angle) * binormal.x) * spread,
          point.y + (Math.cos(angle) * normal.y + Math.sin(angle) * binormal.y) * spread,
          point.z + (Math.cos(angle) * normal.z + Math.sin(angle) * binormal.z) * spread
        );

        const roll = rng();
        const base =
          roll < 0.3
            ? barkPalette[0]
            : roll < 0.58
              ? barkPalette[1]
              : roll < 0.76
                ? barkPalette[2]
                : roll < 0.9
                  ? barkPalette[3]
                  : roll < 0.97
                    ? barkPalette[4]
                    : barkPalette[5];
        const intensity = 0.75 + rng() * 0.45;
        colors.push(base[0] * intensity, base[1] * intensity, base[2] * intensity);

        sizes.push(0.012 + rng() * 0.017);
        phases.push(rng());
        seeds.push(0.4 + rng() * 0.7);
        reveals.push(
          clamp(0.05 + curveIndex * 0.05 + t * 0.42 + (rng() - 0.5) * 0.04, 0, 0.62)
        );
      }
    });

    // 新增枝头长出橡树叶，随枝条显形后逐渐聚集。
    branchSystem.branches.forEach((curve, curveIndex) => {
      const clusters = [
        {
          pos: curve.getPoint(0.74),
          dir: curve.getTangent(0.74).normalize(),
          amount: curveIndex === 0 ? 1 : 0,
        },
        {
          pos: curve.getPoint(1),
          dir: curve.getTangent(1).normalize(),
          amount: curveIndex === 0 ? 3 : 2,
        },
      ];

      clusters.forEach((cluster) => {
        for (let i = 0; i < cluster.amount; i += 1) {
          const outward = cluster.dir
            .clone()
            .addScaledVector(up, 0.45)
            .add(
              new THREE.Vector3(
                (rng() - 0.5) * 0.7,
                rng() * 0.4,
                (rng() - 0.5) * 0.7
              )
            )
            .normalize();

          const forward = cluster.dir
            .clone()
            .add(
              new THREE.Vector3(
                (rng() - 0.5) * 0.5,
                rng() * 0.35,
                (rng() - 0.5) * 0.5
              )
            )
            .normalize();

          const center = cluster.pos
            .clone()
            .add(
              new THREE.Vector3(
                (rng() - 0.5) * 0.14,
                (rng() - 0.5) * 0.1,
                (rng() - 0.5) * 0.14
              )
            );

          const leafReveal = clamp(
            0.6 + curveIndex * 0.03 + i * 0.035 + rng() * 0.07,
            0,
            0.94
          );

          emitOakLeaf(
            (x, y, z, color, size) => {
              positions.push(x, y, z);
              colors.push(color[0], color[1], color[2]);
              sizes.push(size);
              phases.push(rng());
              seeds.push(0.4 + rng() * 0.6);
              reveals.push(
                clamp(leafReveal + (rng() - 0.5) * 0.05, 0, 1)
              );
            },
            {
              center,
              normal: outward,
              forward,
              length: 0.3 + rng() * 0.12,
              width: 0.2 + rng() * 0.08,
              rng,
              count: 30,
              magicChance: 0.02,
            }
          );
        }
      });
    });

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('aColor', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
    geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
    geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1));
    geometry.setAttribute('aReveal', new THREE.Float32BufferAttribute(reveals, 1));

    const material = createRevealMaterial({
      timeUniform: this.timeUniform,
      viewUniform: this.viewUniform,
      opacity: 0,
      natural: true,
      blending: THREE.NormalBlending,
    });

    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    points.renderOrder = 6;
    return { points, material };
  }

  emitRipple(position) {
    for (let k = 0; k < 2; k += 1) {
      const material = new THREE.SpriteMaterial({
        map: cachedRing,
        color: k === 0 ? 0xffe6b8 : 0xbfd0ff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(material);
      sprite.position.copy(position);
      sprite.scale.setScalar(0.4);
      sprite.renderOrder = 8;
      this.group.add(sprite);

      const delay = k * 0.22;
      gsap.to(material, {
        opacity: 0.85,
        duration: 0.22,
        delay,
        ease: 'power2.out',
        onComplete: () => {
          gsap.to(material, {
            opacity: 0,
            duration: 2.2,
            ease: 'power2.in',
            onComplete: () => {
              this.group.remove(sprite);
              material.dispose();
            },
          });
        },
      });
      gsap.to(sprite.scale, {
        x: 3.6,
        y: 3.6,
        duration: 2.4,
        delay,
        ease: 'power2.out',
      });
    }
  }

  restore(records, getMeta, { skipId = null } = {}) {
    records.forEach((record, index) => {
      const ordinal = Number.isInteger(record.ordinal)
        ? Math.max(0, record.ordinal - 1)
        : index;
      this.anchorIndex = Math.max(this.anchorIndex, ordinal + 1);
      if (skipId && record.id === skipId) return;
      const meta = getMeta(record, ordinal);
      let position;

      if (ordinal < this.maxBranchGrowths && this.tree.growthAnchors.length) {
        const anchor =
          this.tree.growthAnchors[
            ordinal % this.tree.growthAnchors.length
          ];
        const newBranch = this.buildNewBranch(anchor);
        const { points, material } = this.buildTwigParticles(newBranch);
        material.uniforms.uOpacity.value = 0.9;
        material.uniforms.uReveal.value = 1;
        material.uniforms.uGlow.value = 0;
        points.renderOrder = 6;
        this.group.add(points);
        position = newBranch.tip
          .clone()
          .addScaledVector(newBranch.dir, 0.12);
      } else {
        position = this.canopyPosition(ordinal);
      }

      const star = this.createStar(position, meta, 1);
      star.flash = 0;
      this.group.add(star.group);
      this.onStarFormed?.(star, {
        restored: true,
        record,
        ordinal,
        index,
      });
    });
  }

  triggerCanopyStar(meta, ordinal, { instant = false } = {}) {
    const position = this.canopyPosition(ordinal);
    const star = this.createStar(position, meta, instant ? 1 : 0);
    this.group.add(star.group);
    this.activeStar = star;
    this.growing = true;
    this.rootFlare.material.opacity = 0;

    if (instant) {
      this.growing = false;
      this.activeStar = null;
      this.onStarFormed?.(star, {
        restored: false,
        instant: true,
        ordinal,
      });
      return Promise.resolve(true);
    }

    return new Promise((resolve) => {
      gsap
        .timeline({
          onComplete: () => {
            this.growing = false;
            this.activeStar = null;
            this.onStarFormed?.(star, {
              restored: false,
              instant: false,
              ordinal,
            });
            resolve(true);
          },
        })
        .to(this.rootFlare.material, {
          opacity: 0.4,
          duration: 0.8,
          ease: 'power2.out',
        })
        .to(star.coreMat.uniforms.uForm, {
          value: 1,
          duration: 1.15,
          ease: 'back.out(1.6)',
        }, 0.4)
        .to(star.orbitMat.uniforms.uForm, {
          value: 1,
          duration: 1.15,
          ease: 'back.out(1.6)',
        }, 0.4)
        .to(star.coreMat.uniforms.uFlash, {
          value: 1,
          duration: 0.22,
          ease: 'power2.out',
        }, 1.25)
        .add(() => this.emitRipple(star.group.position), 1.3)
        .to(star.coreMat.uniforms.uFlash, {
          value: 0,
          duration: 1.2,
          ease: 'power2.inOut',
        }, 1.48)
        .to(this.rootFlare.material, {
          opacity: 0,
          duration: 1.1,
          ease: 'power2.in',
        }, 1.25);
    });
  }

  trigger(
    metaOverride = null,
    { instant = false, ordinal: requestedOrdinal = null } = {},
  ) {
    if (this.growing) return Promise.resolve(false);
    if (!this.tree.growthAnchors.length) return Promise.resolve(false);

    const ordinal = Number.isInteger(requestedOrdinal)
      ? requestedOrdinal
      : this.anchorIndex;
    const nextAnchorIndex = Math.max(this.anchorIndex, ordinal + 1);
    const meta = metaOverride ?? this.nextMeta({ ordinal });

    if (ordinal >= this.maxBranchGrowths) {
      this.anchorIndex = nextAnchorIndex;
      return this.triggerCanopyStar(meta, ordinal, { instant });
    }

    const anchor =
      this.tree.growthAnchors[ordinal % this.tree.growthAnchors.length];

    this.anchorIndex = ordinal;
    const newBranch = this.buildNewBranch(anchor);
    this.anchorIndex = nextAnchorIndex;
    this.buildRoute(anchor, newBranch);

    const { points: twigPoints, material: twigMaterial } = this.buildTwigParticles(newBranch);
    this.group.add(twigPoints);

    const star = this.createStar(
      newBranch.tip.clone().addScaledVector(newBranch.dir, 0.12),
      meta,
      0,
    );
    this.group.add(star.group);

    this.activeStar = star;
    this.currentBranchMaterial = twigMaterial;
    this.currentTip.copy(star.group.position);
    this.growing = true;

    // Reset before the performance.
    this.flowState.value = 0;
    this.streamMaterial.uniforms.uOpacity.value = 0;
    this.streamPoints.visible = true;
    this.rootFlare.material.opacity = 0;
    twigMaterial.uniforms.uOpacity.value = 0;
    twigMaterial.uniforms.uReveal.value = 0;
    twigMaterial.uniforms.uGlow.value = 0;
    star.setForm(0);
    star.flash = 0;

    this.updateStream(0);

    if (instant) {
      this.streamPoints.visible = false;
      twigMaterial.uniforms.uOpacity.value = 0.9;
      twigMaterial.uniforms.uReveal.value = 1;
      twigMaterial.uniforms.uGlow.value = 0;
      star.setForm(1);
      this.growing = false;
      this.activeStar = null;
      this.onStarFormed?.(star, {
        restored: false,
        instant: true,
        ordinal,
      });
      return Promise.resolve(true);
    }

    return new Promise((resolve) => {
      this.pendingResolve = resolve;

      const timeline = gsap.timeline({
        onComplete: () => {
          this.growing = false;
          this.streamPoints.visible = false;
          this.activeStar = null;

          if (this.onStarFormed) this.onStarFormed(star);
          if (this.pendingResolve) this.pendingResolve(true);
          this.pendingResolve = null;
          this.timeline = null;
        },
      });

      this.timeline = timeline;

      timeline
        .to(this.streamMaterial.uniforms.uOpacity, { value: 0.85, duration: 0.7, ease: 'power2.out' }, 0)
        .to(this.rootFlare.material, { opacity: 0.55, duration: 1.0, ease: 'power2.out' }, 0)
        .to(this.flowState, { value: 0.6, duration: 2.5, ease: 'power1.inOut' }, 0.25)
        .to(twigMaterial.uniforms.uOpacity, { value: 0.9, duration: 0.5, ease: 'power1.out' }, 2.0)
        .to(twigMaterial.uniforms.uReveal, { value: 1, duration: 2.1, ease: 'power1.inOut' }, 2.05)
        .to(twigMaterial.uniforms.uGlow, { value: 1.0, duration: 0.7, ease: 'power2.out' }, 2.0)
        .to(twigMaterial.uniforms.uGlow, { value: 0, duration: 1.2, ease: 'power2.inOut' }, 3.05)
        .to(this.flowState, { value: 1, duration: 2.3, ease: 'power1.inOut' }, 2.7)
        .to(this.rootFlare.material, { opacity: 0, duration: 1.2, ease: 'power2.in' }, 3.5)
        .to(star.coreMat.uniforms.uForm, { value: 1, duration: 1.0, ease: 'back.out(1.7)' }, 4.35)
        .to(star.orbitMat.uniforms.uForm, { value: 1, duration: 1.0, ease: 'back.out(1.7)' }, 4.35)
        .to(star.coreMat.uniforms.uFlash, { value: 1, duration: 0.24, ease: 'power2.out' }, 4.6)
        .to(star.coreMat.uniforms.uFlash, { value: 0, duration: 1.7, ease: 'power2.inOut' }, 4.88)
        .add(() => this.emitRipple(star.group.position), 4.62)
        .to(this.streamMaterial.uniforms.uOpacity, { value: 0, duration: 1.0, ease: 'power2.in' }, 5.0);
    });
  }

  updateStream(time) {
    const flow = this.flowState.value;
    const samples = this.routeSamples.length;
    if (!samples) return;

    for (let i = 0; i < STREAM_COUNT; i += 1) {
      const data = this.streamData[i];
      const travel = clamp(flow * data.speed * 1.22 - data.delay * 0.34, 0, 1);
      const point = this.sampleRoute(travel);

      const swirlAmount = data.swirl * (1 - flow * 0.65);
      const swirlX = Math.sin(time * 1.25 + data.phase * 9.0) * swirlAmount;
      const swirlY = Math.cos(time * 1.05 + data.phase * 7.0) * swirlAmount * 0.7;
      const swirlZ = Math.sin(time * 0.95 + data.phase * 5.0) * swirlAmount;

      let px = point.x + swirlX;
      let py = point.y + swirlY;
      let pz = point.z + swirlZ;

      const gather = 1 - smoothstep(0.02, 0.3, flow);
      if (gather > 0.001) {
        const ringRadius = data.ringRadius * (1 - flow * 1.4);
        const angle = data.angle + time * 0.55;
        const gx = Math.cos(angle) * Math.max(0.05, ringRadius);
        const gy = 0.08 + Math.sin(data.angle * 3 + time * 0.9) * 0.05;
        const gz = Math.sin(angle) * Math.max(0.05, ringRadius);
        px = THREE.MathUtils.lerp(px, gx, gather * 0.92);
        py = THREE.MathUtils.lerp(py, gy, gather * 0.92);
        pz = THREE.MathUtils.lerp(pz, gz, gather * 0.92);
      }

      this.streamPositions[i * 3] = px;
      this.streamPositions[i * 3 + 1] = py;
      this.streamPositions[i * 3 + 2] = pz;
    }

    this.streamPoints.geometry.attributes.position.needsUpdate = true;
  }

  update(time, dt) {
    if (!this.routeSamples.length) return;
    this.updateStream(time);
    if (this.activeStar) {
      this.activeStar.update(time, dt);
    }
  }
}
