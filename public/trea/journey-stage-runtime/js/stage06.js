/**
 * 阶段 06 · 重新认识
 * 星际知识档案馆：悬浮知识核心 + 不同形态的知识对象 + 知识脉络
 */
import * as THREE from '../vendor/three.module.min.js';
import { createSpace, CameraRig, makeStarfield, makeBackdrop, makeDust, addGlow, LabelLayer, ease } from './space.js';
import { topic, getComparison } from '../data/topic.js';
import {
  mountChrome,
  showLoader,
  toast,
  store,
  hostOf,
  journeyQuestion,
  journeyQuestionId,
} from './ui.js';
import {
  completeJourneyExploration,
  gardenCompletionUrl,
  getJourneyRunId,
  navigateTop,
} from '../../shared/garden-api.js';

function escapeHTML(value) {
  return String(value == null ? '' : value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

const canvas = document.getElementById('stage');
const space = createSpace(canvas, { fov: 42 });
const { scene, camera } = space;

const rig = new CameraRig(camera, canvas, { radius: 25, theta: 0.34, phi: 1.26 });
const labels = new LabelLayer(camera);

let completingJourney = false;

async function finishJourney() {
  if (completingJourney) return;
  completingJourney = true;
  toast('正在保存本次完整探索…', 4200);

  const question = journeyQuestion || topic.title;
  try {
    const result = await completeJourneyExploration({
      question,
      questionId: journeyQuestionId,
      runId: getJourneyRunId(question, journeyQuestionId),
    });
    navigateTop(
      gardenCompletionUrl({
        completionId: result.completion.id,
        question,
        questionId: result.completion.questionId,
      }),
    );
  } catch (error) {
    completingJourney = false;
    toast(
      error instanceof Error
        ? error.message
        : '本次探索暂时无法保存，请稍后重试。',
      5200,
    );
  }
}

mountChrome({
  stage: 6,
  hints: ['拖动环视档案馆', '滚轮缩放', 'Shift 拖动平移', '点击知识对象回顾'],
  onEnd: finishJourney,
});

/* ---------------- 背景 ---------------- */
const backdrop = makeBackdrop('assets/cosmic-knowledge-archive-photo.webp', { distance: 68, opacity: 0.82 });
scene.add(backdrop.mesh);

const stars = makeStarfield({ count: 900, radius: 120 });
scene.add(stars);

const dust = makeDust({ count: 380, spread: 15, color: 0xffd9a8, size: 0.05 });
scene.add(dust);

scene.fog = new THREE.FogExp2(0x050b1c, 0.013);

/* ---------------- 知识核心 ---------------- */
const coreGroup = new THREE.Group();
scene.add(coreGroup);

const coreTex = new THREE.TextureLoader().load('assets/knowledge-core-device.webp');
coreTex.colorSpace = THREE.SRGBColorSpace;
const coreMat = new THREE.MeshBasicMaterial({ map: coreTex, transparent: true, depthWrite: false, toneMapped: false });
const coreMesh = new THREE.Mesh(new THREE.PlaneGeometry(6.7, 6.7), coreMat);
coreGroup.add(coreMesh);

const coreGlow = addGlow(coreGroup, { color: 0x9c88ff, size: 9.5, opacity: 0.4 });

/* 围绕核心的真实三维金环 */
const coreRings = [
  { r: 3.15, tube: 0.014, tilt: [1.28, 0.12, 0.3], speed: 0.1 },
  { r: 3.55, tube: 0.01, tilt: [1.52, -0.2, -0.5], speed: -0.075 },
  { r: 2.8, tube: 0.008, tilt: [1.1, 0.4, 0.1], speed: 0.13 },
].map((s) => {
  const m = new THREE.Mesh(
    new THREE.TorusGeometry(s.r, s.tube, 8, 200),
    new THREE.MeshStandardMaterial({
      color: 0xe6c78f, metalness: 0.95, roughness: 0.24, emissive: 0x5c451c, emissiveIntensity: 1.1,
    })
  );
  m.rotation.set(...s.tilt);
  m.userData.speed = s.speed;
  coreGroup.add(m);
  return m;
});

/* ---------------- 知识对象 ---------------- */
const GOLD = 0xf0d0a0;
const VIOLET = 0xb0a0ff;

function slipTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 256, 160);
  g.addColorStop(0, 'rgba(255,226,170,0.42)');
  g.addColorStop(0.55, 'rgba(255,214,150,0.16)');
  g.addColorStop(1, 'rgba(190,170,255,0.3)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 160);
  ctx.strokeStyle = 'rgba(255,232,190,0.55)';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(12, 12, 232, 136);
  ctx.strokeStyle = 'rgba(255,232,190,0.2)';
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(30, 44 + i * 18);
    ctx.lineTo(150 + (i % 3) * 30, 44 + i * 18);
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const slipTex = slipTexture();

function edgeLines(geo, color, opacity = 0.5) {
  const e = new THREE.LineSegments(
    new THREE.EdgesGeometry(geo),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  return e;
}

function buildForm(kind, color, idx) {
  const g = new THREE.Group();

  if (kind === '观点') {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(1.24, 0.78),
      new THREE.MeshBasicMaterial({
        map: slipTex, transparent: true, opacity: 0.9, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      })
    );
    g.add(m);
    g.add(edgeLines(new THREE.PlaneGeometry(1.24, 0.78), 0xffe6bb, 0.35));
  } else if (kind === '历史资料') {
    if (idx % 2 === 0) {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.4, 0.46),
        new THREE.MeshStandardMaterial({ color: 0x2a3550, metalness: 0.6, roughness: 0.5, emissive: 0x1a2438, emissiveIntensity: 0.7 })
      );
      g.add(box);
      g.add(edgeLines(new THREE.BoxGeometry(0.62, 0.4, 0.46), 0xe0bd84, 0.75));
      const band = new THREE.Mesh(
        new THREE.BoxGeometry(0.64, 0.06, 0.48),
        new THREE.MeshStandardMaterial({ color: 0xd9b87f, metalness: 0.95, roughness: 0.3, emissive: 0x3a2a0c, emissiveIntensity: 1 })
      );
      g.add(band);
    } else {
      const roll = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.12, 0.86, 24),
        new THREE.MeshStandardMaterial({ color: 0xe8dcc0, metalness: 0.2, roughness: 0.65, emissive: 0x2a2418, emissiveIntensity: 0.6 })
      );
      roll.rotation.z = Math.PI / 2;
      g.add(roll);
      const ring1 = new THREE.Mesh(
        new THREE.TorusGeometry(0.125, 0.018, 8, 40),
        new THREE.MeshStandardMaterial({ color: 0xe2bf85, metalness: 0.95, roughness: 0.28, emissive: 0x4a3612, emissiveIntensity: 1.2 })
      );
      ring1.position.x = 0.26;
      ring1.rotation.y = Math.PI / 2;
      g.add(ring1);
      const ring2 = ring1.clone();
      ring2.position.x = -0.26;
      g.add(ring2);
    }
  } else if (kind === '成因') {
    const wire = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.26, 0),
      new THREE.MeshBasicMaterial({ color: 0xd9b478, wireframe: true, transparent: true, opacity: 0.85 })
    );
    g.add(wire);
    const bead = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 16, 16),
      new THREE.MeshStandardMaterial({ color: 0xffe9c4, emissive: 0xe0b070, emissiveIntensity: 2.6, metalness: 0.6, roughness: 0.25 })
    );
    g.add(bead);
    g.add(addGlow(g, { color: GOLD, size: 0.9, opacity: 0.5 }));
  } else if (kind === '争议') {
    const s1 = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 16, 16),
      new THREE.MeshStandardMaterial({ color: 0xffe6bb, emissive: 0xe8b46a, emissiveIntensity: 3, metalness: 0.5, roughness: 0.3 })
    );
    s1.position.x = -0.3;
    const s2 = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 16, 16),
      new THREE.MeshStandardMaterial({ color: 0xd7caff, emissive: 0x8a76e0, emissiveIntensity: 3, metalness: 0.5, roughness: 0.3 })
    );
    s2.position.x = 0.3;
    const link = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.3, 0, 0), new THREE.Vector3(0.3, 0, 0)]),
      new THREE.LineBasicMaterial({ color: 0xd9c8a0, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending })
    );
    g.add(s1, s2, link);
    g.add(addGlow(g, { color: 0xc0a8ff, size: 1.3, opacity: 0.32 }));
  } else {
    /* 未解决 */
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.26, 0.012, 6, 80, Math.PI * 1.55),
      new THREE.MeshBasicMaterial({ color: VIOLET, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    ring.rotation.z = Math.PI * 0.2;
    const dot = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xe6dcff })
    );
    dot.position.set(0.26, 0, 0);
    g.add(ring, dot);
    g.add(addGlow(g, { color: VIOLET, size: 1.0, opacity: 0.45 }));
  }

  return g;
}

/* 节点定义 */
const nodeDefs = [];

const vpPos = [
  { theta: 0.9, phi: 0.95, r: 3.4 },
  { theta: 2.3, phi: 1.1, r: 3.5 },
  { theta: 3.7, phi: 0.9, r: 3.3 },
];
const displayedViewpoints = topic.viewpoints
  .filter((viewpoint) => viewpoint && viewpoint.id)
  .slice(0, vpPos.length);
displayedViewpoints.forEach((v, i) => {
  nodeDefs.push({
    id: v.id,
    kind: '观点',
    color: GOLD,
    title: v.headline,
    sub: `${v.short} · ${v.year}`,
    href: '05-collision.html',
    hrefText: '回到观点碰撞',
    stage: '阶段 05',
    body: v.abstract,
    source: v.source,
    pos: vpPos[i],
  });
});

topic.factors.slice(0, 2).forEach((f, i) => {
  nodeDefs.push({
    id: f.id,
    kind: '成因',
    color: GOLD,
    title: f.title,
    sub: f.category,
    href: '04-origin.html',
    hrefText: '回到成因探索',
    stage: '阶段 04',
    body: f.summary,
    pos: [
      { theta: 5.0, phi: 1.25, r: 3.2 },
      { theta: 5.9, phi: 0.85, r: 3.6 },
    ][i],
  });
});

const storedPair = store.collisionPair();
const selectedViewpoints = [];
for (const id of storedPair) {
  const viewpoint = topic.viewpoints.find((item) => item.id === id);
  if (viewpoint && !selectedViewpoints.some((item) => item.id === viewpoint.id)) {
    selectedViewpoints.push(viewpoint);
  }
}
const selectedPair =
  selectedViewpoints.length === 2 ? selectedViewpoints : [];
const selectedComparison =
  selectedPair.length === 2
    ? getComparison(selectedPair[0].id, selectedPair[1].id)
    : null;
const comparisonPair =
  selectedPair.length === 2
    ? selectedPair
    : topic.viewpoints.slice(0, 2);
const displayedComparison =
  comparisonPair.length === 2
    ? getComparison(comparisonPair[0].id, comparisonPair[1].id)
    : null;
const isReferenceComparison =
  selectedPair.length !== 2 &&
  comparisonPair.length === 2 &&
  Boolean(displayedComparison);

if (selectedPair.length === 2) {
  nodeDefs.push({
    id: 'selected-comparison',
    kind: '争议',
    color: VIOLET,
    title: selectedComparison?.typeLabel || '本次观点比较',
    sub: `${selectedPair[0].short} × ${selectedPair[1].short}`,
    href: '05-collision.html',
    hrefText: '回看本次比较',
    stage: '阶段 05',
    body:
      selectedComparison?.verdict ||
      '两条来源已由你选入比较；当前接口只提供原文摘要，不把它解释成已经被证明的立场冲突。',
    pos: { theta: 1.6, phi: 1.42, r: 3.9 },
  });
} else if (isReferenceComparison) {
  nodeDefs.push({
    id: 'reference-comparison',
    kind: '争议',
    color: VIOLET,
    shortLabel: '系统参照',
    title:
      `系统参照：${displayedComparison?.typeLabel || '两条公开观点对照'}`,
    sub: `${comparisonPair[0].short} × ${comparisonPair[1].short}`,
    href: '05-collision.html',
    hrefText: '完成观点双选',
    stage: '阶段 05',
    body:
      `${displayedComparison?.verdict || '两条来源提供了可对照的公开表达。'} ` +
      '本轮尚未完成观点双选；这里只把它们作为系统阅读参照，不记录成你的实际选择，也不替作者补写立场。',
    pos: { theta: 1.6, phi: 1.42, r: 3.9 },
  });
} else {
  nodeDefs.push({
    id: 'comparison-missing',
    kind: '未解决',
    color: VIOLET,
    title: '尚未完成观点比较',
    sub: '资料不足 · 未选择两条观点',
    href: '05-collision.html',
    hrefText: '返回观点碰撞',
    stage: '阶段 05',
    body:
      '本次没有记录你实际选择的两条观点。重新认识不会套用其他话题的预设分歧，也不会补写作者立场。',
    pos: { theta: 1.6, phi: 1.42, r: 3.9 },
  });
}

topic.revisit.unresolved.slice(0, 2).forEach((u, i) => {
  nodeDefs.push({
    id: `u${i}`,
    kind: '未解决',
    color: VIOLET,
    title: u.title,
    sub: u.status,
    body: u.body,
    href: null,
    stage: '本次探索',
    pos: [
      { theta: 4.35, phi: 1.5, r: 3.7 },
      { theta: 2.95, phi: 1.6, r: 3.9 },
    ][i],
  });
});

selectedPair.forEach((viewpoint, i) => {
  const source = viewpoint.source;
  if (!source || !source.url) return;
  nodeDefs.push({
    id: `selected-source-${i}`,
    kind: '历史资料',
    color: GOLD,
    title: source.title || viewpoint.sourceTitle || viewpoint.short,
    sub: `${viewpoint.org || viewpoint.author || '来源身份未标注'} · ${viewpoint.year || '时间未知'}`,
    body:
      `这是你在本次观点碰撞中实际选择的来源。摘要为系统归纳，作者公开内容与完整语境以原文为准。`,
    source,
    href: null,
    stage: '原始文献',
    pos: [
      { theta: 0.2, phi: 1.55, r: 3.6 },
      { theta: 6.4, phi: 1.32, r: 3.4 },
    ][i] || { theta: 0.2 + i, phi: 1.4, r: 3.5 },
  });
});

/* 生成三维对象 */
const nodeMeshes = [];
const nodes = nodeDefs.map((def, i) => {
  const p = def.pos;
  const R = p.r * 1.78;
  const pos = new THREE.Vector3(
    R * Math.sin(p.phi) * Math.cos(p.theta),
    R * Math.cos(p.phi),
    R * Math.sin(p.phi) * Math.sin(p.theta)
  );

  const group = buildForm(def.kind, def.color, i);
  const from = pos.clone().multiplyScalar(2.25);
  from.y += 1.6;
  group.position.copy(from);
  group.userData.fromPos = from;
  group.userData.basePos = pos.clone();
  group.userData.idx = i;
  group.userData.phase = Math.random() * Math.PI * 2;
  scene.add(group);

  const hit = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 10), new THREE.MeshBasicMaterial({ visible: false }));
  hit.userData.nodeId = def.id;
  group.add(hit);
  nodeMeshes.push(hit);

  const label = document.createElement('div');
  label.className = `node-label ${def.color === VIOLET ? 'violet' : ''}`;
  const shortTag =
    def.shortLabel ||
    (def.kind === '观点' || def.kind === '成因'
      ? `${def.kind} · ${def.sub.split(' · ')[0]}`
      : def.kind);
  label.innerHTML = `<span class="pin"></span>${shortTag}`;
  label.title = def.title;
  label.addEventListener('click', (e) => {
    e.stopPropagation();
    selectNode(def.id);
  });
  labels.add(label, group);

  return { def, group, pos, hit, label };
});

/* ---------------- 知识脉络连线 ---------------- */
const linkPairs = [];
const comparisonId = selectedPair.length === 2
  ? 'selected-comparison'
  : isReferenceComparison
    ? 'reference-comparison'
    : 'comparison-missing';

comparisonPair.forEach((viewpoint, index) => {
  linkPairs.push([viewpoint.id, comparisonId]);
  if (topic.factors[index]) {
    linkPairs.push([viewpoint.id, `f${index + 1}`]);
  }
});

selectedPair.forEach((viewpoint, index) => {
  if (selectedPair[index]?.source?.url) {
    linkPairs.push([viewpoint.id, `selected-source-${index}`]);
  }
});

if (topic.factors.length >= 2) {
  linkPairs.push(['f1', 'f2']);
}
if (topic.revisit.unresolved[0] && topic.factors[1]) {
  linkPairs.push(['u0', 'f2']);
}
if (topic.revisit.unresolved[1] && displayedViewpoints[2]) {
  linkPairs.push(['u1', displayedViewpoints[2].id]);
}

const links = [];
linkPairs.forEach(([a, b], i) => {
  const na = nodes.find((n) => n.def.id === a);
  const nb = nodes.find((n) => n.def.id === b);
  if (!na || !nb) return;
  const mid = na.pos.clone().add(nb.pos).multiplyScalar(0.5);
  mid.normalize().multiplyScalar(na.pos.length() * 0.86);
  const curve = new THREE.QuadraticBezierCurve3(na.pos.clone(), mid, nb.pos.clone());
  const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(36));
  const mat = new THREE.LineBasicMaterial({
    color: 0xd8bd88, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const line = new THREE.Line(geo, mat);
  scene.add(line);
  links.push({ line, mat, delay: 1.2 + i * 0.16 });
});

/* ---------------- 叙事栏 ---------------- */
const narrative = document.getElementById('narrative');
const rv = topic.revisit;
const initialViewKey = window.ZYIdentity.scopedKey(
  'zhiyin-initial-view',
  journeyQuestion || topic.title,
  journeyQuestionId,
);
let initialView = null;
try {
  const storedInitialView = JSON.parse(
    localStorage.getItem(initialViewKey) || 'null',
  );
  if (storedInitialView && String(storedInitialView.text || '').trim()) {
    initialView = {
      text: String(storedInitialView.text).trim(),
      savedAt: String(storedInitialView.savedAt || ''),
    };
  }
} catch {
  initialView = null;
}
const selectionNote =
  selectedPair.length === 2
    ? `本次实际比较：${selectedPair[0].short} × ${selectedPair[1].short}。下面只整理这两条来源、当前问题因素与本轮未解问题。`
    : isReferenceComparison
      ? `本轮尚未完成观点双选；下面以 ${comparisonPair[0].short} × ${comparisonPair[1].short} 作为系统阅读参照，不记录成你的实际选择，也不替任何作者补写立场。`
      : '本次没有记录到两条实际选中的观点；因此不生成预设分歧，也不替任何作者补写立场。';
const comparisonDims = displayedComparison?.dims || {};

function comparisonText(value, fallback) {
  const normalized = String(value == null ? '' : value).trim();
  if (
    !normalized ||
    /^(undefined|null|nan|\[object object\])$/i.test(normalized)
  ) {
    return fallback;
  }
  return normalized;
}

function comparisonBody(dim, label) {
  if (!dim || typeof dim !== 'object') {
    return `本次没有足够依据归纳${label}。`;
  }
  const parts = [dim.lede, dim.a, dim.b]
    .map((value) => comparisonText(value, ''))
    .filter(Boolean);
  return parts.length > 0
    ? parts.map(escapeHTML).join(' ')
    : `本次没有足够依据归纳${label}。`;
}

function entryHTML({ id, idx, title, body, extra = '' }) {
  return `
    <button class="entry" data-id="${id}">
      <span class="fav" data-fav="${id}">✦</span>
      <div class="top">
        ${idx ? `<span class="idx">${idx}</span>` : ''}
        ${title ? `<h3>${title}</h3>` : ''}
      </div>
      <p>${body}</p>
      ${extra ? `<div class="meta">${extra}</div>` : ''}
    </button>`;
}

narrative.innerHTML = `
  <div class="narr-head fade-in">
    <div class="eyebrow">阶段 06 · 重新认识</div>
    <h1>经过这次探索，能否<br />更完整地认识它？</h1>
  </div>

  <section class="sec">
    <div class="sec-head"><span class="no">01</span><h2>最初的问题</h2></div>
    <div class="q" style="padding-left:18px;border-left:1px solid var(--line-strong);font-family:var(--serif);font-size:17px;line-height:1.8;color:var(--gold-2)">${escapeHTML(rv.question)}</div>
    ${rv.questionNote ? `<p class="note" style="margin-top:14px;font-size:12.5px;line-height:1.95;color:var(--muted)">${escapeHTML(rv.questionNote)}</p>` : ''}
    <p class="note" style="margin-top:8px;font-size:12.5px;line-height:1.95;color:var(--muted)">${escapeHTML(selectionNote)}</p>
    ${initialView ? `
      <div class="note" style="margin-top:16px;padding:14px 16px;border-left:1px solid rgba(229,195,132,.42);background:rgba(229,195,132,.04);">
        <span style="display:block;margin-bottom:7px;color:var(--gold-3);font-size:9px;letter-spacing:.18em;">你在观点速览留下的初始判断</span>
        <p style="margin:0;color:rgba(242,236,225,.76);font-size:12.5px;line-height:1.9;">${escapeHTML(initialView.text)}</p>
      </div>` : ''}
  </section>

  <section class="sec">
    <div class="sec-head"><span class="no">02</span><h2>关键发现</h2><span class="count">${rv.findings.length} 条</span></div>
    ${rv.findings.length > 0 ? rv.findings
      .map((f, i) =>
        entryHTML({
          id: `finding-${i}`,
          idx: f.n,
          title:
            f.title === '本次探索的关键发现'
              ? ''
              : f.title,
          body: f.body,
          extra: f.refs
            ? f.refs
                .map((r) => {
                  const n = nodes.find((x) => x.def.id === r);
                  if (!n) return '';
                  return `<span class="link" data-jump="${r}">查看 ${n.def.kind} · ${n.def.sub.split(' · ')[0]}</span>`;
                })
                .join('')
            : '',
        })
      )
      .join('') : '<div class="empty-note">本次资料不足以生成关键发现。</div>'}
  </section>

  <section class="sec">
    <div class="sec-head"><span class="no">03</span><h2>共同点与可比较分歧</h2><span class="count">${selectedPair.length === 2 ? '02 条实际选择' : isReferenceComparison ? '系统参照 · 非用户双选' : '资料不足'}</span></div>
    ${comparisonPair.length === 2 && displayedComparison ? `
      <div class="entry" style="cursor:default">
        <div class="top"><span class="idx">${selectedPair.length === 2 ? 'A × B' : '系统参照'}</span><h3>${escapeHTML(displayedComparison.typeLabel)}</h3></div>
        ${isReferenceComparison ? `<p class="note">本轮未完成双选。以下使用两条本次真实来源作为阅读参照，状态不会计作你的实际比较选择。</p>` : ''}
        <p data-comparison="common"><b>共同点：</b>${comparisonBody(comparisonDims.common, '共同点')}</p>
        <p data-comparison="divide"><b>可比较分歧：</b>${comparisonBody(comparisonDims.divide, '可比较分歧')}</p>
        <p data-comparison="evidence"><b>双方依据：</b>${comparisonBody(comparisonDims.evidence, '双方依据')}</p>
        <p data-comparison="limits"><b>核验限制：</b>${comparisonBody(comparisonDims.limits, '双方局限')}</p>
        <div class="meta">
          <a class="link" href="${escapeHTML(comparisonPair[0].source.url)}" target="_blank" rel="noreferrer">${escapeHTML(comparisonPair[0].sourceType)} · ${escapeHTML(comparisonPair[0].short)} ↗</a>
          <a class="link" href="${escapeHTML(comparisonPair[1].source.url)}" target="_blank" rel="noreferrer">${escapeHTML(comparisonPair[1].sourceType)} · ${escapeHTML(comparisonPair[1].short)} ↗</a>
          ${comparisonPair.map((viewpoint) => {
            const favoriteId = `viewpoint:${viewpoint.id}`;
            const saved = store.favorites().includes(favoriteId);
            return `<button class="pair-favorite ${saved ? 'on' : ''}" type="button" data-fav="${favoriteId}" aria-pressed="${saved ? 'true' : 'false'}"><span aria-hidden="true">✦</span><span data-fav-label>${saved ? '已收藏观点' : '收藏观点'}</span></button>`;
          }).join('')}
        </div>
      </div>` : `<div class="empty-note" data-comparison-empty>
        <p>本次没有记录到两条实际选中的观点。</p>
        <p data-comparison-fallback="common">本次没有足够依据归纳共同点。</p>
        <p data-comparison-fallback="divide">本次没有足够依据归纳可比较分歧。</p>
        <p data-comparison-fallback="evidence">本次没有足够依据比较双方依据。</p>
        <p data-comparison-fallback="limits">本次没有足够依据归纳双方局限。</p>
      </div>`}
  </section>

  <section class="sec">
    <div class="sec-head"><span class="no">04</span><h2>值得重新思考的地方</h2><span class="count">${rv.blindspots.length} 条</span></div>
    ${rv.blindspots.length > 0 ? rv.blindspots
      .map((b, i) =>
        entryHTML({
          id: `blind-${i}`,
          idx: String(i + 1).padStart(2, '0'),
          title: '',
          body: b.body,
        })
      )
      .join('') : '<div class="empty-note">没有足够资料形成可解释的认知盲区。</div>'}
    <div class="ask">
      <b>关于你自己：</b>${initialView
        ? '已保留你在观点速览写下的初始判断，仅作为本次探索的起点。'
        : '尚未记录初始判断。可在观点速览补充后，回到这里对照。'}
    </div>
  </section>

  <section class="sec">
    <div class="sec-head"><span class="no">05</span><h2>需要继续核验</h2><span class="count">${(rv.verification || []).length} 条</span></div>
    ${(rv.verification || []).length > 0 ? rv.verification
      .map((v, i) =>
        entryHTML({
          id: `verify-${i}`,
          idx: String(i + 1).padStart(2, '0'),
          title: v.title,
          body: v.body,
        })
      )
      .join('') : '<div class="empty-note">本次没有整理出独立的待核验清单；这不等于所有信息均已被独立证实。</div>'}
  </section>

  <section class="sec">
    <div class="sec-head"><span class="no">06</span><h2>仍未解决的问题</h2><span class="count">${rv.unresolved.length} 条</span></div>
    ${rv.unresolved.length > 0 ? rv.unresolved
      .map((u, i) =>
        entryHTML({
          id: `u${i}`,
          title: u.title,
          body: u.body,
          extra: `<span class="link" data-jump="u${i}">在知识图谱中查看</span>`,
        })
      )
      .join('') : '<div class="empty-note">本次没有整理出可回查的未解问题；这不等于问题已经解决。</div>'}
  </section>

  <section class="sec" id="sec-extend">
    <div class="sec-head"><span class="no">07</span><h2>延伸探索</h2><span class="count">${rv.extensions.length} 条</span></div>
    ${rv.extensions.length > 0 ? rv.extensions
      .map(
        (e, i) => `
      <button class="entry" data-ext="${i}">
        <div class="top"><span class="idx">Q${i + 1}</span><h3>${e.q}</h3></div>
        <p>${e.why}</p>
        <div class="meta"><span class="link">${e.hint}</span></div>
      </button>`
      )
      .join('') : '<div class="empty-note">证据不足，暂不生成延伸问题。</div>'}
  </section>

  <div style="height:30px"></div>
`;

/* ---------------- 交互 ---------------- */
const panel = document.getElementById('nodePanel');
const panelBody = document.getElementById('npBody');
const favN = document.getElementById('favN');
let activeId = null;

/* 叙事栏与 3D 场景分栏：把 3D 主体推到画面右半区，避免被文字栏遮挡 */
function sideShift(radius) {
  if (window.innerWidth <= 900) return 0;
  const colW = document.getElementById('narrative').getBoundingClientRect().width;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const visibleW = 2 * radius * Math.tan((42 * Math.PI) / 360) * (vw / vh);
  const offsetPx = (colW + vw) / 2 - vw / 2;
  return (offsetPx / vw) * visibleW;
}

function shiftTarget(amount) {
  if (window.innerWidth <= 900) {
    /* 小屏：叙事栏变成下半屏抽屉，把核心推到上方可见区 */
    const radius = rig.rRadius || 17.5;
    const visibleH = 2 * radius * Math.tan((42 * Math.PI) / 360);
    rig.rTarget.y -= visibleH * 0.26;
    return;
  }
  if (!amount) return;
  const phi = rig.rPhi;
  const theta = rig.rTheta;
  const fwd = new THREE.Vector3(
    -Math.sin(phi) * Math.sin(theta),
    -Math.cos(phi),
    -Math.sin(phi) * Math.cos(theta)
  ).normalize();
  const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
  rig.rTarget.addScaledVector(right, -amount);
}

function selectNode(id) {
  const node = nodes.find((n) => n.def.id === id);
  if (!node) return;
  activeId = id;

  const pos = node.group.position.clone();
  rig.focusOn(pos, 10.2);
  shiftTarget(sideShift(10.2) * 0.8);

  nodes.forEach((n) => {
    const on = n.def.id === id;
    n.group.scale.setScalar(on ? 1.4 : 0.94);
    n.label.classList.toggle('active', on);
    n.label.classList.toggle('dim', !on);
  });

  /* 高亮该节点参与的连线 */
  links.forEach((l, i) => {
    const pair = linkPairs[i];
    l.mat.opacity = pair && pair.includes(id) ? 0.55 : 0.1;
  });

  renderPanel(node.def);
  panel.classList.add('open');

  const target = document.querySelector(`.entry[data-id="${id}"]`);
  if (target) {
    document.querySelectorAll('.entry').forEach((e) => e.classList.remove('on'));
    target.classList.add('on');
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

function renderPanel(def) {
  const isResolved = def.kind === '未解决';
  panelBody.innerHTML = `
    <div class="kind">${def.kind} · ${def.stage}</div>
    <h3>${def.title}</h3>
    <p>${def.body}</p>
    ${def.source && def.source.url ? `<div class="sources" style="margin-top:16px">
        <a class="source" href="${def.source.url}" target="_blank" rel="noreferrer">
          <div class="t">${def.source.title}</div>
          <div class="m">${hostOf(def.source.url)}</div>
        </a>
      </div>` : ''}
    <div class="row">
      ${
        isResolved
          ? `<button class="btn" data-ext-jump>继续探索</button>`
          : def.href
          ? `<a class="btn" href="${def.href}">${def.hrefText}</a>`
          : ''
      }
      <button class="btn ghost" data-close-panel>留在图谱</button>
    </div>`;

  panelBody.querySelector('[data-close-panel]')?.addEventListener('click', closePanel);
  panelBody.querySelector('[data-ext-jump]')?.addEventListener('click', () => {
    document.getElementById('sec-extend').scrollIntoView({ behavior: 'smooth', block: 'start' });
    toast('已跳到延伸探索：这些是当前资料无法回答的问题');
  });
}

function closePanel() {
  panel.classList.remove('open');
  activeId = null;
  nodes.forEach((n) => {
    n.group.scale.setScalar(1);
    n.label.classList.remove('active', 'dim');
  });
  links.forEach((l) => (l.mat.opacity = l.base ?? 0.28));
}

document.getElementById('npClose').addEventListener('click', closePanel);

narrative.addEventListener('click', (e) => {
  const fav = e.target.closest('[data-fav]');
  if (fav) {
    e.stopPropagation();
    const on = store.toggleFav(fav.dataset.fav);
    fav.classList.toggle('on', on);
    fav.setAttribute('aria-pressed', String(on));
    const label = fav.querySelector('[data-fav-label]');
    if (label) label.textContent = on ? '已收藏观点' : '收藏观点';
    favN.textContent = store.favorites().length;
    toast(on ? '已收藏这个知识节点' : '已取消收藏', 1600);
    return;
  }
  const jump = e.target.closest('[data-jump]');
  if (jump) {
    e.stopPropagation();
    selectNode(jump.dataset.jump);
    return;
  }
  const ext = e.target.closest('[data-ext]');
  if (ext) {
    toast('已记录为待探索问题，可在结束探索时一并保存');
    ext.classList.toggle('on');
    return;
  }
  const entry = e.target.closest('.entry');
  if (entry && entry.dataset.id) {
    const id = entry.dataset.id;
    if (nodes.find((n) => n.def.id === id)) selectNode(id);
  }
});

/* 收藏状态回填 */
store.favorites().forEach((id) => {
  const el = document.querySelector(`[data-fav="${id}"]`);
  if (el) el.classList.add('on');
});
favN.textContent = store.favorites().length;

document.getElementById('favCount').addEventListener('click', () => {
  const list = store.favorites();
  if (!list.length) {
    toast('还没有收藏观点或知识节点');
    return;
  }
  toast(`已收藏 ${list.length} 项；收藏会随「保存本次探索」一起导出`);
});

document.getElementById('saveBtn').addEventListener('click', () => {
  store.save({
    questionId: journeyQuestionId || null,
    topic: topic.title,
    selectedViewpointIds: selectedPair.map((viewpoint) => viewpoint.id),
    comparison: selectedComparison?.verdict || null,
    stage: 6,
    savedAt: new Date().toISOString(),
    favorites: store.favorites(),
    nodes: nodes.map((n) => ({ id: n.def.id, kind: n.def.kind, title: n.def.title })),
    openQuestions: rv.unresolved.map((u) => u.title),
    extensions: rv.extensions.map((x) => x.q),
  });
  toast('探索记录已保存为 JSON 文件');
});

document.getElementById('endBtn').addEventListener('click', finishJourney);

/* 画布拾取 */
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let downPos = null;

canvas.addEventListener('pointerdown', (e) => (downPos = { x: e.clientX, y: e.clientY }));
canvas.addEventListener('pointerup', (e) => {
  if (!downPos) return;
  const moved = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
  downPos = null;
  if (moved > 7) return;
  ndc.x = (e.clientX / window.innerWidth) * 2 - 1;
  ndc.y = -(e.clientY / window.innerHeight) * 2 + 1;
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(nodeMeshes, false)[0];
  if (hit) selectNode(hit.object.userData.nodeId);
});
canvas.addEventListener('pointermove', (e) => {
  if (rig.dragging) return;
  ndc.x = (e.clientX / window.innerWidth) * 2 - 1;
  ndc.y = -(e.clientY / window.innerHeight) * 2 + 1;
  ray.setFromCamera(ndc, camera);
  canvas.classList.toggle('focusable', ray.intersectObjects(nodeMeshes, false).length > 0);
});

/* ---------------- 动画 ---------------- */
space.onFrame((t, dt, elapsed) => {
  stars.userData.tick(t);
  dust.userData.tick(t);

  coreGroup.position.y = Math.sin(t * 0.45) * 0.12;
  coreMesh.quaternion.copy(camera.quaternion);
  coreMat.opacity = 0.94 + Math.sin(t * 1.1) * 0.06;
  coreGlow.material.opacity = 0.34 + Math.sin(t * 0.8) * 0.07;
  coreGlow.scale.setScalar(9.5 + Math.sin(t * 0.8) * 0.4);
  coreRings.forEach((r) => {
    r.rotation.z += dt * r.userData.speed;
    r.rotation.x += dt * r.userData.speed * 0.18;
  });

  nodes.forEach((n, i) => {
    const base = n.group.userData.basePos;
    const from = n.group.userData.fromPos;
    /* 进入动画：知识对象从远处飞入各自的轨道位 */
    const k = ease(Math.max(0, Math.min(1, (t - 0.55 - i * 0.07) / 1.5)));
    n.group.position.x = from.x + (base.x - from.x) * k;
    n.group.position.z = from.z + (base.z - from.z) * k;
    n.group.position.y =
      from.y + (base.y - from.y) * k + Math.sin(t * 0.6 + n.group.userData.phase) * 0.11 * k;
    n.group.rotation.y = Math.sin(t * 0.24 + i) * 0.22;
    n.label.style.opacity = n.group.scale.x > 1.15 ? 1 : 0.82;
  });

  links.forEach((l) => {
    const k = Math.max(0, Math.min(1, (t - l.delay) / 1.4));
    l.base = k * 0.28;
    if (activeId === null) l.mat.opacity = l.base;
  });

  rig.apply(dt);
  labels.update();
});

/* ---------------- 启动 ---------------- */
const loader = showLoader('正在整理这次探索');
backdrop.update(window.innerWidth, window.innerHeight);
space.resize();
space.start();

setTimeout(() => {
  loader.done(320);
  rig.reset(17.5, 0.34, 1.26);
  shiftTarget(sideShift(17.5));
}, 700);

window.addEventListener('resize', () => backdrop.update(window.innerWidth, window.innerHeight));
