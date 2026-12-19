import * as THREE from 'three';
import { getIslandRadius, getGroundHeight, WATER_Y } from './terrain.js';

/**
 * Builds the moving teal-emerald bay water surface with depth-based shading,
 * animated wave normals, shoreline foam, golden sun sparkles, and the
 * matching translucent curved cutaway edge along the diorama rim.
 */
export function buildWater() {
  const group = new THREE.Group();
  group.name = 'water_group';

  // High-resolution clipped grid covering the bay inside the organic island rim
  const gridN = 88;
  const span = 9.3;
  const positions = [];
  const depths = [];
  const indices = [];
  const vertIndex = new Int32Array((gridN + 1) * (gridN + 1)).fill(-1);

  const isInsideBay = (x, z) => {
    const r = Math.hypot(x, z);
    const maxR = getIslandRadius(Math.atan2(z, x)) - 0.02;
    return r <= maxR + 0.14 && getGroundHeight(x, z) < WATER_Y + 0.18;
  };

  function getOrAddVertex(ix, iz) {
    const key = iz * (gridN + 1) + ix;
    if (vertIndex[key] !== -1) return vertIndex[key];

    let x = ((ix / gridN) * 2 - 1) * span;
    let z = ((iz / gridN) * 2 - 1) * span;

    // Clamp outer vertices smoothly onto exact island perimeter for crisp circular cutaway
    const theta = Math.atan2(z, x);
    const maxR = getIslandRadius(theta) - 0.01;
    const r = Math.hypot(x, z);
    if (r > maxR) {
      x = Math.cos(theta) * maxR;
      z = Math.sin(theta) * maxR;
    }

    const groundY = getGroundHeight(x, z);
    const depth = Math.max(0.0, WATER_Y - groundY);
    const idx = positions.length / 3;
    positions.push(x, WATER_Y, z);
    depths.push(depth);
    vertIndex[key] = idx;
    return idx;
  }

  for (let iz = 0; iz < gridN; iz++) {
    for (let ix = 0; ix < gridN; ix++) {
      const x0 = ((ix / gridN) * 2 - 1) * span;
      const z0 = ((iz / gridN) * 2 - 1) * span;
      const x1 = (((ix + 1) / gridN) * 2 - 1) * span;
      const z1 = (((iz + 1) / gridN) * 2 - 1) * span;

      if (
        !isInsideBay(x0, z0) &&
        !isInsideBay(x1, z0) &&
        !isInsideBay(x0, z1) &&
        !isInsideBay(x1, z1)
      ) {
        continue;
      }

      const cx = (x0 + x1) * 0.5;
      const cz = (z0 + z1) * 0.5;
      if (Math.hypot(cx, cz) > getIslandRadius(Math.atan2(cz, cx)) + 0.05) {
        continue;
      }

      const a = getOrAddVertex(ix, iz);
      const b = getOrAddVertex(ix + 1, iz);
      const c = getOrAddVertex(ix, iz + 1);
      const d = getOrAddVertex(ix + 1, iz + 1);

      // Upward (+Y) winding
      indices.push(a, c, d);
      indices.push(a, d, b);
    }
  }

  const waterGeo = new THREE.BufferGeometry();
  waterGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  waterGeo.setAttribute('aDepth', new THREE.Float32BufferAttribute(depths, 1));
  waterGeo.setIndex(indices);
  waterGeo.computeVertexNormals();

  const uniforms = {
    uTime: { value: 0 },
    uWind: { value: 0.42 },
    uSunDir: { value: new THREE.Vector3(-0.72, 0.48, 0.5).normalize() },
    uSunColor: { value: new THREE.Color('#ffdca2') },
    uSkyColor: { value: new THREE.Color('#c8baa9') },
    uShallowColor: { value: new THREE.Color('#66bcae') },
    uMidColor: { value: new THREE.Color('#2f8f88') },
    uDeepColor: { value: new THREE.Color('#19646b') },
    uPilingA: { value: new THREE.Vector2(0.45, 5.25) },
    uPilingB: { value: new THREE.Vector2(1.42, 4.82) },
    uBoatPos: { value: new THREE.Vector2(3.7, 5.6) },
  };

  const waterMat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute float aDepth;
      uniform float uTime;
      uniform float uWind;

      varying vec3 vWorldPos;
      varying float vDepth;

      void main() {
        vec3 p = position;
        float speed = 0.8 + uWind * 1.9;
        float amp = (0.018 + uWind * 0.042) * smoothstep(0.0, 0.25, aDepth);

        float w1 = sin(p.x * 1.45 - p.z * 0.95 + uTime * speed * 1.8);
        float w2 = cos(p.x * 0.85 + p.z * 1.75 - uTime * speed * 1.45);
        float w3 = sin((p.x + p.z) * 2.5 + uTime * speed * 2.3) * 0.35;
        p.y += (w1 * 0.5 + w2 * 0.4 + w3 * 0.3) * amp;

        vec4 worldPos = modelMatrix * vec4(p, 1.0);
        vWorldPos = worldPos.xyz;
        vDepth = aDepth;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uWind;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyColor;
      uniform vec3 uShallowColor;
      uniform vec3 uMidColor;
      uniform vec3 uDeepColor;
      uniform vec2 uPilingA;
      uniform vec2 uPilingB;
      uniform vec2 uBoatPos;

      varying vec3 vWorldPos;
      varying float vDepth;

      float waveHeight(vec2 p, float t) {
        float w = 0.0;
        w += sin(dot(p, vec2(2.6, 1.7)) + t * 1.9) * 0.40;
        w += cos(dot(p, vec2(-1.9, 3.1)) + t * 1.55) * 0.32;
        w += sin(dot(p, vec2(4.7, -3.3)) - t * 2.6) * 0.18;
        w += cos(dot(p, vec2(-5.2, -4.1)) + t * 2.9) * 0.12;
        w += sin(dot(p, vec2(9.1, 6.2)) - t * 3.8) * 0.06;
        return w;
      }

      void main() {
        float t = uTime * (0.75 + uWind * 1.45);
        vec2 p = vWorldPos.xz;

        // Analytical finite-difference wave normal
        float eps = 0.08;
        float hL = waveHeight(p - vec2(eps, 0.0), t);
        float hR = waveHeight(p + vec2(eps, 0.0), t);
        float hD = waveHeight(p - vec2(0.0, eps), t);
        float hU = waveHeight(p + vec2(0.0, eps), t);
        float nScale = 0.055 + uWind * 0.095;
        vec3 N = normalize(vec3((hL - hR) * nScale / eps, 1.0, (hD - hU) * nScale / eps));

        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);
        vec3 H = normalize(L + V);

        // Depth-based teal-emerald color absorption
        float shallowT = smoothstep(0.0, 0.48, vDepth);
        float deepT = smoothstep(0.32, 1.08, vDepth);
        vec3 waterCol = mix(uShallowColor, uMidColor, shallowT);
        waterCol = mix(waterCol, uDeepColor, deepT);

        // Subtle animated caustic bright ribbons in shallow water
        float c1 = sin(p.x * 4.5 + t * 1.4 + sin(p.y * 3.2 - t * 1.1));
        float c2 = cos(p.y * 4.8 - t * 1.3 + cos(p.x * 3.7 + t * 0.9));
        float caustics = pow(max(0.0, c1 * 0.5 + c2 * 0.5), 3.0) * (1.0 - smoothstep(0.05, 0.98, vDepth));
        waterCol += vec3(0.18, 0.32, 0.26) * caustics * 0.42;

        // Fresnel warm sky reflection
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);
        vec3 reflCol = mix(uSkyColor, uSunColor, 0.25);
        waterCol = mix(waterCol, reflCol, clamp(fresnel * 0.52, 0.0, 0.54));

        // Diffuse sun glow across ripples
        float ndl = max(dot(N, L), 0.0);
        waterCol *= 0.72 + 0.38 * ndl;

        // Golden late-afternoon sun specular glints on ripples
        float specSharp = pow(max(dot(N, H), 0.0), 140.0);
        float specSoft = pow(max(dot(N, H), 0.0), 22.0);
        waterCol += uSunColor * (specSharp * 1.65 + specSoft * 0.22);

        // Shoreline gentle lapping foam ring + piling ripples + boat ring
        float shoreWave = sin(vDepth * 34.0 - uTime * (2.0 + uWind * 1.8)) * 0.5 + 0.5;
        float shoreFoam = (1.0 - smoothstep(0.02, 0.14, vDepth)) * (0.45 + 0.55 * shoreWave);

        float dPilA = length(p - uPilingA);
        float dPilB = length(p - uPilingB);
        float pilRing = (1.0 - smoothstep(0.14, 0.28, min(dPilA, dPilB))) * smoothstep(0.05, 0.16, min(dPilA, dPilB));

        vec2 bp = (p - uBoatPos) * vec2(0.85, 1.45);
        float dBoat = length(bp);
        float boatRing = (1.0 - smoothstep(0.96, 1.18, dBoat)) * smoothstep(0.65, 0.92, dBoat) * (0.4 + 0.6 * sin(dBoat * 14.0 - uTime * 3.0));

        float foam = clamp(shoreFoam * 0.55 + pilRing * 0.48 + boatRing * 0.22, 0.0, 0.78);
        waterCol = mix(waterCol, vec3(0.76, 0.78, 0.72), foam);

        // Clear resin-like transparency revealing seabed pebbles & underwater pilings
        float alpha = mix(0.46, 0.80, smoothstep(0.0, 0.75, vDepth));
        alpha = max(alpha, fresnel * 0.84 + foam * 0.35);
        alpha *= smoothstep(0.0, 0.022, vDepth + 0.006);

        gl_FragColor = vec4(waterCol, clamp(alpha, 0.0, 0.94));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.name = 'water_surface';
  waterMesh.renderOrder = 2;
  group.add(waterMesh);

  // --- Curved Translucent Cutaway Water Wall (Outer Bay Meniscus) ---
  const rimSegs = 128;
  const rimPos = [];
  const rimDepth = [];
  const rimIdx = [];

  for (let i = 0; i <= rimSegs; i++) {
    const theta = (i / rimSegs) * Math.PI * 2;
    const r = getIslandRadius(theta) - 0.01;
    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;
    const groundY = getGroundHeight(x, z);
    const topY = WATER_Y;
    const botY = Math.min(topY, groundY);
    const d = Math.max(0, topY - botY);

    rimPos.push(x, topY, z);
    rimDepth.push(0.0);
    rimPos.push(x, botY, z);
    rimDepth.push(d);
  }

  for (let i = 0; i < rimSegs; i++) {
    const i0 = i * 2;
    const d0 = rimDepth[i0 + 1];
    const d2 = rimDepth[i0 + 3];
    if (d0 < 0.02 && d2 < 0.02) continue;

    // Outward-facing cutaway rim
    rimIdx.push(i0, i0 + 2, i0 + 3);
    rimIdx.push(i0, i0 + 3, i0 + 1);
  }

  const rimGeo = new THREE.BufferGeometry();
  rimGeo.setAttribute('position', new THREE.Float32BufferAttribute(rimPos, 3));
  rimGeo.setAttribute('aDepth', new THREE.Float32BufferAttribute(rimDepth, 1));
  rimGeo.setIndex(rimIdx);
  rimGeo.computeVertexNormals();

  const rimMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: uniforms.uTime,
      uWind: uniforms.uWind,
      uShallowColor: uniforms.uShallowColor,
      uDeepColor: uniforms.uDeepColor,
      uSunColor: uniforms.uSunColor,
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute float aDepth;
      uniform float uTime;
      uniform float uWind;
      varying float vDepth;
      void main() {
        vec3 p = position;
        if (aDepth < 0.01) {
          float speed = 0.8 + uWind * 1.9;
          float amp = 0.015 + uWind * 0.032;
          p.y += sin(p.x * 1.45 - p.z * 0.95 + uTime * speed * 1.8) * amp;
        }
        vDepth = aDepth;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uShallowColor;
      uniform vec3 uDeepColor;
      uniform vec3 uSunColor;
      varying float vDepth;
      void main() {
        vec3 col = mix(uShallowColor, uDeepColor, smoothstep(0.0, 1.0, vDepth));
        float lip = 1.0 - smoothstep(0.0, 0.06, vDepth);
        col = mix(col, uSunColor * 0.92 + vec3(0.2), lip * 0.35);
        float alpha = mix(0.56, 0.72, smoothstep(0.0, 0.9, vDepth));
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const rimMesh = new THREE.Mesh(rimGeo, rimMat);
  rimMesh.name = 'water_cutaway_rim';
  rimMesh.renderOrder = 3;
  group.add(rimMesh);

  function update(time, windStrength, sunDir, sunColor, skyColor, boatPos) {
    uniforms.uTime.value = time;
    uniforms.uWind.value = windStrength;
    uniforms.uSunDir.value.copy(sunDir).normalize();
    uniforms.uSunColor.value.copy(sunColor);
    uniforms.uSkyColor.value.copy(skyColor);
    if (boatPos) {
      uniforms.uBoatPos.value.set(boatPos.x, boatPos.z);
    }
  }

  return { group, update, uniforms };
}
