/**
 * 阶段 05 · 观点碰撞
 * 星际思想剧场：左右两个观点装置，交汇后展开比较
 */
import * as THREE from '../vendor/three.module.min.js';
import { createSpace, CameraRig, makeStarfield, makeBackdrop, makeDust, addGlow, shockwave } from './space.js';
import { topic, getViewpoint, getComparison } from '../data/topic.js';
import { mountChrome, showLoader, toast, store, hostOf } from './ui.js';

const canvas = document.getElementById('stage');
const space = createSpace(canvas, { fov: 44 });
const { scene, camera } = space;

const rig = new CameraRig(camera, canvas, { radius: 21, theta: 0, phi: 1.3 });

mountChrome({
  stage: 5,
  hints: ['拖动环视剧场', '滚轮缩放', '点击光片选择观点'],
});

/* ---------------- 场景背景 ---------------- */
const backdrop = makeBackdrop('assets/interstellar-theater-photo.webp', { distance: 64, opacity: 0.92, fov: 44 });
scene.add(backdrop.mesh);

const stars = makeStarfield({ count: 700, radius: 110, color: 0xc2d4ff });
scene.add(stars);

const dust = makeDust({ count: 320, spread: 14, color: 0xffdcaa, size: 0.05 });
scene.add(dust);

scene.fog = new THREE.FogExp2(0x050b1c, 0.012);

/* ---------------- 地面光轨 ---------------- */
const floorGroup = new THREE.Group();
scene.add(floorGroup);

const floorRings = [2.5, 3.3, 4.15, 5.05].map((r, i) => {
  const geo = new THREE.RingGeometry(r, r + 0.022 + i * 0.004, 160);
  const mat = new THREE.MeshBasicMaterial({
    color: i % 2 ? 0xf0d7a8 : 0xc9b0ff,
    transparent: true,
    opacity: 0.12,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = -2.05 + i * 0.004;
  m.userData.spin = (i % 2 ? 1 : -1) * (0.06 + i * 0.02);
  floorGroup.add(m);
  return m;
});

const beam = new THREE.Mesh(
  new THREE.CylinderGeometry(0.06, 2.9, 9, 40, 1, true),
  new THREE.MeshBasicMaterial({
    color: 0xd9c3a0,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
);
beam.position.y = 2.4;
scene.add(beam);

/* ---------------- 两个观点装置 ---------------- */
/* 装置横向位置随视口宽高比自适应，保证左右装置始终在画面内 */
const BASE_RADIUS = 17.5;
function deviceSpread() {
  const visibleH = 2 * BASE_RADIUS * Math.tan((44 * Math.PI) / 360);
  const visibleW = visibleH * (window.innerWidth / window.innerHeight);
  return Math.min(7.0, Math.max(4.2, visibleW * 0.27));
}

function makeDevice({ url, dir, tint }) {
  const tex = new THREE.TextureLoader().load(url);
  tex.colorSpace = THREE.SRGBColorSpace;

  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 5.4), mat);
  const x = dir * deviceSpread();
  mesh.position.set(x, 0.7, -1.4);
  scene.add(mesh);

  const glow = addGlow(scene, { color: tint, size: 6.8, opacity: 0.18, position: [x, 0.7, -2.2] });

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.5, 1.66, 120),
    new THREE.MeshBasicMaterial({
      color: tint, transparent: true, opacity: 0, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(x, -2.0, -1.4);
  scene.add(ring);

  return {
    mesh, mat, glow, ring,
    dir,
    homeX: x,
    baseY: 0.7,
    active: false,
    targetX: x,
    targetY: 0.7,
    vp: null,
  };
}

const goldDevice = makeDevice({ url: 'assets/device-a-warm-gold.webp', dir: -1, tint: 0xf0cf9a });
const violetDevice = makeDevice({ url: 'assets/device-b-cool-violet.webp', dir: 1, tint: 0xb2a2ff });

const devices = [goldDevice, violetDevice];

function relayout() {
  const spread = deviceSpread();
  devices.forEach((d) => {
    d.homeX = d.dir * spread;
    if (!d.active) {
      d.targetX = d.dir * spread;
      d.mesh.position.x = d.targetX;
    } else {
      d.targetX = d.dir * spread * 0.86;
    }
  });
}

/* ---------------- 选择逻辑 ---------------- */
const rail = document.getElementById('rail');
const guide = document.getElementById('guide');
const compareEl = document.getElementById('compare');
const dimsEl = document.getElementById('dims');
const dimViewEl = document.getElementById('dimView');
const verdictEl = document.getElementById('verdict');
const capL = document.getElementById('capL');
const capR = document.getElementById('capR');
const fullTextBox = document.createElement('aside');
fullTextBox.className = 'full-text-popover';
fullTextBox.setAttribute('role', 'tooltip');
fullTextBox.innerHTML =
  '<strong>完整来源摘要</strong><p></p>';
document.body.appendChild(fullTextBox);
let fullTextHideTimer = null;

function showFullText(card) {
  const text =
    card.dataset.fullText ||
    card.querySelector('.ab')?.textContent ||
    '';
  if (!text.trim()) return;
  clearTimeout(fullTextHideTimer);
  fullTextBox.querySelector('p').textContent = text;
  fullTextBox.classList.add('show');
  fullTextBox.scrollTop = 0;
}

function hideFullText(delay = 1200) {
  clearTimeout(fullTextHideTimer);
  fullTextHideTimer = setTimeout(() => {
    fullTextBox.classList.remove('show');
  }, delay);
}

rail.addEventListener('pointerover', (event) => {
  const card = event.target.closest('.slip');
  if (card) showFullText(card);
});
rail.addEventListener('focusin', (event) => {
  const card = event.target.closest('.slip');
  if (card) showFullText(card);
});
fullTextBox.addEventListener('pointerenter', () => clearTimeout(fullTextHideTimer));
document.addEventListener('pointerdown', (event) => {
  const target = event.target;
  if (!(target instanceof Element)) {
    hideFullText(0);
    return;
  }
  if (fullTextBox.contains(target) || target.closest('.slip')) return;
  hideFullText(0);
});
window.addEventListener('resize', () => hideFullText(0));
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') hideFullText(0);
});

let pickA = null;
let pickB = null;
let animating = false;

function buildSlips() {
  rail.innerHTML = '';
  if (!topic.viewpoints.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-note';
    empty.textContent =
      '本次检索没有形成可比较的真实来源观点，页面不会补写预设立场。';
    rail.appendChild(empty);
    return;
  }
  topic.viewpoints.forEach((v, i) => {
    const shell = document.createElement('div');
    shell.className = 'slip-shell';
    const card = document.createElement('article');
    card.className = 'slip';
    card.dataset.id = v.id;
    card.dataset.fullText = v.fullText || v.abstract;
    card.style.setProperty('--ry', `${(i - (topic.viewpoints.length - 1) / 2) * 9}deg`);
    const main = document.createElement('button');
    main.type = 'button';
    main.className = 'slip-main';
    main.setAttribute('aria-label', `选择观点：${v.short || v.headline}`);
    main.innerHTML = `
      <span class="pick-mark"></span>
      <div class="who"><span>${v.sourceType}</span><span class="yr">来源发布时间 ${v.year}</span></div>
      <h4>${v.headline}</h4>
      <div class="ab">${v.abstract}</div>
    `;
    main.addEventListener('click', () => pick(v.id));
    const favorite = document.createElement('button');
    favorite.type = 'button';
    favorite.className = 'slip-favorite';
    favorite.dataset.favorite = v.id;
    favorite.setAttribute('aria-pressed', 'false');
    favorite.setAttribute('aria-label', `收藏观点：${v.short || v.headline}`);
    favorite.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4l2.4 5.2 5.6.7-4.1 3.9 1 5.6-4.9-2.7-4.9 2.7 1-5.6L4 9.9l5.6-.7L12 4Z"></path></svg><span>收藏</span>';
    favorite.addEventListener('click', (event) => {
      event.stopPropagation();
      const saved = store.toggleFav(`viewpoint:${v.id}`);
      syncFavorite(favorite, saved);
      toast(saved ? '已收藏这个观点' : '已取消收藏', 1600);
    });
    syncFavorite(
      favorite,
      store.favorites().includes(`viewpoint:${v.id}`),
    );
    card.append(main, favorite);
    shell.appendChild(card);
    rail.appendChild(shell);
  });
}

function syncFavorite(button, saved) {
  button.classList.toggle('on', saved);
  button.setAttribute('aria-pressed', String(saved));
  const label = button.querySelector('span');
  if (label) label.textContent = saved ? '已收藏' : '收藏';
}

function syncSlips() {
  rail.querySelectorAll('.slip').forEach((el) => {
    const id = el.dataset.id;
    el.classList.toggle('picked-gold', id === pickA);
    el.classList.toggle('picked-violet', id === pickB);
    el.classList.toggle('dimmed', !!pickA && !!pickB && id !== pickA && id !== pickB);
    const mark = el.querySelector('.pick-mark');
    if (id === pickA) mark.textContent = '观点 A';
    else if (id === pickB) mark.textContent = '观点 B';
  });
}

function pick(id) {
  guide.classList.add('hide');
  if (pickA === id) {
    pickA = null;
    resetDevice(goldDevice);
  } else if (pickB === id) {
    pickB = null;
    resetDevice(violetDevice);
  } else if (!pickA) {
    pickA = id;
    activateDevice(goldDevice, id, '观点 A');
  } else if (!pickB) {
    pickB = id;
    activateDevice(violetDevice, id, '观点 B');
  } else {
    toast('先更换其中一个观点，再选择新的');
    return;
  }
  syncSlips();
  if (pickA && pickB) {
    store.setCollisionPair([pickA, pickB]);
    converge();
  }
}

function activateDevice(d, id, tag) {
  const v = getViewpoint(id);
  d.vp = v;
  d.active = true;
  d.mat.opacity = 1;
  d.glow.material.opacity = 0.5;
  d.ring.material.opacity = 0.55;
  d.targetX = d.dir * deviceSpread() * 0.86;
  d.targetY = 1.25;
  if (d === goldDevice) capL.textContent = v.short;
  else capR.textContent = v.short;
}

function resetDevice(d) {
  d.active = false;
  d.vp = null;
  d.mat.opacity = 0.5;
  d.glow.material.opacity = 0.18;
  d.ring.material.opacity = 0;
  d.targetX = d.dir * deviceSpread();
  d.targetY = 0.7;
  if (d === goldDevice) capL.textContent = '等待选择';
  else capR.textContent = '等待选择';
}

/* ---------------- 交汇动画 ---------------- */
function converge() {
  if (animating) return;
  animating = true;

  rig.reset(14.6, 0, 1.2);
  rig.rTarget.set(0, 1.35, 0);

  floorRings.forEach((r) => (r.material.opacity = 0.5));
  beam.material.opacity = 0.09;

  const a = getViewpoint(pickA);
  const b = getViewpoint(pickB);
  if (!a || !b || a.id === b.id) {
    animating = false;
    toast('当前没有可用于比较的两条观点');
    return;
  }
  store.setCollisionPair([a.id, b.id]);

  [goldDevice, violetDevice].forEach((d) => {
    d.targetX = d.dir * deviceSpread() * 0.82;
    d.targetY = 1.3;
    d.glow.material.opacity = 0.85;
  });

  let compareOpened = false;
  const finishConverge = () => {
    if (compareOpened) return;
    compareOpened = true;
    openCompare(a, b);
    animating = false;
  };
  /* 动画帧被系统限制时仍完成交互，不让比较入口卡在过场中。 */
  setTimeout(finishConverge, 2200);

  /* 两条能量流在中庭相遇 */
  const startT = performance.now();
  const comets = devices.map((d) => {
    const start = new THREE.Vector3(d.mesh.position.x, 0.9, -1.4);
    const end = new THREE.Vector3(0, 0.4, 0);
    const mid = start.clone().multiplyScalar(0.5).add(new THREE.Vector3(0, 1.2, 0.8));
    const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
    const sp = addGlow(scene, { color: d === goldDevice ? 0xffdca8 : 0xb9a8ff, size: 0.9, opacity: 0 });
    return { curve, sp };
  });

  let arrived = false;

  const tick = (t, dt) => {
    const k = Math.min(1, (performance.now() - startT) / 1500);
    comets.forEach((c) => {
      c.sp.material.opacity = k < 0.98 ? 0.9 : 0;
      c.sp.position.copy(c.curve.getPoint(k));
    });
    if (k >= 0.98 && !arrived) {
      arrived = true;
      space.onFrame(shockwave(scene, { color: 0xffe2b4, position: new THREE.Vector3(0, 0.3, 0), max: 12, duration: 2.4 }));
      space.onFrame(shockwave(scene, { color: 0xa99cff, position: new THREE.Vector3(0, 0.3, -0.6), max: 9, duration: 2.9 }));
      setTimeout(finishConverge, 380);
    }
  };
  space.onFrame(tick);
}

/* ---------------- 比较面板 ---------------- */
const DIMS = [
  ['divide', '核心分歧'],
  ['common', '共同点'],
  ['evidence', '论据差异'],
  ['stance', '立场差异'],
  ['limits', '双方局限'],
];

let currentCmp = null;
let currentAB = null;

function openCompare(a, b) {
  hideFullText(0);
  currentCmp = getComparison(a.id, b.id);
  currentAB = [a, b];
  if (!currentCmp) {
    toast('这两条观点暂无可比较的资料');
    return;
  }

  verdictEl.innerHTML = `
    <span class="k">${currentCmp.conflict ? '存在真实分歧' : '并未真正冲突'}</span>
    <span>${currentCmp.verdict}</span>`;

  dimsEl.innerHTML =
    DIMS.map(([k, label], i) => `<button class="dim-btn ${i === 0 ? 'on' : ''}" data-dim="${k}">${label}</button>`).join('') +
    `<button class="btn ghost swap" id="swapBtn">更换观点</button>`;

  dimsEl.querySelectorAll('[data-dim]').forEach((btn) => {
    btn.addEventListener('click', () => {
      dimsEl.querySelectorAll('.dim-btn').forEach((x) => x.classList.remove('on'));
      btn.classList.add('on');
      renderDim(btn.dataset.dim);
    });
  });
  dimsEl.querySelector('#swapBtn').addEventListener('click', resetAll);

  renderDim('divide');
  compareEl.classList.add('open');
  rail.classList.add('hide');
}

function renderDim(key) {
  const d = currentCmp.dims[key];
  const [a, b] = currentAB;
  dimViewEl.innerHTML = `
    <div class="lede">${d.lede}</div>
    <div class="dim-cols">
      <div class="dim-col">
        <div class="who">${a.short} · ${a.year}</div>
        <p>${d.a}</p>
      </div>
      <div class="dim-col v">
        <div class="who">${b.short} · ${b.year}</div>
        <p>${d.b}</p>
      </div>
    </div>
    <div class="foot">
      <span>观点来源</span>
      <a href="${a.source.url}" target="_blank" rel="noreferrer">${a.sourceType} · ${hostOf(a.source.url)}</a>
      <a href="${b.source.url}" target="_blank" rel="noreferrer">${b.sourceType} · ${hostOf(b.source.url)}</a>
      <span style="margin-left:auto">摘要由 AI 归纳，非原文引用</span>
    </div>`;
}

function resetAll() {
  pickA = null;
  pickB = null;
  store.clearCollisionPair();
  syncSlips();
  resetDevice(goldDevice);
  resetDevice(violetDevice);
  compareEl.classList.remove('open');
  rail.classList.remove('hide');
  guide.classList.remove('hide');
  floorRings.forEach((r) => (r.material.opacity = 0.12));
  beam.material.opacity = 0;
  rig.reset(19, 0, 1.28);
  rig.rTarget.set(0, 0.2, 0);
}

/* ---------------- 动画循环 ---------------- */
space.onFrame((t, dt) => {
  stars.userData.tick(t);
  dust.userData.tick(t);

  devices.forEach((d, i) => {
    d.mesh.position.x += (d.targetX - d.mesh.position.x) * Math.min(1, dt * 2.6);
    d.mesh.position.y += (d.targetY - d.mesh.position.y) * Math.min(1, dt * 2.6);
    d.mesh.position.y += Math.sin(t * 0.7 + i * 1.4) * 0.0016;
    d.mesh.quaternion.copy(camera.quaternion);
    d.mesh.rotateZ(Math.sin(t * 0.32 + i) * 0.014);
    d.ring.position.x = d.mesh.position.x;
    d.glow.position.x = d.mesh.position.x;
    d.glow.position.y = d.mesh.position.y;
    d.ring.material.opacity = d.active ? 0.45 + Math.sin(t * 1.4) * 0.12 : d.ring.material.opacity * 0.96;
  });

  floorRings.forEach((r) => {
    r.rotation.z += dt * r.userData.spin;
  });
  if (beam.material.opacity > 0) beam.rotation.y += dt * 0.12;

  rig.apply(dt);
});

/* ---------------- 启动 ---------------- */
buildSlips();
const loader = showLoader('正在进入思想剧场');
backdrop.update(window.innerWidth, window.innerHeight);
space.resize();
space.start();

setTimeout(() => {
  loader.done(280);
  rig.reset(17.5, 0, 1.3);
}, 620);

window.addEventListener('resize', () => {
  backdrop.update(window.innerWidth, window.innerHeight);
  relayout();
});
