/* =========================================================
   知因 · 时光机  |  Temporal Engine
   ========================================================= */
(function () {
  'use strict';

  // ---------------- 基础工具 ----------------
  const PI = Math.PI;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const easeInQuad = x => x * x;
  const easeInCubic = x => x * x * x;
  const easeInOutCubic = x => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const easeOutCubic = x => 1 - Math.pow(1 - x, 3);
  const rand = (a, b) => a + Math.random() * (b - a);

  const $ = id => document.getElementById(id);
  const entryEl = $('entry'), launchBtn = $('launch');
  const hudText = $('hudText'), hudBar = $('hudBar');
  const flashEl = $('flash'), finaleEl = $('finale'), replayBtn = $('replay');
  const skipShowBtn = $('skipShow');
  const loaderEl = $('loader');

  // 全局错误提示（便于排查）
  window.addEventListener('error', function (e) {
    const box = document.getElementById('fatal');
    if (!box) return;
    box.style.display = 'flex';
    const stack = (e.error && e.error.stack) ? String(e.error.stack).split('\n').slice(0, 4).join(' | ') : '';
    box.textContent = '场景初始化失败：' + (e.message || e.error) + '  ' + stack;
    console.error(e.error || e.message);
  });

  // 捕获着色器编译错误（调试期显示）
  (function () {
    const orig = console.error;
    console.error = function () {
      const box = document.getElementById('fatal');
      if (box && box.style.display !== 'flex') {
        const msg = Array.prototype.map.call(arguments, function (a) {
          return (typeof a === 'string') ? a : (a && a.message ? a.message : '');
        }).join(' ');
        if (/shader|program|glsl|THREE/i.test(msg)) {
          box.style.display = 'flex';
          box.style.fontSize = '11px';
          box.textContent = 'SHADER: ' + msg.slice(0, 900);
        }
      }
      return orig.apply(console, arguments);
    };
  })();

  const stage = document.getElementById('stage');
  const canvas = document.getElementById('scene');
  const isTouch = window.matchMedia('(hover:none)').matches;
  const lowPower = isTouch || window.innerWidth < 820;

  // ---------------- 渲染器 ----------------
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false
    });
  } catch (err) {
    document.getElementById('fatal').style.display = 'flex';
    document.getElementById('fatal').textContent = '当前浏览器不支持 WebGL';
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPower ? 1.6 : 2));
  renderer.setClearColor(0x03040b, 1);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // 最终色彩在合成 pass 中处理
  renderer.toneMapping = THREE.NoToneMapping;
  if ('useLegacyLights' in renderer) renderer.useLegacyLights = false;
  renderer.autoClear = true;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x04050c, 0.00105);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 16000);

  // ---------------- 后期处理（自研轻量管线） ----------------
  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadScene = new THREE.Scene();
  const quad = new THREE.Mesh(quadGeo, null);
  quad.frustumCulled = false;
  quadScene.add(quad);

  const brightMat = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, uThreshold: { value: 0.70 }, uKnee: { value: 0.30 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform float uThreshold; uniform float uKnee;
      varying vec2 vUv;
      void main(){
        vec3 c = texture2D(tDiffuse, vUv).rgb;
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        float k = smoothstep(uThreshold, uThreshold + uKnee, l);
        gl_FragColor = vec4(c * k, 1.0);
      }`,
    depthTest: false, depthWrite: false
  });

  const blurMat = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, uDir: { value: new THREE.Vector2(1, 0) }, uTexel: { value: new THREE.Vector2(1, 1) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform vec2 uDir; uniform vec2 uTexel;
      varying vec2 vUv;
      void main(){
        vec2 o = uDir * uTexel;
        vec3 s = texture2D(tDiffuse, vUv).rgb * 0.2270270270;
        s += (texture2D(tDiffuse, vUv + o * 1.3846153846).rgb + texture2D(tDiffuse, vUv - o * 1.3846153846).rgb) * 0.3162162162;
        s += (texture2D(tDiffuse, vUv + o * 3.2307692308).rgb + texture2D(tDiffuse, vUv - o * 3.2307692308).rgb) * 0.0702702703;
        gl_FragColor = vec4(s, 1.0);
      }`,
    depthTest: false, depthWrite: false
  });

  const compMat = new THREE.ShaderMaterial({
    uniforms: {
      tScene: { value: null }, tBloomA: { value: null }, tBloomB: { value: null },
      uBloom: { value: 0.9 }, uExposure: { value: 1.0 }, uVignette: { value: 1.0 },
      uAberr: { value: 0.0 }, uGrain: { value: 0.028 }, uTime: { value: 0 },
      uWarm: { value: 0.0 }, uWarmColor: { value: new THREE.Color(0xffd9a0) }
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D tScene, tBloomA, tBloomB;
      uniform float uBloom, uExposure, uVignette, uAberr, uGrain, uTime, uWarm;
      uniform vec3 uWarmColor;
      varying vec2 vUv;

      vec3 aces(vec3 x){
        const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
        return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
      }
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

      void main(){
        vec2 uv = vUv;
        vec2 d = uv - 0.5;
        float r2 = dot(d, d);

        vec3 col;
        if (uAberr > 0.00001) {
          vec2 off = d * uAberr * (0.4 + r2 * 2.0);
          col.r = texture2D(tScene, uv + off).r;
          col.g = texture2D(tScene, uv).g;
          col.b = texture2D(tScene, uv - off).b;
        } else {
          col = texture2D(tScene, uv).rgb;
        }

        vec3 bloom = texture2D(tBloomA, uv).rgb * 0.85 + texture2D(tBloomB, uv).rgb * 1.15;
        col += bloom * uBloom;
        col += uWarmColor * uWarm * (0.55 + 0.45 * (1.0 - r2 * 2.2));

        col *= uExposure;
        col = aces(col);

        float vig = smoothstep(1.02, 0.22, length(d * vec2(1.06, 1.0)));
        col *= mix(1.0, vig, uVignette);

        float n = hash(uv * vec2(1920.0, 1080.0) + uTime * 47.0);
        col += (n - 0.5) * uGrain;

        col = pow(max(col, 0.0), vec3(1.0 / 2.2));
        gl_FragColor = vec4(col, 1.0);
      }`,
    depthTest: false, depthWrite: false
  });

  let rtMain = null, rtB1 = null, rtB2 = null, rtC1 = null, rtC2 = null;

  function makeTarget(w, h, samples) {
    return new THREE.WebGLRenderTarget(Math.max(2, w | 0), Math.max(2, h | 0), {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
      samples: samples || 0
    });
  }

  function disposeTargets() {
    [rtMain, rtB1, rtB2, rtC1, rtC2].forEach(t => { if (t) t.dispose(); });
  }

  function resize() {
    const w = Math.max(320, window.innerWidth);
    const h = Math.max(320, window.innerHeight);
    renderer.setSize(w, h, false);
    const dpr = renderer.getPixelRatio();
    const bw = Math.floor(w * dpr), bh = Math.floor(h * dpr);

    disposeTargets();
    rtMain = makeTarget(bw, bh, lowPower ? 0 : 4);
    rtB1 = makeTarget(bw / 2, bh / 2, 0);
    rtB2 = makeTarget(bw / 2, bh / 2, 0);
    rtC1 = makeTarget(bw / 4, bh / 4, 0);
    rtC2 = makeTarget(bw / 4, bh / 4, 0);

    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    layoutCamera(true);
  }

  function drawPass(material, target) {
    quad.material = material;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(quadScene, quadCam);
  }

  // ---------------- 环境光照贴图 ----------------
  (function buildEnvironment() {
    const envScene = new THREE.Scene();
    const envMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        varying vec3 vDir;
        void main(){
          float y = vDir.y;
          vec3 bot = vec3(0.008, 0.010, 0.030);
          vec3 mid = vec3(0.085, 0.060, 0.230);
          vec3 top = vec3(0.030, 0.022, 0.095);
          vec3 c = mix(bot, mid, smoothstep(-0.65, 0.05, y));
          c = mix(c, top, smoothstep(0.0, 0.95, y));
          float band = exp(-pow((y - 0.02) / 0.18, 2.0));
          float side = smoothstep(0.1, 1.0, 0.5 - vDir.z * 0.5);
          c += vec3(0.62, 0.40, 0.14) * band * side * 1.15;
          float spot = pow(max(0.0, dot(normalize(vDir), normalize(vec3(0.45, 0.55, 0.7)))), 26.0);
          c += vec3(1.9, 1.55, 1.05) * spot;
          float spot2 = pow(max(0.0, dot(normalize(vDir), normalize(vec3(-0.7, -0.15, 0.35)))), 14.0);
          c += vec3(0.35, 0.42, 1.25) * spot2 * 0.9;
          gl_FragColor = vec4(c, 1.0);
        }`
    });
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(80, 32, 24), envMat));
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const rt = pmrem.fromScene(envScene, 0.02);
    scene.environment = rt.texture;
    pmrem.dispose();
  })();

  // ---------------- 灯光 ----------------
  const keyLight = new THREE.DirectionalLight(0xffd9a6, 3.1);
  keyLight.position.set(9, 12, 14);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x6f7bff, 3.6);
  rimLight.position.set(-11, -4, -9);
  scene.add(rimLight);

  const fillLight = new THREE.DirectionalLight(0x8f9bff, 1.1);
  fillLight.position.set(0, -10, 6);
  scene.add(fillLight);

  const coreLight = new THREE.PointLight(0x8a6bff, 12, 46, 2);
  coreLight.position.set(0, 0, 1);
  scene.add(coreLight);

  const goldLight = new THREE.PointLight(0xffb968, 9, 40, 2);
  goldLight.position.set(4.5, -3.2, 7);
  scene.add(goldLight);

  scene.add(new THREE.AmbientLight(0x2a2f55, 0.9));

  // ---------------- 背景：天穹 / 星云 / 星野 ----------------
  const backdrop = new THREE.Group();
  scene.add(backdrop);

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec3 vDir; uniform float uTime;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        float a = hash(i), b = hash(i + vec2(1.0, 0.0)), c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float fbm(vec2 p){
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++){ v += a * noise(p); p *= 2.03; a *= 0.5; }
        return v;
      }
      void main(){
        vec3 d = normalize(vDir);
        float y = d.y;
        vec3 c = vec3(0.0016, 0.0022, 0.0068);
        c = mix(c, vec3(0.0085, 0.0070, 0.0240), smoothstep(-0.9, 0.35, y));
        c = mix(c, vec3(0.0030, 0.0036, 0.0105), smoothstep(0.2, 1.0, y));

        // 极淡的星云带
        float band = exp(-pow((y + 0.08) / 0.30, 2.0));
        vec2 q = vec2(atan(d.z, d.x) * 2.2, y * 4.2);
        float f = fbm(q * 1.4 + uTime * 0.006);
        c += mix(vec3(0.020, 0.010, 0.052), vec3(0.010, 0.024, 0.062), f) * band * f * 0.60;
        gl_FragColor = vec4(c, 1.0);
      }`
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(6000, 48, 32), skyMat);
  sky.renderOrder = -20;
  backdrop.add(sky);

  // 星云幕布
  function makeNebula(seed, colorA, colorB, opacity, scale) {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: true,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 }, uSeed: { value: seed },
        uA: { value: new THREE.Color(colorA) }, uB: { value: new THREE.Color(colorB) },
        uOpacity: { value: opacity }, uScale: { value: scale }
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime, uSeed, uOpacity, uScale;
        uniform vec3 uA, uB;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p){
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          float a = hash(i), b = hash(i + vec2(1.0, 0.0)), c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }
        float fbm(vec2 p){
          float v = 0.0, a = 0.5;
          for (int i = 0; i < 6; i++){ v += a * noise(p); p *= 2.02; a *= 0.5; }
          return v;
        }
        void main(){
          vec2 p = (vUv - 0.5) * uScale + uSeed;
          float f1 = fbm(p + vec2(uTime * 0.004, 0.0));
          float f2 = fbm(p * 2.1 - vec2(0.0, uTime * 0.006));
          float m = smoothstep(0.42, 0.95, f1 * 0.78 + f2 * 0.42);
          float r = length(vUv - 0.5);
          float mask = smoothstep(0.55, 0.10, r);
          vec3 col = mix(uA, uB, smoothstep(0.2, 0.9, f2));
          col *= 0.35 + 0.75 * f1;
          gl_FragColor = vec4(col, m * mask * uOpacity);
        }`
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    return m;
  }

  const nebulas = [];
  (function buildNebulas() {
    const defs = [
      { seed: 2.4, a: 0x120d3a, b: 0x2a1a52, op: 0.11, w: 7600, h: 4600, z: -3400, y: 700, x: -900, rot: 0.06 },
      { seed: 11.7, a: 0x071433, b: 0x142e54, op: 0.09, w: 6800, h: 4000, z: -3900, y: -800, x: 1400, rot: -0.1 },
      { seed: 27.1, a: 0x2a1a08, b: 0x4e3512, op: 0.05, w: 5200, h: 3000, z: -3000, y: 200, x: 300, rot: 0.02 },
      { seed: 5.9, a: 0x070518, b: 0x171038, op: 0.10, w: 9000, h: 6000, z: -5200, y: 0, x: 0, rot: 0.0 }
    ];
    defs.forEach((d, i) => {
      const m = makeNebula(d.seed, d.a, d.b, d.op, 3.0 + i * 0.6);
      m.scale.set(d.w, d.h, 1);
      m.position.set(d.x, d.y, d.z);
      m.rotation.z = d.rot;
      m.userData.baseRot = d.rot;
      m.userData.speed = 0.004 + i * 0.002;
      backdrop.add(m);
      nebulas.push(m);
    });
  })();

  // 星野
  const starLayers = [];
  function buildStars(count, rMin, rMax, sizeMin, sizeMax, opacity) {
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const aSize = new Float32Array(count);
    const aPhase = new Float32Array(count);
    const cGold = new THREE.Color(0xffd9a0);
    const cBlue = new THREE.Color(0xa9c2ff);
    const cWhite = new THREE.Color(0xffffff);
    for (let i = 0; i < count; i++) {
      const r = rand(rMin, rMax);
      const th = rand(0, PI * 2);
      const ph = Math.acos(rand(-1, 1));
      pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      pos[i * 3 + 1] = r * Math.cos(ph) * 0.72;
      pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th) - 600;
      const pick = Math.random();
      const c = pick > 0.9 ? cGold : (pick > 0.55 ? cBlue : cWhite);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      aSize[i] = rand(sizeMin, sizeMax);
      aPhase[i] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(aSize, 1));
    g.setAttribute('aPhase', new THREE.BufferAttribute(aPhase, 1));

    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 }, uPR: { value: renderer.getPixelRatio() },
        uOpacity: { value: opacity }, uDpr: { value: 1 }
      },
      vertexShader: `
        attribute vec3 aColor; attribute float aSize; attribute float aPhase;
        uniform float uTime, uPR, uOpacity, uDpr;
        varying vec3 vColor; varying float vA;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float tw = 0.55 + 0.45 * sin(uTime * (0.35 + aPhase * 0.9) + aPhase * 6.2831);
          float d = max(-mv.z, 1.0);
          gl_PointSize = clamp(aSize * uPR * (260.0 / d) * (0.65 + tw * 0.6), 0.7, 34.0);
          vColor = aColor;
          vA = (0.35 + 0.65 * tw) * uOpacity;
        }`,
      fragmentShader: `
        varying vec3 vColor; varying float vA;
        void main(){
          vec2 p = gl_PointCoord - 0.5;
          float d = length(p);
          float a = smoothstep(0.5, 0.02, d);
          a = pow(a, 1.6);
          gl_FragColor = vec4(vColor, a * vA);
        }`
    });
    const pts = new THREE.Points(g, mat);
    pts.frustumCulled = false;
    backdrop.add(pts);
    starLayers.push(pts);
    return pts;
  }
  buildStars(1500, 900, 4200, 0.7, 2.6, 0.85);
  buildStars(300, 260, 950, 1.0, 2.8, 0.55);

  // ---------------- 机械装置 ----------------
  const machine = new THREE.Group();
  scene.add(machine);
  const machineCore = new THREE.Group();
  machine.add(machineCore);

  // 背衬暗影：让机械从星云中脱离出来
  const machineShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 34),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: true,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        varying vec2 vUv;
        void main(){
          float r = length(vUv - 0.5) * 2.0;
          float a = (1.0 - smoothstep(0.10, 1.0, r)) * 0.92;
          gl_FragColor = vec4(0.004, 0.005, 0.016, a);
        }`
    })
  );
  machineShadow.position.z = -17;
  machineShadow.renderOrder = -1;
  machine.add(machineShadow);

  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd8ad63, metalness: 1, roughness: 0.22, envMapIntensity: 1.65 });
  const goldDark = new THREE.MeshStandardMaterial({ color: 0x6d5426, metalness: 1, roughness: 0.52, envMapIntensity: 0.95 });
  const goldBright = new THREE.MeshStandardMaterial({ color: 0xf2d9a8, metalness: 1, roughness: 0.18, envMapIntensity: 1.15 });
  const emisGold = new THREE.MeshBasicMaterial({ color: 0xffb970, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false });

  // ---- 星盘刻度贴图 ----
  function makeAstrolabeTexture() {
    const S = 2048;
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const g = cv.getContext('2d');
    g.translate(S / 2, S / 2);
    const R = S / 2;

    g.strokeStyle = 'rgba(255, 216, 156, 1)';
    [[0.985, 3.5], [0.948, 1.4], [0.80, 1.0], [0.635, 1.8], [0.585, 0.9]].forEach(function (v) {
      g.lineWidth = v[1];
      g.beginPath(); g.arc(0, 0, R * v[0], 0, PI * 2); g.stroke();
    });

    for (let i = 0; i < 360; i++) {
      const a = i * PI / 180;
      const major = i % 30 === 0, mid = i % 5 === 0;
      const inner = major ? 0.805 : (mid ? 0.862 : 0.895);
      g.lineWidth = major ? 3.6 : (mid ? 1.9 : 1.1);
      g.strokeStyle = major ? 'rgba(255,232,190,1)' : 'rgba(255,216,156,0.72)';
      g.beginPath();
      g.moveTo(Math.cos(a) * R * inner, Math.sin(a) * R * inner);
      g.lineTo(Math.cos(a) * R * 0.943, Math.sin(a) * R * 0.943);
      g.stroke();
    }
    for (let i = 0; i < 180; i++) {
      const a = i * PI / 90;
      g.lineWidth = (i % 5 === 0) ? 2 : 0.9;
      g.strokeStyle = 'rgba(255,216,156,0.5)';
      g.beginPath();
      g.moveTo(Math.cos(a) * R * 0.645, Math.sin(a) * R * 0.645);
      g.lineTo(Math.cos(a) * R * 0.788, Math.sin(a) * R * 0.788);
      g.stroke();
    }
    for (let i = 0; i < 12; i++) {
      const a = i * PI / 6;
      const r = R * 0.70;
      g.save();
      g.translate(Math.cos(a) * r, Math.sin(a) * r);
      g.rotate(a);
      g.strokeStyle = 'rgba(255,224,176,0.85)';
      g.lineWidth = 2.2;
      g.beginPath(); g.arc(0, 0, R * 0.026, 0, PI * 2); g.stroke();
      g.beginPath(); g.moveTo(-R * 0.043, 0); g.lineTo(-R * 0.028, 0); g.stroke();
      g.beginPath(); g.moveTo(R * 0.028, 0); g.lineTo(R * 0.043, 0); g.stroke();
      g.restore();
    }
    // 四角装饰弧
    g.strokeStyle = 'rgba(255,216,156,0.55)';
    for (let i = 0; i < 24; i++) {
      const a0 = i * PI / 12 + 0.03, a1 = a0 + 0.16;
      g.lineWidth = 1.2;
      g.beginPath(); g.arc(0, 0, R * 0.70, a0, a1); g.stroke();
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return tex;
  }

  const astrolabePlate = new THREE.Group();
  {
    const geo = new THREE.RingGeometry(4.30, 6.28, 192, 1);
    const mat = new THREE.MeshBasicMaterial({
      map: makeAstrolabeTexture(), transparent: true, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false, opacity: 1.0
    });
    const plate = new THREE.Mesh(geo, mat);
    plate.renderOrder = 1;
    astrolabePlate.add(plate);

    // 辐条（古典星盘的骨架）
    const n = 8;
    for (let i = 0; i < n; i++) {
      const a = i * PI * 2 / n;
      const len = 3.5;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.038, len, 0.045), goldDark);
      bar.position.set(Math.cos(a) * (3.05 + len / 2), Math.sin(a) * (3.05 + len / 2), 0);
      bar.rotation.z = a - PI / 2;
      astrolabePlate.add(bar);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.20, 0.09), goldMat);
      cap.position.set(Math.cos(a) * 6.42, Math.sin(a) * 6.42, 0);
      cap.rotation.z = a;
      astrolabePlate.add(cap);
    }

    astrolabePlate.rotation.set(-0.18, 0.08, 0);
    machine.add(astrolabePlate);
  }

  // ---- 核心 ----
  const coreUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 1.0 },
    uMix: { value: 0.0 }
  };
  const coreMat = new THREE.ShaderMaterial({
    uniforms: coreUniforms,
    vertexShader: `
      varying vec3 vN; varying vec3 vP; varying vec3 vEye;
      void main(){
        vN = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vEye = -mv.xyz;
        vP = position;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float uTime, uIntensity, uMix;
      varying vec3 vN; varying vec3 vP; varying vec3 vEye;
      float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float noise(vec3 p){
        vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        float n000 = hash(i), n100 = hash(i + vec3(1,0,0)), n010 = hash(i + vec3(0,1,0)), n110 = hash(i + vec3(1,1,0));
        float n001 = hash(i + vec3(0,0,1)), n101 = hash(i + vec3(1,0,1)), n011 = hash(i + vec3(0,1,1)), n111 = hash(i + vec3(1,1,1));
        return mix(mix(mix(n000,n100,f.x), mix(n010,n110,f.x), f.y),
                   mix(mix(n001,n101,f.x), mix(n011,n111,f.x), f.y), f.z);
      }
      float fbm(vec3 p){
        float v = 0.0, a = 0.5;
        for(int i = 0; i < 5; i++){ v += a * noise(p); p *= 2.03; a *= 0.5; }
        return v;
      }
      void main(){
        vec3 n = normalize(vN);
        vec3 v = normalize(vEye);
        float fres = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 2.2);
        vec3 q = normalize(vP);
        float t = uTime * 0.055;
        float f1 = fbm(q * 2.4 + vec3(t, -t * 0.8, t * 0.4));
        float f2 = fbm(q * 5.2 + vec3(-t * 1.3, t * 1.1, -t * 0.7));
        vec3 deep = vec3(0.012, 0.006, 0.040);
        vec3 violet = vec3(0.150, 0.070, 0.420);
        vec3 blue = vec3(0.040, 0.100, 0.400);
        vec3 gold = vec3(0.85, 0.48, 0.16);
        vec3 col = mix(deep, violet, smoothstep(0.28, 0.88, f1));
        col = mix(col, blue, smoothstep(0.42, 0.95, f2) * 0.55);
        col += gold * smoothstep(0.62, 0.98, f1 * f2 * 1.8) * 0.85;
        col += vec3(0.55, 0.42, 1.4) * fres * 1.35;
        col *= uIntensity;
        col = mix(col, vec3(1.35, 1.05, 0.72) * (0.8 + fres), uMix * 0.55);
        gl_FragColor = vec4(col, 1.0);
      }`
  });
  const coreMesh = new THREE.Mesh(new THREE.SphereGeometry(1.62, 64, 48), coreMat);
  machineCore.add(coreMesh);

  // 核心外壳（菲涅尔光边）
  const shellMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide,
    uniforms: { uIntensity: { value: 1.0 } },
    vertexShader: `
      varying vec3 vN; varying vec3 vEye;
      void main(){
        vN = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vEye = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float uIntensity;
      varying vec3 vN; varying vec3 vEye;
      void main(){
        float f = pow(1.0 - abs(dot(normalize(vN), normalize(vEye))), 3.0);
        vec3 c = mix(vec3(0.35, 0.28, 1.4), vec3(1.3, 0.95, 0.55), f * 0.5);
        gl_FragColor = vec4(c * f * uIntensity, f * 0.9 * uIntensity);
      }`
  });
  const coreShell = new THREE.Mesh(new THREE.SphereGeometry(2.05, 48, 32), shellMat);
  machineCore.add(coreShell);

  // 光晕贴图
  function makeGlowTexture(inner, outer) {
    const S = 256;
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const g = cv.getContext('2d');
    const grd = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    grd.addColorStop(0, inner);
    grd.addColorStop(0.25, outer);
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, S, S);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  const glowViolet = makeGlowTexture('rgba(255,255,255,1)', 'rgba(150,120,255,0.55)');
  const glowGold = makeGlowTexture('rgba(255,250,235,1)', 'rgba(255,196,110,0.5)');

  const coreHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowViolet, color: 0xb9a6ff, transparent: true, opacity: 0.5,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true
  }));
  coreHalo.scale.setScalar(9);
  machineCore.add(coreHalo);

  const coreHaloGold = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowGold, color: 0xffd9a0, transparent: true, opacity: 0.28,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true
  }));
  coreHaloGold.scale.setScalar(7);
  machineCore.add(coreHaloGold);

  // ---- 能量轨迹 shader ----
  function makeTrailMaterial(color, speed, opacity) {
    return new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 }, uSpeed: { value: speed }, uOpacity: { value: opacity },
        uColor: { value: new THREE.Color(color) }
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime, uSpeed, uOpacity;
        uniform vec3 uColor;
        void main(){
          float k = fract(vUv.x * 2.0 - uTime * uSpeed);
          float head = pow(1.0 - k, 18.0) * 3.4;
          float base = 0.10;
          float a = (head + base) * uOpacity;
          gl_FragColor = vec4(uColor * a, a);
        }`
    });
  }

  // ---- 圆环组 ----
  const rings = [];
  const trailMats = [];

  function addRing(opt) {
    const grp = new THREE.Group();
    const torus = new THREE.Mesh(new THREE.TorusGeometry(opt.r, opt.tube, 8, 220), opt.bright ? goldBright : goldMat);
    grp.add(torus);

    const thin = new THREE.Mesh(
      new THREE.TorusGeometry(opt.r + opt.tube * 0.9, opt.tube * 0.30, 6, 220),
      emisGold
    );
    grp.add(thin);

    // 刻度
    if (opt.ticks) {
      const count = opt.ticks;
      const tg = new THREE.BoxGeometry(0.028, 0.17, 0.028);
      const tm = new THREE.InstancedMesh(tg, goldDark, count);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < count; i++) {
        const a = (i / count) * PI * 2;
        const rr = opt.r + 0.13;
        dummy.position.set(Math.cos(a) * rr, Math.sin(a) * rr, 0);
        dummy.rotation.set(0, 0, a - PI / 2);
        dummy.scale.set(1, (i % 6 === 0 ? 1.7 : 1), 1);
        dummy.updateMatrix();
        tm.setMatrixAt(i, dummy.matrix);
      }
      grp.add(tm);
    }

    // 环形能量流
    if (opt.trail) {
      const tm = makeTrailMaterial(opt.trailColor || 0xffcf8a, opt.trailSpeed || 0.05, 0.9);
      trailMats.push(tm);
      const t = new THREE.Mesh(new THREE.TorusGeometry(opt.r + opt.tube * 1.4, opt.tube * 1.2, 4, 240), tm);
      grp.add(t);
    }

    grp.rotation.set(opt.tilt[0], opt.tilt[1], opt.tilt[2] || 0);
    machine.add(grp);

    rings.push({
      grp: grp,
      baseTilt: [opt.tilt[0], opt.tilt[1]],
      spin: opt.spin,
      child: torus,
      index: rings.length
    });
    return grp;
  }

  addRing({ r: 2.86, tube: 0.048, tilt: [0.34, 0.14], spin: 0.16, ticks: 72, trail: true, trailSpeed: 0.07 });
  addRing({ r: 3.52, tube: 0.052, tilt: [-0.30, 0.44], spin: -0.11, trail: true, trailColor: 0xb9a0ff, trailSpeed: 0.05 });
  addRing({ r: 4.22, tube: 0.062, tilt: [0.52, -0.22], spin: 0.085, ticks: 96 });
  addRing({ r: 5.12, tube: 0.078, tilt: [0.10, 0.34], spin: -0.062, bright: true });
  addRing({ r: 5.94, tube: 0.060, tilt: [-0.22, -0.14], spin: 0.045, trail: true, trailSpeed: 0.035 });
  addRing({ r: 6.60, tube: 0.110, tilt: [0.14, -0.08], spin: -0.03, ticks: 120, bright: true });

  // ---- 齿轮 ----
  function makeGear(r, teeth, thick) {
    const shape = new THREE.Shape();
    const rIn = r * 0.86;
    const step = PI * 2 / teeth;
    shape.moveTo(Math.cos(0) * rIn, Math.sin(0) * rIn);
    for (let i = 0; i < teeth; i++) {
      const a = i * step;
      shape.lineTo(Math.cos(a + step * 0.16) * r, Math.sin(a + step * 0.16) * r);
      shape.lineTo(Math.cos(a + step * 0.34) * r, Math.sin(a + step * 0.34) * r);
      shape.lineTo(Math.cos(a + step * 0.50) * rIn, Math.sin(a + step * 0.50) * rIn);
      shape.lineTo(Math.cos(a + step * 0.86) * rIn, Math.sin(a + step * 0.86) * rIn);
    }
    shape.closePath();
    const hole = new THREE.Path();
    hole.absarc(0, 0, r * 0.26, 0, PI * 2, true);
    shape.holes.push(hole);
    for (let i = 0; i < 5; i++) {
      const a = i * PI * 2 / 5;
      const h = new THREE.Path();
      h.absarc(Math.cos(a) * r * 0.60, Math.sin(a) * r * 0.60, r * 0.13, 0, PI * 2, true);
      shape.holes.push(h);
    }
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: thick, bevelEnabled: true, bevelThickness: thick * 0.16,
      bevelSize: thick * 0.12, bevelSegments: 2, curveSegments: 6
    });
    geo.center();
    return geo;
  }

  const gearDefs = [
    { r: 1.95, teeth: 24, thick: 0.16, pos: [5.05, -1.55, -1.5], speed: 0.55 },
    { r: 1.45, teeth: 18, thick: 0.14, pos: [-5.35, 1.35, -1.1], speed: -0.76 },
    { r: 1.05, teeth: 13, thick: 0.12, pos: [3.95, 3.35, -2.6], speed: 1.05 },
    { r: 2.55, teeth: 32, thick: 0.18, pos: [-4.15, -3.55, -3.0], speed: -0.34 },
    { r: 1.20, teeth: 15, thick: 0.12, pos: [2.15, -4.35, -2.2], speed: 0.82 }
  ];
  const gears = [];
  gearDefs.forEach(function (g) {
    const mesh = new THREE.Mesh(makeGear(g.r, g.teeth, g.thick), goldDark);
    mesh.position.set(g.pos[0], g.pos[1], g.pos[2]);
    mesh.rotation.z = rand(0, PI);
    machine.add(mesh);
    gears.push({ mesh: mesh, speed: g.speed });
  });

  // ---- 悬浮结构 / 碎片 / 星体 ----
  const floaters = [];
  (function buildFloaters() {
    const geos = [
      new THREE.IcosahedronGeometry(0.30, 0),
      new THREE.OctahedronGeometry(0.34, 0),
      new THREE.BoxGeometry(0.46, 0.10, 0.22),
      new THREE.TetrahedronGeometry(0.32, 0)
    ];
    for (let i = 0; i < 18; i++) {
      const geo = geos[i % geos.length];
      const mesh = new THREE.Mesh(geo, i % 5 === 0 ? goldMat : goldDark);
      const a = rand(0, PI * 2);
      const rad = rand(7.4, 12.5);
      mesh.position.set(Math.cos(a) * rad, rand(-4.2, 4.6), Math.sin(a) * rad * 0.72);
      mesh.rotation.set(rand(0, PI), rand(0, PI), rand(0, PI));
      machine.add(mesh);
      floaters.push({ mesh: mesh, base: mesh.position.clone(), phase: rand(0, PI * 2), amp: rand(0.25, 0.8), spin: rand(-0.25, 0.25) });
    }
    // 悬浮环碎片
    for (let i = 0; i < 5; i++) {
      const r = rand(8.0, 11.0);
      const arc = rand(0.6, 1.7);
      const mesh = new THREE.Mesh(new THREE.TorusGeometry(r, 0.022, 4, 60, arc), emisGold);
      mesh.rotation.set(rand(-0.9, 0.9), rand(-0.9, 0.9), rand(0, PI * 2));
      mesh.position.set(rand(-3, 3), rand(-2.5, 2.5), rand(-3, 1));
      machine.add(mesh);
      floaters.push({ mesh: mesh, base: mesh.position.clone(), phase: rand(0, PI * 2), amp: rand(0.15, 0.4), spin: rand(-0.12, 0.12) });
    }
    // 远处小星体
    for (let i = 0; i < 4; i++) {
      const rad = rand(0.5, 1.2);
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(rad, 24, 18),
        new THREE.MeshStandardMaterial({ color: 0x2a3364, roughness: 0.85, metalness: 0.2, envMapIntensity: 0.8 })
      );
      const a = rand(0, PI * 2);
      m.position.set(Math.cos(a) * rand(14, 22), rand(-4, 7), rand(-22, -12));
      machine.add(m);
    }
  })();

  // 悬浮轨道线
  const orbitLines = [];
  [[8.6, 0.5, 0.2], [9.8, -0.7, 0.9], [11.4, 0.15, -0.5]].forEach(function (o, i) {
    const m = new THREE.Mesh(
      new THREE.TorusGeometry(o[0], 0.006, 4, 240),
      new THREE.MeshBasicMaterial({ color: 0xffcf8a, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    m.rotation.set(o[1], o[2], 0);
    machine.add(m);
    orbitLines.push({ mesh: m, speed: (i % 2 ? -1 : 1) * 0.02 });
  });

  // ---- 汇聚粒子 ----
  const convergeGeo = new THREE.BufferGeometry();
  {
    const count = lowPower ? 520 : 980;
    const pos = new Float32Array(count * 3);
    const spd = new Float32Array(count);
    const siz = new Float32Array(count);
    const phi = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const a = rand(0, PI * 2);
      const r = rand(8, 26);
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = rand(-9, 9) * (0.4 + r / 30);
      pos[i * 3 + 2] = Math.sin(a) * r * 0.8;
      spd[i] = rand(0.5, 1.6);
      siz[i] = rand(0.8, 2.6);
      phi[i] = rand(0, 6.28);
    }
    convergeGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    convergeGeo.setAttribute('aSpeed', new THREE.BufferAttribute(spd, 1));
    convergeGeo.setAttribute('aSize', new THREE.BufferAttribute(siz, 1));
    convergeGeo.setAttribute('aPhase', new THREE.BufferAttribute(phi, 1));
  }
  const convergeMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 }, uProgress: { value: 0 }, uPR: { value: renderer.getPixelRatio() },
      uColorA: { value: new THREE.Color(0xffd29a) }, uColorB: { value: new THREE.Color(0x9b8bff) },
      uOpacity: { value: 1.0 }
    },
    vertexShader: `
      attribute float aSpeed; attribute float aSize; attribute float aPhase;
      uniform float uTime, uProgress, uPR;
      varying float vFade; varying float vMix;
      void main(){
        vec3 p = position;
        float r0 = length(p.xz);
        float th = atan(p.z, p.x);
        float e = smoothstep(0.0, 1.0, uProgress);
        float r = mix(r0, 0.35, e);
        th += e * (2.6 + aSpeed * 3.4) + uTime * 0.04 * aSpeed;
        p.x = cos(th) * r;
        p.z = sin(th) * r;
        p.y = mix(p.y, p.y * 0.03, e);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(aSize * uPR * (300.0 / max(-mv.z, 1.0)), 0.8, 26.0);
        vFade = smoothstep(0.0, 0.15, uProgress) * (1.0 - smoothstep(0.78, 1.0, uProgress));
        vMix = fract(aPhase * 0.37);
      }`,
    fragmentShader: `
      uniform vec3 uColorA, uColorB; uniform float uOpacity;
      varying float vFade; varying float vMix;
      void main(){
        vec2 p = gl_PointCoord - 0.5;
        float d = length(p);
        float a = smoothstep(0.5, 0.0, d);
        a = pow(a, 2.0) * vFade * uOpacity;
        vec3 c = mix(uColorA, uColorB, vMix);
        gl_FragColor = vec4(c, a);
      }`
  });
  const convergePoints = new THREE.Points(convergeGeo, convergeMat);
  convergePoints.frustumCulled = false;
  machine.add(convergePoints);

  // ---- 时空漩涡 ----
  const portal = new THREE.Group();
  machine.add(portal);
  portal.visible = false;

  const portalRipples = [];
  let portalHole = null;
  let portalGlow = null;
  let portalRim = null;

  const portalMats = [];
  function makeVortexMaterial(seed, colorA, colorB, opacity, speed) {
    return new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 }, uSeed: { value: seed }, uOpacity: { value: opacity },
        uSpeed: { value: speed }, uA: { value: new THREE.Color(colorA) }, uB: { value: new THREE.Color(colorB) }
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime, uSeed, uOpacity, uSpeed;
        uniform vec3 uA, uB;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p){
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          float a = hash(i), b = hash(i + vec2(1.0, 0.0)), c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }
        float fbm(vec2 p){
          float v = 0.0, a = 0.5;
          for (int i = 0; i < 5; i++){ v += a * noise(p); p *= 2.05; a *= 0.5; }
          return v;
        }
        void main(){
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          float a = atan(p.y, p.x);
          if (r > 1.0) discard;

          float spin = a + log(r + 0.18) * 5.4 - uTime * uSpeed;
          vec2 q = vec2(cos(spin), sin(spin)) * (r * 2.6 + 0.55) * 1.45 + uSeed;
          float f = fbm(q * 1.35 + uSeed);
          float arms = pow(0.5 + 0.5 * sin(spin * 3.0 + f * 7.0), 2.6);

          float hole = smoothstep(0.14, 0.42, r);
          float edge = 1.0 - smoothstep(0.70, 0.97, r);
          float rim = exp(-pow((r - 0.78) / 0.070, 2.0));

          vec3 col = mix(uA * 0.9, uB, clamp(arms * 0.85, 0.0, 1.0));
          col += vec3(1.7, 1.10, 0.50) * rim * 0.62;
          float alpha = (arms * 0.40 + f * 0.12) * hole * edge * uOpacity;
          alpha += rim * 0.42 * edge * uOpacity;
          col *= 0.55 + arms * 0.65 + rim * 0.9;
          gl_FragColor = vec4(col, alpha);
        }`
    });
  }

  (function buildPortal() {
    // 深渊内壁
    const holeMat = new THREE.MeshBasicMaterial({ color: 0x02030a, transparent: true, opacity: 1, side: THREE.DoubleSide, depthWrite: true });
    const hole = new THREE.Mesh(new THREE.CircleGeometry(1, 96), holeMat);
    hole.position.z = -2.62;
    hole.renderOrder = 0;
    portal.add(hole);
    portalHole = hole;

    const layers = [
      { z: 0.30, s: 1.00, seed: 1.7, a: 0x1a0f4a, b: 0x8a5cff, op: 0.42, sp: 0.55 },
      { z: -0.55, s: 0.93, seed: 4.2, a: 0x2a1670, b: 0x5f7bff, op: 0.32, sp: 0.42 },
      { z: -1.45, s: 0.84, seed: 8.1, a: 0x3a1c5e, b: 0xe0a85c, op: 0.22, sp: 0.34 }
    ];
    layers.forEach(function (L) {
      const mat = makeVortexMaterial(L.seed, L.a, L.b, L.op, L.sp);
      portalMats.push(mat);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
      m.position.z = L.z;
      m.scale.setScalar(L.s);
      m.renderOrder = 3;
      portal.add(m);
    });

    // 涟漪
    const rippleMat = new THREE.MeshBasicMaterial({ color: 0xd9c2ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.94, 1.0, 160), rippleMat.clone());
      m.position.z = 0.42;
      m.renderOrder = 4;
      portal.add(m);
      portalRipples.push(m);
    }

    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowViolet, color: 0x9b7bff, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false
    }));
    glow.scale.setScalar(14);
    glow.renderOrder = 5;
    portal.add(glow);
    portalGlow = glow;

    // 传送门边缘的实体光圈
    const rimTor = new THREE.Mesh(
      new THREE.TorusGeometry(0.985, 0.007, 6, 220),
      new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    );
    rimTor.position.z = 0.34;
    rimTor.renderOrder = 6;
    portal.add(rimTor);
    portalRim = rimTor;
  })();

  // ---------------- 时空隧道 ----------------
  const TUNNEL_START = 1.5;
  const TUNNEL_END = -3400;

  function tunnelRadiusAt(z) {
    const d = Math.max(0, -z);
    if (d < 90) return 6.2 + 2.2 * smooth(0, 90, d);
    const t = clamp((d - 90) / (-TUNNEL_END - 90), 0, 1);
    return 8.4 + 40 * Math.pow(t, 2.2);
  }

  const tunnel = (function buildTunnel() {
    const segZ = lowPower ? 120 : 170, segR = lowPower ? 44 : 64;
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= segZ; i++) {
      const t = i / segZ;
      const z = lerp(TUNNEL_START, TUNNEL_END, t);
      const r = tunnelRadiusAt(z);
      for (let j = 0; j <= segR; j++) {
        const a = (j / segR) * PI * 2;
        pos.push(Math.cos(a) * r, Math.sin(a) * r, z);
        uv.push(j / segR, t);
      }
    }
    for (let i = 0; i < segZ; i++) {
      for (let j = 0; j < segR; j++) {
        const a = i * (segR + 1) + j, b = a + 1, c = a + segR + 1, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);

    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: true, depthWrite: true,
      uniforms: {
        uTime: { value: 0 }, uCamZ: { value: 0 }, uFade: { value: 0 },
        uTravel: { value: 0 }, uExit: { value: 0 }, uLen: { value: -TUNNEL_END }
      },
      vertexShader: `
        varying vec2 vUv; varying vec3 vPos;
        void main(){
          vUv = uv; vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        varying vec2 vUv; varying vec3 vPos;
        uniform float uTime, uCamZ, uFade, uTravel, uExit, uLen;

        void main(){
          float ang = vUv.x;
          float z = vPos.z;
          float dz = z - uCamZ;
          float dist = max(-dz, 0.0);
          float fog = exp(-dist / 950.0);

          // 螺旋坐标，制造旋转的纵深
          float sw = ang + z * 0.0055;

          // 环形光轨：以世界坐标固定，摄像机前进时自然掠过
          float band1 = fract(dz / 78.0);
          float glow1 = exp(-band1 * 9.0);
          float line1 = smoothstep(0.0, 0.010, band1) * (1.0 - smoothstep(0.010, 0.045, band1));
          float band2 = fract(dz / 236.0 + 0.31);
          float glow2 = exp(-band2 * 6.0);
          float line2 = smoothstep(0.0, 0.006, band2) * (1.0 - smoothstep(0.006, 0.030, band2));

          // 纵向流光（沿螺旋线，角向频率取 2π 的整数倍以避免接缝）
          float sAngle = sin(sw * 113.0973 + sin(sw * 6.2831) * 1.2);
          float streak = smoothstep(0.955, 1.0, sAngle);
          float flow = 0.25 + 0.75 * pow(0.5 + 0.5 * sin(z * 0.018 - uTime * 1.6 + ang * 18.8496), 3.0);
          streak *= flow;

          // 远处出口辉光
          float far = smoothstep(0.66, 1.0, vUv.y);
          float exitWash = far * far * (0.20 + 1.25 * uExit);

          // 近处隧壁的体积感
          float nearGlow = exp(-dist / 300.0);

          vec3 col = vec3(0.002, 0.003, 0.010);
          col += vec3(0.005, 0.006, 0.018) * smoothstep(0.0, 0.45, vUv.y);
          col += vec3(0.004, 0.003, 0.012) * nearGlow;
          col += vec3(1.20, 0.72, 0.32) * (glow1 * 0.025 + line1 * 0.70) * fog;
          col += vec3(0.55, 0.42, 1.45) * (glow2 * 0.035 + line2 * 0.75) * fog;
          vec3 streakCol = mix(vec3(1.10, 0.68, 0.30), vec3(0.52, 0.46, 1.30), fract(sw * 4.0));
          col += streakCol * streak * fog * (0.40 + 0.60 * uTravel);
          col += vec3(1.40, 1.04, 0.76) * exitWash;

          float edgeFade = smoothstep(0.0, 0.015, vUv.y);
          gl_FragColor = vec4(col, uFade * edgeFade);
        }`
    });

    const mesh = new THREE.Mesh(g, mat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    scene.add(mesh);
    return mesh;
  })();

  // 隧道环
  const tunnelRings = (function () {
    const count = lowPower ? 42 : 62;
    const geo = new THREE.TorusGeometry(1, 0.013, 4, 72);
    const mat = new THREE.MeshBasicMaterial({
      transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.DoubleSide
    });
    const inst = new THREE.InstancedMesh(geo, mat, count);
    const dummy = new THREE.Object3D();
    const cGold = new THREE.Color(0xffcf8a);
    const cViolet = new THREE.Color(0x8b78ff);
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const z = lerp(-16, TUNNEL_END + 30, Math.pow(t, 0.92));
      const r = tunnelRadiusAt(z) * rand(0.40, 0.88);
      dummy.position.set(0, 0, z);
      dummy.scale.setScalar(r);
      dummy.rotation.set(rand(-0.55, 0.55), rand(-0.55, 0.55), rand(0, PI));
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, (i % 3 === 0) ? cViolet : cGold);
    }
    inst.frustumCulled = false;
    inst.visible = false;
    scene.add(inst);
    return inst;
  })();

  // 隧道纵向光带
  const warpLines = (function () {
    const N = lowPower ? 150 : 240;
    const pos = new Float32Array(N * 6);
    const col = new Float32Array(N * 6);
    const cGold = new THREE.Color(0xffc888);
    const cBlue = new THREE.Color(0x9a8cff);
    for (let i = 0; i < N; i++) {
      const a = rand(0, PI * 2);
      const z = rand(-10, TUNNEL_END + 40);
      const rMax = tunnelRadiusAt(z) * 0.96;
      const r = rand(1.4, rMax);
      const len = rand(14, 70);
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      pos[i * 6] = x; pos[i * 6 + 1] = y; pos[i * 6 + 2] = z;
      pos[i * 6 + 3] = x * 0.985; pos[i * 6 + 4] = y * 0.985; pos[i * 6 + 5] = z - len;
      const c = Math.random() > 0.55 ? cBlue : cGold;
      const k = rand(0.25, 1.0);
      col[i * 6] = c.r * 0.05; col[i * 6 + 1] = c.g * 0.05; col[i * 6 + 2] = c.b * 0.05;
      col[i * 6 + 3] = c.r * k; col[i * 6 + 4] = c.g * k; col[i * 6 + 5] = c.b * k;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.LineBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.30,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    const lines = new THREE.LineSegments(g, m);
    lines.frustumCulled = false;
    lines.visible = false;
    scene.add(lines);
    return lines;
  })();

  // 掠过的星体
  const tunnelDebris = (function () {
    const N = lowPower ? 18 : 30;
    const geo = new THREE.IcosahedronGeometry(1, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x9c7a42, metalness: 0.9, roughness: 0.42,
      emissive: 0x3a2408, emissiveIntensity: 1.0, envMapIntensity: 1.2
    });
    const inst = new THREE.InstancedMesh(geo, mat, N);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < N; i++) {
      const z = rand(-30, TUNNEL_END + 40);
      const a = rand(0, PI * 2);
      const r = tunnelRadiusAt(z) * rand(0.30, 0.85);
      dummy.position.set(Math.cos(a) * r, Math.sin(a) * r, z);
      dummy.rotation.set(rand(0, PI), rand(0, PI), rand(0, PI));
      dummy.scale.setScalar(rand(0.25, 1.15));
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.frustumCulled = false;
    inst.visible = false;
    scene.add(inst);
    return inst;
  })();

  // 出口之光
  const exitGroup = new THREE.Group();
  exitGroup.position.z = TUNNEL_END + 260;
  exitGroup.visible = false;
  scene.add(exitGroup);

  const exitMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uOpacity: { value: 0 }, uTime: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec2 vUv;
      uniform float uOpacity, uTime;
      void main(){
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        float core = exp(-r * r * 7.0);
        float halo = exp(-r * r * 1.7);
        float rays = 0.55 + 0.45 * sin(atan(p.y, p.x) * 14.0 + uTime * 0.35);
        vec3 col = mix(vec3(0.66, 0.56, 1.0), vec3(1.0, 0.94, 0.80), core);
        float a = (core * 0.95 + halo * 0.30 * rays) * uOpacity;
        gl_FragColor = vec4(col * (0.8 + core * 2.0), a);
      }`
  });
  const exitPlane = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), exitMat);
  exitPlane.renderOrder = 30;
  exitGroup.add(exitPlane);

  const exitRing = new THREE.Mesh(
    new THREE.TorusGeometry(1, 0.028, 6, 160),
    new THREE.MeshBasicMaterial({ color: 0xffe0b0, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false })
  );
  exitRing.scale.setScalar(52);
  exitRing.renderOrder = 31;
  exitGroup.add(exitRing);

  // ---------------- 前景尘埃 ----------------
  const foreground = new THREE.Group();
  scene.add(foreground);
  const dust = (function () {
    const N = lowPower ? 26 : 44;
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(N * 3);
    const size = new Float32Array(N);
    const phase = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const a = rand(0, PI * 2);
      const r = rand(3.5, 12);
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = rand(-6, 6);
      pos[i * 3 + 2] = rand(7, 19);
      size[i] = rand(1.4, 4.2);
      phase[i] = rand(0, 6.28);
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uPR: { value: renderer.getPixelRatio() }, uOpacity: { value: 0.15 } },
      vertexShader: `
        attribute float aSize; attribute float aPhase;
        uniform float uTime, uPR, uOpacity;
        varying float vA;
        void main(){
          vec3 p = position;
          p.x += sin(uTime * 0.25 + aPhase) * 0.5;
          p.y += cos(uTime * 0.19 + aPhase * 1.7) * 0.4;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(aSize * uPR * (150.0 / max(-mv.z, 1.0)), 1.0, 60.0);
          vA = uOpacity * (0.45 + 0.55 * sin(uTime * 0.6 + aPhase));
        }`,
      fragmentShader: `
        varying float vA;
        void main(){
          vec2 p = gl_PointCoord - 0.5;
          float d = length(p);
          float a = smoothstep(0.5, 0.05, d);
          a = pow(a, 2.4);
          gl_FragColor = vec4(vec3(1.0, 0.86, 0.66), a * vA);
        }`
    });
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    foreground.add(pts);
    return pts;
  })();

  // ---------------- 摄像机与时间线 ----------------
  const FOV = 50;
  const tanHalf = Math.tan(FOV * PI / 360);
  let D = 30.6;
  let camZ = D;

  function layoutCamera(snap) {
    const ratio = lowPower ? 0.40 : 0.44;
    const needH = 13.4 / ratio;
    let z = needH / (2 * tanHalf);
    const needW = 13.4 / (lowPower ? 0.84 : 0.72);
    z = Math.max(z, needW / (2 * tanHalf * Math.max(camera.aspect, 0.35)));
    D = z;
    if (state.mode === 'idle') camZ = D;
  }

  const state = {
    mode: 'idle',       // idle | running | done
    t: 0,
    mx: 0, my: 0, tmx: 0, tmy: 0,
    ignition: 0, align: 0, portal: 0, spin: 0,
    travel: 0, finalRamp: 0
  };

  function cameraZAt(t) {
    const a = D * 0.87, b = D * 0.58;
    if (t < 2.4) return lerp(D, a, easeInOutCubic(clamp(t / 2.4, 0, 1)));
    if (t < 5.4) return lerp(a, b, easeInOutCubic(clamp((t - 2.4) / 3.0, 0, 1)));
    return lerp(b, 0, easeInQuad(clamp((t - 5.4) / 2.0, 0, 1)));
  }

  function travelSpeed(s) {
    if (s < 3.0) return 26 + 760 * Math.pow(clamp(s / 3.0, 0, 1), 1.55);
    if (s < 3.7) return 786;
    const u = clamp((s - 3.7) / 3.6, 0, 1);
    return 786 * (1 - easeInOutCubic(u));
  }

  // 调试用：?t=秒数 冻结时间轴（便于逐帧检查）
  const PARAMS = new URLSearchParams(location.search);
  const freezeAt = PARAMS.has('t') ? clamp(parseFloat(PARAMS.get('t')) || 0, 0, 15.8) : null;

  function camZForTime(t) {
    if (t < 7.4) return cameraZAt(t);
    let z = 0;
    const step = 1 / 120;
    for (let s = 0; s < t - 7.4; s += step) z -= travelSpeed(s) * step;
    return z;
  }

  let lastHud = '';
  function updateHud(t, dt) {
    let label = '装置待机 · STANDBY';
    if (t >= 0) {
      if (t < 2.2) label = '核心充能 · IGNITION';
      else if (t < 5.4) label = '轨道对齐 · ALIGNMENT';
      else if (t < 7.4) label = '时空坐标锁定 · LOCKED';
      else if (t < 12.4) label = '穿越中 · TRANSIT';
      else label = '抵达 · ARRIVAL';
    }
    if (label !== lastHud) { hudText.textContent = label; lastHud = label; }
    hudBar.style.width = clamp(t / 15.6, 0, 1) * 100 + '%';
  }

  // ---------------- 交互 ----------------
  function startShow() {
    if (state.mode !== 'idle') return;
    state.mode = 'running';
    state.t = 0;
    camZ = cameraZAt(0);
    document.body.classList.add('running');
    launchBtn.classList.add('fire');
    if (launchBtn.blur) launchBtn.blur();
  }

  function resetShow() {
    state.mode = 'idle';
    state.t = 0;
    state.ignition = 0; state.align = 0; state.portal = 0; state.spin = 0;
    state.travel = 0; state.finalRamp = 0;
    camZ = D;
    document.body.classList.remove('running', 'finished');
    finaleEl.classList.remove('show');
    flashEl.style.opacity = '0';
    launchBtn.classList.remove('fire');
    machine.visible = true;
    backdrop.visible = true;
    foreground.visible = true;
    tunnel.visible = false;
    tunnelRings.visible = false;
    warpLines.visible = false;
    tunnelDebris.visible = false;
    exitGroup.visible = false;
    portal.visible = false;
    convergeMat.uniforms.uProgress.value = 0;
    compMat.uniforms.uWarm.value = 0;
    compMat.uniforms.uAberr.value = 0;
    tunnel.material.uniforms.uFade.value = 0;
    updateHud(-1, 0);
  }

  function finishShow() {
    if (state.mode !== 'running') return;
    state.t = 16.6;
    state.mode = 'done';
    document.body.classList.add('finished');
    finaleEl.classList.add('show');
    flashEl.style.opacity = '1';
    updateHud(16.6, 0);
  }

  launchBtn.addEventListener('click', function (e) { e.preventDefault(); startShow(); });
  replayBtn.addEventListener('click', function (e) { e.preventDefault(); resetShow(); });
  if (skipShowBtn) {
    skipShowBtn.addEventListener('click', function (e) {
      e.preventDefault();
      finishShow();
    });
  }
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') {
      if (state.mode === 'idle') { e.preventDefault(); startShow(); }
    }
  });
  window.addEventListener('pointermove', function (e) {
    state.tmx = (e.clientX / window.innerWidth - 0.5) * 2;
    state.tmy = (e.clientY / window.innerHeight - 0.5) * 2;
  }, { passive: true });
  window.addEventListener('pointerleave', function () { state.tmx = 0; state.tmy = 0; });

  // ---------------- 主循环 ----------------
  const clock = new THREE.Clock();
  let time = 0;
  let started = false;

  function updateScene(dt) {
    time += dt;
    const t = state.mode === 'idle' ? -1 : state.t;

    // --- 状态量 ---
    if (t >= 0) {
      state.ignition = smooth(0.0, 2.3, t);
      state.align = smooth(0.7, 5.3, t);
      state.portal = smooth(2.3, 6.1, t);
      state.spin = smooth(0.0, 3.2, t) * (1 - 0.25 * smooth(6.0, 7.6, t));
      state.travel = smooth(7.4, 9.6, t) * (1 - smooth(12.6, 14.6, t));
      state.finalRamp = smooth(12.9, 15.7, t);
    }

    // --- 鼠标视差 ---
    const lerpK = 1 - Math.pow(0.0018, dt);
    state.mx += (state.tmx - state.mx) * lerpK;
    state.my += (state.tmy - state.my) * lerpK;

    const idleW = 1 - smooth(5.4, 7.0, Math.max(0, t));
    const px = state.mx * 1.35 * idleW;
    const py = -state.my * 0.95 * idleW;

    if (t >= 0) {
      if (freezeAt !== null) camZ = camZForTime(t);
      else if (t < 7.4) camZ = cameraZAt(t);
      else camZ -= travelSpeed(t - 7.4) * dt;
    }

    const shake = smooth(7.6, 9.2, Math.max(0, t)) * (1 - smooth(12.4, 14.4, Math.max(0, t)));
    camera.position.set(
      px + Math.sin(time * 31.7) * 0.10 * shake,
      py + Math.sin(time * 0.32) * 0.05 + Math.cos(time * 24.3) * 0.08 * shake,
      camZ
    );
    camera.rotation.set(
      Math.cos(time * 0.21) * 0.004 * idleW,
      Math.sin(time * 0.17) * 0.006 * idleW,
      Math.sin(time * 0.26) * 0.012 * shake + Math.sin(time * 0.1) * 0.003
    );

    // --- 背景 ---
    backdrop.position.x = state.mx * 2.6 * idleW;
    backdrop.position.y = state.my * 1.4 * idleW;
    foreground.position.x = -state.mx * 4.2;
    foreground.position.y = state.my * 2.2;
    machine.position.x = state.mx * 0.55 * idleW;
    machine.position.y = state.my * 0.30 * idleW;

    skyMat.uniforms.uTime.value = time;
    for (let i = 0; i < nebulas.length; i++) {
      nebulas[i].material.uniforms.uTime.value = time;
      nebulas[i].rotation.z = nebulas[i].userData.baseRot + Math.sin(time * nebulas[i].userData.speed * 4) * 0.01;
    }
    for (let i = 0; i < starLayers.length; i++) starLayers[i].material.uniforms.uTime.value = time;
    dust.material.uniforms.uTime.value = time;

    // --- 机械 ---
    const spinMul = 1 + state.spin * 13;
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      const k = 1 - state.align * 0.94;
      r.grp.rotation.x = r.baseTilt[0] * k + Math.sin(time * 0.23 + i) * 0.02;
      r.grp.rotation.y = r.baseTilt[1] * k + Math.cos(time * 0.19 + i) * 0.02;
      r.grp.rotation.z += r.spin * dt * spinMul;
      r.grp.position.z = -r.index * 0.42 * state.align;
    }
    astrolabePlate.rotation.z += dt * (0.02 + state.spin * 0.12);
    astrolabePlate.rotation.x = -0.18 * (1 - state.align * 0.75);

    for (let i = 0; i < gears.length; i++) {
      gears[i].mesh.rotation.z += gears[i].speed * dt * spinMul * 0.5;
    }
    for (let i = 0; i < floaters.length; i++) {
      const f = floaters[i];
      f.mesh.position.y = f.base.y + Math.sin(time * 0.5 + f.phase) * f.amp;
      f.mesh.position.x = f.base.x + Math.cos(time * 0.32 + f.phase) * f.amp * 0.5;
      f.mesh.rotation.y += f.spin * dt;
      f.mesh.rotation.x += f.spin * 0.6 * dt;
    }
    for (let i = 0; i < orbitLines.length; i++) {
      orbitLines[i].mesh.rotation.z += orbitLines[i].speed * dt * (1 + state.spin * 3);
    }

    // 核心呼吸
    const breath = 0.86 + 0.14 * Math.sin(time * 1.15) + 0.05 * Math.sin(time * 2.7);
    coreUniforms.uTime.value = time;
    coreUniforms.uIntensity.value = (0.85 + state.ignition * 1.5) * (0.9 + 0.1 * Math.sin(time * 1.1));
    coreUniforms.uMix.value = state.portal;
    coreLight.intensity = 12 + state.ignition * 26 + state.portal * 18;
    coreShell.material.uniforms.uIntensity.value = (0.9 + state.ignition * 1.4) * breath;
    coreHalo.material.opacity = (0.34 + state.ignition * 0.36) * breath * (1 - state.portal * 0.95);
    coreHalo.scale.setScalar(9 + state.ignition * 3 + state.portal * 2);
    coreHaloGold.material.opacity = (0.18 + state.ignition * 0.24) * breath * (1 - state.portal * 0.95);
    coreHaloGold.scale.setScalar(7 + state.ignition * 2);

    const coreShrink = 1 - 0.90 * state.portal;
    coreMesh.scale.setScalar(coreShrink);
    coreShell.scale.setScalar(coreShrink);
    coreMesh.visible = state.portal < 0.74;
    coreShell.visible = state.portal < 0.74;

    for (let i = 0; i < trailMats.length; i++) trailMats[i].uniforms.uTime.value += dt * (0.6 + state.spin * 2.6);

    // 汇聚粒子
    convergeMat.uniforms.uTime.value = time;
    convergeMat.uniforms.uProgress.value = smooth(0.4, 5.9, Math.max(0, t));
    convergeMat.uniforms.uOpacity.value = 0.95 * (1 - smooth(5.6, 6.6, Math.max(0, t)));
    convergePoints.visible = t >= 0 && t < 7.2;

    // --- 漩涡 ---
    const portalOpen = state.portal;
    portal.visible = portalOpen > 0.01;
    if (portal.visible) {
      const ps = 0.4 + 5.2 * easeOutCubic(portalOpen);
      portal.scale.setScalar(ps);
      for (let i = 0; i < portalMats.length; i++) {
        const m = portalMats[i];
        m.uniforms.uTime.value = time;
        m.uniforms.uOpacity.value = (0.42 - i * 0.08) * smooth(0.15, 0.75, portalOpen);
      }
      const ripples = portalRipples;
      for (let i = 0; i < ripples.length; i++) {
        const ph = (time * 0.33 + i / ripples.length) % 1;
        ripples[i].scale.setScalar(0.55 + ph * 3.4);
        ripples[i].material.opacity = Math.pow(1 - ph, 2.2) * 0.75 * portalOpen;
      }
      if (portalHole) {
        portalHole.material.opacity = clamp(1 - smooth(6.4, 7.3, Math.max(0, t)), 0, 1);
        portalHole.visible = t < 7.4;
      }
      if (portalGlow) {
        portalGlow.material.opacity = portalOpen * 0.14;
        portalGlow.scale.setScalar(7 + portalOpen * 5);
      }
      if (portalRim) {
        portalRim.material.opacity = portalOpen * 0.85;
        portalRim.rotation.z += dt * 0.06;
      }
      portal.position.z = -state.portal * 0.6;
    }

    // --- 隧道 ---
    const tunnelOn = t >= 6.9;
    if (tunnelOn !== tunnel.visible) {
      tunnel.visible = tunnelOn;
      tunnelRings.visible = tunnelOn;
      warpLines.visible = tunnelOn;
      tunnelDebris.visible = tunnelOn;
      exitGroup.visible = tunnelOn;
    }
    if (tunnelOn) {
      const u = tunnel.material.uniforms;
      u.uTime.value = time;
      u.uCamZ.value = camZ;
      u.uFade.value = smooth(6.9, 7.7, t);
      u.uTravel.value = state.travel;
      u.uExit.value = smooth(12.4, 15.2, t);
      exitMat.uniforms.uOpacity.value = 0.16 + smooth(11.8, 15.2, t) * 0.78;
      exitMat.uniforms.uTime.value = time;
      exitRing.material.opacity = smooth(12.2, 15.2, t) * 0.45;
      exitRing.rotation.z += dt * 0.08;
      exitGroup.scale.setScalar(1 + smooth(13.0, 16.0, t) * 0.35);
    }

    // 摄像机进入后隐藏装置
    if (t >= 7.35) {
      machine.visible = false;
      backdrop.visible = false;
      foreground.visible = false;
    }

    // --- 后期 ---
    compMat.uniforms.uTime.value = time;
    compMat.uniforms.uBloom.value = 0.50 + state.travel * 0.12 + state.finalRamp * 1.55;
    compMat.uniforms.uExposure.value = 0.96 + state.travel * 0.18 + state.finalRamp * 1.15;
    compMat.uniforms.uAberr.value = 0.0035 * state.travel + 0.0012 * state.finalRamp;
    compMat.uniforms.uWarm.value = state.finalRamp * 0.55;
    compMat.uniforms.uVignette.value = 1.0 - state.finalRamp * 0.55;

    // --- 时间线推进 ---
    if (state.mode === 'running') {
      state.t += dt;
      if (freezeAt !== null) state.t = freezeAt;
      updateHud(state.t, dt);
      flashEl.style.opacity = String(smooth(14.2, 16.4, state.t));
      if (state.t > 16.6) {
        state.mode = 'done';
        document.body.classList.add('finished');
        finaleEl.classList.add('show');
      }
    }
  }

  function render() {
    renderer.setRenderTarget(rtMain);
    renderer.clear();
    renderer.render(scene, camera);

    brightMat.uniforms.tDiffuse.value = rtMain.texture;
    drawPass(brightMat, rtB1);

    blurMat.uniforms.tDiffuse.value = rtB1.texture;
    blurMat.uniforms.uTexel.value.set(1 / rtB1.width, 1 / rtB1.height);
    blurMat.uniforms.uDir.value.set(1, 0);
    drawPass(blurMat, rtB2);

    blurMat.uniforms.tDiffuse.value = rtB2.texture;
    blurMat.uniforms.uDir.value.set(0, 1);
    drawPass(blurMat, rtB1);

    blurMat.uniforms.tDiffuse.value = rtB1.texture;
    blurMat.uniforms.uTexel.value.set(1 / rtC1.width, 1 / rtC1.height);
    blurMat.uniforms.uDir.value.set(1, 0);
    drawPass(blurMat, rtC2);

    blurMat.uniforms.tDiffuse.value = rtC2.texture;
    blurMat.uniforms.uDir.value.set(0, 1);
    drawPass(blurMat, rtC1);

    compMat.uniforms.tScene.value = rtMain.texture;
    compMat.uniforms.tBloomA.value = rtB1.texture;
    compMat.uniforms.tBloomB.value = rtC1.texture;
    quad.material = compMat;
    renderer.setRenderTarget(null);
    renderer.render(quadScene, quadCam);
  }

  function frame() {
    requestAnimationFrame(frame);
    if (document.hidden) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    updateScene(dt);
    render();
    if (!started) {
      started = true;
      setTimeout(function () { loaderEl.classList.add('hide'); }, 220);
    }
  }

  window.addEventListener('resize', function () {
    resize();
    starLayers.forEach(function (s) { s.material.uniforms.uPR.value = renderer.getPixelRatio(); });
    convergeMat.uniforms.uPR.value = renderer.getPixelRatio();
    dust.material.uniforms.uPR.value = renderer.getPixelRatio();
  });

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) clock.getDelta();
  });

  resize();
  updateHud(-1, 0);
  if (freezeAt !== null) {
    startShow();
    state.t = freezeAt;
    camZ = camZForTime(freezeAt);
  }
  frame();
})();
