/**
 * 知因 · 空间层公共模块
 * 轻量封装 Three.js：渲染循环、镜头机位、星野、景深背景、光晕、标签投影
 */
import * as THREE from '../vendor/three.module.min.js';

export const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const damp = (cur, target, lambda, dt) => THREE.MathUtils.lerp(cur, target, 1 - Math.exp(-lambda * dt));

/* ---------------- 渲染器与场景 ---------------- */
export function createSpace(canvas, { fov = 42, far = 400 } = {}) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x040a18, 0.011);

  const camera = new THREE.PerspectiveCamera(fov, window.innerWidth / window.innerHeight, 0.1, far);

  scene.add(new THREE.AmbientLight(0x33456b, 1.1));

  const key = new THREE.DirectionalLight(0xffe0b0, 1.5);
  key.position.set(6, 12, 9);
  scene.add(key);

  const rim = new THREE.DirectionalLight(0x6c7dd6, 1.15);
  rim.position.set(-9, -4, -8);
  scene.add(rim);

  const coreLight = new THREE.PointLight(0x9a86ff, 2.2, 26, 2);
  coreLight.position.set(0, 0, 0);
  scene.add(coreLight);

  const clock = new THREE.Clock();
  const tasks = [];
  let running = false;

  const resize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    tasks.forEach((t) => t.resize && t.resize(w, h));
  };
  window.addEventListener('resize', resize);

  const loop = () => {
    if (!running) return;
    requestAnimationFrame(loop);
    if (document.hidden) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    tasks.forEach((f) => f(t, dt));
    renderer.render(scene, camera);
  };

  return {
    renderer,
    scene,
    camera,
    onFrame: (f) => tasks.push(f),
    start: () => {
      if (running) return;
      running = true;
      clock.getDelta();
      loop();
    },
    stop: () => (running = false),
    resize,
    coreLight,
  };
}

/* ---------------- 镜头机位 ---------------- */
export class CameraRig {
  constructor(camera, dom, { radius = 14, theta = 0.5, phi = 1.22, target = new THREE.Vector3(0, 0, 0) } = {}) {
    this.camera = camera;
    this.dom = dom;
    this.radius = radius;
    this.theta = theta;
    this.phi = phi;
    this.target = target.clone();

    this.rRadius = radius;
    this.rTheta = theta;
    this.rPhi = phi;
    this.rTarget = target.clone();

    this.minRadius = 5.2;
    this.maxRadius = 30;
    this.enabled = true;
    this.dragging = false;
    this.last = { x: 0, y: 0 };
    this.pointers = new Map();
    this.pinchStart = 0;
    this.pinchRadius = radius;
    this.onDrag = null;

    this._bind();
    this.apply(1);
  }

  _bind() {
    const el = this.dom;

    el.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      el.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.panning = e.shiftKey || e.button === 2;
      if (this.pointers.size === 1) {
        this.dragging = true;
        this.moved = 0;
        this.last = { x: e.clientX, y: e.clientY };
        el.classList.add('dragging');
      } else if (this.pointers.size === 2) {
        const p = [...this.pointers.values()];
        this.pinchStart = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
        this.pinchRadius = this.rRadius;
      }
    });

    el.addEventListener('contextmenu', (e) => e.preventDefault());

    el.addEventListener('pointermove', (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.pointers.size === 2) {
        const p = [...this.pointers.values()];
        const d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
        if (this.pinchStart > 0) {
          this.rRadius = clamp(this.pinchRadius * (this.pinchStart / d), this.minRadius, this.maxRadius);
        }
        return;
      }
      if (!this.dragging) return;
      const dx = e.clientX - this.last.x;
      const dy = e.clientY - this.last.y;
      this.moved = (this.moved || 0) + Math.abs(dx) + Math.abs(dy);
      this.last = { x: e.clientX, y: e.clientY };

      if (this.panning) {
        /* Shift + 拖动 / 右键拖动：平移镜头 */
        const scale = this.radius * 0.0018;
        const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
        const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
        this.rTarget.addScaledVector(right, -dx * scale).addScaledVector(up, dy * scale);
        return;
      }

      this.rTheta -= dx * 0.0052;
      this.rPhi = clamp(this.rPhi - dy * 0.0042, 0.42, 2.35);
      if (this.onDrag) this.onDrag();
    });

    const up = (e) => {
      this.pointers.delete(e.pointerId);
      if (this.pointers.size === 0) {
        this.dragging = false;
        el.classList.remove('dragging');
      }
      this.pinchStart = 0;
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);

    el.addEventListener(
      'wheel',
      (e) => {
        if (!this.enabled) return;
        e.preventDefault();
        this.rRadius = clamp(this.rRadius * (1 + e.deltaY * 0.0011), this.minRadius, this.maxRadius);
      },
      { passive: false }
    );
  }

  focusOn(pos, radius = 7.6) {
    const p = pos.clone();
    this.rTarget.copy(p);
    this.rRadius = clamp(radius, this.minRadius, this.maxRadius);
    const horiz = Math.hypot(p.x, p.z);
    if (horiz > 0.6) this.rTheta = Math.atan2(p.x, p.z) + 0.32;
    this.rPhi = clamp(1.22 - p.y * 0.06, 0.75, 1.7);
  }

  reset(radius = 14, theta = 0.5, phi = 1.22) {
    this.rTarget.set(0, 0, 0);
    this.rRadius = radius;
    this.rTheta = theta;
    this.rPhi = phi;
  }

  apply(dt) {
    const k = Math.min(1, dt * 2.6);
    this.radius = damp(this.radius, this.rRadius, 3.4, dt);
    this.theta = damp(this.theta, this.rTheta, 3.4, dt);
    this.phi = damp(this.phi, this.rPhi, 3.4, dt);
    this.target.lerp(this.rTarget, k);

    const r = this.radius;
    const x = this.target.x + r * Math.sin(this.phi) * Math.sin(this.theta);
    const y = this.target.y + r * Math.cos(this.phi);
    const z = this.target.z + r * Math.sin(this.phi) * Math.cos(this.theta);
    this.camera.position.set(x, y, z);
    this.camera.lookAt(this.target);
  }
}

/* ---------------- 贴图工具 ---------------- */
export function glowTexture(inner = 'rgba(255,236,200,1)', outer = 'rgba(255,200,120,0)', size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.32, inner.replace(/[\d.]+\)$/, '0.55)'));
  g.addColorStop(0.62, outer.replace(/[\d.]+\)$/, '0.16)'));
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function addGlow(parent, { color = 0xffdca8, size = 2.4, opacity = 0.85, position = [0, 0, 0] } = {}) {
  const mat = new THREE.SpriteMaterial({
    map: glowTexture(
      `rgba(${(color >> 16) & 255},${(color >> 8) & 255},${color & 255},1)`,
      `rgba(${(color >> 16) & 255},${(color >> 8) & 255},${color & 255},0)`
    ),
    transparent: true,
    opacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(size, size, 1);
  sp.position.set(...position);
  parent.add(sp);
  return sp;
}

/* ---------------- 星野 ---------------- */
export function makeStarfield({ count = 1400, radius = 120, color = 0xbcd0ff } = {}) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const phase = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const u = Math.random();
    const v = Math.random();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const r = radius * (0.62 + Math.random() * 0.38);
    pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    pos[i * 3 + 1] = r * Math.cos(phi) * 0.7;
    pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    size[i] = Math.random() * 1.7 + 0.5;
    phase[i] = Math.random() * Math.PI * 2;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(color) }, uPixel: { value: window.devicePixelRatio || 1 } },
    vertexShader: `
      attribute float aSize;
      attribute float aPhase;
      uniform float uTime;
      uniform float uPixel;
      varying float vAlpha;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aSize * uPixel * (52.0 / -mv.z);
        vAlpha = 0.35 + 0.65 * abs(sin(uTime * 0.55 + aPhase));
      }`,
    fragmentShader: `
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        vec2 d = gl_PointCoord - vec2(0.5);
        float r = length(d);
        if (r > 0.5) discard;
        float a = smoothstep(0.5, 0.0, r) * vAlpha;
        gl_FragColor = vec4(uColor, a * 0.9);
      }`,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.userData.tick = (t) => (mat.uniforms.uTime.value = t);
  return pts;
}

/* ---------------- 背景景深板 ---------------- */
export function makeBackdrop(url, { distance = 70, opacity = 1, fov = 42 } = {}) {
  const loader = new THREE.TextureLoader();
  const tex = loader.load(url);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity, depthWrite: false, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  mesh.position.z = -distance;
  mesh.renderOrder = -10;

  return {
    mesh,
    tex,
    update(w, h) {
      const d = distance;
      const frameH = 2 * Math.tan((fov * Math.PI) / 360) * d;
      const frameW = frameH * (w / h);
      const imgAspect = tex.image ? tex.image.width / tex.image.height : 16 / 9;
      let pw = frameW;
      let ph = frameW / imgAspect;
      if (ph < frameH) {
        ph = frameH;
        pw = frameH * imgAspect;
      }
      mesh.scale.set(pw * 1.02, ph * 1.02, 1);
    },
  };
}

/* ---------------- 尘埃粒子 ---------------- */
export function makeDust({ count = 500, spread = 18, color = 0xffd9a0, size = 0.06 } = {}) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * spread * 2;
    pos[i * 3 + 1] = (Math.random() - 0.5) * spread;
    pos[i * 3 + 2] = (Math.random() - 0.5) * spread * 2;
    seed[i] = Math.random() * Math.PI * 2;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(color) }, uSize: { value: size } },
    vertexShader: `
      attribute float aSeed;
      uniform float uTime;
      uniform float uSize;
      varying float vA;
      void main() {
        vec3 p = position;
        p.y += sin(uTime * 0.25 + aSeed) * 0.55;
        p.x += cos(uTime * 0.18 + aSeed * 1.7) * 0.45;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * 320.0 / -mv.z;
        vA = 0.25 + 0.55 * abs(sin(uTime * 0.7 + aSeed * 3.1));
      }`,
    fragmentShader: `
      uniform vec3 uColor;
      varying float vA;
      void main() {
        vec2 d = gl_PointCoord - vec2(0.5);
        float r = length(d);
        if (r > 0.5) discard;
        gl_FragColor = vec4(uColor, smoothstep(0.5, 0.0, r) * vA);
      }`,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.userData.tick = (t) => (mat.uniforms.uTime.value = t);
  return pts;
}

/* ---------------- HTML 标签投影 ---------------- */
export class LabelLayer {
  constructor(camera) {
    this.camera = camera;
    this.items = [];
    this.root = document.createElement('div');
    this.root.className = 'labels';
    document.body.appendChild(this.root);
    this.tmp = new THREE.Vector3();
  }

  add(el, anchor, { offset = [0, 0] } = {}) {
    this.root.appendChild(el);
    this.items.push({ el, anchor, offset });
    return el;
  }

  update() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const vis = [];

    for (const it of this.items) {
      const p = it.anchor.getWorldPosition(this.tmp);
      const v = p.project(this.camera);
      if (v.z > 1 || Math.abs(v.x) > 1.25 || Math.abs(v.y) > 1.25) {
        it.el.style.visibility = 'hidden';
        it.vis = false;
        continue;
      }
      if (!it.w) {
        it.w = it.el.offsetWidth || 90;
        it.h = it.el.offsetHeight || 26;
      }
      it._x = (v.x * 0.5 + 0.5) * w + it.offset[0];
      it._y = (-v.y * 0.5 + 0.5) * h + it.offset[1];
      /* 不要让标签钻进顶栏或底栏 */
      it._x = Math.min(Math.max(it._x, 70), w - 70);
      it._y = Math.min(Math.max(it._y, 98), h - 96);
      it.el.style.visibility = 'visible';
      it.vis = true;
      vis.push(it);
    }

    /* 简单避让：把重叠的标签向下推开，避免互相覆盖 */
    vis.sort((a, b) => a._y - b._y);
    for (let i = 0; i < vis.length; i++) {
      for (let j = 0; j < i; j++) {
        const a = vis[j];
        const b = vis[i];
        const dx = Math.abs(a._x - b._x);
        const dy = Math.abs(a._y - b._y);
        if (dx < (a.w + b.w) / 2 + 4 && dy < (a.h + b.h) / 2 + 3) {
          b._y = a._y + (a.h + b.h) / 2 + 3;
        }
      }
    }

    for (const it of vis) {
      it.el.style.left = `${it._x}px`;
      it.el.style.top = `${it._y}px`;
    }
  }
}

/* ---------------- 环形冲击波 ---------------- */
export function shockwave(scene, { color = 0xffd9a0, position = new THREE.Vector3(), max = 9, duration = 2.2, axis = 'z' } = {}) {
  const geo = new THREE.RingGeometry(0.85, 1, 128);
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(position);
  if (axis === 'x') mesh.rotation.y = Math.PI / 2;
  scene.add(mesh);

  let t = 0;
  const tick = (time, dt) => {
    t += dt;
    const k = Math.min(1, t / duration);
    mesh.scale.setScalar(1 + k * max);
    mat.opacity = (1 - k) * 0.7;
    if (k >= 1) {
      scene.remove(mesh);
      geo.dispose();
      mat.dispose();
    }
  };
  return tick;
}
