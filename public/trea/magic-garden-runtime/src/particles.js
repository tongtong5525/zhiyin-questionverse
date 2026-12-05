import * as THREE from 'three';

const POINT_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c) * 2.0;
    if (d > 1.0) discard;

    float mask = 1.0 - d;
    float core = pow(mask, 7.0);
    float halo = pow(mask, 2.0) * 0.28;
    float alpha = (core * 0.95 + halo) * vAlpha;
    if (alpha < 0.004) discard;

    vec3 col = vColor * (0.62 + core * 1.55);
    gl_FragColor = vec4(col, alpha);
  }
`;

const POINT_FRAGMENT_NATURAL = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c) * 2.0;
    if (d > 1.0) discard;

    float mask = 1.0 - d;
    float core = pow(mask, 2.2);
    float alpha = core * vAlpha;
    if (alpha < 0.004) discard;

    // 保留粒子本身的棕/绿色，不在中心叠加白金色。
    vec3 col = vColor * (0.92 + core * 0.18);
    gl_FragColor = vec4(col, alpha);
  }
`;

const TREE_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute vec3 aColor;
  attribute float aPhase;
  attribute float aSeed;

  uniform float uTime;
  uniform float uViewScale;
  uniform float uOpacity;
  uniform float uSizeScale;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec3 p = position;
    float ph = aPhase * 6.28318530718;

    // A very small orbital sway: the whole tree keeps breathing.
    p.x += sin(uTime * 0.32 + ph) * 0.018 * aSeed;
    p.y += cos(uTime * 0.26 + ph * 1.7) * 0.015 * aSeed;
    p.z += sin(uTime * 0.29 + ph * 2.3) * 0.018 * aSeed;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;

    float twinkle = 0.62 + 0.38 * sin(uTime * (0.55 + aSeed * 1.6) + ph * 4.0);
    float size = aSize * uSizeScale * (0.82 + 0.36 * twinkle);
    gl_PointSize = clamp(size * uViewScale / max(0.001, -mv.z), 1.0, 90.0);

    vColor = aColor * (0.78 + 0.55 * twinkle);
    vAlpha = uOpacity * (0.36 + 0.56 * twinkle);
  }
`;

const REVEAL_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute vec3 aColor;
  attribute float aPhase;
  attribute float aSeed;
  attribute float aReveal;

  uniform float uTime;
  uniform float uViewScale;
  uniform float uOpacity;
  uniform float uSizeScale;
  uniform float uReveal;
  uniform float uGlow;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec3 p = position;
    float ph = aPhase * 6.28318530718;
    p.x += sin(uTime * 0.32 + ph) * 0.014 * aSeed;
    p.y += cos(uTime * 0.26 + ph * 1.7) * 0.012 * aSeed;
    p.z += sin(uTime * 0.29 + ph * 2.3) * 0.014 * aSeed;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;

    float twinkle = 0.62 + 0.38 * sin(uTime * (0.55 + aSeed * 1.6) + ph * 4.0);
    float size = aSize * uSizeScale * (0.82 + 0.36 * twinkle);
    gl_PointSize = clamp(size * uViewScale / max(0.001, -mv.z), 1.0, 90.0);

    float vis = smoothstep(aReveal - 0.16, aReveal + 0.03, uReveal);
    float wave = exp(-pow((aReveal - uReveal) * 6.0, 2.0));

    vColor = aColor * (0.85 + 0.6 * twinkle + wave * uGlow * 2.2 + (1.0 - vis) * 0.5);
    vAlpha = uOpacity * (0.42 + 0.58 * twinkle) * vis;
  }
`;

const STAR_VERTEX = /* glsl */ `
  uniform vec3 uColor;
  uniform float uSize;
  uniform float uViewScale;
  uniform float uHover;
  uniform float uForm;
  uniform float uTime;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;

    float breathe = 0.92 + 0.08 * sin(uTime * 1.15);
    float size = uSize * (1.0 + uHover * 0.2) * mix(0.3, 1.0, uForm) * breathe;
    gl_PointSize = clamp(size * uViewScale / max(0.001, -mv.z), 1.0, 240.0);

    vColor = uColor;
    vAlpha = uForm;
  }
`;

const STAR_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uFlash;
  uniform float uHover;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord * 2.0 - 1.0;
    float r = length(uv);
    if (r > 1.0) discard;

    float mask = 1.0 - r;
    float core = pow(mask, 9.0);
    float inner = pow(mask, 3.0) * 0.16;

    float spikes =
      exp(-abs(uv.x) * 78.0) * exp(-abs(uv.y) * 2.2) +
      exp(-abs(uv.y) * 78.0) * exp(-abs(uv.x) * 2.2);
    spikes *= pow(mask, 1.15) * 1.6;

    float alpha = (core * 2.0 + inner + spikes) * vAlpha;
    if (alpha < 0.003) discard;

    vec3 col = mix(vColor, vec3(1.0, 0.975, 0.92), core * 0.7);
    col += vec3(1.0, 0.82, 0.55) * uFlash * core * 2.4;
    gl_FragColor = vec4(col * (0.9 + uHover * 0.55), alpha);
  }
`;

const ORBIT_VERTEX = /* glsl */ `
  attribute float aAngle;
  attribute float aRadius;
  attribute float aSpeed;
  attribute float aTilt;
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aColor;

  uniform float uTime;
  uniform float uViewScale;
  uniform float uHover;
  uniform float uForm;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float ang = aAngle + uTime * aSpeed;
    vec3 orbit = vec3(
      cos(ang) * aRadius,
      sin(ang * aTilt + aPhase * 6.28318530718) * aRadius * 0.38,
      sin(ang) * aRadius
    );
    orbit *= mix(0.15, 1.0, uForm) * (1.0 + uHover * 0.12);
    vec3 p = position + orbit;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;

    float tw = 0.55 + 0.45 * sin(uTime * 2.1 + aPhase * 6.28318530718);
    gl_PointSize = clamp(aSize * uViewScale / max(0.001, -mv.z) * (0.8 + 0.4 * tw), 1.0, 42.0);

    vColor = aColor;
    vAlpha = uForm * (0.3 + 0.7 * tw) * (0.8 + uHover * 0.5);
  }
`;

export function createParticleMaterial({
  timeUniform,
  viewUniform,
  opacity = 1,
  sizeScale = 1,
  blending = THREE.AdditiveBlending,
  natural = false,
}) {
  return new THREE.ShaderMaterial({
    vertexShader: TREE_VERTEX,
    fragmentShader: natural ? POINT_FRAGMENT_NATURAL : POINT_FRAGMENT,
    uniforms: {
      uTime: timeUniform,
      uViewScale: viewUniform,
      uOpacity: { value: opacity },
      uSizeScale: { value: sizeScale },
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending,
  });
}

export function createRevealMaterial({
  timeUniform,
  viewUniform,
  opacity = 0,
  natural = false,
  blending = THREE.AdditiveBlending,
}) {
  return new THREE.ShaderMaterial({
    vertexShader: REVEAL_VERTEX,
    fragmentShader: natural ? POINT_FRAGMENT_NATURAL : POINT_FRAGMENT,
    uniforms: {
      uTime: timeUniform,
      uViewScale: viewUniform,
      uOpacity: { value: opacity },
      uSizeScale: { value: 1 },
      uReveal: { value: 0 },
      uGlow: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending,
  });
}

export function createStarMaterial({ timeUniform, viewUniform, color, size = 1 }) {
  return new THREE.ShaderMaterial({
    vertexShader: STAR_VERTEX,
    fragmentShader: STAR_FRAGMENT,
    uniforms: {
      uTime: timeUniform,
      uViewScale: viewUniform,
      uColor: { value: new THREE.Color(color) },
      uSize: { value: size },
      uHover: { value: 0 },
      uForm: { value: 1 },
      uFlash: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });
}

export function createOrbitMaterial({ timeUniform, viewUniform }) {
  return new THREE.ShaderMaterial({
    vertexShader: ORBIT_VERTEX,
    fragmentShader: POINT_FRAGMENT,
    uniforms: {
      uTime: timeUniform,
      uViewScale: viewUniform,
      uHover: { value: 0 },
      uForm: { value: 1 },
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });
}
