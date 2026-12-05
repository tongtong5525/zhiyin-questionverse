(function () {
  'use strict';

  var script = document.currentScript;
  var stage = Number(script && script.getAttribute('data-journey-stage')) || 1;
  var names = [
    '观点速览',
    '时光机',
    '时代回声',
    '成因探索',
    '观点碰撞',
    '重新认识',
  ];
  var paths = [
    '/overview',
    '/question/postgrad-or-job/time-machine',
    '/question/postgrad-or-job/epoch-echo',
    '/question/postgrad-or-job/factors',
    '/question/postgrad-or-job/collision',
    '/question/postgrad-or-job/rethink',
  ];
  var params = new URLSearchParams(window.location.search);
  var identity = window.ZYIdentity;

  function currentQuestion() {
    if (window.ZYTraeData && window.ZYTraeData.question) {
      return identity.normalizeQuestion(window.ZYTraeData.question);
    }
    return identity.normalizeQuestion(params.get('q'));
  }

  function currentQuestionId() {
    var value = params.get('questionId')?.trim() || '';
    return identity.isQuestionId(value) ? value.toLowerCase() : '';
  }

  function hrefFor(index) {
    var url = new URL(paths[index], window.location.origin);
    var question = currentQuestion();
    var questionId = currentQuestionId();
    if (question) url.searchParams.set('q', question);
    if (questionId) url.searchParams.set('questionId', questionId);
    return url.href;
  }

  function visitedStorageKey() {
    if (!identity) return '';
    return identity.scopedKey(
      'zhiyin-visited-deep-stages',
      currentQuestion(),
      currentQuestionId(),
    );
  }

  function markStageVisited() {
    var key = visitedStorageKey();
    if (!key) return [];
    try {
      var stored = JSON.parse(localStorage.getItem(key) || '[]');
      var visited = Array.isArray(stored)
        ? stored.filter(function (value) {
            return Number.isInteger(value) && value >= 1 && value <= names.length;
          })
        : [];
      visited = Array.from(new Set(visited.concat(stage))).sort(function (left, right) {
        return left - right;
      });
      localStorage.setItem(key, JSON.stringify(visited));
      return visited;
    } catch {
      return [];
    }
  }

  function buildNav() {
    var previous = document.querySelector('.journey-global-nav');
    if (previous) previous.remove();

    var nav = document.createElement('nav');
    nav.className = 'journey-global-nav';
    nav.setAttribute('aria-label', '问题总体探索');

    var brand = document.createElement('div');
    brand.className = 'journey-nav-brand';
    var home = document.createElement('a');
    home.href = hrefFor(0);
    home.target = '_top';
    home.textContent = '知因';
    home.setAttribute('aria-label', '返回观点速览');
    var topic = document.createElement('span');
    topic.textContent = currentQuestion() || '当前问题';
    brand.append(home, topic);

    var stages = document.createElement('div');
    stages.className = 'journey-nav-stages';
    var visited = markStageVisited();
    names.forEach(function (name, index) {
      var number = index + 1;
      var item = document.createElement('a');
      item.className = 'journey-nav-stage';
      if (visited.indexOf(number) >= 0 && number !== stage) {
        item.classList.add('is-done');
      }
      if (number === stage) {
        item.classList.add('is-current');
        item.setAttribute('aria-current', 'step');
      }
      item.href = hrefFor(index);
      item.target = '_top';
      var dot = document.createElement('i');
      dot.setAttribute('aria-hidden', 'true');
      var label = document.createElement('span');
      label.textContent =
        String(number).padStart(2, '0') + ' ' + name;
      item.append(dot, label);
      stages.appendChild(item);
    });

    var actions = document.createElement('div');
    actions.className = 'journey-nav-actions';

    var end = document.createElement('button');
    end.type = 'button';
    end.className = 'journey-nav-action';
    end.textContent = '结束本次探索';
    end.addEventListener('click', openEnding);
    actions.appendChild(end);

    nav.append(brand, stages, actions);
    document.body.appendChild(nav);
    document.body.classList.add('journey-nav-active');
    document.body.dataset.journeyStage = String(stage);
    enhanceSceneMenu();
  }

  function enhanceSceneMenu() {
    if (stage !== 3) return;
    var list = document.querySelector('.nav-list');
    var motion = document.querySelector('.topbar [data-motion]');
    if (!list || !motion || list.querySelector('.journey-motion-item')) return;

    var item = document.createElement('button');
    item.type = 'button';
    item.className = 'nav-item journey-motion-item';
    item.innerHTML =
      '<span class="num">◐</span><span><b>减少动态效果</b><i>切换星海与镜头动画的强弱。</i></span>';
    item.addEventListener('click', function () {
      motion.click();
    });
    list.appendChild(item);
  }

  function openEnding() {
    if (document.querySelector('.journey-ending')) return;

    var layer = document.createElement('div');
    layer.className = 'journey-ending';
    var box = document.createElement('div');
    box.innerHTML =
      '<div class="journey-ending-seal">知</div>' +
      '<h2>本次探索已封存</h2>' +
      '<p></p>' +
      '<div class="journey-ending-actions">' +
      '<button type="button" data-close>留在本页</button>' +
      '<a target="_top" href="/">回到首页</a>' +
      '<a target="_top" href="' +
      hrefFor(0) +
      '">回到入口</a>' +
      '</div>';
    box.querySelector('p').textContent =
      '你从「' +
      (currentQuestion() || '当前问题') +
      '」出发，已经走过历史变化、成因、分歧与重新认识。结论仍保持开放。';
    layer.appendChild(box);
    document.body.appendChild(layer);
    layer.querySelector('[data-close]').addEventListener('click', function () {
      layer.remove();
    });
  }

  buildNav();
  window.addEventListener('zhiyin:trae-update', buildNav);
})();
