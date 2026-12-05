import * as THREE from 'three';
import { createStarMaterial, createOrbitMaterial } from './particles.js';
import { createGlowTexture, mulberry32, randRange } from './utils.js';

let cachedGlow = null;

/**
 * A star is not a flat sprite: it is a procedural core with soft diffraction
 * spikes, a faint halo, and a cloud of particles orbiting the core.
 */
export class Star {
  constructor({
    position,
    color = 0xbcd3ff,
    size = 1,
    meta = {},
    timeUniform,
    viewUniform,
    form = 1,
    seed = 421,
  }) {
    const rng = mulberry32(seed);

    this.group = new THREE.Group();
    this.group.position.copy(position);
    this.baseY = position.y;
    this.meta = meta;
    this.size = size;
    this.hover = 0;
    this.hoverTarget = 0;
    this.phase = rng() * Math.PI * 2;

    // ---- core ----
    const coreGeometry = new THREE.BufferGeometry();
    coreGeometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([0, 0, 0], 3)
    );
    this.coreMat = createStarMaterial({
      timeUniform,
      viewUniform,
      color,
      size: 0.74 * size,
    });
    this.coreMat.uniforms.uForm.value = form;
    this.core = new THREE.Points(coreGeometry, this.coreMat);
    this.core.frustumCulled = false;
    this.core.renderOrder = 8;
    this.group.add(this.core);

    // ---- orbiting sparks ----
    const orbitCount = 26;
    const positions = new Float32Array(orbitCount * 3);
    const angles = new Float32Array(orbitCount);
    const radii = new Float32Array(orbitCount);
    const speeds = new Float32Array(orbitCount);
    const tilts = new Float32Array(orbitCount);
    const sizes = new Float32Array(orbitCount);
    const phases = new Float32Array(orbitCount);
    const colors = new Float32Array(orbitCount * 3);

    const sparkPalette = [
      [0.72, 0.84, 1.0],
      [0.95, 0.97, 1.0],
      [1.0, 0.84, 0.58],
      [0.68, 0.62, 1.0],
    ];

    for (let i = 0; i < orbitCount; i += 1) {
      angles[i] = rng() * Math.PI * 2;
      radii[i] = randRange(rng, 0.16, 0.34);
      speeds[i] = randRange(rng, 0.25, 0.85) * (rng() > 0.5 ? 1 : -1);
      tilts[i] = randRange(rng, 0.4, 1.4);
      sizes[i] = randRange(rng, 0.012, 0.028);
      phases[i] = rng();

      const base = sparkPalette[Math.floor(rng() * sparkPalette.length)];
      const intensity = 0.7 + rng() * 0.5;
      colors[i * 3] = base[0] * intensity;
      colors[i * 3 + 1] = base[1] * intensity;
      colors[i * 3 + 2] = base[2] * intensity;
    }

    const orbitGeometry = new THREE.BufferGeometry();
    orbitGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    orbitGeometry.setAttribute('aAngle', new THREE.BufferAttribute(angles, 1));
    orbitGeometry.setAttribute('aRadius', new THREE.BufferAttribute(radii, 1));
    orbitGeometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    orbitGeometry.setAttribute('aTilt', new THREE.BufferAttribute(tilts, 1));
    orbitGeometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    orbitGeometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    orbitGeometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

    this.orbitMat = createOrbitMaterial({ timeUniform, viewUniform });
    this.orbitMat.uniforms.uForm.value = form;
    this.orbit = new THREE.Points(orbitGeometry, this.orbitMat);
    this.orbit.frustumCulled = false;
    this.orbit.renderOrder = 8;
    this.group.add(this.orbit);

    // ---- soft halo ----
    if (!cachedGlow) cachedGlow = createGlowTexture({ r: 205, g: 222, b: 255 });
    this.haloMat = new THREE.SpriteMaterial({
      map: cachedGlow,
      color,
      transparent: true,
      opacity: 0.05 * form,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.halo = new THREE.Sprite(this.haloMat);
    this.halo.scale.setScalar(size * 1.05);
    this.halo.renderOrder = 8;
    this.group.add(this.halo);

    // ---- invisible hit area ----
    this.hit = new THREE.Mesh(
      new THREE.SphereGeometry(0.52, 8, 8),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.hit.userData.star = this;
    this.group.add(this.hit);
  }

  get form() {
    return this.coreMat.uniforms.uForm.value;
  }

  setForm(value) {
    this.coreMat.uniforms.uForm.value = value;
    this.orbitMat.uniforms.uForm.value = value;
  }

  set flash(value) {
    this.coreMat.uniforms.uFlash.value = value;
  }

  get flash() {
    return this.coreMat.uniforms.uFlash.value;
  }

  update(time, dt) {
    const damping = Math.min(1, dt * 9);
    this.hover += (this.hoverTarget - this.hover) * damping;

    const bob =
      Math.sin(time * 0.62 + this.phase) * 0.035 +
      Math.sin(time * 0.23 + this.phase * 1.7) * 0.015 +
      this.hover * 0.1;

    this.group.position.y = this.baseY + bob;

    this.coreMat.uniforms.uHover.value = this.hover;
    this.orbitMat.uniforms.uHover.value = this.hover;

    const form = this.form;
    this.haloMat.opacity = (0.026 + 0.07 * this.hover) * form;
    this.halo.scale.setScalar(this.size * (1.02 + this.hover * 0.18));
  }

  getFocusPosition(target = new THREE.Vector3()) {
    return target.set(
      this.group.position.x,
      this.group.position.y + 0.3,
      this.group.position.z
    );
  }
}
