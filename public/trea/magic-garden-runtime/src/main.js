import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { createEnvironment } from './environment.js';
import { createTree } from './tree.js';
import { GrowthSystem } from './growth.js';
import { Doorway } from './doorway.js';
import {
  claimGardenGrowth,
  loadGardenState,
  navigateTop,
} from '/trea/shared/garden-api.js';

const STAR_COLORS = [
  0xc3d8ff,
  0xf0dcb8,
  0xaec6ff,
  0xccd8ff,
  0xd8c8ff,
  0xbcd2ff,
];

const timeUniform = { value: 0 };
const viewUniform = { value: 1 };
const dprUniform = { value: 1 };

const container = document.getElementById('scene');
const veil = document.getElementById('veil');
const starCountEl = document.getElementById('starCount');
const growthCountEl = document.getElementById('growthCount');
const counterValueEl = document.querySelector('.counter-value');
const panel = document.getElementById('starPanel');
const panelTitle = document.getElementById('panelTitle');
const panelDate = document.getElementById('panelDate');
const panelIndex = document.getElementById('panelIndex');
const panelClose = document.getElementById('panelClose');
const growBtn = document.getElementById('growBtn');
const growLabel = document.getElementById('growLabel');
const growNote = document.getElementById('growNote');
const growStatus = document.getElementById('growStatus');
const growthWhisper = document.getElementById('growthWhisper');
const growthWhisperParticles = document.getElementById('growthWhisperParticles');
const hintEl = document.getElementById('hint');
const endingEl = document.getElementById('ending');
const observeTreeBtn = document.getElementById('observeTree');
const finishExplorationBtn = document.getElementById('finishExploration');
const entryVeil = document.getElementById('entryVeil');
const homeStateEl = document.getElementById('homeState');
const reenterGardenBtn = document.getElementById('reenterGarden');

const searchParams = new URLSearchParams(window.location.search);
const directGarden = searchParams.get('garden') === '1';
const requestedCompletionId =
  searchParams.get('completionId')?.trim() || '';
const reduceMotion = window.matchMedia(
  '(prefers-reduced-motion: reduce)',
).matches;
let mode = directGarden ? 'garden' : 'ending';
let gardenState = {
  completions: [],
  growthCount: 0,
  pendingGrowthCount: 0,
};
let pendingCompletion = null;
let growthWhisperHideTimer = null;

for (let index = 0; index < 12; index += 1) {
  const angle = (Math.PI * 2 * index) / 12 + (index % 3) * 0.08;
  const radius = 78 + (index % 4) * 15;
  const particle = document.createElement('span');
  particle.className = 'growth-whisper-particle';
  particle.style.setProperty('--dx', `${Math.cos(angle) * radius}px`);
  particle.style.setProperty('--dy', `${Math.sin(angle) * radius * 0.52}px`);
  particle.style.setProperty('--size', `${2 + (index % 3)}px`);
  particle.style.setProperty('--delay', `${(index % 4) * 0.035}s`);
  growthWhisperParticles?.appendChild(particle);
}

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  alpha: false,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x03050c, 1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  42,
  window.innerWidth / window.innerHeight,
  0.1,
  200
);

function getBaseDistance() {
  const aspect = window.innerWidth / window.innerHeight;
  return THREE.MathUtils.clamp(12.4 / Math.min(1, aspect), 14.2, 22.5);
}

const baseDistance = getBaseDistance();
const target = new THREE.Vector3(0, 3.7, 0);

camera.position.set(0.7, 4.15, baseDistance);
camera.lookAt(target);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(target);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.enablePan = false;
controls.rotateSpeed = 0.45;
controls.zoomSpeed = 0.6;
controls.minDistance = Math.max(7.8, baseDistance * 0.62);
controls.maxDistance = baseDistance * 1.6;
controls.minPolarAngle = 0.62;
controls.maxPolarAngle = 1.4;
controls.enabled = false;

const world = new THREE.Group();
scene.add(world);

const environment = createEnvironment({ timeUniform, viewUniform, dprUniform });
world.add(environment.group);

const tree = createTree({ timeUniform, viewUniform });
world.add(tree.group);

const stars = [];
const starHits = [];

function registerStar(star) {
  stars.push(star);
  starHits.push(star.hit);
}

const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2(-2, -2);
const parallax = new THREE.Vector2(0, 0);
const tempVec = new THREE.Vector3();

function updateCounter(bump = true) {
  starCountEl.textContent = String(stars.length).padStart(2, '0');
  growthCountEl.textContent = String(stars.length).padStart(2, '0');
  if (bump) {
    counterValueEl.classList.add('is-bumping');
    window.setTimeout(() => counterValueEl.classList.remove('is-bumping'), 650);
  }
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '刚刚';
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(date)
    .replaceAll('/', '.');
}

function metaForCompletion(completion, ordinal) {
  return {
    title: completion.questionTitle,
    desc: '一次完整的问题探索，已经成为这棵树的一部分。',
    date: formatDate(completion.completedAt),
    color: STAR_COLORS[ordinal % STAR_COLORS.length],
    index: ordinal + 1,
    size: 0.92 + (ordinal % 3) * 0.08,
  };
}

const growth = new GrowthSystem({
  tree,
  world,
  camera,
  timeUniform,
  viewUniform,
  nextMeta: ({ ordinal }) => {
    const completion =
      pendingCompletion ??
      gardenState.completions[ordinal] ?? {
        questionTitle: '新的探索',
        completedAt: new Date().toISOString(),
      };
    return metaForCompletion(completion, ordinal);
  },
  onStarFormed: (star, context = {}) => {
    registerStar(star);
    updateCounter(!context.restored);
    if (panelStar === star) openStar(star);
  },
});

const doorway = new Doorway({ scene, timeUniform, viewUniform });
doorway.group.visible = false;

// ---------------------------------------------------------------------------
// Post processing
// ---------------------------------------------------------------------------
const composer = new EffectComposer(renderer);
composer.setPixelRatio(renderer.getPixelRatio());
composer.addPass(new RenderPass(scene, camera));

const bloom = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.45,
  0.38,
  0.55
);
composer.addPass(bloom);
composer.addPass(new OutputPass());

function updateViewScale() {
  const height = renderer.domElement.height;
  viewUniform.value =
    height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)));
  dprUniform.value = renderer.getPixelRatio();
}
updateViewScale();

// ---------------------------------------------------------------------------
// Star info panel
// ---------------------------------------------------------------------------
let panelStar = null;

function openStar(star) {
  panelStar = star;
  panelTitle.textContent = star.meta.title;
  panelDate.textContent = star.meta.date;
  panelIndex.textContent = `星辰 ${String(star.meta.index ?? 0).padStart(2, '0')}`;
  panel.classList.add('is-open');
  panel.setAttribute('aria-hidden', 'false');
  updatePanelPosition();
}

function closePanel() {
  panelStar = null;
  panel.classList.remove('is-open');
  panel.setAttribute('aria-hidden', 'true');
}

function updatePanelPosition() {
  if (!panelStar) return;

  camera.updateMatrixWorld();
  const position = panelStar.getFocusPosition(tempVec).project(camera);
  const width = window.innerWidth;
  const height = window.innerHeight;
  const x = (position.x * 0.5 + 0.5) * width;
  const y = (-position.y * 0.5 + 0.5) * height;

  const halfWidth = panel.offsetWidth / 2 + 18;
  const clampedX = THREE.MathUtils.clamp(x, halfWidth, width - halfWidth);
  const clampedY = THREE.MathUtils.clamp(
    y,
    panel.offsetHeight + 80,
    height - 26
  );

  panel.style.setProperty('--panel-x', `${clampedX}px`);
  panel.style.setProperty('--panel-y', `${clampedY}px`);
}

panelClose.addEventListener('click', closePanel);
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closePanel();
});

// ---------------------------------------------------------------------------
// Pointer interactions
// ---------------------------------------------------------------------------
let downX = 0;
let downY = 0;
let downTime = 0;
let dragging = false;

window.addEventListener('pointermove', (event) => {
  pointerNDC.x = (event.clientX / window.innerWidth) * 2 - 1;
  pointerNDC.y = -(event.clientY / window.innerHeight) * 2 + 1;
  parallax.x = (event.clientX / window.innerWidth - 0.5) * 2;
  parallax.y = (event.clientY / window.innerHeight - 0.5) * 2;
});

window.addEventListener('pointerleave', () => {
  pointerNDC.set(-2, -2);
  parallax.set(0, 0);
});

renderer.domElement.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  downX = event.clientX;
  downY = event.clientY;
  downTime = performance.now();
  dragging = true;
});

renderer.domElement.addEventListener('pointerup', (event) => {
  if (event.button !== 0) return;
  const moved = Math.hypot(event.clientX - downX, event.clientY - downY);
  const elapsed = performance.now() - downTime;
  dragging = false;

  if (mode === 'garden' && moved < 7 && elapsed < 700) {
    const star = pickStar(event.clientX, event.clientY);
    if (star) openStar(star);
    else closePanel();
  }
});

controls.addEventListener('start', () => {
  dragging = true;
});
controls.addEventListener('end', () => {
  dragging = false;
});

function pickStar(clientX, clientY) {
  const ndc = new THREE.Vector2(
    (clientX / window.innerWidth) * 2 - 1,
    -(clientY / window.innerHeight) * 2 + 1
  );
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(starHits, false);
  for (let i = 0; i < hits.length; i += 1) {
    const star = hits[i].object.userData.star;
    if (star && star.form > 0.65) return star;
  }
  return null;
}

let hoveredStar = null;

function updateHover() {
  if (mode !== 'garden') {
    if (hoveredStar) {
      hoveredStar = null;
      renderer.domElement.style.cursor = '';
    }
    stars.forEach((star) => {
      star.hoverTarget = 0;
    });
    return;
  }

  let next = null;

  if (!dragging && pointerNDC.x > -1.5) {
    raycaster.setFromCamera(pointerNDC, camera);
    const hits = raycaster.intersectObjects(starHits, false);
    for (let i = 0; i < hits.length; i += 1) {
      const star = hits[i].object.userData.star;
      if (star && star.form > 0.9) {
        next = star;
        break;
      }
    }
  }

  if (next !== hoveredStar) {
    hoveredStar = next;
    renderer.domElement.style.cursor = next ? 'pointer' : '';
  }

  stars.forEach((star) => {
    star.hoverTarget = star === next ? 1 : 0;
  });
}

// ---------------------------------------------------------------------------
// Growth CTA
// ---------------------------------------------------------------------------
let growing = false;

function setStatus(text, visible) {
  growStatus.textContent = text;
  growStatus.classList.toggle('is-visible', visible);
}

function showGrowthWhisper() {
  window.clearTimeout(growthWhisperHideTimer);
  growthWhisper.classList.remove('is-leaving');
  growthWhisper.setAttribute('aria-hidden', 'false');
  requestAnimationFrame(() => growthWhisper.classList.add('is-visible'));
}

function hideGrowthWhisper() {
  if (!growthWhisper.classList.contains('is-visible')) return;
  window.clearTimeout(growthWhisperHideTimer);
  growthWhisper.classList.add('is-leaving');
  growthWhisperHideTimer = window.setTimeout(() => {
    growthWhisper.classList.remove('is-visible', 'is-leaving');
    growthWhisper.setAttribute('aria-hidden', 'true');
  }, reduceMotion ? 20 : 980);
}

function syncGrowthAction() {
  const hasPending = Boolean(pendingCompletion);
  growBtn.setAttribute('aria-disabled', String(growing));
  growBtn.href = stars.length ? '/me' : '/';
  growBtn.classList.toggle('is-growing', growing);
  growLabel.textContent = growing
    ? '星辰正在生长'
    : hasPending
      ? '见证待归档成长'
      : stars.length
        ? '进入我的页面'
        : '返回首页';
  growNote.textContent = growing
    ? '星尘正沿着树干上升'
    : hasPending
      ? '让这次完整探索在枝头凝结成星'
      : stars.length
        ? '查看探索记录、收藏与成长'
        : '回到知因继续探索';
}

async function playPendingGrowth() {
  if (growing || !pendingCompletion) return false;

  const completion = pendingCompletion;
  growing = true;
  closePanel();
  showGrowthWhisper();
  syncGrowthAction();
  setStatus('正在核对这次探索与庭院记录…', true);
  let completed = false;

  try {
    const result = await claimGardenGrowth(completion.id);
    const ordinal = Math.max(0, completion.ordinal - 1);
    pendingCompletion = null;
    setStatus(
      reduceMotion ? '成长成果已经归档' : '一场安静的生长正在发生…',
      true,
    );
    const success = await growth.trigger(
      metaForCompletion(result.completion, ordinal),
      { instant: reduceMotion, ordinal },
    );
    if (!success) {
      setStatus('这次成长暂时无法显形，请重新载入庭院。', true);
    } else {
      completed = true;
      setStatus(
        `第 ${String(stars.length).padStart(2, '0')} 颗星辰已凝结`,
        true,
      );
      window.setTimeout(() => setStatus('', false), 4200);
    }
  } catch (error) {
    setStatus(
      error instanceof Error
        ? error.message
        : '暂时无法认领这次成长。',
      true,
    );
  } finally {
    hideGrowthWhisper();
    growing = false;
    pendingCompletion = completed ? null : completion;
    syncGrowthAction();
  }
  return true;
}

growBtn.addEventListener('click', (event) => {
  if (!growing && !pendingCompletion) {
    const href = stars.length ? '/me' : '/';
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(
        { type: 'zhiyin:garden-navigate', href },
        window.location.origin,
      );
    }
    return;
  }
  event.preventDefault();
  if (growing) return;
  void playPendingGrowth();
});

if (window.matchMedia('(pointer: coarse)').matches) {
  hintEl.textContent = '单指旋转 · 双指缩放 · 轻触星辰';
}

// ---------------------------------------------------------------------------
// Resize
// ---------------------------------------------------------------------------
function onResize() {
  const width = window.innerWidth;
  const height = window.innerHeight;

  camera.aspect = width / height;
  camera.updateProjectionMatrix();

  renderer.setSize(width, height);
  composer.setSize(width, height);
  updateViewScale();
}

window.addEventListener('resize', onResize);

// ---------------------------------------------------------------------------
// Entry flow: exploration complete -> stained glass doors -> courtyard
// ---------------------------------------------------------------------------
const introEnd = new THREE.Vector3(0.55, 4.1, baseDistance);
let entering = false;

function fadeLoader() {
  gsap.to(veil, {
    opacity: 0,
    duration: reduceMotion ? 0.01 : 1.7,
    delay: reduceMotion ? 0 : 0.35,
    ease: 'power2.inOut',
    onComplete: () => veil.classList.add('is-hidden'),
  });
}

function enterGardenMode() {
  mode = 'garden';
  document.body.classList.remove('is-ending', 'is-entering', 'is-home');
  document.body.classList.add('is-garden');
  doorway.group.visible = false;
  endingEl.style.display = 'none';
  homeStateEl.classList.remove('is-visible');
}

function runGardenIntro() {
  enterGardenMode();
  if (reduceMotion) {
    camera.position.copy(introEnd);
    camera.lookAt(target);
    controls.target.copy(target);
    controls.enabled = true;
    controls.update();
    fadeLoader();
    window.setTimeout(() => {
      void playPendingGrowth();
    }, 120);
    return;
  }
  camera.position.set(0.4, 5.4, baseDistance * 1.22);
  gsap.to(camera.position, {
    x: introEnd.x,
    y: introEnd.y,
    z: introEnd.z,
    duration: 3.1,
    ease: 'power3.inOut',
    onUpdate: () => camera.lookAt(target),
    onComplete: () => {
      controls.enabled = true;
      controls.update();
      window.setTimeout(() => {
        void playPendingGrowth();
      }, 450);
    },
  });
  fadeLoader();
}

function beginEnding() {
  mode = 'ending';
  document.body.classList.add('is-ending');
  endingEl.style.display = '';
  camera.position.set(0.55, 4.1, baseDistance);
  camera.lookAt(target);
  controls.enabled = false;
  doorway.group.visible = false;
  fadeLoader();
}

function showHomeState() {
  mode = 'home';
  document.body.classList.remove('is-ending');
  document.body.classList.add('is-home');
  endingEl.classList.add('is-leaving');
  window.setTimeout(() => {
    endingEl.style.display = 'none';
    homeStateEl.classList.add('is-visible');
  }, 600);
}

function finishEntry() {
  entering = false;
  camera.position.copy(introEnd);
  camera.lookAt(target);
  controls.target.copy(target);
  controls.enabled = true;
  controls.update();
  doorway.group.visible = false;
  enterGardenMode();
  setStatus('欢迎回到你的庭院', true);
  window.setTimeout(() => {
    if (growStatus.textContent === '欢迎回到你的庭院') setStatus('', false);
  }, 3200);
  window.setTimeout(() => {
    void playPendingGrowth();
  }, reduceMotion ? 80 : 450);
  if (window.parent && window.parent !== window) {
    window.parent.postMessage(
      { type: 'zhiyin:garden-tree-ready' },
      window.location.origin,
    );
  }
}

function startEntrySequence() {
  if (entering || mode === 'garden') return;

  entering = true;
  closePanel();
  endingEl.classList.add('is-leaving');
  homeStateEl.classList.remove('is-visible');
  document.body.classList.remove('is-ending', 'is-home');
  document.body.classList.add('is-entering');
  entryVeil.classList.add('is-visible');

  controls.enabled = false;
  controls.target.set(0, 3.55, 0);
  camera.position.set(0, 3.55, 21);
  camera.lookAt(0, 3.55, 0);
  world.rotation.set(0, 0, 0);

  doorway.reset();
  doorway.setGlassGlow(0.4);
  doorway.setParticleOpacity(0.75);
  doorway.setPortal(0);
  doorway.setCurtain(1);

  gsap.delayedCall(0.8, () => {
    endingEl.style.display = 'none';
    entryVeil.classList.remove('is-visible');
    playDoorSequence();
  });
}

function playDoorSequence() {
  if (reduceMotion) {
    window.setTimeout(finishEntry, 120);
    return;
  }
  const glow = { value: 0.4 };
  const gather = { value: 0 };
  const portal = { value: 0 };
  const curtain = { value: 1 };

  gsap
    .timeline({ onComplete: finishEntry })
    .to(
      doorway.particleMaterial.uniforms.uOpacity,
      { value: 0.9, duration: 0.8, ease: 'power2.out' },
      0
    )
    .to(
      glow,
      {
        value: 1.15,
        duration: 1.9,
        ease: 'power2.out',
        onUpdate: () => doorway.setGlassGlow(glow.value),
      },
      0.1
    )
    .to(
      gather,
      {
        value: 1,
        duration: 2.5,
        ease: 'power2.inOut',
        onUpdate: () => doorway.setGather(gather.value),
      },
      0.3
    )
    .to(
      portal,
      {
        value: 0.95,
        duration: 1.3,
        ease: 'power2.out',
        onUpdate: () => doorway.setPortal(portal.value),
      },
      1.9
    )
    .to(doorway.leftPivot.rotation, { y: 1.92, duration: 3.5, ease: 'power2.inOut' }, 2.4)
    .to(doorway.rightPivot.rotation, { y: -1.92, duration: 3.5, ease: 'power2.inOut' }, 2.4)
    .to(
      portal,
      {
        value: 0,
        duration: 1.7,
        ease: 'power2.inOut',
        onUpdate: () => doorway.setPortal(portal.value),
      },
      4.6
    )
    .to(
      curtain,
      {
        value: 0,
        duration: 2.1,
        ease: 'power2.inOut',
        onUpdate: () => doorway.setCurtain(curtain.value),
      },
      3.2
    )
    .to(
      camera.position,
      {
        x: 0.55,
        y: 4.1,
        z: baseDistance,
        duration: 4.2,
        ease: 'power2.inOut',
        onUpdate: () => {
          camera.lookAt(0, 3.55, 0);
          if (camera.position.z < 14.35) doorway.group.visible = false;
        },
      },
      3.0
    )
    .to(
      doorway.particleMaterial.uniforms.uOpacity,
      { value: 0, duration: 1.4, ease: 'power2.in' },
      4.4
    );
}

observeTreeBtn.addEventListener('click', startEntrySequence);
finishExplorationBtn.addEventListener('click', () => navigateTop('/'));
reenterGardenBtn.addEventListener('click', () => {
  homeStateEl.classList.remove('is-visible');
  startEntrySequence();
});

function selectPendingCompletion() {
  if (requestedCompletionId) {
    const requested = gardenState.completions.find(
      (completion) =>
        completion.id === requestedCompletionId &&
        !completion.growthTriggeredAt,
    );
    return requested ?? null;
  }

  return (
    [...gardenState.completions]
      .reverse()
      .find((completion) => !completion.growthTriggeredAt) ?? null
  );
}

async function initializeGarden() {
  try {
    gardenState = await loadGardenState();
    pendingCompletion = selectPendingCompletion();
    growth.restore(
      gardenState.completions,
      (record, ordinal) => metaForCompletion(record, ordinal),
      { skipId: pendingCompletion?.id ?? null },
    );
    updateCounter(false);
    syncGrowthAction();
    window.__gardenReady = true;

    if (directGarden) {
      endingEl.style.display = 'none';
      requestAnimationFrame(() => window.setTimeout(runGardenIntro, 260));
    } else {
      beginEnding();
    }
  } catch (error) {
    window.showGardenFallback(
      error instanceof Error
        ? error.message
        : '庭院记录加载失败，请返回知因后重试。',
    );
  }
}

void initializeGarden();

// ---------------------------------------------------------------------------
// Render loop
// ---------------------------------------------------------------------------
const clock = new THREE.Clock();
let elapsed = 0;

renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;
  timeUniform.value = reduceMotion ? 0 : elapsed;

  if (controls.enabled) controls.update();

  // Subtle mouse parallax over the whole little world.
  const parallaxStrength = dragging ? 0.25 : 1;
  const gardenActive = mode === 'garden';
  const targetRotY = gardenActive ? parallax.x * 0.03 * parallaxStrength : 0;
  const targetRotX = gardenActive ? -parallax.y * 0.012 * parallaxStrength : 0;
  const damp = Math.min(1, dt * 2.2);
  world.rotation.y += (targetRotY - world.rotation.y) * damp;
  world.rotation.x += (targetRotX - world.rotation.x) * damp;

  environment.update(elapsed);
  tree.update(elapsed);
  growth.update(elapsed, dt);
  doorway.update(elapsed);

  scene.updateMatrixWorld();
  updateHover();
  stars.forEach((star) => star.update(elapsed, dt));
  updatePanelPosition();

  composer.render();
});
