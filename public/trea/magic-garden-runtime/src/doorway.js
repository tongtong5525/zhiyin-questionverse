import * as THREE from 'three';
import { createParticleMaterial } from './particles.js';
import { createGlowTexture, mulberry32, randRange } from './utils.js';

const GLASS_COLORS = ['#1d3f93', '#2b5bc0', '#5a3a9b', '#2b7a69', '#5b8a45', '#c7a35b', '#d6cdb8', '#18325f'];

function createCurtainTexture() {
  const width = 1024;
  const height = 768;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(613);

  const base = ctx.createRadialGradient(width * 0.5, height * 0.46, 0, width * 0.5, height * 0.5, width * 0.72);
  base.addColorStop(0, '#101a3d');
  base.addColorStop(0.45, '#080d22');
  base.addColorStop(1, '#02040c');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);

  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 12; i += 1) {
    const x = width * (0.2 + rng() * 0.6);
    const y = height * (0.15 + rng() * 0.55);
    const radius = 140 + rng() * 260;
    const color = rng() < 0.5 ? '86, 80, 220' : '64, 110, 210';
    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, `rgba(${color}, 0.08)`);
    glow.addColorStop(1, `rgba(${color}, 0)`);
    ctx.fillStyle = glow;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  for (let i = 0; i < 720; i += 1) {
    const x = rng() * width;
    const y = rng() * height;
    const size = rng() < 0.06 ? 1.8 + rng() * 1.4 : 0.4 + rng() * 1.0;
    ctx.fillStyle = `rgba(${210 + rng() * 45}, ${220 + rng() * 35}, 255, ${0.18 + rng() * 0.7})`;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function traceLeafPath(ctx, width, height, margin) {
  ctx.beginPath();
  ctx.moveTo(margin, height - margin);
  ctx.lineTo(width - margin, height - margin);
  ctx.lineTo(width - margin, margin * 1.1);
  ctx.quadraticCurveTo(width * 0.54, margin * 1.9, margin, height * 0.145);
  ctx.closePath();
}

function drawOakMotif(ctx, width, height) {
  const cx = width * 0.5;
  const baseY = height * 0.88;
  const topY = height * 0.5;

  // 深色铅条树干
  ctx.strokeStyle = 'rgba(8, 8, 14, 0.92)';
  ctx.lineWidth = 12;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, baseY);
  ctx.quadraticCurveTo(cx - 6, baseY - 120, cx, topY);
  ctx.stroke();

  ctx.lineWidth = 6;
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < 4; i += 1) {
      const y = topY + 20 + i * 62;
      const reach = 44 + i * 22;
      ctx.beginPath();
      ctx.moveTo(cx, y);
      ctx.quadraticCurveTo(cx + side * reach * 0.55, y - 22, cx + side * reach, y - 44 - i * 8);
      ctx.stroke();
    }
  }

  // 绿色玻璃叶团
  ctx.globalCompositeOperation = 'source-over';
  const leafPalette = ['rgba(36, 91, 55, 0.6)', 'rgba(52, 112, 63, 0.55)', 'rgba(83, 127, 66, 0.5)'];
  for (let i = 0; i < 40; i += 1) {
    const angle = (i / 40) * Math.PI * 2;
    const radius = 38 + (i % 4) * 22;
    const x = cx + Math.cos(angle) * radius * 1.35;
    const y = topY + 40 + Math.sin(angle) * radius * 0.8;
    ctx.fillStyle = leafPalette[i % leafPalette.length];
    ctx.beginPath();
    ctx.ellipse(x, y, 17 + (i % 3) * 5, 10 + (i % 2) * 4, angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(8, 8, 14, 0.72)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }
}

function createStainedGlassTexture() {
  const width = 512;
  const height = 1365;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(20261120);

  const margin = 16;
  ctx.save();
  traceLeafPath(ctx, width, height, margin);
  ctx.clip();

  const bg = ctx.createLinearGradient(0, 0, width * 0.7, height);
  bg.addColorStop(0, '#0b1737');
  bg.addColorStop(0.4, '#101a44');
  bg.addColorStop(0.72, '#161138');
  bg.addColorStop(1, '#071f1e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // 菱形玻璃格
  const step = 86;
  for (let row = -1; row < height / step + 2; row += 1) {
    for (let col = -1; col < width / step + 2; col += 1) {
      const x = col * step + (row % 2) * step * 0.5;
      const y = row * step;
      const color = GLASS_COLORS[Math.floor(rng() * GLASS_COLORS.length)];
      ctx.globalAlpha = 0.18 + rng() * 0.18;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, y - step * 0.7);
      ctx.lineTo(x + step * 0.62, y);
      ctx.lineTo(x, y + step * 0.7);
      ctx.lineTo(x - step * 0.62, y);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // 铅条网格
  ctx.strokeStyle = 'rgba(8, 7, 13, 0.82)';
  ctx.lineWidth = 5;
  for (let offset = -height; offset < width + height; offset += step * 0.62) {
    ctx.beginPath();
    ctx.moveTo(offset, 0);
    ctx.lineTo(offset + height * 0.62, height);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(offset, height);
    ctx.lineTo(offset + height * 0.62, 0);
    ctx.stroke();
  }
  ctx.lineWidth = 3;
  for (let x = 0; x < width; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }

  drawOakMotif(ctx, width, height);

  // 顶部星形彩窗
  const starX = width * 0.54;
  const starY = height * 0.16;
  const starR = 92;
  for (let i = 0; i < 12; i += 1) {
    const a0 = (i / 12) * Math.PI * 2;
    const a1 = ((i + 1) / 12) * Math.PI * 2;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(208, 178, 108, 0.55)' : 'rgba(63, 92, 178, 0.5)';
    ctx.beginPath();
    ctx.moveTo(starX, starY);
    ctx.arc(starX, starY, starR, a0, a1);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(8, 7, 13, 0.9)';
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(255, 239, 196, 0.92)';
  ctx.strokeStyle = 'rgba(8, 7, 13, 0.9)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(starX, starY - starR * 0.72);
  ctx.lineTo(starX + 15, starY - 16);
  ctx.lineTo(starX + starR * 0.72, starY);
  ctx.lineTo(starX + 15, starY + 16);
  ctx.lineTo(starX, starY + starR * 0.72);
  ctx.lineTo(starX - 15, starY + 16);
  ctx.lineTo(starX - starR * 0.72, starY);
  ctx.lineTo(starX - 15, starY - 16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 小星辰
  for (let i = 0; i < 22; i += 1) {
    const x = 40 + rng() * (width - 80);
    const y = 120 + rng() * (height * 0.42);
    const r = 2 + rng() * 4;
    ctx.fillStyle = 'rgba(245, 223, 174, 0.8)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 中央透光
  ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(width * 0.55, height * 0.38, 0, width * 0.55, height * 0.42, width * 0.7);
  glow.addColorStop(0, 'rgba(255, 230, 174, 0.24)');
  glow.addColorStop(0.5, 'rgba(120, 130, 255, 0.1)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = 'source-over';

  // 金色边框
  ctx.strokeStyle = 'rgba(218, 183, 112, 0.92)';
  ctx.lineWidth = 9;
  traceLeafPath(ctx, width, height, margin + 8);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(12, 9, 8, 0.9)';
  ctx.lineWidth = 3;
  traceLeafPath(ctx, width, height, margin + 18);
  ctx.stroke();

  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export class Doorway {
  constructor({ scene, timeUniform, viewUniform }) {
    this.scene = scene;
    this.timeUniform = timeUniform;
    this.viewUniform = viewUniform;
    this.group = new THREE.Group();
    this.group.position.set(0, 0.9, 14);
    this.group.visible = false;
    scene.add(this.group);

    this.rustle = 0;
    this.gather = 0;
    this.openAmount = 0;
    this.curtainOpacity = 1;
    this.showOpacity = 0;
    this.glassGlow = 0.55;

    this.buildCurtain();
    this.buildFrame();
    this.buildLeaves();
    this.buildGlows();
    this.buildParticles();
    this.buildLights();
  }

  buildCurtain() {
    const texture = createCurtainTexture();
    this.curtainMaterial = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      depthTest: true,
    });
    const curtain = new THREE.Mesh(new THREE.PlaneGeometry(42, 26), this.curtainMaterial);
    curtain.position.set(0, 2.5, -0.85);
    curtain.renderOrder = 7;
    this.group.add(curtain);
    this.curtain = curtain;
  }

  buildFrame() {
    const bronze = new THREE.MeshStandardMaterial({
      color: 0x1c130d,
      metalness: 0.55,
      roughness: 0.46,
      emissive: 0x090604,
      emissiveIntensity: 0.6,
    });

    const gold = new THREE.MeshStandardMaterial({
      color: 0xc7a45e,
      metalness: 0.95,
      roughness: 0.28,
      emissive: 0x3a2a12,
      emissiveIntensity: 0.7,
    });
    this.goldMaterial = gold;

    const outer = new THREE.Shape();
    outer.moveTo(-2.28, 0);
    outer.lineTo(-2.28, 4.18);
    outer.quadraticCurveTo(-2.28, 5.5, 0, 5.5);
    outer.quadraticCurveTo(2.28, 5.5, 2.28, 4.18);
    outer.lineTo(2.28, 0);
    outer.closePath();

    const hole = new THREE.Path();
    hole.moveTo(-1.82, 0.06);
    hole.lineTo(-1.82, 4.2);
    hole.quadraticCurveTo(-1.82, 5.06, 0, 5.06);
    hole.quadraticCurveTo(1.82, 5.06, 1.82, 4.2);
    hole.lineTo(1.82, 0.06);
    hole.closePath();
    outer.holes.push(hole);

    const frameGeometry = new THREE.ExtrudeGeometry(outer, {
      depth: 0.3,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.025,
      bevelThickness: 0.025,
      curveSegments: 32,
    });
    frameGeometry.translate(0, 0, -0.15);
    const frame = new THREE.Mesh(frameGeometry, bronze);
    frame.renderOrder = 9;
    this.group.add(frame);

    // 内拱金色饰边
    const archPoints = [];
    for (let i = 0; i <= 28; i += 1) {
      const t = i / 28;
      const angle = Math.PI - t * Math.PI;
      archPoints.push(
        new THREE.Vector3(
          Math.cos(angle) * 1.83,
          4.2 + Math.sin(angle) * 0.86,
          0.17
        )
      );
    }
    const archCurve = new THREE.CatmullRomCurve3(archPoints);
    const trim = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 64, 0.025, 6, false), gold);
    trim.renderOrder = 9;
    this.group.add(trim);

    // 两侧立柱
    [-1, 1].forEach((side) => {
      const column = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 4.5, 12), bronze);
      column.position.set(side * 2.12, 2.25, 0.02);
      column.renderOrder = 9;
      this.group.add(column);

      const capital = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.42), gold);
      capital.position.set(side * 2.12, 4.42, 0.02);
      capital.renderOrder = 9;
      this.group.add(capital);

      const base = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.46), gold);
      base.position.set(side * 2.12, 0.14, 0.02);
      base.renderOrder = 9;
      this.group.add(base);
    });

    const threshold = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.16, 0.8), bronze);
    threshold.position.set(0, -0.08, 0.08);
    threshold.renderOrder = 9;
    this.group.add(threshold);

    const thresholdGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 0.34),
      new THREE.MeshBasicMaterial({
        map: createGlowTexture({ r: 255, g: 215, b: 160 }),
        color: 0xffd29a,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    thresholdGlow.rotation.x = -Math.PI / 2;
    thresholdGlow.position.set(0, 0.02, 1.0);
    thresholdGlow.renderOrder = 9;
    this.group.add(thresholdGlow);
  }

  buildLeaves() {
    const leafShape = new THREE.Shape();
    leafShape.moveTo(0, 0);
    leafShape.lineTo(1.8, 0);
    leafShape.lineTo(1.8, 4.8);
    leafShape.quadraticCurveTo(0.88, 4.62, 0, 4.18);
    leafShape.closePath();

    const geometry = new THREE.ExtrudeGeometry(leafShape, {
      depth: 0.13,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.015,
      bevelThickness: 0.015,
      curveSegments: 24,
    });
    geometry.translate(0, 0, -0.065);

    const bronze = new THREE.MeshStandardMaterial({
      color: 0x21160e,
      metalness: 0.55,
      roughness: 0.48,
      emissive: 0x0a0603,
      emissiveIntensity: 0.7,
      side: THREE.DoubleSide,
    });

    const glassTexture = createStainedGlassTexture();
    this.glassMaterials = [];
    this.glassGlowMaterials = [];

    const makeLeaf = () => {
      const leaf = new THREE.Group();

      const frameMesh = new THREE.Mesh(geometry, bronze);
      frameMesh.renderOrder = 9;
      leaf.add(frameMesh);

      const glassMaterial = new THREE.MeshBasicMaterial({
        map: glassTexture,
        color: 0x8f8f9f,
        transparent: true,
        opacity: 0.94,
        alphaTest: 0.02,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      });
      this.glassMaterials.push(glassMaterial);

      const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.78, 4.78), glassMaterial);
      glass.position.set(0.9, 2.39, 0.083);
      glass.renderOrder = 10;
      leaf.add(glass);

      const glowMaterial = new THREE.MeshBasicMaterial({
        map: glassTexture,
        color: 0x8899ff,
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        alphaTest: 0.02,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      this.glassGlowMaterials.push(glowMaterial);

      const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.78, 4.78), glowMaterial);
      glow.position.set(0.9, 2.39, 0.105);
      glow.renderOrder = 10;
      leaf.add(glow);

      // 门把手
      const handle = new THREE.Mesh(
        new THREE.SphereGeometry(0.07, 16, 12),
        this.goldMaterial
      );
      handle.position.set(1.6, 2.15, 0.16);
      handle.scale.set(1, 1.6, 0.5);
      leaf.add(handle);

      return leaf;
    };

    this.leftPivot = new THREE.Group();
    this.leftPivot.position.set(-1.8, 0, 0.06);
    this.leftLeaf = makeLeaf();
    this.leftPivot.add(this.leftLeaf);
    this.group.add(this.leftPivot);

    this.rightPivot = new THREE.Group();
    this.rightPivot.position.set(1.8, 0, 0.06);
    this.rightLeaf = makeLeaf();
    this.rightLeaf.scale.x = -1;
    this.rightPivot.add(this.rightLeaf);
    this.group.add(this.rightPivot);
  }

  buildGlows() {
    const violetGlow = createGlowTexture({ r: 150, g: 150, b: 255 });
    this.portalMaterial = new THREE.MeshBasicMaterial({
      map: violetGlow,
      color: 0x7374ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
    });
    const portal = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 5.6), this.portalMaterial);
    portal.position.set(0, 2.5, -0.55);
    portal.renderOrder = 8;
    this.group.add(portal);
    this.portal = portal;

    this.portalWarmMaterial = new THREE.MeshBasicMaterial({
      map: createGlowTexture({ r: 255, g: 214, b: 160 }),
      color: 0xffc98a,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const warm = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 4.2), this.portalWarmMaterial);
    warm.position.set(0, 2.2, -0.5);
    warm.renderOrder = 8;
    this.group.add(warm);
  }

  buildParticles() {
    const rng = mulberry32(4417);
    const count = 260;
    this.particleCount = count;
    this.particlePositions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const seeds = new Float32Array(count);
    this.particleData = [];

    for (let i = 0; i < count; i += 1) {
      const gold = rng() < 0.62;
      const base = gold ? [1.0, 0.8, 0.5] : rng() < 0.5 ? [0.6, 0.7, 1.0] : [0.9, 0.94, 1.0];
      const intensity = 0.5 + rng() * 0.6;
      colors[i * 3] = base[0] * intensity;
      colors[i * 3 + 1] = base[1] * intensity;
      colors[i * 3 + 2] = base[2] * intensity;
      sizes[i] = 0.018 + rng() * 0.035;
      phases[i] = rng();
      seeds[i] = 0.4 + rng() * 0.6;

      this.particleData.push({
        angle: rng() * Math.PI * 2,
        radius: randRange(rng, 2.2, 5.4),
        height: randRange(rng, 0.1, 5.8),
        depth: randRange(rng, -1.4, 1.8),
        speed: randRange(rng, 0.08, 0.3) * (rng() < 0.5 ? -1 : 1),
        phase: rng(),
      });
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.particlePositions, 3));
    geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

    this.particleMaterial = createParticleMaterial({
      timeUniform: this.timeUniform,
      viewUniform: this.viewUniform,
      opacity: 0,
      sizeScale: 1.1,
    });
    this.particles = new THREE.Points(geometry, this.particleMaterial);
    this.particles.frustumCulled = false;
    this.particles.renderOrder = 12;
    this.group.add(this.particles);
  }

  buildLights() {
    const ambient = new THREE.AmbientLight(0x222a44, 1.2);
    this.group.add(ambient);

    const warm = new THREE.PointLight(0xffd0a0, 40, 14, 2);
    warm.position.set(2.8, 4.4, 2.8);
    this.group.add(warm);

    const cool = new THREE.PointLight(0x7c8bff, 26, 14, 2);
    cool.position.set(-2.8, 2.6, 2.6);
    this.group.add(cool);
  }

  reset() {
    this.group.visible = true;
    this.gather = 0;
    this.openAmount = 0;
    this.curtainOpacity = 1;
    this.showOpacity = 0;
    this.glassGlow = 0.55;
    this.portalMaterial.opacity = 0;
    this.portalWarmMaterial.opacity = 0;
    this.particleMaterial.uniforms.uOpacity.value = 0;
    this.leftPivot.rotation.y = 0;
    this.rightPivot.rotation.y = 0;
    this.curtainMaterial.opacity = 1;
    this.glassMaterials.forEach((material) => material.color.setScalar(0.55));
    this.glassGlowMaterials.forEach((material) => {
      material.opacity = 0.08;
    });
    this.particles.visible = true;
  }

  setGather(value) {
    this.gather = value;
  }

  setGlassGlow(value) {
    this.glassGlow = value;
    this.glassMaterials.forEach((material) => material.color.setScalar(0.45 + value * 0.85));
    this.glassGlowMaterials.forEach((material) => {
      material.opacity = 0.05 + value * 0.28;
    });
  }

  setDoorOpen(angle) {
    this.openAmount = angle;
    this.leftPivot.rotation.y = angle;
    this.rightPivot.rotation.y = -angle;
  }

  setCurtain(value) {
    this.curtainOpacity = value;
    this.curtainMaterial.opacity = value;
  }

  setPortal(value) {
    this.portalMaterial.opacity = value * 0.75;
    this.portalWarmMaterial.opacity = value * 0.45;
  }

  setParticleOpacity(value) {
    this.particleMaterial.uniforms.uOpacity.value = value;
  }

  update(time) {
    if (!this.group.visible) return;

    const flow = this.gather;
    for (let i = 0; i < this.particleCount; i += 1) {
      const data = this.particleData[i];
      const angle = data.angle + time * data.speed;
      const radius = data.radius * (1 - flow * 0.88);
      const homeX = Math.cos(angle) * radius;
      const homeY = data.height + Math.sin(time * 0.5 + data.phase * 6.28) * 0.25;
      const homeZ = data.depth + Math.sin(angle * 1.3 + data.phase) * 0.6;

      const gatherX = Math.cos(data.phase * 8 + time * 1.3) * 0.32;
      const gatherY = 2.3 + Math.sin(data.phase * 10 + time * 1.1) * 0.45;
      const gatherZ = 0.35;

      this.particlePositions[i * 3] = homeX * (1 - flow) + gatherX * flow;
      this.particlePositions[i * 3 + 1] = homeY * (1 - flow) + gatherY * flow;
      this.particlePositions[i * 3 + 2] = homeZ * (1 - flow) + gatherZ * flow;
    }
    this.particles.geometry.attributes.position.needsUpdate = true;

    if (this.curtainMaterial.opacity > 0) {
      this.curtain.position.x = Math.sin(time * 0.03) * 0.15;
    }
  }
}
