/**
 * 知因 · 全局界面外壳（导航 / 提示 / 结束探索 / 载入）
 */
import { topic } from '../data/topic.js';
import '../../shared/journey-identity.js';

const journeyParams = new URLSearchParams(window.location.search);
const identity = window.ZYIdentity;
const journeyQuestion = identity.normalizeQuestion(journeyParams.get('q'));
const rawQuestionId = journeyParams.get('questionId')?.trim() || '';
const journeyQuestionId = identity.isQuestionId(rawQuestionId)
  ? rawQuestionId.toLowerCase()
  : '';
const storageQuestion = journeyQuestion || topic.title;
const collisionStorageKey = identity.scopedKey(
  'zhiyin.collision-pair',
  storageQuestion,
  journeyQuestionId,
);
const visitedStorageKey = identity.scopedKey(
  'zhiyin-visited-deep-stages',
  storageQuestion,
  journeyQuestionId,
);
const lastSaveStorageKey = identity.scopedKey(
  'zhiyin.lastSave',
  storageQuestion,
  journeyQuestionId,
);

const STAGE_PAGES = {
  1: '/overview',
  2: '/question/postgrad-or-job/time-machine',
  3: '/question/postgrad-or-job/epoch-echo',
  4: '/question/postgrad-or-job/factors',
  5: '/question/postgrad-or-job/collision',
  6: '/question/postgrad-or-job/rethink',
};

function stageHref(stage) {
  const path = STAGE_PAGES[stage];
  if (!path) return '#';

  const url = new URL(path, window.location.href);
  if (journeyQuestion) url.searchParams.set('q', journeyQuestion);
  if (journeyQuestionId) url.searchParams.set('questionId', journeyQuestionId);
  return url.href;
}

export const STAGE_NAMES = {
  1: '观点速览',
  2: '时光机',
  3: '时代回声',
  4: '成因探索',
  5: '观点碰撞',
  6: '重新认识',
};

export function toast(msg, ms = 2600) {
  let el = document.querySelector('.toast');
  if (!el) {
    el = document.createElement('div');
    el.className = 'toast';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), ms);
}

export function mountChrome({ stage, hints = [], onEnd } = {}) {
  const visitedStages = store.markStageVisited(stage);
  const endJourney =
    typeof onEnd === "function" ? onEnd : () => openEnding();
  const nav = document.createElement('nav');
  nav.className = 'nav';
  nav.innerHTML = `
    <div class="brand">
      <a class="mark" href="${stageHref(1)}" target="_top">知因</a>
      <span class="topic">${topic.title}</span>
    </div>
    <div class="stages">
      ${topic.stages
        .map(
          (s) => `
        <a class="stage-item ${visitedStages.includes(s.n) && s.n !== stage ? 'done' : ''} ${s.n === stage ? 'current' : ''}"
           data-stage="${s.n}" href="${stageHref(s.n)}" target="_top">
          <span class="dot"></span>
          <span class="label">${String(s.n).padStart(2, '0')} ${s.name}</span>
        </a>`
        )
        .join('')}
    </div>
    <div class="nav-actions">
      <button class="btn" data-end>结束本次探索</button>
    </div>
  `;
  document.body.appendChild(nav);

  nav.querySelectorAll('.stage-item').forEach((a) => {
    a.addEventListener('click', (e) => {
      const n = Number(a.dataset.stage);
      if (!STAGE_PAGES[n]) {
        e.preventDefault();
        toast(`阶段 ${String(n).padStart(2, '0')} · ${STAGE_NAMES[n]} 暂未开放`);
      }
    });
  });

  const prev = stage > 1 ? stage - 1 : null;
  const next = stage < Object.keys(STAGE_PAGES).length ? stage + 1 : null;
  const footer = document.createElement('footer');
  footer.className = 'footer';
  footer.innerHTML = `
    <div class="hints">
      ${hints.map((h) => `<span><i></i>${h}</span>`).join('')}
    </div>
    <div class="pager">
      ${
        prev
          ? `<a class="arrow" data-prev href="${stageHref(prev)}" target="_top"><b>←</b> ${STAGE_NAMES[prev]}</a><span class="divider"></span>`
          : ''
      }
      ${
        next
          ? `<a class="arrow" data-next href="${stageHref(next)}" target="_top">${STAGE_NAMES[next]} <b>→</b></a>`
          : `<a class="arrow" data-finish>完成探索 <b>→</b></a>`
      }
    </div>
    <div class="hints" style="justify-content:flex-end">
      <span>阶段 ${String(stage).padStart(2, '0')} / 06 · ${STAGE_NAMES[stage]}</span>
    </div>
  `;
  document.body.appendChild(footer);

  footer.querySelector('[data-finish]')?.addEventListener('click', endJourney);

  nav.querySelector('[data-end]').addEventListener('click', endJourney);
  if (topic.notice) setTimeout(() => toast(topic.notice, 5200), 700);

  return { nav, footer };
}

export function openEnding() {
  if (document.querySelector('.ending')) {
    document.querySelector('.ending').classList.add('open');
    return;
  }
  const box = document.createElement('div');
  box.className = 'ending';
  box.innerHTML = `
    <div class="box">
      <div class="seal">知</div>
      <h2>本次探索已封存</h2>
      <p>
        你从「${topic.title}」出发，材料来自观点速览、来源发布时间、成因、分歧与重新认识。<br />
        结论没有替你写下——它仍然开放，只是比开始时更清楚了一点。
      </p>
      <div class="row">
        <button class="btn gold" data-close>留在本页</button>
        <a class="btn" href="/" target="_top">回到首页</a>
        <a class="btn" href="${stageHref(1)}" target="_top">回到入口</a>
      </div>
    </div>`;
  document.body.appendChild(box);
  box.classList.add('open');
  box.querySelector('[data-close]').addEventListener('click', () => box.classList.remove('open'));
}

export function showLoader(text = '正在进入空间') {
  const el = document.createElement('div');
  el.className = 'loader';
  el.innerHTML = `
    <div class="inner">
      <div class="sigil"></div>
      <div class="txt">${text}</div>
    </div>`;
  document.body.appendChild(el);
  return {
    done: (delay = 420) =>
      setTimeout(() => {
        el.classList.add('out');
        setTimeout(() => el.remove(), 1200);
      }, delay),
  };
}

/* ---------------- 本地存储 ---------------- */
const FAV_KEY = identity.scopedKey(
  'zhiyin.favorites',
  storageQuestion,
  journeyQuestionId,
);

export const store = {
  visitedStages() {
    try {
      const parsed = JSON.parse(localStorage.getItem(visitedStorageKey) || '[]');
      return Array.isArray(parsed)
        ? parsed.filter((value) => Number.isInteger(value) && value >= 1 && value <= 6)
        : [];
    } catch {
      return [];
    }
  },
  markStageVisited(stage) {
    const visited = [...new Set([...this.visitedStages(), Number(stage)])].sort(
      (left, right) => left - right,
    );
    try {
      localStorage.setItem(visitedStorageKey, JSON.stringify(visited));
    } catch {}
    return visited;
  },
  favorites() {
    try {
      const parsed = JSON.parse(localStorage.getItem(FAV_KEY) || '[]');
      return Array.isArray(parsed)
        ? parsed.filter((value) => typeof value === 'string')
        : [];
    } catch {
      return [];
    }
  },
  toggleFav(id) {
    const list = this.favorites();
    const i = list.indexOf(id);
    if (i >= 0) list.splice(i, 1);
    else list.push(id);
    localStorage.setItem(FAV_KEY, JSON.stringify(list));
    return list.includes(id);
  },
  collisionPair() {
    try {
      const parsed = JSON.parse(localStorage.getItem(collisionStorageKey) || '[]');
      return Array.isArray(parsed)
        ? parsed.filter((value) => typeof value === 'string').slice(0, 2)
        : [];
    } catch {
      return [];
    }
  },
  setCollisionPair(ids) {
    try {
      localStorage.setItem(collisionStorageKey, JSON.stringify(ids.slice(0, 2)));
    } catch {}
  },
  clearCollisionPair() {
    try {
      localStorage.removeItem(collisionStorageKey);
    } catch {}
  },
  save(payload) {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `知因-探索记录-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    try {
      localStorage.setItem(lastSaveStorageKey, JSON.stringify(payload));
    } catch {}
  },
};

/* ---------------- 小工具 ---------------- */
export function el(tag, cls, html) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html != null) n.innerHTML = html;
  return n;
}

export function evidenceTag(level) {
  const map = {
    'source-explanation': ['来源提出解释 · 待独立核验', 'source-explanation'],
    'multi-source-mention': ['多来源提及 · 不等于已核实', 'multi-source-mention'],
    'independent-support': ['独立支持 · 已完成核验', 'independent-support'],
    pending: ['待核验', 'pending'],
    insufficient: ['证据不足', 'insufficient'],
  };
  const [text, cls] = map[level] || ['证据不足', 'insufficient'];
  return `<span class="tag ${cls}">${text}</span>`;
}

export { journeyQuestion, journeyQuestionId };

export function hostOf(url) {
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return url;
  }
}
