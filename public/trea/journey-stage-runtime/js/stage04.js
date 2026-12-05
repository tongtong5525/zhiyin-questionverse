/**
 * 阶段 04 · 成因探索
 * 星际机械实验室：多层金色机械环 + 蓝紫核心 + 悬浮成因节点
 */
import * as THREE from '../vendor/three.module.min.js';
import {
  createSpace,
  CameraRig,
  makeStarfield,
  makeBackdrop,
  makeDust,
  addGlow,
  LabelLayer,
} from './space.js';
import { topic, getFactor } from '../data/topic.js';
import { mountChrome, showLoader, evidenceTag, hostOf } from './ui.js';

const canvas = document.getElementById('stage');
const space = createSpace(canvas, { fov: 42 });
const { scene, camera, renderer } = space;

const rig = new CameraRig(camera, canvas, { radius: 26, theta: 0.66, phi: 1.24 });
const labels = new LabelLayer(camera);
const factors = Array.isArray(topic.factors)
  ? topic.factors.filter(
      (factor) =>
        factor &&
        typeof factor === 'object' &&
        factor.id &&
        factor.position &&
        typeof factor.position === 'object',
    )
  : [];
const relationSource = Array.isArray(topic.relations)
  ? topic.relations
  : Array.isArray(topic.factorRelations)
    ? topic.factorRelations
    : [];
const relations = relationSource.filter(
  (relation) =>
    relation &&
    typeof relation === 'object' &&
    relation.id &&
    relation.sourceNodeId &&
    relation.targetNodeId,
);
const factorCount = document.getElementById('nodeCount');
const factorEmpty = document.getElementById('factorEmpty');
if (factorCount) {
  factorCount.textContent = String(factors.length).padStart(2, '0');
}
if (factorEmpty) {
  factorEmpty.hidden = factors.length > 0;
}
if (factors.length === 0) {
  const guide = document.getElementById('guide');
  if (guide) guide.hidden = true;
  const readout = document.getElementById('readout');
  if (readout) readout.setAttribute('aria-label', '当前成因节点数量为 0');
}

mountChrome({
  stage: 4,
  hints:
    factors.length > 0
      ? ['拖动旋转装置', '滚轮缩放', '点击成因节点', '点击关系连线']
      : ['当前来源不足', '仍可继续到观点碰撞', '可返回时代回声核对来源'],
});

/* ---------------- 背景 ---------------- */
const backdrop = makeBackdrop('assets/interstellar-mechanical-lab-photo.webp', { distance: 76, opacity: 0.4 });
scene.add(backdrop.mesh);

const stars = makeStarfield({ count: 1100, radius: 130 });
scene.add(stars);

const dust = makeDust({ count: 420, spread: 16, color: 0xffd8a4, size: 0.055 });
scene.add(dust);

scene.fog = new THREE.FogExp2(0x050b1c, 0.014);

/* ---------------- 材质 ---------------- */
const goldMat = new THREE.MeshStandardMaterial({
  color: 0xd7b479,
  metalness: 0.94,
  roughness: 0.27,
  emissive: 0x2a1c07,
  emissiveIntensity: 0.75,
});
const goldDark = new THREE.MeshStandardMaterial({
  color: 0x8f7440,
  metalness: 0.9,
  roughness: 0.42,
  emissive: 0x140d02,
  emissiveIntensity: 0.5,
});

const device = new THREE.Group();
scene.add(device);

/* ---------------- 机械环 ---------------- */
const ringSpecs = [
  { r: 3.9, tube: 0.055, tilt: [0.42, 0.1, 0.18], speed: 0.052 },
  { r: 3.35, tube: 0.032, tilt: [1.35, 0.25, -0.35], speed: -0.075 },
  { r: 4.45, tube: 0.038, tilt: [0.18, -0.35, 0.62], speed: 0.038 },
  { r: 2.72, tube: 0.026, tilt: [2.1, 0.12, 0.4], speed: -0.11 },
];

const rings = ringSpecs.map((s) => {
  const g = new THREE.Group();
  const torus = new THREE.Mesh(new THREE.TorusGeometry(s.r, s.tube, 12, 220), goldMat);
  g.add(torus);
  g.rotation.set(...s.tilt);
  g.userData.speed = s.speed;
  device.add(g);
  return g;
});

/* 主环上的细密切度 */
const tickCount = 72;
const tickGeo = new THREE.BoxGeometry(0.012, 0.16, 0.012);
const ticks = new THREE.InstancedMesh(tickGeo, new THREE.MeshStandardMaterial({
  color: 0xf3dcb0, metalness: 0.9, roughness: 0.3, emissive: 0x6b5223, emissiveIntensity: 0.6,
}), tickCount);
const dummy = new THREE.Object3D();
for (let i = 0; i < tickCount; i++) {
  const a = (i / tickCount) * Math.PI * 2;
  const r = 2.96;
  dummy.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
  dummy.rotation.z = a;
  dummy.scale.set(1, i % 6 === 0 ? 1.5 : 1, 1);
  dummy.updateMatrix();
  ticks.setMatrixAt(i, dummy.matrix);
}
ticks.rotation.set(1.35, 0.25, -0.35);
device.add(ticks);

/* ---------------- 齿轮 ---------------- */
function gearGeometry(teeth, outer, inner, depth = 0.1) {
  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;
  const pts = [];
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    pts.push([inner, a]);
    pts.push([outer, a + step * 0.16]);
    pts.push([outer, a + step * 0.42]);
    pts.push([inner, a + step * 0.58]);
  }
  shape.moveTo(Math.cos(pts[0][1]) * pts[0][0], Math.sin(pts[0][1]) * pts[0][0]);
  pts.forEach(([r, a]) => shape.lineTo(Math.cos(a) * r, Math.sin(a) * r));
  shape.closePath();

  const hole = new THREE.Path();
  hole.absarc(0, 0, inner * 0.42, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  return new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSize: 0.008,
    bevelThickness: 0.008,
    bevelSegments: 1,
    curveSegments: 5,
  });
}

const gearSpecs = [
  { pos: [2.55, 0.55, 0.6], teeth: 26, r: 0.62, speed: 0.5, mat: goldMat },
  { pos: [-2.3, -0.9, 0.9], teeth: 18, r: 0.42, speed: -0.85, mat: goldDark },
  { pos: [1.55, -1.55, -0.7], teeth: 14, r: 0.33, speed: 1.15, mat: goldDark },
  { pos: [-1.9, 1.45, -0.4], teeth: 20, r: 0.48, speed: -0.62, mat: goldMat },
];

const gears = gearSpecs.map((s) => {
  const mesh = new THREE.Mesh(gearGeometry(s.teeth, s.r, s.r * 0.78), s.mat);
  mesh.position.set(...s.pos);
  mesh.userData.speed = s.speed;
  device.add(mesh);
  return mesh;
});

/* ---------------- 核心 ---------------- */
const coreGroup = new THREE.Group();
device.add(coreGroup);

const shell = new THREE.Mesh(
  new THREE.SphereGeometry(1.3, 48, 48),
  new THREE.MeshBasicMaterial({ color: 0x2a2069, transparent: true, opacity: 0.55, depthWrite: false })
);
coreGroup.add(shell);

const coreGlow = addGlow(coreGroup, { color: 0xa48cff, size: 6.2, opacity: 0.5 });
const innerGlow = addGlow(coreGroup, { color: 0xd9ccff, size: 2.6, opacity: 0.65 });

const coreStars = (() => {
  const n = 260;
  const g = new THREE.BufferGeometry();
  const p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const r = Math.cbrt(Math.random()) * 1.18;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    p[i * 3] = r * Math.sin(ph) * Math.cos(th);
    p[i * 3 + 1] = r * Math.cos(ph);
    p[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
  }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.PointsMaterial({
    color: 0xe8dcff, size: 0.035, transparent: true, opacity: 0.9,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const pts = new THREE.Points(g, m);
  coreGroup.add(pts);
  return pts;
})();

/* ---------------- 成因节点 ---------------- */
const nodeMeshes = [];
const nodeViews = [];

function nodePosition(f, idx) {
  const R = 3.15 + (1 - (f.weight || 0.8)) * 1.5 + (idx % 2) * 0.18;
  const { theta, phi } = f.position;
  return new THREE.Vector3(
    R * Math.sin(phi) * Math.cos(theta),
    R * Math.cos(phi) * 0.92,
    R * Math.sin(phi) * Math.sin(theta)
  );
}

factors.forEach((f, i) => {
  const pos = nodePosition(f, i);

  const group = new THREE.Group();
  group.position.copy(pos);
  device.add(group);

  const hit = new THREE.Mesh(
    new THREE.SphereGeometry(0.34, 12, 12),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hit.userData.factorId = f.id;
  group.add(hit);
  nodeMeshes.push(hit);

  const bead = new THREE.Mesh(
    new THREE.SphereGeometry(0.075, 16, 16),
    new THREE.MeshStandardMaterial({
      color: 0xffe6bb, emissive: 0xd9a95a, emissiveIntensity: 2.4, metalness: 0.6, roughness: 0.25,
    })
  );
  group.add(bead);

  const halo = addGlow(group, { color: 0xffd79a, size: 1.25, opacity: 0.55 });

  const halo2 = addGlow(group, { color: 0x8f7bff, size: 0.75, opacity: 0.28 });

  const orbit = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.005, 6, 90),
    new THREE.MeshStandardMaterial({ color: 0xf0d6a4, emissive: 0x7a5c22, emissiveIntensity: 1.2, metalness: 0.9, roughness: 0.3 })
  );
  orbit.rotation.set(1.1, 0.4, 0);
  group.add(orbit);

  /* 与核心的连接曲线 */
  const mid = pos.clone().multiplyScalar(0.5).add(new THREE.Vector3(0, 0.42, 0));
  const curve = new THREE.QuadraticBezierCurve3(pos.clone(), mid, new THREE.Vector3(0, 0, 0));
  const lineGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(48));
  const lineMat = new THREE.LineBasicMaterial({
    color: 0xd8b578, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const line = new THREE.Line(lineGeo, lineMat);
  device.add(line);

  const runner = addGlow(device, { color: 0xffe1b2, size: 0.26, opacity: 0.9 });
  runner.position.copy(pos);

  /* 标签 */
  const label = document.createElement('div');
  label.className = 'node-label';
  label.setAttribute('role', 'button');
  label.tabIndex = 0;
  label.innerHTML = `<span class="pin"></span>${f.title}`;
  label.addEventListener('click', (e) => {
    e.stopPropagation();
    select(f.id);
  });
  label.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    select(f.id);
  });
  labels.add(label, group);

  nodeViews.push({ f, group, bead, halo, halo2, orbit, line, lineMat, runner, curve, label, pos });
});

/* ---------------- 因素关系连线 ---------------- */
const relationMeshes = [];
const relationViews = [];

relations.forEach((relation, index) => {
  const from = nodeViews.find((view) => view.f.id === relation.sourceNodeId);
  const to = nodeViews.find((view) => view.f.id === relation.targetNodeId);
  if (!from || !to) return;

  const start = from.pos.clone();
  const end = to.pos.clone();
  const midpoint = start.clone().add(end).multiplyScalar(0.5);
  const outward = midpoint.clone().normalize();
  if (outward.lengthSq() < 0.001) outward.set(0, 1, 0);
  midpoint.addScaledVector(
    outward,
    Math.max(0.28, start.distanceTo(end) * 0.22),
  );
  const curve = new THREE.QuadraticBezierCurve3(start, midpoint, end);
  const color = index % 2 === 0 ? 0xb8a8ff : 0x9fd8e3;
  const material = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.56,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const line = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 64, 0.022, 7, false),
    material,
  );
  line.userData.relationId = relation.id;
  device.add(line);

  const hit = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 64, 0.14, 6, false),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hit.userData.relationId = relation.id;
  device.add(hit);
  relationMeshes.push(hit);

  const marker = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.075, 0),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  marker.position.copy(curve.getPoint(0.5));
  marker.userData.relationId = relation.id;
  device.add(marker);
  relationMeshes.push(marker);

  const relationLabel = document.createElement('div');
  relationLabel.className = 'relation-label';
  relationLabel.dataset.relationId = relation.id;
  relationLabel.setAttribute('role', 'button');
  relationLabel.setAttribute('aria-label', `打开关系：${relation.relationType}`);
  relationLabel.tabIndex = 0;
  relationLabel.textContent = '关系';
  relationLabel.title = `${relation.relationType}：${relation.explanation}`;
  relationLabel.addEventListener('click', (event) => {
    event.stopPropagation();
    selectRelation(relation.id);
  });
  relationLabel.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    selectRelation(relation.id);
  });
  labels.add(relationLabel, marker);

  const runner = addGlow(device, {
    color,
    size: 0.22,
    opacity: 0.62,
  });
  relationViews.push({
    relation,
    line,
    material,
    marker,
    relationLabel,
    hit,
    runner,
    curve,
    from,
    to,
  });
});

/* ---------------- 选择与展示 ---------------- */
const panel = document.getElementById('panel');
const panelBody = document.getElementById('panelBody');
const backBtn = document.getElementById('backBtn');
const guide = document.getElementById('guide');
let selected = null;
let activeRelation = null;

function escapeHTML(value) {
  return String(value ?? '').replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char],
  );
}

function clipped(value, limit = 260) {
  const normalized = String(value || '').replace(/\s+/g, ' ').trim();
  return normalized.length > limit
    ? `${normalized.slice(0, limit).trimEnd()}…`
    : normalized;
}

function sourceCards(sources) {
  if (!Array.isArray(sources) || sources.length === 0) {
    return '<div class="empty-note">该因素目前没有可公开引用的可靠来源。</div>';
  }
  return sources
    .map(
      (source) => `
        <a class="source factor-source" href="${escapeHTML(source.url)}" target="_blank" rel="noreferrer">
          <div class="t">${escapeHTML(source.title)}</div>
          <div class="m">${escapeHTML(source.kind)} · ${escapeHTML(source.org)} · 来源发布时间 ${escapeHTML(source.year)}</div>
          ${source.excerpt ? `<p class="source-excerpt">${escapeHTML(clipped(source.excerpt))}</p>` : ''}
          <div class="u">${escapeHTML(hostOf(source.url))} · 打开原文 ↗</div>
        </a>`,
    )
    .join('');
}

function relationsForFactor(factor) {
  return relationViews.filter((view) =>
    [view.relation.sourceNodeId, view.relation.targetNodeId].includes(factor.id),
  );
}

function renderPanel(f) {
  const relatedRelations = relationsForFactor(f);
  const related = relatedRelations
    .map(({ relation }) => {
      const otherId =
        relation.sourceNodeId === f.id
          ? relation.targetNodeId
          : relation.sourceNodeId;
      const other = getFactor(otherId);
      if (!other) return '';
      return `
        <button class="relation-chip" data-relation="${escapeHTML(relation.id)}">
          <span>${escapeHTML(relation.relationType)}</span>
          <b>${escapeHTML(other.title)}</b>
          <small>${escapeHTML(clipped(relation.explanation, 150))}</small>
        </button>`;
    })
    .join('');

  panelBody.innerHTML = `
    <div class="cat">${escapeHTML(f.category)}</div>
    <h2>${escapeHTML(f.title)}</h2>

    <div class="factor-detail-list">
      <section class="factor-detail-block">
        <div class="factor-detail-head"><span>01</span><div class="k">因素是什么</div></div>
        <p>${escapeHTML(f.explanation || f.definition || f.summary)}</p>
      </section>

      <section class="factor-detail-block">
        <div class="factor-detail-head"><span>02</span><div class="k">如何产生影响</div></div>
        <p>${escapeHTML(f.mechanism || f.summary)}</p>
      </section>

      <section class="factor-detail-block">
        <div class="factor-detail-head"><span>03</span><div class="k">证据是什么</div></div>
        <div class="factor-evidence-tag">${evidenceTag(f.evidenceLevel)}</div>
        <p class="factor-evidence-note">${escapeHTML(f.evidenceBasis?.sourceClaim || f.summary)}</p>
        <div class="sources">${sourceCards(f.sources)}</div>
      </section>

      <section class="factor-detail-block">
        <div class="factor-detail-head"><span>04</span><div class="k">有什么局限</div></div>
        <p>${escapeHTML(f.limitations || f.evidenceBasis?.independentEvidence || '当前证据仍待独立材料核验。')}</p>
        <p class="detail">${escapeHTML(f.evidenceBasis?.independentEvidence || '本次检索未纳入可独立复核的实验、正式调查或统计资料。')}</p>
      </section>

      <section class="factor-detail-block">
        <div class="factor-detail-head"><span>05</span><div class="k">与其他因素有什么关系</div></div>
        ${related || '<p class="detail">当前没有足够可靠的共同来源支持它与另一因素连线。</p>'}
      </section>
    </div>
  `;

  panelBody.querySelectorAll('[data-relation]').forEach((btn) => {
    btn.addEventListener('click', () => selectRelation(btn.dataset.relation));
  });
  panelBody.scrollTop = 0;
}

function renderRelationPanel(relation) {
  const from = getFactor(relation.sourceNodeId);
  const to = getFactor(relation.targetNodeId);
  if (!from || !to) return;
  panelBody.innerHTML = `
    <div class="cat">FACTOR RELATION · ${escapeHTML(relation.relationType)}</div>
    <h2>${escapeHTML(from.title)} <span class="relation-arrow">↔</span> ${escapeHTML(to.title)}</h2>

    <div class="factor-detail-list">
      <section class="factor-detail-block">
        <div class="factor-detail-head"><span>01</span><div class="k">两个因素分别是什么</div></div>
        <div class="relation-factor-pair">
          <button class="relation-factor-link" data-factor="${escapeHTML(from.id)}"><span>${escapeHTML(from.category)}</span><b>${escapeHTML(from.title)}</b></button>
          <i>↔</i>
          <button class="relation-factor-link" data-factor="${escapeHTML(to.id)}"><span>${escapeHTML(to.category)}</span><b>${escapeHTML(to.title)}</b></button>
        </div>
      </section>

      <section class="factor-detail-block">
        <div class="factor-detail-head"><span>02</span><div class="k">为什么存在这种关系</div></div>
        <p>${escapeHTML(relation.explanation)}</p>
      </section>

      <section class="factor-detail-block">
        <div class="factor-detail-head"><span>03</span><div class="k">通过什么机制产生联系</div></div>
        <p>${escapeHTML(relation.mechanism)}</p>
      </section>

      <section class="factor-detail-block">
        <div class="factor-detail-head"><span>04</span><div class="k">有什么资料支持</div></div>
        <p class="detail">${escapeHTML(relation.evidence)}</p>
        <div class="sources">${sourceCards(relation.sources)}</div>
      </section>

      <section class="factor-detail-block">
        <div class="factor-detail-head"><span>05</span><div class="k">这种关系有什么局限</div></div>
        <p>${escapeHTML(relation.limitations)}</p>
      </section>
    </div>
  `;

  panelBody.querySelectorAll('[data-factor]').forEach((btn) => {
    btn.addEventListener('click', () => select(btn.dataset.factor));
  });
  panelBody.scrollTop = 0;
}

function select(id) {
  const view = nodeViews.find((v) => v.f.id === id);
  if (!view) return;
  selected = id;
  activeRelation = null;

  guide.classList.add('hide');
  rig.focusOn(view.group.position.clone(), view.f.id === 'f2' ? 7.2 : 7.8);

  const related = new Set(view.f.related);
  nodeViews.forEach((v) => {
    const isSel = v.f.id === id;
    const isRel = related.has(v.f.id);
    v.group.scale.setScalar(isSel ? 1.65 : isRel ? 1.12 : 0.86);
    v.halo.material.opacity = isSel ? 0.95 : isRel ? 0.5 : 0.14;
    v.halo2.material.opacity = isSel ? 0.5 : isRel ? 0.2 : 0.05;
    v.bead.material.emissiveIntensity = isSel ? 4 : isRel ? 2.6 : 1.2;
    v.orbit.material.emissiveIntensity = isSel ? 2.4 : isRel ? 1.4 : 0.5;
    v.lineMat.opacity = isSel ? 0.62 : isRel ? 0.22 : 0.05;
    v.runner.visible = isSel || isRel;
    v.runner.material.opacity = isSel ? 1 : 0.45;
    v.label.classList.toggle('active', isSel);
    v.label.classList.toggle('dim', !isSel && !isRel);
  });
  relationViews.forEach((relationView) => {
    const touchesSelected = [
      relationView.relation.sourceNodeId,
      relationView.relation.targetNodeId,
    ].includes(id);
    relationView.material.opacity = touchesSelected ? 0.82 : 0.06;
    relationView.marker.material.opacity = touchesSelected ? 1 : 0.18;
    relationView.relationLabel.classList.toggle('active', touchesSelected);
    relationView.relationLabel.classList.toggle('dim', !touchesSelected);
    relationView.runner.visible = touchesSelected;
    relationView.runner.material.opacity = touchesSelected ? 0.9 : 0;
  });

  goldMat.emissiveIntensity = 0.34;
  goldDark.emissiveIntensity = 0.22;

  renderPanel(view.f);
  panel.classList.add('open');
  backBtn.classList.add('show');
}

function selectRelation(id) {
  const view = relationViews.find(
    (relationView) => relationView.relation.id === id,
  );
  if (!view) return;
  selected = null;
  activeRelation = id;
  guide.classList.add('hide');

  const midpoint = view.curve.getPoint(0.5);
  rig.focusOn(midpoint, 8.2);

  nodeViews.forEach((nodeView) => {
    const endpoint =
      nodeView.f.id === view.relation.sourceNodeId ||
      nodeView.f.id === view.relation.targetNodeId;
    nodeView.group.scale.setScalar(endpoint ? 1.32 : 0.82);
    nodeView.halo.material.opacity = endpoint ? 0.72 : 0.1;
    nodeView.halo2.material.opacity = endpoint ? 0.34 : 0.04;
    nodeView.bead.material.emissiveIntensity = endpoint ? 3.4 : 1.05;
    nodeView.orbit.material.emissiveIntensity = endpoint ? 1.8 : 0.4;
    nodeView.lineMat.opacity = endpoint ? 0.28 : 0.04;
    nodeView.runner.visible = endpoint;
    nodeView.runner.material.opacity = endpoint ? 0.62 : 0;
    nodeView.label.classList.toggle('active', endpoint);
    nodeView.label.classList.toggle('dim', !endpoint);
  });
  relationViews.forEach((relationView) => {
    const active = relationView.relation.id === id;
    relationView.material.opacity = active ? 1 : 0.08;
    relationView.marker.material.opacity = active ? 1 : 0.16;
    relationView.relationLabel.classList.toggle('active', active);
    relationView.relationLabel.classList.toggle('dim', !active);
    relationView.runner.visible = active;
    relationView.runner.material.opacity = active ? 1 : 0;
  });

  goldMat.emissiveIntensity = 0.34;
  goldDark.emissiveIntensity = 0.22;
  renderRelationPanel(view.relation);
  panel.classList.add('open');
  backBtn.classList.add('show');
}

function clearSelection() {
  selected = null;
  activeRelation = null;
  rig.reset(15.6, 0.66, 1.24);
  nodeViews.forEach((v) => {
    v.group.scale.setScalar(1);
    v.halo.material.opacity = 0.55;
    v.halo2.material.opacity = 0.28;
    v.bead.material.emissiveIntensity = 2.4;
    v.orbit.material.emissiveIntensity = 1.2;
    v.lineMat.opacity = 0.18;
    v.runner.visible = true;
    v.runner.material.opacity = 0.9;
    v.label.classList.remove('active', 'dim');
  });
  relationViews.forEach((relationView) => {
    relationView.material.opacity = 0.56;
    relationView.marker.material.opacity = 0.9;
    relationView.relationLabel.classList.remove('active', 'dim');
    relationView.runner.visible = true;
    relationView.runner.material.opacity = 0.62;
  });
  goldMat.emissiveIntensity = 0.75;
  goldDark.emissiveIntensity = 0.5;
  panel.classList.remove('open');
  backBtn.classList.remove('show');
}

document.getElementById('panelClose').addEventListener('click', clearSelection);
backBtn.addEventListener('click', clearSelection);

/* ---------------- 交互拾取 ---------------- */
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();

function pick(clientX, clientY) {
  ndc.x = (clientX / window.innerWidth) * 2 - 1;
  ndc.y = -(clientY / window.innerHeight) * 2 + 1;
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(
    [...nodeMeshes, ...relationMeshes],
    false,
  )[0];
  if (!hit) return null;
  if (hit.object.userData.factorId) {
    return { type: 'factor', id: hit.object.userData.factorId };
  }
  if (hit.object.userData.relationId) {
    return { type: 'relation', id: hit.object.userData.relationId };
  }
  return null;
}

let downPos = null;
canvas.addEventListener('pointerdown', (e) => {
  downPos = { x: e.clientX, y: e.clientY };
});
canvas.addEventListener('pointerup', (e) => {
  if (!downPos) return;
  const moved = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
  downPos = null;
  if (moved > 7) return;
  const target = pick(e.clientX, e.clientY);
  if (target?.type === 'factor') select(target.id);
  if (target?.type === 'relation') selectRelation(target.id);
});
canvas.addEventListener('pointermove', (e) => {
  if (rig.dragging) return;
  canvas.classList.toggle('focusable', Boolean(pick(e.clientX, e.clientY)));
});

/* ---------------- 动画 ---------------- */
const clock = new THREE.Clock();

space.onFrame((t, dt) => {
  stars.userData.tick(t);
  dust.userData.tick(t);

  rings.forEach((g, i) => {
    g.rotation.z += dt * g.userData.speed;
    g.rotation.x += dt * g.userData.speed * 0.22;
  });
  ticks.rotation.z += dt * -0.075;

  gears.forEach((g) => (g.rotation.z += dt * g.userData.speed));

  coreGroup.position.y = Math.sin(t * 0.5) * 0.07;
  const breathe = 0.5 + Math.sin(t * 0.9) * 0.045;
  coreGlow.material.opacity = breathe;
  coreGlow.scale.setScalar(6.2 + Math.sin(t * 0.9) * 0.22);
  innerGlow.material.opacity = 0.55 + Math.sin(t * 1.4) * 0.08;
  coreStars.rotation.y += dt * 0.07;

  nodeViews.forEach((v, i) => {
    v.orbit.rotation.z += dt * 0.6;
    const k = (t * 0.16 + i * 0.21) % 1;
    v.runner.position.copy(v.curve.getPoint(1 - k));
  });

  relationViews.forEach((v, i) => {
    const k = (t * 0.11 + i * 0.17) % 1;
    v.runner.position.copy(v.curve.getPoint(k));
    v.marker.rotation.x += dt * 0.45;
    v.marker.rotation.y += dt * 0.62;
    const markerScale = 1 + Math.sin(t * 2.4 + i) * 0.14;
    v.marker.scale.setScalar(markerScale);
  });

  device.rotation.y += dt * 0.012;
  rig.apply(dt);
  labels.update();
});

/* ---------------- 启动 ---------------- */
const loader = showLoader('正在进入成因空间');
backdrop.update(window.innerWidth, window.innerHeight);
space.resize();
space.start();

setTimeout(() => {
  loader.done(300);
  rig.reset(15.6, 0.66, 1.24);
}, 600);

window.addEventListener('resize', () => backdrop.update(window.innerWidth, window.innerHeight));
