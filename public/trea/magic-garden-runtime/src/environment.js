import * as THREE from 'three';
import {
  createGlowTexture,
  createRuneTexture,
  createNebulaTexture,
  mulberry32,
  randRange,
} from './utils.js';

const NEBULA_VERTEX = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const NEBULA_FRAGMENT = /* glsl */ `
  varying vec3 vDir;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }

  float fbm(vec3 p) {
    float sum = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 5; i++) {
      sum += amp * noise(p);
      p *= 2.03;
      amp *= 0.5;
    }
    return sum;
  }

  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;

    vec3 base = mix(vec3(0.010, 0.014, 0.045), vec3(0.030, 0.034, 0.095), smoothstep(-0.45, 0.65, h));
    base = mix(base, vec3(0.055, 0.040, 0.135), smoothstep(0.10, 0.95, h) * 0.75);

    float n1 = fbm(d * 2.4 + vec3(1.7, 0.6, 2.2));
    float n2 = fbm(d * 5.2 - vec3(3.1, 1.4, 0.7));
    float cloud = smoothstep(0.44, 0.78, n1) * smoothstep(-0.30, 0.80, h);
    vec3 cloudCol = mix(vec3(0.24, 0.12, 0.48), vec3(0.045, 0.19, 0.42), smoothstep(0.38, 0.78, n2));
    base += cloudCol * cloud * 0.9;

    // Dark dust lanes break up the nebula and create depth.
    float lane = smoothstep(0.52, 0.72, fbm(d * 3.4 + vec3(5.2, 1.1, 0.4)));
    base *= 1.0 - lane * 0.28 * smoothstep(-0.1, 0.8, h);

    float band = exp(-pow(dot(d, normalize(vec3(0.32, 0.40, 0.86))) / 0.26, 2.0));
    base += vec3(0.070, 0.075, 0.185) * band * (0.4 + 0.6 * fbm(d * 6.5));

    float horizon = exp(-pow((h + 0.06) * 4.6, 2.0));
    base += vec3(0.085, 0.065, 0.170) * horizon * 0.9;

    float grain = fbm(d * 14.0) * 0.02;
    base += grain;

    gl_FragColor = vec4(base * 0.38, 1.0);
  }
`;

const STARFIELD_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute vec3 aColor;
  attribute float aPhase;

  uniform float uTime;
  uniform float uPixelRatio;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;

    float tw = 0.62 + 0.38 * sin(uTime * (0.25 + aPhase * 0.9) + aPhase * 12.0);
    gl_PointSize = aSize * uPixelRatio * (0.85 + 0.3 * tw);

    vColor = aColor;
    vAlpha = 0.35 + 0.65 * tw;
  }
`;

const STARFIELD_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float a = pow(1.0 - d, 2.4) * vAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vColor, a);
  }
`;

const DUST_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aSpeed;
  attribute float aPhase;
  attribute vec3 aColor;

  uniform float uTime;
  uniform float uViewScale;
  uniform float uAlpha;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float height = 9.0;
    float life = mod(position.y + uTime * aSpeed, height);

    vec3 p = position;
    p.y = life;
    p.x += sin(uTime * 0.17 + aPhase * 6.283 + position.z * 0.7) * 0.45;
    p.z += cos(uTime * 0.13 + aPhase * 5.0 + position.x * 0.6) * 0.45;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;

    float tw = 0.5 + 0.5 * sin(uTime * 0.9 + aPhase * 6.283);
    gl_PointSize = clamp(aSize * uViewScale / max(0.001, -mv.z) * (0.7 + 0.5 * tw), 1.0, 60.0);

    float fadeIn = smoothstep(0.0, 1.2, life);
    float fadeOut = 1.0 - smoothstep(6.8, 9.0, life);
    vAlpha = fadeIn * fadeOut * (0.22 + 0.55 * tw) * uAlpha;
    vColor = aColor;
  }
`;

const GROUND_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const GROUND_FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  uniform float uTime;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;

    vec2 q = p * 1.5;
    float n = noise2(q * 6.0) * 0.55 + noise2(q * 17.0) * 0.28 + noise2(q * 41.0) * 0.1;

    vec3 col = mix(vec3(0.020, 0.026, 0.062), vec3(0.003, 0.005, 0.014), smoothstep(0.10, 0.98, r));
    col += (n - 0.42) * 0.022;

    float band = 0.0;
    band += exp(-pow((r - 0.32) * 120.0, 2.0)) * 0.35;
    band += exp(-pow((r - 0.50) * 150.0, 2.0)) * 0.70;
    band += exp(-pow((r - 0.64) * 170.0, 2.0)) * 0.40;
    band += exp(-pow((r - 0.80) * 190.0, 2.0)) * 0.60;

    float shimmer = 0.82 + 0.18 * sin(uTime * 0.32 + r * 9.0);
    vec3 ringColor = mix(vec3(0.38, 0.50, 1.0), vec3(0.95, 0.74, 0.44), smoothstep(0.45, 0.85, r));
    col += ringColor * band * 0.8 * shimmer;

    float ang = atan(p.y, p.x);
    float spokes = pow(abs(sin(ang * 12.0)), 26.0) * smoothstep(0.94, 0.34, r) * 0.16;
    col += vec3(0.50, 0.62, 1.0) * spokes * (0.6 + 0.4 * sin(uTime * 0.5 + ang * 3.0));

    float pool = exp(-r * r * 3.6);
    col += vec3(0.12, 0.13, 0.32) * pool * 0.45;
    col += vec3(0.36, 0.25, 0.15) * exp(-r * r * 15.0) * 0.4;

    float alpha = smoothstep(1.0, 0.95, r);
    gl_FragColor = vec4(col, alpha);
  }
`;

function createNebula() {
  const geometry = new THREE.SphereGeometry(90, 64, 40);
  const material = new THREE.ShaderMaterial({
    vertexShader: NEBULA_VERTEX,
    fragmentShader: NEBULA_FRAGMENT,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

function createStarfield(rng, timeUniform, dprUniform) {
  const count = 2600;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);

  const palette = [
    [0.72, 0.82, 1.0],
    [0.92, 0.96, 1.0],
    [0.62, 0.72, 1.0],
    [1.0, 0.88, 0.70],
    [0.80, 0.72, 1.0],
  ];

  for (let i = 0; i < count; i += 1) {
    const radius = randRange(rng, 34, 76);
    const theta = rng() * Math.PI * 2;
    const phi = Math.acos(randRange(rng, -0.42, 1));
    positions[i * 3] = Math.sin(phi) * Math.cos(theta) * radius;
    positions[i * 3 + 1] = Math.cos(phi) * radius;
    positions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * radius;

    const color = palette[rng() < 0.86 ? Math.floor(rng() * 3) : 3 + Math.floor(rng() * 2)];
    const brightness = randRange(rng, 0.45, 1.0);
    colors[i * 3] = color[0] * brightness;
    colors[i * 3 + 1] = color[1] * brightness;
    colors[i * 3 + 2] = color[2] * brightness;

    sizes[i] = rng() < 0.055 ? randRange(rng, 1.8, 3.0) : randRange(rng, 0.55, 1.5);
    phases[i] = rng();
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

  const material = new THREE.ShaderMaterial({
    vertexShader: STARFIELD_VERTEX,
    fragmentShader: STARFIELD_FRAGMENT,
    uniforms: {
      uTime: timeUniform,
      uPixelRatio: dprUniform,
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = -6;
  return points;
}

function createDust(rng, timeUniform, viewUniform, options = {}) {
  const {
    count = 900,
    radiusMin = 0,
    radiusMax = 6.4,
    sizeMin = 0.014,
    sizeMax = 0.05,
    speedMin = 0.035,
    speedMax = 0.16,
    alpha = 1,
    renderOrder = 1,
  } = options;

  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const speeds = new Float32Array(count);
  const phases = new Float32Array(count);

  const palette = [
    [0.62, 0.76, 1.0],
    [0.86, 0.90, 1.0],
    [0.66, 0.58, 1.0],
    [1.0, 0.84, 0.60],
  ];

  for (let i = 0; i < count; i += 1) {
    const angle = rng() * Math.PI * 2;
    const radius = radiusMin + Math.sqrt(rng()) * (radiusMax - radiusMin);
    positions[i * 3] = Math.cos(angle) * radius;
    positions[i * 3 + 1] = rng() * 9;
    positions[i * 3 + 2] = Math.sin(angle) * radius;

    const color = palette[rng() < 0.72 ? Math.floor(rng() * 3) : 3];
    const brightness = randRange(rng, 0.5, 1.0);
    colors[i * 3] = color[0] * brightness;
    colors[i * 3 + 1] = color[1] * brightness;
    colors[i * 3 + 2] = color[2] * brightness;

    sizes[i] = randRange(rng, sizeMin, sizeMax);
    speeds[i] = randRange(rng, speedMin, speedMax);
    phases[i] = rng();
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

  const material = new THREE.ShaderMaterial({
    vertexShader: DUST_VERTEX,
    fragmentShader: STARFIELD_FRAGMENT,
    uniforms: {
      uTime: timeUniform,
      uViewScale: viewUniform,
      uAlpha: { value: alpha },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = renderOrder;
  return points;
}

export function createEnvironment({ timeUniform, viewUniform, dprUniform }) {
  const group = new THREE.Group();
  const rng = mulberry32(20261119);

  group.add(createNebula());
  group.add(createStarfield(rng, timeUniform, dprUniform));
  group.add(createDust(rng, timeUniform, viewUniform));
  group.add(
    createDust(rng, timeUniform, viewUniform, {
      count: 34,
      radiusMin: 3.4,
      radiusMax: 7.6,
      sizeMin: 0.07,
      sizeMax: 0.17,
      speedMin: 0.02,
      speedMax: 0.06,
      alpha: 0.42,
    })
  );

  // ---- deep nebula wisps behind the tree ----
  const nebulaLayers = [];
  const nebulaSpecs = [
    { x: -1.5, y: 7.2, z: -16, w: 34, h: 22, rot: 0.16, opacity: 0.5, color: 0x7a63ff },
    { x: 2.2, y: 5.2, z: -18, w: 27, h: 18, rot: -0.5, opacity: 0.4, color: 0x4f7cff },
  ];
  nebulaSpecs.forEach((spec, index) => {
    const material = new THREE.MeshBasicMaterial({
      map: createNebulaTexture(31 + index * 7),
      color: spec.color,
      transparent: true,
      opacity: spec.opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(spec.w, spec.h), material);
    mesh.position.set(spec.x, spec.y, spec.z);
    mesh.rotation.z = spec.rot;
    mesh.renderOrder = -5;
    group.add(mesh);
    nebulaLayers.push({
      mesh,
      baseOpacity: spec.opacity,
      baseX: spec.x,
      baseY: spec.y,
      phase: index * 2.1,
    });
  });

  // ---- ground: dark circular stone platform ----
  const groundMaterial = new THREE.ShaderMaterial({
    vertexShader: GROUND_VERTEX,
    fragmentShader: GROUND_FRAGMENT,
    uniforms: { uTime: timeUniform },
    transparent: true,
    depthWrite: true,
  });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(5.35, 128), groundMaterial);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0;
  ground.renderOrder = 0;
  group.add(ground);

  const glowTex = createGlowTexture({ r: 200, g: 215, b: 255 });
  const warmGlowTex = createGlowTexture({ r: 255, g: 214, b: 168 });
  const violetGlowTex = createGlowTexture({ r: 150, g: 140, b: 255 });

  const pool = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshBasicMaterial({
      map: violetGlowTex,
      color: 0x7c78ff,
      transparent: true,
      opacity: 0.1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.012;
  pool.renderOrder = 1;
  group.add(pool);

  const warmPool = new THREE.Mesh(
    new THREE.PlaneGeometry(7.5, 7.5),
    new THREE.MeshBasicMaterial({
      map: warmGlowTex,
      color: 0xffb877,
      transparent: true,
      opacity: 0.075,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  warmPool.rotation.x = -Math.PI / 2;
  warmPool.position.y = 0.018;
  warmPool.renderOrder = 1;
  group.add(warmPool);

  // ---- rune circles ----
  const runeOuter = createRuneTexture({ count: 34, radius: 0.79 });
  const runeMatOuter = new THREE.MeshBasicMaterial({
    map: runeOuter,
    transparent: true,
    opacity: 0.8,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    color: 0xe6d3b0,
  });
  const runeMesh = new THREE.Mesh(new THREE.PlaneGeometry(10.4, 10.4), runeMatOuter);
  runeMesh.rotation.x = -Math.PI / 2;
  runeMesh.position.y = 0.03;
  runeMesh.renderOrder = 1;
  group.add(runeMesh);

  const runeInner = createRuneTexture({ count: 22, radius: 0.56, inner: true });
  const runeMatInner = new THREE.MeshBasicMaterial({
    map: runeInner,
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    color: 0xa9bcff,
  });
  const runeMeshInner = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 9.4), runeMatInner);
  runeMeshInner.rotation.x = -Math.PI / 2;
  runeMeshInner.position.y = 0.028;
  runeMeshInner.renderOrder = 1;
  group.add(runeMeshInner);

  // ---- fine concentric light rings ----
  const rings = [];
  const ringSpecs = [
    { radius: 2.55, color: 0x9fb4ff, opacity: 0.5 },
    { radius: 3.42, color: 0xbfd0ff, opacity: 0.36 },
    { radius: 4.28, color: 0xd9c39a, opacity: 0.3 },
  ];
  ringSpecs.forEach((spec) => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(spec.radius - 0.008, spec.radius + 0.008, 200),
      new THREE.MeshBasicMaterial({
        color: spec.color,
        transparent: true,
        opacity: spec.opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.024;
    ring.renderOrder = 1;
    group.add(ring);
    rings.push(ring);
  });

  // ---- low mist ----
  const mists = [];
  for (let i = 0; i < 3; i += 1) {
    const mist = new THREE.Mesh(
      new THREE.PlaneGeometry(17 - i * 2.6, 17 - i * 2.6),
      new THREE.MeshBasicMaterial({
        map: glowTex,
        color: i === 1 ? 0x8f7bff : 0x5f7dff,
        transparent: true,
        opacity: 0.028,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    mist.rotation.x = -Math.PI / 2;
    mist.rotation.z = i * 1.3;
    mist.position.y = 0.22 + i * 0.22;
    mist.renderOrder = 1;
    group.add(mist);
    mists.push(mist);
  }

  // ---- soft volumetric halo behind the tree ----
  const halos = [];
  const haloSpecs = [
    { pos: [0, 5.1, -2.2], scale: 13, color: 0x5d5bff, opacity: 0.03 },
    { pos: [0, 2.1, -1.2], scale: 7, color: 0xffb877, opacity: 0.012 },
    { pos: [0, 7.0, -1.8], scale: 10, color: 0x9a7dff, opacity: 0.02 },
  ];
  haloSpecs.forEach((spec) => {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: spec.color,
        transparent: true,
        opacity: spec.opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    sprite.position.set(...spec.pos);
    sprite.scale.setScalar(spec.scale);
    sprite.renderOrder = 1;
    group.add(sprite);
    halos.push({ sprite, base: spec.opacity });
  });

  return {
    group,
    update(time) {
      runeMesh.rotation.z = time * 0.016;
      runeMeshInner.rotation.z = -time * 0.022;
      rings[0].rotation.z = time * 0.03;
      rings[1].rotation.z = -time * 0.024;
      rings[2].rotation.z = time * 0.018;

      mists[0].rotation.z = time * 0.012;
      mists[1].rotation.z = -time * 0.009;
      mists[2].rotation.z = time * 0.006;
      mists[0].material.opacity = 0.026 + Math.sin(time * 0.22) * 0.008;
      mists[1].material.opacity = 0.022 + Math.cos(time * 0.18 + 1.4) * 0.007;

      halos.forEach((halo, index) => {
        halo.sprite.material.opacity = halo.base * (0.82 + 0.18 * Math.sin(time * 0.25 + index * 2.1));
      });

      nebulaLayers.forEach((layer) => {
        layer.mesh.position.x = layer.baseX + Math.sin(time * 0.02 + layer.phase) * 0.8;
        layer.mesh.position.y = layer.baseY + Math.cos(time * 0.016 + layer.phase) * 0.4;
        layer.mesh.material.opacity =
          layer.baseOpacity * (0.85 + 0.15 * Math.sin(time * 0.09 + layer.phase));
      });

      warmPool.material.opacity = 0.068 + Math.sin(time * 0.45) * 0.014;
    },
  };
}
