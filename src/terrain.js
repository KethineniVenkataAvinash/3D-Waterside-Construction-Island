import * as THREE from 'three';
import { mulberry32, createTerrainTextures, createRockTextures } from './textures.js';

export const WORLD_SPAN = 10.2;
export const BASE_BOTTOM_Y = -1.35;
export const PLATEAU_Y = 1.45;
export const WATER_Y = 0.0;

/**
 * Organic circular/oval island perimeter radius for angle theta in [-PI, PI],
 * where x = cos(theta) * r, z = sin(theta) * r.
 */
export function getIslandRadius(theta) {
  return (
    8.55 +
    0.28 * Math.cos(theta * 2 - 0.5) +
    0.20 * Math.sin(theta * 3 + 0.9) +
    0.12 * Math.cos(theta * 5 - 1.1)
  );
}

/**
 * Smooth normalized distance from the center of the front-right water bay.
 * Values < ~0.955 are below water level; values > ~1.06 are solid land plateau.
 */
export function getBayDist(x, z) {
  const angle = -0.16;
  const cx = 4.95;
  const cz = 6.75;
  const dx = x - cx;
  const dz = z - cz;
  const rx = dx * Math.cos(angle) - dz * Math.sin(angle);
  const rz = dx * Math.sin(angle) + dz * Math.cos(angle);
  const wob =
    0.032 * Math.sin(x * 0.9 + z * 0.45) +
    0.022 * Math.cos(x * 0.5 - z * 1.1);
  return Math.sqrt((rx / 5.95) ** 2 + (rz / 4.65) ** 2) + wob;
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Continuous terrain height across the island (both land plateau and seabed).
 */
export function getGroundHeight(x, z) {
  const bayD = getBayDist(x, z);

  // Subtle organic rolling undulation on land plateau
  const hillNoise =
    0.11 * Math.sin(x * 0.42 + 0.8) * Math.cos(z * 0.38 - 0.3) +
    0.05 * Math.cos(x * 0.85 - z * 0.65);

  // Keep construction & cabin pads super level so buildings sit cleanly
  const cabinFlat = 1 - smoothstep(1.8, 3.2, Math.hypot(x + 4.4, z - 0.2));
  const frameFlat = 1 - smoothstep(2.0, 3.5, Math.hypot(x - 3.6, z + 1.1));
  const craneFlat = 1 - smoothstep(0.9, 2.0, Math.hypot(x + 0.5, z + 3.1));
  const lumberFlat = 1 - smoothstep(1.5, 2.8, Math.hypot(x - 1.2, z - 0.8));
  const flatMask = Math.max(cabinFlat, frameFlat, craneFlat, lumberFlat);

  // Gentle rise near back edge for natural layered depth behind cabin & crane
  const backLift = smoothstep(-2.0, -7.8, z) * 0.38;
  const landH = PLATEAU_Y + backLift + hillNoise * (1 - flatMask * 0.92);

  // Smooth shoreline drop from land plateau -> bank -> shallow water -> deep seabed
  if (bayD >= 1.12) {
    return landH;
  }

  // Bank curve passes cleanly through y = 0 at bayD ≈ 0.955
  const bankT = smoothstep(0.70, 1.12, bayD);
  const bedNoise = 0.06 * Math.sin(x * 1.1 + z * 0.8) + 0.04 * Math.cos(x * 1.8 - z * 1.3);
  const bedY = -1.06 + bedNoise;

  // Sharper upper bank edge above water, gentler slope underwater
  const shaped = bankT < 0.62 ? bankT * 0.85 : 0.527 + (bankT - 0.62) * 1.245;
  const t = Math.max(0, Math.min(1, shaped));
  return bedY + (landH - bedY) * t;
}

/**
 * Generates a faceted, organic boulder BufferGeometry with deterministic displacement.
 */
export function createRockGeometry(radius, detail, seed, squashY = 0.72, flatBottom = false) {
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position;
  const rand = mulberry32(seed);

  // Randomize 3 facet plane normals for sculpted miniature rock look
  const planes = [];
  for (let i = 0; i < 4; i++) {
    const dir = new THREE.Vector3(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1).normalize();
    planes.push({ dir, cut: radius * (0.68 + rand() * 0.28) });
  }

  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n1 = Math.sin(v.x * 2.4 + seed) * Math.cos(v.y * 2.1 - seed * 0.7) * Math.sin(v.z * 2.3 + seed * 0.3);
    const scale = 1.0 + n1 * 0.16;
    v.multiplyScalar(scale);

    for (const p of planes) {
      const proj = v.dot(p.dir);
      if (proj > p.cut) {
        v.addScaledVector(p.dir, (p.cut - proj) * 0.58);
      }
    }

    v.y *= squashY;
    if (flatBottom && v.y < -radius * squashY * 0.55) {
      v.y = -radius * squashY * 0.55;
    }
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildIsland() {
  const group = new THREE.Group();
  group.name = 'island_root';

  const terrainTex = createTerrainTextures(WORLD_SPAN, getBayDist, getGroundHeight);
  const rockTex = createRockTextures(256);

  // --- 1. Top Surface Polar Grid Mesh (exact organic perimeter + clean normals) ---
  const radialSegs = 48;
  const angularSegs = 128;

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let rIdx = 0; rIdx <= radialSegs; rIdx++) {
    const frac = rIdx / radialSegs;
    // Denser near shoreline/rim for crisp edge silhouette
    const easeFrac = Math.pow(frac, 0.85);
    for (let aIdx = 0; aIdx <= angularSegs; aIdx++) {
      const theta = (aIdx / angularSegs) * Math.PI * 2;
      const maxR = getIslandRadius(theta);
      const r = easeFrac * maxR;
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;
      const y = getGroundHeight(x, z);

      positions.push(x, y, z);
      uvs.push((x / WORLD_SPAN) * 0.5 + 0.5, 1.0 - ((z / WORLD_SPAN) * 0.5 + 0.5));
    }
  }

  const rowLen = angularSegs + 1;
  for (let rIdx = 0; rIdx < radialSegs; rIdx++) {
    for (let aIdx = 0; aIdx < angularSegs; aIdx++) {
      const a = rIdx * rowLen + aIdx;
      const b = a + 1;
      const c = (rIdx + 1) * rowLen + aIdx;
      const d = c + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const topGeo = new THREE.BufferGeometry();
  topGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  topGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  topGeo.setIndex(indices);
  topGeo.computeVertexNormals();

  const topMat = new THREE.MeshStandardMaterial({
    map: terrainTex.map,
    bumpMap: terrainTex.bumpMap,
    bumpScale: 0.045,
    roughness: 0.9,
    metalness: 0.02,
  });

  const topMesh = new THREE.Mesh(topGeo, topMat);
  topMesh.name = 'island_top_terrain';
  topMesh.receiveShadow = true;
  topMesh.castShadow = false;
  group.add(topMesh);

  // --- 2. Outer Diorama Cutaway Rim Wall & Bottom Cap ---
  const wallPositions = [];
  const wallUvs = [];
  const wallIndices = [];

  for (let aIdx = 0; aIdx <= angularSegs; aIdx++) {
    const theta = (aIdx / angularSegs) * Math.PI * 2;
    const maxR = getIslandRadius(theta);
    const x = Math.cos(theta) * maxR;
    const z = Math.sin(theta) * maxR;
    const topY = getGroundHeight(x, z);
    const botY = BASE_BOTTOM_Y;
    const u = (aIdx / angularSegs) * 9.0;

    wallPositions.push(x, topY, z);
    wallUvs.push(u, 1.0);
    wallPositions.push(x, botY, z);
    wallUvs.push(u, 0.0);
  }

  for (let aIdx = 0; aIdx < angularSegs; aIdx++) {
    const i0 = aIdx * 2;
    const i1 = i0 + 1;
    const i2 = i0 + 2;
    const i3 = i0 + 3;
    wallIndices.push(i0, i2, i3);
    wallIndices.push(i0, i3, i1);
  }

  const wallGeo = new THREE.BufferGeometry();
  wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(wallPositions, 3));
  wallGeo.setAttribute('uv', new THREE.Float32BufferAttribute(wallUvs, 2));
  wallGeo.setIndex(wallIndices);
  wallGeo.computeVertexNormals();

  const cliffMat = new THREE.MeshStandardMaterial({
    map: rockTex.map,
    bumpMap: rockTex.bumpMap,
    bumpScale: 0.09,
    color: new THREE.Color('#e6d6c4'),
    roughness: 0.88,
    metalness: 0.02,
  });

  const wallMesh = new THREE.Mesh(wallGeo, cliffMat);
  wallMesh.name = 'island_cutaway_rim';
  wallMesh.castShadow = true;
  wallMesh.receiveShadow = true;
  group.add(wallMesh);

  // Bottom solid cap
  const botPositions = [0, BASE_BOTTOM_Y, 0];
  const botIndices = [];
  for (let aIdx = 0; aIdx <= angularSegs; aIdx++) {
    const theta = (aIdx / angularSegs) * Math.PI * 2;
    const r = getIslandRadius(theta);
    botPositions.push(Math.cos(theta) * r, BASE_BOTTOM_Y, Math.sin(theta) * r);
  }
  for (let aIdx = 1; aIdx <= angularSegs; aIdx++) {
    botIndices.push(0, aIdx, aIdx + 1);
  }
  const botGeo = new THREE.BufferGeometry();
  botGeo.setAttribute('position', new THREE.Float32BufferAttribute(botPositions, 3));
  botGeo.setIndex(botIndices);
  botGeo.computeVertexNormals();

  const botMat = new THREE.MeshStandardMaterial({
    color: '#6b5a4b',
    roughness: 0.96,
    metalness: 0.0,
  });
  const botMesh = new THREE.Mesh(botGeo, botMat);
  botMesh.name = 'island_bottom_cap';
  botMesh.receiveShadow = true;
  group.add(botMesh);

  // --- 3. Sculpted Faceted Cliff Buttress Blocks Around the Land Perimeter ---
  const rand = mulberry32(4242);
  const cliffBlockColors = [0xdfd0be, 0xd4c3ae, 0xe8d8c5, 0xcab9a6, 0xdccbb8];

  const cliffGroup = new THREE.Group();
  cliffGroup.name = 'island_cliff_rocks';

  const cliffCount = 52;
  for (let i = 0; i < cliffCount; i++) {
    const theta = (i / cliffCount) * Math.PI * 2 + (rand() - 0.5) * 0.05;
    const r = getIslandRadius(theta) - 0.12;
    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;
    const h = getGroundHeight(x, z);
    const bayD = getBayDist(x, z);

    // Skip deep water edge of the bay so the translucent resin water cutaway stays crisp
    if (bayD < 0.94) continue;

    const colH = Math.max(1.2, h - BASE_BOTTOM_Y + 0.12);
    const rad = 0.62 + rand() * 0.42;
    const rockGeo = createRockGeometry(rad, 1, 1000 + i * 13, 1.35, false);
    const mat = new THREE.MeshStandardMaterial({
      map: rockTex.map,
      bumpMap: rockTex.bumpMap,
      bumpScale: 0.08,
      color: cliffBlockColors[i % cliffBlockColors.length],
      roughness: 0.87,
      metalness: 0.02,
      flatShading: true,
    });
    const m = new THREE.Mesh(rockGeo, mat);
    m.scale.set(1.0 + rand() * 0.35, colH / (rad * 2.2), 0.78 + rand() * 0.25);
    m.position.set(x * 0.995, BASE_BOTTOM_Y + colH * 0.48, z * 0.995);
    m.rotation.set((rand() - 0.5) * 0.18, -theta + (rand() - 0.5) * 0.4, (rand() - 0.5) * 0.14);
    m.castShadow = true;
    m.receiveShadow = true;
    cliffGroup.add(m);

    // Moss cap on top edge of some front/left cliff blocks
    if (h > 0.7 && rand() > 0.35) {
      const mossGeo = createRockGeometry(rad * 0.76, 1, 2000 + i * 7, 0.38, true);
      const mossMat = new THREE.MeshStandardMaterial({
        color: rand() > 0.4 ? 0x8a9a36 : 0x73852d,
        roughness: 0.94,
        flatShading: true,
      });
      const moss = new THREE.Mesh(mossGeo, mossMat);
      moss.position.set(x * 0.965, h - 0.04, z * 0.965);
      moss.rotation.y = rand() * Math.PI * 2;
      moss.scale.set(1.05, 0.65, 0.85);
      moss.castShadow = true;
      moss.receiveShadow = true;
      cliffGroup.add(moss);
    }
  }
  group.add(cliffGroup);

  // --- 4. Hero Surface Boulders & Shoreline Rocks ---
  const rockPlacements = [
    // Front-left mossy headland (matches prominent boulders in picture)
    { x: -5.3, z: 4.5, r: 0.66, sy: 0.72, c: 0xe6dcd2 },
    { x: -3.2, z: 4.6, r: 0.54, sy: 0.68, c: 0xdbd1c6 },
    { x: -2.5, z: 6.2, r: 0.72, sy: 0.64, c: 0xeadfce },
    { x: -1.4, z: 6.3, r: 0.52, sy: 0.60, c: 0xd0c6ba },
    { x: -6.8, z: 3.1, r: 0.56, sy: 0.68, c: 0xdcd0c4 },
    { x: -7.6, z: 1.6, r: 0.52, sy: 0.66, c: 0xe5d7c8 },
    // Along bank from jetty to right shore
    { x: -0.9, z: 4.8, r: 0.42, sy: 0.62, c: 0xd9cec2 },
    { x: 1.8, z: 2.8, r: 0.48, sy: 0.58, c: 0xe2d8cb },
    { x: 3.4, z: 2.2, r: 0.52, sy: 0.60, c: 0xe8dac8 },
    { x: 4.9, z: 2.0, r: 0.56, sy: 0.62, c: 0xd4c8bc },
    { x: 6.1, z: 1.8, r: 0.58, sy: 0.65, c: 0xe4d7c9 },
    { x: 7.4, z: 1.2, r: 0.54, sy: 0.68, c: 0xd1c5b8 },
    // Mid-yard & behind crane (matches reference)
    { x: 0.45, z: 1.85, r: 0.36, sy: 0.62, c: 0xd8d0c7 },
    { x: -1.7, z: -2.4, r: 0.58, sy: 0.68, c: 0xe0d6c9 },
    { x: -2.9, z: -3.5, r: 0.42, sy: 0.60, c: 0xd3c8bd },
    { x: 0.9, z: -4.2, r: 0.48, sy: 0.62, c: 0xdcd1c4 },
    { x: 6.4, z: -1.9, r: 0.48, sy: 0.64, c: 0xe5d9ca },
  ];

  const bouldersGroup = new THREE.Group();
  bouldersGroup.name = 'island_surface_boulders';

  const boulderGreyColors = [0xb2a89d, 0xa39a90, 0xbcb2a6, 0x999087];
  rockPlacements.forEach((rk, i) => {
    const geo = createRockGeometry(rk.r, 1, 3000 + i * 29, rk.sy, true);
    const mat = new THREE.MeshStandardMaterial({
      bumpMap: rockTex.bumpMap,
      bumpScale: 0.06,
      color: boulderGreyColors[i % boulderGreyColors.length],
      roughness: 0.86,
      metalness: 0.03,
      flatShading: true,
    });
    const m = new THREE.Mesh(geo, mat);
    const y = getGroundHeight(rk.x, rk.z);
    m.position.set(rk.x, y + rk.r * rk.sy * 0.25, rk.z);
    m.rotation.set((rand() - 0.5) * 0.2, rand() * Math.PI * 2, (rand() - 0.5) * 0.2);
    m.castShadow = true;
    m.receiveShadow = true;
    bouldersGroup.add(m);
  });
  group.add(bouldersGroup);

  // --- 5. Submerged Seabed Pebbles & Stones (clearly visible through teal water!) ---
  const pebbleGeo = createRockGeometry(0.32, 1, 4040, 0.50, true);
  const pebbleMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.04,
    flatShading: true,
  });
  const pebbleCount = 95;
  const pebbleInst = new THREE.InstancedMesh(pebbleGeo, pebbleMat, pebbleCount);
  pebbleInst.name = 'seabed_pebbles';
  pebbleInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const pColor = new THREE.Color();
  const pebblePalette = [0x9f9074, 0x82917b, 0xaa9c80, 0x727f6a, 0xb2a58b];
  let placed = 0;
  let guard = 0;
  while (placed < pebbleCount && guard < 1800) {
    guard++;
    const x = (rand() * 2 - 1) * 8.2;
    const z = rand() * 8.4;
    if (Math.hypot(x, z) > getIslandRadius(Math.atan2(z, x)) - 0.35) continue;
    const h = getGroundHeight(x, z);
    if (h > 0.16 || h < -1.18) continue;

    const s = 0.45 + rand() * 1.15;
    dummy.position.set(x, h + 0.02 * s, z);
    dummy.rotation.set((rand() - 0.5) * 0.3, rand() * Math.PI * 2, (rand() - 0.5) * 0.3);
    dummy.scale.set(s * (0.85 + rand() * 0.4), s * (0.55 + rand() * 0.3), s * (0.8 + rand() * 0.4));
    dummy.updateMatrix();
    pebbleInst.setMatrixAt(placed, dummy.matrix);
    pColor.setHex(pebblePalette[placed % pebblePalette.length]);
    pebbleInst.setColorAt(placed, pColor);
    placed++;
  }
  pebbleInst.count = placed;
  pebbleInst.instanceMatrix.needsUpdate = true;
  if (pebbleInst.instanceColor) pebbleInst.instanceColor.needsUpdate = true;
  group.add(pebbleInst);

  // --- 6. Low Leafy Bushes (cabin porch, rocks, yard edges) ---
  const bushSpots = [
    { x: -3.2, z: 2.05, s: 0.92 },
    { x: -5.4, z: 3.9, s: 0.85 },
    { x: -4.1, z: 4.5, s: 0.72 },
    { x: -1.45, z: 0.65, s: 0.82 },
    { x: -2.2, z: -2.0, s: 0.76 },
    { x: -0.9, z: -1.8, s: 0.65 },
    { x: 1.5, z: -3.5, s: 0.78 },
    { x: 6.1, z: 0.85, s: 0.74 },
    { x: -6.8, z: 1.2, s: 0.78 },
    { x: -2.4, z: 5.2, s: 0.72 },
    { x: 2.6, z: 2.4, s: 0.58 },
  ];

  const bushGroup = new THREE.Group();
  bushGroup.name = 'island_bushes';
  const bushLeafGeo = new THREE.DodecahedronGeometry(0.28, 1);
  const bushMatDark = new THREE.MeshStandardMaterial({ color: 0x4f6824, roughness: 0.88, flatShading: true });
  const bushMatLight = new THREE.MeshStandardMaterial({ color: 0x778d31, roughness: 0.86, flatShading: true });

  const swayBushes = [];
  bushSpots.forEach((b, idx) => {
    const cluster = new THREE.Group();
    const y = getGroundHeight(b.x, b.z);
    cluster.position.set(b.x, y, b.z);
    cluster.scale.setScalar(b.s);

    const puffs = 5;
    for (let k = 0; k < puffs; k++) {
      const ang = (k / puffs) * Math.PI * 2 + rand() * 0.4;
      const rad = k === 0 ? 0 : 0.16 + rand() * 0.08;
      const puff = new THREE.Mesh(bushLeafGeo, k % 2 === 0 ? bushMatLight : bushMatDark);
      const ps = 0.78 + rand() * 0.45;
      puff.scale.set(ps, ps * 0.82, ps);
      puff.position.set(Math.cos(ang) * rad, 0.14 + (k === 0 ? 0.14 : 0.04 * rand()), Math.sin(ang) * rad);
      puff.rotation.set(rand(), rand(), rand());
      puff.castShadow = true;
      puff.receiveShadow = true;
      cluster.add(puff);
    }
    bushGroup.add(cluster);
    swayBushes.push({ obj: cluster, phase: idx * 1.13 });
  });
  group.add(bushGroup);

  // --- 7. Grass Tufts & Wildflowers (InstancedMesh, gently rustling with wind!) ---
  const bladeGeo = new THREE.ConeGeometry(0.055, 0.34, 4);
  bladeGeo.translate(0, 0.17, 0);
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.0,
    flatShading: true,
  });

  const grassCount = 460;
  const grassInst = new THREE.InstancedMesh(bladeGeo, grassMat, grassCount);
  grassInst.name = 'grass_tufts';
  grassInst.receiveShadow = true;

  const grassData = [];
  const grassColors = [0x889935, 0x99a63c, 0x6c802b, 0x7b8f30, 0xa8b044];

  let gPlaced = 0;
  guard = 0;
  while (gPlaced < grassCount && guard < 5000) {
    guard++;
    const x = (rand() * 2 - 1) * 8.4;
    const z = (rand() * 2 - 1) * 8.4;
    const ang = Math.atan2(z, x);
    if (Math.hypot(x, z) > getIslandRadius(ang) - 0.45) continue;
    const bayD = getBayDist(x, z);
    if (bayD < 1.07) continue;

    // Exclude cabin footprint, timber frame, gravel yard & main path center
    if (Math.hypot(x + 4.4, z - 0.2) < 2.2) continue;
    if (Math.hypot(x - 3.6, z + 1.1) < 2.6) continue;
    if (Math.hypot(x + 0.5, z + 3.1) < 1.1) continue;
    if (Math.hypot(x - 1.4, z - 0.5) < 2.25) continue;
    if (Math.hypot(x + 1.3, z - 2.4) < 1.1) continue;

    const y = getGroundHeight(x, z);
    const scale = 0.65 + rand() * 0.95;
    const rotY = rand() * Math.PI * 2;
    const tiltX = (rand() - 0.5) * 0.35;
    const tiltZ = (rand() - 0.5) * 0.35;

    dummy.position.set(x, y - 0.02, z);
    dummy.rotation.set(tiltX, rotY, tiltZ);
    dummy.scale.set(scale, scale * (0.8 + rand() * 0.55), scale);
    dummy.updateMatrix();
    grassInst.setMatrixAt(gPlaced, dummy.matrix);

    pColor.setHex(grassColors[Math.floor(rand() * grassColors.length)]);
    grassInst.setColorAt(gPlaced, pColor);

    grassData.push({
      x,
      y: y - 0.02,
      z,
      rotY,
      tiltX,
      tiltZ,
      sx: scale,
      sy: scale * (0.8 + rand() * 0.55),
      phase: x * 0.45 + z * 0.38 + rand() * 0.9,
    });
    gPlaced++;
  }
  grassInst.count = gPlaced;
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  group.add(grassInst);

  // Tiny white & yellow wildflowers sprinkled in the grass
  const flowerGeo = new THREE.DodecahedronGeometry(0.055, 0);
  const flowerMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.85,
  });
  const flowerCount = 95;
  const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
  flowerInst.name = 'wildflowers';
  const flowerColors = [0xfff5db, 0xffe478, 0xfaf2e4, 0xf7cf65];
  let fPlaced = 0;
  for (let i = 0; i < grassData.length && fPlaced < flowerCount; i += 4) {
    const g = grassData[i];
    dummy.position.set(g.x + (rand() - 0.5) * 0.25, g.y + 0.14 * g.sy + 0.04, g.z + (rand() - 0.5) * 0.25);
    dummy.rotation.set(rand(), rand(), rand());
    const fs = 0.75 + rand() * 0.65;
    dummy.scale.set(fs, fs * 0.75, fs);
    dummy.updateMatrix();
    flowerInst.setMatrixAt(fPlaced, dummy.matrix);
    pColor.setHex(flowerColors[Math.floor(rand() * flowerColors.length)]);
    flowerInst.setColorAt(fPlaced, pColor);
    fPlaced++;
  }
  flowerInst.count = fPlaced;
  flowerInst.instanceMatrix.needsUpdate = true;
  if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
  group.add(flowerInst);

  // Pre-allocated object for zero-GC wind animation updates
  const animDummy = new THREE.Object3D();

  function updateWind(time, windStrength) {
    // Wind direction matches smoke drift (+X, -Z)
    const wx = 0.86;
    const wz = -0.5;
    const baseLean = windStrength * 0.26;
    const gustAmp = 0.06 + windStrength * 0.22;
    const speed = 1.6 + windStrength * 3.4;

    for (let i = 0; i < grassData.length; i++) {
      const g = grassData[i];
      const wave = Math.sin(time * speed + g.phase) * 0.5 + Math.sin(time * speed * 1.7 + g.phase * 1.9) * 0.28;
      const sway = baseLean + wave * gustAmp;
      animDummy.position.set(g.x, g.y, g.z);
      animDummy.rotation.set(g.tiltX + sway * wz, g.rotY, g.tiltZ - sway * wx);
      animDummy.scale.set(g.sx, g.sy, g.sx);
      animDummy.updateMatrix();
      grassInst.setMatrixAt(i, animDummy.matrix);
    }
    grassInst.instanceMatrix.needsUpdate = true;

    for (const b of swayBushes) {
      const w = Math.sin(time * (1.3 + windStrength * 2.2) + b.phase);
      b.obj.rotation.z = -(windStrength * 0.05 + w * (0.012 + windStrength * 0.032));
      b.obj.rotation.x = windStrength * 0.025 + Math.cos(time * 1.7 + b.phase) * 0.014 * windStrength;
    }
  }

  return { group, updateWind };
}
