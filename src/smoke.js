import * as THREE from 'three';
import { createSmokePuffTexture, mulberry32 } from './textures.js';

/**
 * Soft billowing chimney smoke plume driven smoothly by time & wind strength.
 * At wind = 0 puffs rise nearly straight up with a gentle curl.
 * At higher wind values puffs accelerate downwind (+X, -Z) and trail further.
 */
export function buildSmoke(emitterWorldPos) {
  const group = new THREE.Group();
  group.name = 'chimney_smoke';

  const puffTex = createSmokePuffTexture(256);
  const rand = mulberry32(808);
  const count = 48;
  const puffs = [];

  for (let i = 0; i < count; i++) {
    const mat = new THREE.SpriteMaterial({
      map: puffTex,
      color: new THREE.Color('#f6eee4'),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      rotation: rand() * Math.PI * 2,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = 6;
    group.add(sprite);

    puffs.push({
      sprite,
      mat,
      age: (i / count) * 6.5, // evenly staggered for immediate full plume on frame 1
      life: 5.4 + rand() * 1.6,
      spin: (rand() - 0.5) * 0.65,
      seedX: rand() * Math.PI * 2,
      seedZ: rand() * Math.PI * 2,
      baseScale: 0.34 + rand() * 0.16,
      growRate: 1.08 + rand() * 0.45,
      riseFactor: 0.85 + rand() * 0.3,
      driftFactor: 0.84 + rand() * 0.32,
      pos: emitterWorldPos.clone(),
    });
  }

  // Normalized downwind vector matching reference image (drifting right & slightly back)
  const windDir = new THREE.Vector3(0.88, 0.0, -0.47).normalize();
  const crossDir = new THREE.Vector3(-windDir.z, 0.0, windDir.x);

  const tmpColor = new THREE.Color('#ffffff');

  function stepPuff(p, dt, time, windStrength) {
    p.age += dt;
    if (p.age >= p.life) {
      p.age %= p.life;
      p.pos.copy(emitterWorldPos);
      p.pos.x += (Math.sin(time * 3.1 + p.seedX) * 0.05);
      p.pos.z += (Math.cos(time * 2.7 + p.seedZ) * 0.05);
      p.mat.rotation = p.seedX + time * 0.2;
    }

    const t = p.age / p.life; // 0 -> 1

    // Buoyant rise slows gently as smoke cools; wind bends plume horizontally
    const riseSpeed = (0.78 - 0.28 * t) * (1.0 - windStrength * 0.45) * p.riseFactor;
    const horizSpeed = (0.04 + windStrength * 2.15) * (0.35 + 0.85 * Math.pow(t, 0.72)) * p.driftFactor;

    const curlAmp = (0.06 + windStrength * 0.16) * (0.25 + t);
    const curl = Math.sin(time * 1.45 + p.seedX + t * 5.2) * curlAmp;

    p.pos.y += riseSpeed * dt;
    p.pos.addScaledVector(windDir, horizSpeed * dt);
    p.pos.addScaledVector(crossDir, curl * dt);
  }

  // Pre-warm plume so it matches the full curling trail on the very first rendered frame
  function prewarm(initialWind) {
    for (const p of puffs) {
      const targetAge = p.age;
      p.age = 0;
      p.pos.copy(emitterWorldPos);
      const steps = 36;
      const stepDt = targetAge / steps;
      for (let s = 0; s < steps; s++) {
        stepPuff(p, stepDt, s * stepDt, initialWind);
      }
    }
  }

  prewarm(0.42);

  function update(dt, time, windStrength, sunTintColor) {
    if (sunTintColor) {
      // Softly warm smoke highlights with current sunlight color
      tmpColor.set('#ece4dc').lerp(sunTintColor, 0.36);
    }

    for (const p of puffs) {
      stepPuff(p, dt, time, windStrength);

      const t = p.age / p.life;
      p.sprite.position.copy(p.pos);

      const scale = p.baseScale + t * p.growRate * (1.05 + windStrength * 0.35);
      p.sprite.scale.set(scale, scale, 1);
      p.mat.rotation += p.spin * dt * (0.6 + windStrength * 0.8);

      // Smooth fade in right out of chimney pot and silky fade out at tail
      const fadeIn = Math.min(1, t / 0.06);
      const fadeOut = Math.pow(Math.max(0, 1 - t), 1.25);
      const density = 0.78 - windStrength * 0.08;
      p.mat.opacity = fadeIn * fadeOut * density;
      p.mat.color.copy(tmpColor);
    }
  }

  return { group, update };
}
