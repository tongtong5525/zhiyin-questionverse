(function () {
  'use strict';

  const params = new URLSearchParams(window.location.search);
  const identity = window.ZYIdentity;
  const question = identity.normalizeQuestion(params.get('q'));
  const rawQuestionId = params.get('questionId')?.trim() || '';
  const questionId = identity.isQuestionId(rawQuestionId)
    ? rawQuestionId.toLowerCase()
    : '';
  const arrivalStorageKey = identity.scopedKey(
    'zhiyin-chronos-arrival',
    question,
    questionId,
  );

  function journeyHref(path) {
    const url = new URL(path, window.location.origin);
    if (question) url.searchParams.set('q', question);
    if (questionId) url.searchParams.set('questionId', questionId);
    return url.href;
  }

  function goTo(path) {
    try {
      window.top.location.href = path;
    } catch {
      window.location.href = path;
    }
  }

  const sourceTones = [
    'rgba(255,214,150,.36)',
    'rgba(160,208,255,.32)',
    'rgba(192,170,255,.34)',
    'rgba(150,224,199,.3)',
  ];
  let sourceItems = [];

  function savedArrivalId() {
    try {
      const arrival = JSON.parse(
        localStorage.getItem(arrivalStorageKey) || '{}',
      );
      return typeof arrival.sourceId === 'string' ? arrival.sourceId : '';
    } catch {
      return '';
    }
  }

  function saveArrival(item) {
    if (!item) return;
    try {
      localStorage.setItem(
        arrivalStorageKey,
        JSON.stringify({
          questionId: questionId || null,
          sourceId: item.id,
          date: item.dateLabel,
          title: item.title,
          url: item.url,
          arrivedAt: new Date().toISOString(),
        }),
      );
    } catch {
      // Source selection remains usable when browser storage is unavailable.
    }
  }

  function selectSource(index) {
    const item = sourceItems[index];
    if (!item) return;
    saveArrival(item);
    document.documentElement.style.setProperty(
      '--source-glow',
      sourceTones[index % sourceTones.length],
    );
    document.querySelectorAll('.source-coordinate-item').forEach((node, nodeIndex) => {
      node.classList.toggle('is-selected', nodeIndex === index);
    });
    const corner = document.querySelector('.hud-corner');
    if (corner) {
      corner.textContent =
        `PUBLISHED SOURCE · ${item.dateLabel}\n` +
        `${item.author} · ${item.contentType}`;
    }
  }

  function renderSourceCoordinates(items) {
    sourceItems = items;
    if (items.length > 0) {
      const restoredIndex = items.findIndex(
        (item) => item.id === savedArrivalId(),
      );
      selectSource(restoredIndex >= 0 ? restoredIndex : items.length - 1);
    }
  }

  function initSourceCoordinates() {
    if (!question) return;

    const url = new URL('/api/search', window.location.origin);
    url.searchParams.set('q', question);
    fetch(url, { cache: 'no-store' })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok || !payload.ok) {
          throw new Error(payload?.error?.message || '来源时间暂时不可用。');
        }
        return payload.items
          .filter(
            (item) =>
              item &&
              item.publishedAt &&
              item.publishedAt !== '时间未知',
          )
          .map((item) => ({
            ...item,
            dateLabel: item.publishedAt,
          }))
          .sort((left, right) =>
            String(left.publishedAt).localeCompare(String(right.publishedAt)),
          );
      })
      .then(renderSourceCoordinates)
      .catch(() => {});
  }

  const brand = document.querySelector('.brand');
  if (brand) {
    const entryUrl = journeyHref('/overview');
    brand.tabIndex = 0;
    brand.setAttribute('role', 'link');
    brand.setAttribute(
      'aria-label',
      question ? `返回“${question}”的观点速览` : '返回观点速览',
    );
    brand.style.cursor = 'pointer';
    brand.addEventListener('click', function () {
      goTo(entryUrl);
    });
    brand.addEventListener('keydown', function (event) {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      goTo(entryUrl);
    });
  }

  const continueLink = document.getElementById('continue');
  if (continueLink) {
    continueLink.href = journeyHref(
      '/question/postgrad-or-job/epoch-echo',
    );
    continueLink.target = '_top';
  }

  if (question) {
    document.title = `时光机 · ${question}`;
    document.body.dataset.question = question;
  }

  initSourceCoordinates();
})();
