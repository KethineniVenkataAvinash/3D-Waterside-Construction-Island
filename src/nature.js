import * as THREE from 'three';
import { mulberry32, createWoodPlankTextures } from './textures.js';
import { getGroundHeight, WATER_Y } from './terrain.js';

/**
 * Creates a scalloped, gently drooping conifer needle tier BufferGeometry.
 */
function createPineTierGeometry(radius, height, lobes = 9, droop = 0.22, seed = 1) {
  const radSegs = lobes * 4;
  const hSegs = 4;
  const geo = new THREE.ConeGeometry(radius, height, radSegs, hSegs, false);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const t = Math.max(0, Math.min(1, (v.y + height * 0.5) / height)); // 0 bottom, 1 tip
    const ang = Math.atan2(v.z, v.x);
    const r = Math.hypot(v.x, v.z);

    if (r > 0.001 && t < 0.96) {
      const wave = Math.sin(ang * lobes + seed * 2.1) * 0.5 + 0.5;
      const fine = Math.sin(ang * lobes * 2 + seed) * 0.14;
      const flare = 1.0 + (1.0 - t) * (wave * 0.34 + fine);
      v.x *= flare;
      v.z *= flare;
      // Droop scalloped tips downward slightly for charming layered bough look
      v.y -= (1.0 - t) * droop * (0.45 + 0.55 * wave);
    }
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds all 8 stylized layered pine trees positioned around the island.
 */
export function buildPineTrees() {
  const group = new THREE.Group();
  group.name = 'pine_trees';

  const rand = mulberry32(5512);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x624028, roughness: 0.92 });
  const tierColors = [0x465b26, 0x51682a, 0x5f762f, 0x6e8536, 0x7e953c, 0x8ca244];

  const placements = [
    { x: -6.3, z: -2.5, s: 1.34, tiers: 6 }, // Hero big pine back-left behind cabin
    { x: -7.4, z: 0.1, s: 0.88, tiers: 5 },  // Medium-small far-left behind cabin
    { x: -6.35, z: 2.35, s: 0.62, tiers: 4 }, // Baby pine front-left next to firewood
    { x: -3.5, z: -4.6, s: 0.78, tiers: 5 }, // Small pine between cabin and crane
    { x: -2.15, z: -5.65, s: 1.04, tiers: 5 }, // Medium pine behind crane left
    { x: 1.6, z: -5.3, s: 1.14, tiers: 6 },  // Tall pine behind crane/frame gap
    { x: 5.1, z: -4.2, s: 0.74, tiers: 4 },  // Small pine behind timber frame right
    { x: 7.2, z: -0.45, s: 1.08, tiers: 6 }, // Hero right pine beside sawhorse
  ];

  const swayTargets = [];

  placements.forEach((p, idx) => {
    const tree = new THREE.Group();
    const gy = getGroundHeight(p.x, p.z);
    tree.position.set(p.x, gy - 0.06, p.z);
    tree.scale.setScalar(p.s);

    // Tapered trunk
    const trunkH = 1.65;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.22, trunkH, 8), trunkMat);
    trunk.position.y = trunkH * 0.5;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    tree.add(trunk);

    // Swayable canopy pivot above trunk base
    const canopy = new THREE.Group();
    canopy.position.y = 0.72;

    const totalTiers = p.tiers;
    for (let t = 0; t < totalTiers; t++) {
      const f = t / (totalTiers - 1);
      const rad = 1.32 * (1 - f * 0.66) + (rand() - 0.5) * 0.08;
      const h = 1.18 * (1 - f * 0.25);
      const lobes = Math.max(6, 10 - Math.floor(f * 3));
      const geo = createPineTierGeometry(rad, h, lobes, 0.20 * (1 - f * 0.35), idx * 7 + t);

      const cIdx = Math.min(tierColors.length - 1, Math.floor(f * (tierColors.length - 1)) + (idx % 2 === 0 ? 0 : 1));
      const mat = new THREE.MeshStandardMaterial({
        color: tierColors[Math.min(tierColors.length - 1, cIdx)],
        roughness: 0.88,
        metalness: 0.02,
        flatShading: true,
      });

      const tierMesh = new THREE.Mesh(geo, mat);
      tierMesh.position.y = t * 0.58 + 0.55;
      tierMesh.rotation.y = rand() * Math.PI * 2;
      tierMesh.castShadow = true;
      tierMesh.receiveShadow = true;
      canopy.add(tierMesh);
    }

    tree.add(canopy);
    group.add(tree);
    swayTargets.push({ obj: canopy, phase: idx * 0.91 + 0.4, scale: p.s });
  });

  function updateWind(time, windStrength) {
    const baseLeanZ = -windStrength * 0.095;
    const baseLeanX = windStrength * 0.048;
    for (const s of swayTargets) {
      const gust = Math.sin(time * (1.15 + windStrength * 1.9) + s.phase);
      const gust2 = Math.cos(time * (2.1 + windStrength * 2.4) + s.phase * 1.6) * 0.35;
      const amp = 0.012 + windStrength * 0.055;
      s.obj.rotation.z = baseLeanZ + (gust + gust2) * amp;
      s.obj.rotation.x = baseLeanX + gust * amp * 0.42;
    }
  }

  return { group, updateWind };
}

/**
 * Builds the weathered wooden jetty extending into the bay with 4 pilings
 * clearly visible underwater down to the seabed.
 */
export function buildJetty() {
  const group = new THREE.Group();
  group.name = 'wooden_jetty';

  const rootX = -0.15;
  const rootZ = 3.55;
  const yaw = 0.44; // points front-right out into the bay
  group.position.set(rootX, 0, rootZ);
  group.rotation.y = yaw;

  const rand = mulberry32(31415);
  const deckTex = createWoodPlankTextures({
    seed: 51,
    baseRGB: [176, 132, 92],
    darkRGB: [122, 86, 56],
    plankCount: 5,
    size: 256,
  });
  const plankMat = new THREE.MeshStandardMaterial({
    map: deckTex.map,
    bumpMap: deckTex.bumpMap,
    bumpScale: 0.04,
    roughness: 0.86,
    metalness: 0.02,
  });
  const postMat = new THREE.MeshStandardMaterial({
    color: 0x8b6241,
    roughness: 0.89,
  });
  const ropeMat = new THREE.MeshStandardMaterial({
    color: 0xc2aa82,
    roughness: 0.94,
  });

  const deckY = 1.04;
  const width = 1.48;
  const length = 2.52;

  // Support side stringers & cross beams
  for (const sx of [-width * 0.38, width * 0.38]) {
    const str = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, length + 0.1), postMat);
    str.position.set(sx, deckY - 0.12, length * 0.5);
    str.castShadow = true;
    str.receiveShadow = true;
    group.add(str);
  }

  // Individual weathered deck planks with gentle gap & tone jitter
  const plankCount = 10;
  const plankD = length / plankCount;
  for (let i = 0; i < plankCount; i++) {
    const pz = (i + 0.5) * plankD;
    const pMat = plankMat.clone();
    const tint = 0.90 + rand() * 0.18;
    pMat.color.setRGB(tint, tint * 0.96, tint * 0.92);
    const plank = new THREE.Mesh(
      new THREE.BoxGeometry(width + (rand() - 0.5) * 0.04, 0.085, plankD - 0.032),
      pMat
    );
    plank.position.set((rand() - 0.5) * 0.025, deckY + (rand() - 0.5) * 0.012, pz);
    plank.rotation.y = (rand() - 0.5) * 0.02;
    plank.castShadow = true;
    plank.receiveShadow = true;
    group.add(plank);
  }

  // Gentle approach plank connecting bank path smoothly onto deck
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(width * 0.88, 0.09, 0.65), plankMat);
  ramp.position.set(0, deckY - 0.07, -0.22);
  ramp.rotation.x = -0.22;
  ramp.receiveShadow = true;
  group.add(ramp);

  // 4 stout cylindrical pilings extending deep underwater into seabed!
  const pilingCoords = [
    [-width * 0.44, 0.34, false], // back-left (bank)
    [width * 0.44, 0.34, false],  // back-right (bank)
    [-width * 0.44, length - 0.24, true], // front-left (water)
    [width * 0.44, length - 0.24, true],  // front-right (water, rope tie-off!)
  ];

  const pilingTops = [];
  let ropeAnchorLocal = new THREE.Vector3();

  pilingCoords.forEach(([px, pz, inWater], idx) => {
    const topY = inWater ? 1.42 : 1.36;
    const botY = inWater ? -1.32 : 0.05;
    const h = topY - botY;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.125, h, 10), postMat);
    post.position.set(px, botY + h * 0.5, pz);
    post.castShadow = true;
    post.receiveShadow = true;
    group.add(post);

    // Subtle wrapped mooring rope coil on front-right piling
    if (idx === 3) {
      for (let c = 0; c < 3; c++) {
        const coil = new THREE.Mesh(new THREE.TorusGeometry(0.126, 0.022, 6, 14), ropeMat);
        coil.rotation.x = Math.PI * 0.5;
        coil.position.set(px, 1.18 + c * 0.038, pz);
        group.add(coil);
      }
      ropeAnchorLocal.set(px + 0.12, 1.20, pz);
    }

    if (inWater) {
      const marker = new THREE.Object3D();
      marker.position.set(px, 0, pz);
      group.add(marker);
      pilingTops.push(marker);
    }
  });

  const ropeAnchorObj = new THREE.Object3D();
  ropeAnchorObj.position.copy(ropeAnchorLocal);
  group.add(ropeAnchorObj);

  group.updateMatrixWorld(true);

  const pilingAWorld = new THREE.Vector3();
  const pilingBWorld = new THREE.Vector3();
  pilingTops[0].getWorldPosition(pilingAWorld);
  pilingTops[1].getWorldPosition(pilingBWorld);

  function getRopeAnchorWorld(out = new THREE.Vector3()) {
    group.updateMatrixWorld(true);
    return ropeAnchorObj.getWorldPosition(out);
  }

  return { group, pilingAWorld, pilingBWorld, getRopeAnchorWorld };
}

/**
 * Generates a curved hollow clinker rowboat hull (closed-thickness shell).
 */
function createBoatHullGeometry(len = 2.08, maxBeam = 0.92, depth = 0.44, thickness = 0.055) {
  const stations = 22;
  const profileSegs = 12;

  const positions = [];
  const uvs = [];
  const indices = [];

  // Build both outer and inner shells for crisp solid rim thickness
  function sampleHullPoint(u, v, isInner) {
    // u in [0..1] from bow (-X) to stern (+X)
    const x = (u - 0.5) * len;
    // Pointed bow, fuller midships, gently rounded narrow stern
    const bowShape = Math.sin(Math.pow(u, 0.72) * Math.PI);
    const beam = maxBeam * 0.5 * Math.pow(Math.max(0.0, bowShape), 0.78);
    // Slight classic sheer curve (bow & stern curl upward gracefully!)
    const sheer = Math.pow((u - 0.5) * 2, 2) * 0.14;
    const keelLift = Math.pow((u - 0.5) * 2, 4) * 0.12;

    const wall = isInner ? Math.max(0, beam - thickness) : beam;
    const floorLift = isInner ? thickness * 0.9 : 0;

    // v in [-1..1] across hull cross-section from port gunwale -> keel -> starboard gunwale
    const z = v * wall;
    const cross = Math.pow(Math.abs(v), 1.75);
    const y = -depth * 0.52 + keelLift + floorLift + (depth + sheer - floorLift * 0.4) * cross;
    return [x, y, z];
  }

  // Outer surface (offset 0)
  for (let i = 0; i <= stations; i++) {
    const u = i / stations;
    for (let j = 0; j <= profileSegs; j++) {
      const v = (j / profileSegs) * 2 - 1;
      const [x, y, z] = sampleHullPoint(u, v, false);
      positions.push(x, y, z);
      uvs.push(u * 2.0, (v + 1) * 0.5);
    }
  }
  const stride = profileSegs + 1;
  for (let i = 0; i < stations; i++) {
    for (let j = 0; j < profileSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, d, c);
      indices.push(a, c, b);
    }
  }

  // Inner surface (separate vertex range for distinct smooth normals & warm inner wood material)
  const innerOffset = positions.length / 3;
  for (let i = 0; i <= stations; i++) {
    const u = i / stations;
    for (let j = 0; j <= profileSegs; j++) {
      const v = (j / profileSegs) * 2 - 1;
      const [x, y, z] = sampleHullPoint(u, v, true);
      positions.push(x, y, z);
      uvs.push(u * 2.0, (v + 1) * 0.5);
    }
  }
  const innerIndices = [];
  for (let i = 0; i < stations; i++) {
    for (let j = 0; j < profileSegs; j++) {
      const a = innerOffset + i * stride + j;
      const b = innerOffset + (i + 1) * stride + j;
      const c = innerOffset + (i + 1) * stride + (j + 1);
      const d = innerOffset + i * stride + (j + 1);
      innerIndices.push(a, b, c);
      innerIndices.push(a, c, d);
    }
  }

  // Gunwale rails
  const portPts = [];
  const starPts = [];
  for (let i = 0; i <= stations; i++) {
    const u = i / stations;
    const pOut = sampleHullPoint(u, -1, false);
    const sOut = sampleHullPoint(u, 1, false);
    portPts.push(new THREE.Vector3(pOut[0], pOut[1], pOut[2]));
    starPts.push(new THREE.Vector3(sOut[0], sOut[1], sOut[2]));
  }

  const outerGeo = new THREE.BufferGeometry();
  outerGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions.slice(0, innerOffset * 3), 3));
  outerGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs.slice(0, innerOffset * 2), 2));
  outerGeo.setIndex(indices);
  outerGeo.computeVertexNormals();

  const innerPosOnly = positions.slice(innerOffset * 3);
  const innerUvOnly = uvs.slice(innerOffset * 2);
  const shiftedInnerIdx = innerIndices.map((idx) => idx - innerOffset);
  const innerGeo = new THREE.BufferGeometry();
  innerGeo.setAttribute('position', new THREE.Float32BufferAttribute(innerPosOnly, 3));
  innerGeo.setAttribute('uv', new THREE.Float32BufferAttribute(innerUvOnly, 2));
  innerGeo.setIndex(shiftedInnerIdx);
  innerGeo.computeVertexNormals();

  return { outerGeo, innerGeo, portPts, starPts };
}

/**
 * Builds the gently bobbing wooden rowboat with benches, oars, and a live
 * sagging mooring rope anchored to the jetty's front-right piling.
 */
export function buildRowboat(jettyAnchorWorld) {
  const group = new THREE.Group();
  group.name = 'rowboat_and_rope';

  const boat = new THREE.Group();
  boat.name = 'rowboat';
  const basePos = new THREE.Vector3(3.68, WATER_Y + 0.08, 5.55);
  const baseYaw = -0.26;
  boat.position.copy(basePos);
  boat.rotation.y = baseYaw;

  const outerMat = new THREE.MeshStandardMaterial({
    color: 0xb97b45,
    roughness: 0.72,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const innerMat = new THREE.MeshStandardMaterial({
    color: 0xe2bc86,
    roughness: 0.78,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x7e4d26,
    roughness: 0.68,
  });

  const { outerGeo, innerGeo, portPts, starPts } = createBoatHullGeometry(2.08, 0.94, 0.46, 0.055);
  const outerHull = new THREE.Mesh(outerGeo, outerMat);
  outerHull.castShadow = true;
  outerHull.receiveShadow = true;
  boat.add(outerHull);

  const innerHull = new THREE.Mesh(innerGeo, innerMat);
  innerHull.receiveShadow = true;
  boat.add(innerHull);

  // Curved wooden gunwale rails
  const portCurve = new THREE.CatmullRomCurve3(portPts);
  const starCurve = new THREE.CatmullRomCurve3(starPts);
  const portRail = new THREE.Mesh(new THREE.TubeGeometry(portCurve, 24, 0.036, 7, false), trimMat);
  const starRail = new THREE.Mesh(new THREE.TubeGeometry(starCurve, 24, 0.036, 7, false), trimMat);
  portRail.castShadow = true;
  starRail.castShadow = true;
  boat.add(portRail, starRail);

  // Wooden bench thwarts
  const thwartMid = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.045, 0.80), innerMat);
  thwartMid.position.set(0.02, 0.08, 0);
  thwartMid.castShadow = true;
  thwartMid.receiveShadow = true;
  boat.add(thwartMid);

  const thwartStern = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.045, 0.56), innerMat);
  thwartStern.position.set(0.58, 0.12, 0);
  thwartStern.castShadow = true;
  boat.add(thwartStern);

  // Floor grating slats inside bottom
  for (const fz of [-0.14, 0, 0.14]) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.025, 0.08), trimMat);
    slat.position.set(0.05, -0.15, fz);
    boat.add(slat);
  }

  // Pair of sculpted wooden oars resting across thwarts
  function createOar() {
    const og = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.022, 1.38, 8), trimMat);
    shaft.rotation.z = Math.PI * 0.5;
    shaft.castShadow = true;
    og.add(shaft);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.026, 0.13), outerMat);
    blade.position.set(0.76, 0, 0);
    blade.castShadow = true;
    og.add(blade);
    return og;
  }

  const oar1 = createOar();
  oar1.position.set(0.45, 0.19, 0.18);
  oar1.rotation.set(0.05, -0.16, 0.12);
  boat.add(oar1);

  const oar2 = createOar();
  oar2.position.set(0.38, 0.21, -0.22);
  oar2.rotation.set(-0.04, 0.24, 0.14);
  boat.add(oar2);

  // Bow brass mooring ring
  const bowRing = new THREE.Object3D();
  bowRing.position.set(-1.02, 0.24, 0);
  boat.add(bowRing);

  const ringMesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.048, 0.012, 6, 12),
    new THREE.MeshStandardMaterial({ color: 0xb89652, metalness: 0.72, roughness: 0.35 })
  );
  ringMesh.position.copy(bowRing.position);
  boat.add(ringMesh);

  group.add(boat);

  // --- Dynamic Sagging 3D Mooring Rope (zero-GC vertex update per frame!) ---
  const ropeSegs = 16;
  const ropeRadSegs = 6;
  const ropeRadius = 0.021;
  const vertCount = (ropeSegs + 1) * (ropeRadSegs + 1);
  const ropePositions = new Float32Array(vertCount * 3);
  const ropeIndices = [];

  for (let i = 0; i < ropeSegs; i++) {
    for (let j = 0; j < ropeRadSegs; j++) {
      const a = i * (ropeRadSegs + 1) + j;
      const b = (i + 1) * (ropeRadSegs + 1) + j;
      const c = (i + 1) * (ropeRadSegs + 1) + (j + 1);
      const d = i * (ropeRadSegs + 1) + (j + 1);
      ropeIndices.push(a, b, c);
      ropeIndices.push(a, c, d);
    }
  }

  const ropeGeo = new THREE.BufferGeometry();
  ropeGeo.setAttribute('position', new THREE.BufferAttribute(ropePositions, 3));
  ropeGeo.setIndex(ropeIndices);

  const ropeMat = new THREE.MeshStandardMaterial({
    color: 0xc8b28a,
    roughness: 0.94,
  });
  const ropeMesh = new THREE.Mesh(ropeGeo, ropeMat);
  ropeMesh.name = 'mooring_rope';
  ropeMesh.castShadow = true;
  group.add(ropeMesh);

  const pA = jettyAnchorWorld.clone();
  const pB = new THREE.Vector3();
  const pCenter = new THREE.Vector3();
  const pNext = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const upRef = new THREE.Vector3(0, 1, 0);
  const normal = new THREE.Vector3();
  const binormal = new THREE.Vector3();

  function sampleRope(t, windStrength, time, out) {
    out.lerpVectors(pA, pB, t);
    // Natural catenary sag (tightens slightly when boat drifts downwind)
    const sag = (0.28 - windStrength * 0.08) * 4 * t * (1 - t);
    out.y -= sag;
    out.z += Math.sin(time * 1.9 + t * Math.PI) * (0.015 + windStrength * 0.025) * 4 * t * (1 - t);
    return out;
  }

  function updateRope(time, windStrength) {
    boat.updateMatrixWorld(true);
    bowRing.getWorldPosition(pB);

    const attr = ropeGeo.attributes.position;
    for (let i = 0; i <= ropeSegs; i++) {
      const t = i / ropeSegs;
      sampleRope(t, windStrength, time, pCenter);
      sampleRope(Math.min(1, t + 0.02), windStrength, time, pNext);
      if (i === ropeSegs) {
        sampleRope(t - 0.02, windStrength, time, tangent);
        tangent.subVectors(pCenter, tangent).normalize();
      } else {
        tangent.subVectors(pNext, pCenter).normalize();
      }

      if (Math.abs(tangent.dot(upRef)) > 0.95) {
        normal.set(1, 0, 0);
      } else {
        normal.crossVectors(tangent, upRef).normalize();
      }
      binormal.crossVectors(tangent, normal).normalize();

      for (let j = 0; j <= ropeRadSegs; j++) {
        const ang = (j / ropeRadSegs) * Math.PI * 2;
        const ca = Math.cos(ang) * ropeRadius;
        const sa = Math.sin(ang) * ropeRadius;
        const idx = i * (ropeRadSegs + 1) + j;
        attr.setXYZ(
          idx,
          pCenter.x + normal.x * ca + binormal.x * sa,
          pCenter.y + normal.y * ca + binormal.y * sa,
          pCenter.z + normal.z * ca + binormal.z * sa
        );
      }
    }
    attr.needsUpdate = true;
    ropeGeo.computeVertexNormals();
  }

  updateRope(0, 0.42);

  function update(time, windStrength) {
    // Buoyant bobbing + gentle wave rocking + downwind slight drift
    const freq = 1.2 + windStrength * 1.1;
    const amp = 0.032 + windStrength * 0.038;
    boat.position.x = basePos.x + windStrength * 0.22 + Math.sin(time * 0.65) * 0.04;
    boat.position.z = basePos.z - windStrength * 0.08 + Math.cos(time * 0.55) * 0.035;
    boat.position.y = basePos.y + Math.sin(time * freq) * amp;

    boat.rotation.x = Math.sin(time * (freq * 1.12) + 0.5) * (0.032 + windStrength * 0.042);
    boat.rotation.z = Math.cos(time * (freq * 0.88)) * (0.04 + windStrength * 0.055);
    boat.rotation.y = baseYaw + windStrength * 0.14 + Math.sin(time * 0.52) * (0.03 + windStrength * 0.05);

    updateRope(time, windStrength);
  }

  return { group, boat, update };
}
