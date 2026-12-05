/* 知因 · 时代回声 — 空间基座与镜头系统 */
/* eslint-disable @typescript-eslint/no-this-alias, @typescript-eslint/no-unused-expressions */
(function (global) {
  'use strict';

  /* ---------------- 星空 ---------------- */
  function initStars(canvas, opts) {
    if (!canvas) return;
    opts = opts || {};
    var density = opts.density || 0.00016;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w, h, stars = [], bigs = [], nebulae = [];

    function resize() {
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      var ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      build(ctx);
    }

    function build(ctx) {
      ctx.clearRect(0, 0, w, h);
      /* 星云 */
      nebulae = [
        { x: w * 0.74, y: h * 0.18, r: Math.max(w, h) * 0.42, c: '109,92,171', a: 0.14 },
        { x: w * 0.16, y: h * 0.56, r: Math.max(w, h) * 0.36, c: '68,74,150', a: 0.11 },
        { x: w * 0.52, y: h * 1.02, r: Math.max(w, h) * 0.40, c: '40,52,110', a: 0.14 },
        { x: w * 0.92, y: h * 0.86, r: Math.max(w, h) * 0.22, c: '203,158,104', a: 0.05 }
      ];
      nebulae.forEach(function (n) {
        var g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
        g.addColorStop(0, 'rgba(' + n.c + ',' + n.a + ')');
        g.addColorStop(0.45, 'rgba(' + n.c + ',' + (n.a * 0.45) + ')');
        g.addColorStop(1, 'rgba(' + n.c + ',0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2); ctx.fill();
      });

      /* 银河带 */
      var band = ctx.createLinearGradient(0, h * 0.1, w, h * 0.85);
      band.addColorStop(0, 'rgba(180,190,235,0)');
      band.addColorStop(0.42, 'rgba(180,190,235,0.035)');
      band.addColorStop(0.52, 'rgba(214,205,240,0.055)');
      band.addColorStop(0.66, 'rgba(180,190,235,0.02)');
      band.addColorStop(1, 'rgba(180,190,235,0)');
      ctx.save();
      ctx.translate(w * 0.5, h * 0.5); ctx.rotate(-0.52); ctx.translate(-w * 0.5, -h * 0.5);
      ctx.fillStyle = band; ctx.fillRect(-w, h * 0.2, w * 3, h * 0.5);
      ctx.restore();

      /* 星点三层 */
      stars = [];
      var total = Math.round(w * h * density);
      for (var i = 0; i < total; i++) {
        var depth = Math.random();
        stars.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r: depth > 0.94 ? 1.25 + Math.random() * 0.9 : 0.35 + Math.random() * 0.75,
          a: 0.20 + Math.random() * 0.62,
          d: depth,
          hue: Math.random() > 0.86 ? '246,232,200' : (Math.random() > 0.7 ? '206,214,246' : '236,238,248')
        });
      }
      /* 亮星 */
      bigs = [];
      for (var j = 0; j < 9; j++) {
        bigs.push({
          x: Math.random() * w,
          y: Math.random() * h * 0.85,
          r: 1.2 + Math.random() * 1.6,
          a: 0.5 + Math.random() * 0.45
        });
      }
      draw(ctx);
      if (opts.twinkle !== false) animate(ctx);
    }

    function draw(ctx) {
      ctx.clearRect(0, 0, w, h);
      var g, n, i;
      for (i = 0; i < nebulae.length; i++) {
        n = nebulae[i];
        g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
        g.addColorStop(0, 'rgba(' + n.c + ',' + n.a + ')');
        g.addColorStop(0.5, 'rgba(' + n.c + ',' + (n.a * 0.32) + ')');
        g.addColorStop(1, 'rgba(' + n.c + ',0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2); ctx.fill();
      }
      for (i = 0; i < stars.length; i++) {
        var s = stars[i];
        ctx.fillStyle = 'rgba(' + s.hue + ',' + s.a + ')';
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
      }
      for (i = 0; i < bigs.length; i++) {
        var b = bigs[i];
        var gg = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r * 9);
        gg.addColorStop(0, 'rgba(247,236,214,' + (b.a * 0.85) + ')');
        gg.addColorStop(0.25, 'rgba(224,214,196,' + (b.a * 0.22) + ')');
        gg.addColorStop(1, 'rgba(224,214,196,0)');
        ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 9, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,252,244,' + b.a + ')';
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.7, 0, Math.PI * 2); ctx.fill();
      }
    }

    var t = 0;
    function animate(ctx) {
      if (document.hidden) {
        setTimeout(function () {
          requestAnimationFrame(function () { animate(ctx); });
        }, 260);
        return;
      }
      if (document.body.classList.contains('reduced')) {
        draw(ctx);
        setTimeout(function () {
          requestAnimationFrame(function () { animate(ctx); });
        }, 240);
        return;
      }
      t += 0.006;
      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        s.a0 = s.a0 || s.a;
        s.a = s.a0 * (0.62 + 0.38 * Math.sin(t * (0.9 + s.d) + s.x * 0.05));
      }
      for (var j = 0; j < bigs.length; j++) {
        var b = bigs[j];
        b.a0 = b.a0 || b.a;
        b.a = b.a0 * (0.72 + 0.28 * Math.sin(t * 1.6 + j));
      }
      draw(ctx);
      requestAnimationFrame(function () { animate(ctx); });
    }

    window.addEventListener('resize', resize);
    resize();

    /* 指针视差 */
    var px = 0, py = 0, cx = 0, cy = 0;
    window.addEventListener('pointermove', function (e) {
      px = (e.clientX / window.innerWidth - 0.5) * 26;
      py = (e.clientY / window.innerHeight - 0.5) * 18;
    });
    (function loop() {
      if (document.hidden) {
        requestAnimationFrame(loop);
        return;
      }
      cx += (px - cx) * 0.045; cy += (py - cy) * 0.045;
      if (!document.body.classList.contains('reduced')) {
        canvas.style.transform = 'translate3d(' + cx.toFixed(2) + 'px,' + cy.toFixed(2) + 'px,0)';
      }
      requestAnimationFrame(loop);
    })();
  }

  /* ---------------- 镜头 ---------------- */
  function Camera(world, opts) {
    opts = opts || {};
    this.w = world;
    this.x = 0; this.y = 0; this.z = 1;
    this.tx = 0; this.ty = 0; this.tz = 1;
    this.min = opts.min || 1; this.max = opts.max || 2.4;
    this.onChange = opts.onChange || function () {};
    this._dragging = false;
    this._bind();
    this.apply();
  }
  Camera.prototype._bind = function () {
    var self = this;
    /* 拖拽 */
    var sx = 0, sy = 0, ox = 0, oy = 0;
    this.w.addEventListener('pointerdown', function (e) {
      if (e.target.closest('[data-nocam]')) return;
      self._dragging = false;
      sx = e.clientX; sy = e.clientY; ox = self.tx; oy = self.ty;
      self._startX = sx; self._startY = sy;
      self.w.classList.add('grabbing');
      self.w.setPointerCapture && self.w.setPointerCapture(e.pointerId);
      self._down = true;
    });
    this.w.addEventListener('pointermove', function (e) {
      if (!self._down) return;
      var dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(e.clientX - self._startX) + Math.abs(e.clientY - self._startY) > 6) self._dragging = true;
      if (!self._dragging) return;
      self.w.classList.add('no-t');
      self.tx = ox + dx * 0.9;
      self.ty = oy + dy * 0.9;
      self.x = self.tx; self.y = self.ty;
      self.apply();
    });
    window.addEventListener('pointerup', function () {
      if (!self._down) return;
      self._down = false;
      self.w.classList.remove('grabbing');
      self.w.classList.remove('no-t');
    });
    /* 滚轮 */
    this.w.addEventListener('wheel', function (e) {
      e.preventDefault();
      if (self.w.classList.contains('cam-locked')) return;
      self.zoom(self.tz * (e.deltaY > 0 ? 0.94 : 1.06));
    }, { passive: false });
  };
  Camera.prototype.apply = function () {
    this.w.style.setProperty('--cam-x', this.x.toFixed(2) + 'px');
    this.w.style.setProperty('--cam-y', this.y.toFixed(2) + 'px');
    this.w.style.setProperty('--cam-z', this.z.toFixed(4));
    this.onChange(this);
  };
  Camera.prototype.zoom = function (z, anchor) {
    z = Math.max(this.min, Math.min(this.max, z));
    if (anchor) {
      /* 以锚点为中心缩放 */
      var cx = window.innerWidth / 2, cy = window.innerHeight / 2;
      var k = (z / this.z - 1);
      this.tx += (cx - anchor.x) * k * 0.55;
      this.ty += (cy - anchor.y) * k * 0.55;
    }
    this.tz = z; this.z = z;
    this.x = this.tx; this.y = this.ty;
    this.apply();
  };
  Camera.prototype.push = function (x, y, z) {
    this.tx = x; this.ty = y; this.tz = Math.max(this.min, Math.min(this.max, z));
    this.x = x; this.y = y; this.z = this.tz;
    this.apply();
  };
  Camera.prototype.focus = function (el, zoom, offset) {
    if (!el) return;
    offset = offset || { x: 0, y: 0 };
    var r = el.getBoundingClientRect();
    var cx = window.innerWidth / 2 + offset.x;
    var cy = window.innerHeight / 2 + offset.y;
    var ex = r.left + r.width / 2, ey = r.top + r.height / 2;
    var layer = el.closest('.layer') || el;
    var k = parseFloat(getComputedStyle(layer).getPropertyValue('--k')) || 1;
    if (!k) k = 1;
    this.push(this.tx + (cx - ex) / k, this.ty + (cy - ey) / k, zoom || 1.35);
  };
  Camera.prototype.reset = function () { this.push(0, 0, 1); };

  /* ---------------- 状态条 ---------------- */
  function setState(name) {
    document.querySelectorAll('.states span').forEach(function (s) {
      s.classList.toggle('on', s.dataset.state === name);
    });
  }

  /* ---------------- 导航弹层 ---------------- */
  function initNav() {
    var scrim = document.querySelector('.nav-scrim');
    var open = document.querySelectorAll('[data-open-nav]');
    if (!scrim) return;
    open.forEach(function (b) { b.addEventListener('click', function () { scrim.classList.add('open'); }); });
    scrim.addEventListener('click', function (e) {
      if (e.target === scrim || e.target.closest('[data-close-nav]')) scrim.classList.remove('open');
    });
    if (location.hash === '#nav') scrim.classList.add('open');
    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') scrim.classList.remove('open');
    });
  }

  /* ---------------- 减弱动效 ---------------- */
  function initMotion() {
    var btn = document.querySelector('[data-motion]');
    if (!btn) return;
    var on = localStorage.getItem('zhiyin-motion') === 'reduced';
    document.body.classList.toggle('reduced', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.querySelector('b') && (btn.querySelector('b').textContent = on ? '已减弱动效' : '减弱动效');
    btn.addEventListener('click', function () {
      var now = !document.body.classList.contains('reduced');
      document.body.classList.toggle('reduced', now);
      localStorage.setItem('zhiyin-motion', now ? 'reduced' : 'normal');
      btn.querySelector('b') && (btn.querySelector('b').textContent = now ? '已减弱动效' : '减弱动效');
      btn.setAttribute('aria-pressed', now ? 'true' : 'false');
    });
  }

  /* ---------------- 进场 ---------------- */
  function initReveal() {
    document.querySelectorAll('[data-reveal]').forEach(function (el, i) {
      el.style.animationDelay = (parseFloat(el.dataset.reveal) || i * 0.08) + 's';
      el.classList.add('rise');
    });
  }

  function boot(cfg) {
    cfg = cfg || {};
    initStars(document.getElementById('stars'), cfg.stars || {});
    initNav();
    initMotion();
    initReveal();
  }

  global.ZY = {
    boot: boot,
    Camera: Camera,
    setState: setState,
    initStars: initStars
  };
})(window);
