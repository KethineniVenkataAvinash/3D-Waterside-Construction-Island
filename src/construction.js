import * as THREE from 'three';
import {
  mulberry32,
  createCraneYellowTexture,
  createWoodPlankTextures,
  createStoneWallTextures,
} from './textures.js';
import { getGroundHeight } from './terrain.js';

/** Helper to place a cylindrical/box strut directly between two 3D points. */
function makeStrut(p1, p2, thickness, material) {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = dir.length();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(thickness, len, thickness), material);
  mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function makeCable(p1, p2, radius, material) {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = dir.length();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 6), material);
  mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

export function buildConstruction() {
  const group = new THREE.Group();
  group.name = 'construction_root';

  const rand = mulberry32(90210);

  // Shared materials
  const yellowTex = createCraneYellowTexture(256);
  const craneYellowMat = new THREE.MeshStandardMaterial({
    map: yellowTex,
    color: 0xffffff,
    roughness: 0.42,
    metalness: 0.25,
  });

  const craneDarkYellowMat = new THREE.MeshStandardMaterial({
    color: 0xd99b10,
    roughness: 0.46,
    metalness: 0.34,
  });

  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0xa69d94,
    roughness: 0.92,
    metalness: 0.02,
  });

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x3b3a3d,
    roughness: 0.45,
    metalness: 0.72,
  });

  const cabGlassMat = new THREE.MeshStandardMaterial({
    color: 0x26323a,
    roughness: 0.16,
    metalness: 0.55,
  });

  const pineTex = createWoodPlankTextures({
    seed: 77,
    baseRGB: [224, 178, 122],
    darkRGB: [184, 134, 82],
    plankCount: 6,
    size: 256,
  });
  const timberMat = new THREE.MeshStandardMaterial({
    map: pineTex.map,
    bumpMap: pineTex.bumpMap,
    bumpScale: 0.025,
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.02,
  });

  const timberDarkMat = new THREE.MeshStandardMaterial({
    color: 0xd0a068,
    roughness: 0.82,
    metalness: 0.02,
  });

  const strapMat = new THREE.MeshStandardMaterial({
    color: 0x3d3834,
    roughness: 0.55,
    metalness: 0.65,
  });

  const stoneTex = createStoneWallTextures({
    seed: 88,
    size: 512,
    rows: 6,
    cols: 6,
    baseLum: 146,
    mortarRGB: [84, 78, 72],
    warmth: 10,
  });

  // ============================================================================
  // 1. YELLOW TOWER CRANE
  // ============================================================================
  const craneX = -0.5;
  const craneZ = -3.1;
  const frameX = 3.6;
  const frameZ = -1.1;

  const dxCF = frameX - craneX;
  const dzCF = frameZ - craneZ;
  const trolleyDist = Math.hypot(dxCF, dzCF); // ~4.5618 units -> dead center over frame!
  const craneYaw = -Math.atan2(dzCF, dxCF); // ~ -0.4538 rad

  const crane = new THREE.Group();
  crane.name = 'tower_crane';
  const craneGroundY = getGroundHeight(craneX, craneZ);
  crane.position.set(craneX, craneGroundY - 0.04, craneZ);
  crane.rotation.y = craneYaw;

  // Stepped concrete foundation pad
  const padBase = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.34, 1.78), concreteMat);
  padBase.position.y = 0.17;
  padBase.castShadow = true;
  padBase.receiveShadow = true;
  crane.add(padBase);

  const padTop = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.24, 1.24), concreteMat);
  padTop.position.y = 0.44;
  padTop.castShadow = true;
  padTop.receiveShadow = true;
  crane.add(padTop);

  // Steel anchor base collar
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.12, 0.92), steelMat);
  collar.position.y = 0.59;
  collar.castShadow = true;
  crane.add(collar);

  // Square Lattice Mast (9 bays)
  const mastBaseY = 0.62;
  const bayH = 0.64;
  const bays = 9;
  const mastH = bayH * bays;
  const halfW = 0.36;
  const chordT = 0.088;
  const braceT = 0.05;

  const mastCorners = [
    [-halfW, -halfW],
    [halfW, -halfW],
    [halfW, halfW],
    [-halfW, halfW],
  ];

  // 4 vertical corner chords
  for (const [cx, cz] of mastCorners) {
    const chord = new THREE.Mesh(new THREE.BoxGeometry(chordT, mastH, chordT), craneYellowMat);
    chord.position.set(cx, mastBaseY + mastH * 0.5, cz);
    chord.castShadow = true;
    chord.receiveShadow = true;
    crane.add(chord);
  }

  // Horizontal rings + X-bracing on all 4 sides of each bay
  for (let b = 0; b < bays; b++) {
    const y0 = mastBaseY + b * bayH;
    const y1 = y0 + bayH;

    for (let s = 0; s < 4; s++) {
      const [ax, az] = mastCorners[s];
      const [bx, bz] = mastCorners[(s + 1) % 4];
      const p0a = new THREE.Vector3(ax, y0, az);
      const p0b = new THREE.Vector3(bx, y0, bz);
      const p1a = new THREE.Vector3(ax, y1, az);
      const p1b = new THREE.Vector3(bx, y1, bz);

      // Top horizontal rung
      crane.add(makeStrut(p1a, p1b, braceT * 1.05, craneYellowMat));
      // Alternating diagonal truss bars (clean industrial look)
      if (b % 2 === 0) {
        crane.add(makeStrut(p0a, p1b, braceT, craneYellowMat));
        crane.add(makeStrut(p0b, p1a, braceT * 0.85, craneDarkYellowMat));
      } else {
        crane.add(makeStrut(p0b, p1a, braceT, craneYellowMat));
        crane.add(makeStrut(p0a, p1b, braceT * 0.85, craneDarkYellowMat));
      }
    }
  }

  const slewY = mastBaseY + mastH; // ~6.38 local (~7.80 world)

  // Slewing turntable platform & housing
  const slewPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.58, 0.18, 16), steelMat);
  slewPlate.position.y = slewY + 0.09;
  slewPlate.castShadow = true;
  crane.add(slewPlate);

  const hubBox = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.72, 0.94), craneYellowMat);
  hubBox.position.y = slewY + 0.54;
  hubBox.castShadow = true;
  hubBox.receiveShadow = true;
  crane.add(hubBox);

  // Operator Cab (mounted forward-right on slewing head)
  const cab = new THREE.Group();
  cab.position.set(0.58, slewY + 0.34, 0.56);

  const cabLower = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.34, 0.58), craneYellowMat);
  cabLower.position.y = -0.18;
  cabLower.castShadow = true;
  cab.add(cabLower);

  const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.44, 0.54), cabGlassMat);
  cabGlass.position.set(0.02, 0.20, 0.0);
  cabGlass.castShadow = true;
  cab.add(cabGlass);

  // Window mullions on cab
  const cabPillar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.46, 0.58), craneYellowMat);
  cabPillar.position.set(-0.32, 0.20, 0);
  cab.add(cabPillar);

  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.09, 0.64), craneYellowMat);
  cabRoof.position.set(0.02, 0.45, 0);
  cabRoof.castShadow = true;
  cab.add(cabRoof);

  crane.add(cab);

  // A-Frame Cathead Tower Apex
  const apexY = slewY + 2.38;
  const apexPt = new THREE.Vector3(0, apexY, 0);
  const legSpreadX = 0.38;
  const legSpreadZ = 0.36;
  const apexBaseY = slewY + 0.88;
  const legPts = [
    new THREE.Vector3(-legSpreadX, apexBaseY, -legSpreadZ),
    new THREE.Vector3(legSpreadX, apexBaseY, -legSpreadZ),
    new THREE.Vector3(legSpreadX, apexBaseY, legSpreadZ),
    new THREE.Vector3(-legSpreadX, apexBaseY, legSpreadZ),
  ];
  for (const lp of legPts) {
    crane.add(makeStrut(lp, apexPt, 0.085, craneYellowMat));
  }
  // Crossbar mid-way up cathead
  crane.add(
    makeStrut(
      new THREE.Vector3(-0.2, slewY + 1.62, -0.18),
      new THREE.Vector3(-0.2, slewY + 1.62, 0.18),
      0.06,
      craneYellowMat
    )
  );
  // Apex beacon cap
  const apexCap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.24), craneDarkYellowMat);
  apexCap.position.copy(apexPt);
  apexCap.castShadow = true;
  crane.add(apexCap);

  // --- Main Triangular Lattice Jib (+X) ---
  const jibY = slewY + 0.84;
  const jibH = 0.62;
  const jibHalfW = 0.34;
  const jibLen = 6.2;
  const jibSegs = 9;
  const segLen = jibLen / jibSegs;

  // Lower chords & upper ridge chord
  crane.add(makeStrut(new THREE.Vector3(0.2, jibY, -jibHalfW), new THREE.Vector3(jibLen, jibY, -jibHalfW * 0.55), 0.075, craneYellowMat));
  crane.add(makeStrut(new THREE.Vector3(0.2, jibY, jibHalfW), new THREE.Vector3(jibLen, jibY, jibHalfW * 0.55), 0.075, craneYellowMat));
  crane.add(makeStrut(new THREE.Vector3(0.2, jibY + jibH, 0), new THREE.Vector3(jibLen, jibY + jibH * 0.65, 0), 0.078, craneYellowMat));

  for (let i = 0; i < jibSegs; i++) {
    const t0 = i / jibSegs;
    const t1 = (i + 1) / jibSegs;
    const x0 = 0.2 + i * segLen;
    const x1 = 0.2 + (i + 1) * segLen;
    const hw0 = jibHalfW * (1 - t0 * 0.45);
    const hw1 = jibHalfW * (1 - t1 * 0.45);
    const yTop0 = jibY + jibH * (1 - t0 * 0.35);
    const yTop1 = jibY + jibH * (1 - t1 * 0.35);

    const bL0 = new THREE.Vector3(x0, jibY, -hw0);
    const bR0 = new THREE.Vector3(x0, jibY, hw0);
    const bL1 = new THREE.Vector3(x1, jibY, -hw1);
    const bR1 = new THREE.Vector3(x1, jibY, hw1);
    const top0 = new THREE.Vector3(x0, yTop0, 0);
    const top1 = new THREE.Vector3(x1, yTop1, 0);

    // Bottom cross rung
    crane.add(makeStrut(bL1, bR1, 0.045, craneDarkYellowMat));
    // Side triangular web diagonals
    if (i % 2 === 0) {
      crane.add(makeStrut(bL0, top1, 0.048, craneYellowMat));
      crane.add(makeStrut(bR0, top1, 0.048, craneYellowMat));
    } else {
      crane.add(makeStrut(top0, bL1, 0.048, craneYellowMat));
      crane.add(makeStrut(top0, bR1, 0.048, craneYellowMat));
    }
    crane.add(makeStrut(bL1, top1, 0.042, craneDarkYellowMat));
    crane.add(makeStrut(bR1, top1, 0.042, craneDarkYellowMat));
  }

  // --- Counter-Jib (-X) & 3 Concrete Counterweight Blocks ---
  const cjLen = 2.45;
  for (const s of [-1, 1]) {
    crane.add(
      makeStrut(
        new THREE.Vector3(-0.2, jibY, s * 0.34),
        new THREE.Vector3(-cjLen, jibY, s * 0.34),
        0.085,
        craneYellowMat
      )
    );
    crane.add(
      makeStrut(
        new THREE.Vector3(-0.2, jibY + 0.14, s * 0.34),
        new THREE.Vector3(-cjLen, jibY + 0.14, s * 0.34),
        0.05,
        craneDarkYellowMat
      )
    );
  }
  crane.add(
    makeStrut(
      new THREE.Vector3(-cjLen, jibY, -0.34),
      new THREE.Vector3(-cjLen, jibY, 0.34),
      0.08,
      craneYellowMat
    )
  );

  // 3 stacked grey concrete ballast blocks
  for (let w = 0; w < 3; w++) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.68, 0.92), concreteMat);
    slab.position.set(-cjLen + 0.38 + w * 0.37, jibY - 0.14, 0);
    slab.castShadow = true;
    slab.receiveShadow = true;
    crane.add(slab);
  }

  // Tension stay rods from cathead apex to main jib and counter-jib
  const stayMat = new THREE.MeshStandardMaterial({ color: 0x56524e, roughness: 0.45, metalness: 0.8 });
  crane.add(makeCable(apexPt, new THREE.Vector3(-cjLen + 0.12, jibY + 0.12, -0.26), 0.022, stayMat));
  crane.add(makeCable(apexPt, new THREE.Vector3(-cjLen + 0.12, jibY + 0.12, 0.26), 0.022, stayMat));
  crane.add(makeCable(apexPt, new THREE.Vector3(4.35, jibY + jibH * 0.72, 0), 0.024, stayMat));
  crane.add(makeCable(apexPt, new THREE.Vector3(2.35, jibY + jibH * 0.82, 0), 0.02, stayMat));

  // --- Trolley & Suspended Load Beam (animated pendulum!) ---
  const trolley = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.56), steelMat);
  trolley.position.set(trolleyDist, jibY - 0.09, 0);
  trolley.castShadow = true;
  crane.add(trolley);

  // Pivot right beneath the trolley so cables + hook + load swing physically together!
  const pendulumPivot = new THREE.Group();
  pendulumPivot.name = 'crane_load_pendulum';
  pendulumPivot.position.set(trolleyDist, jibY - 0.18, 0);

  // Drop distance so the suspended beam hovers ~0.85 above the timber frame ridge peak
  const hookDrop = 1.62;
  pendulumPivot.add(makeCable(new THREE.Vector3(-0.08, 0, 0), new THREE.Vector3(-0.08, -hookDrop, 0), 0.018, steelMat));
  pendulumPivot.add(makeCable(new THREE.Vector3(0.08, 0, 0), new THREE.Vector3(0.08, -hookDrop, 0), 0.018, steelMat));

  // Yellow pulley hook block
  const hookBlock = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.22), craneYellowMat);
  hookBlock.position.set(0, -hookDrop - 0.1, 0);
  hookBlock.castShadow = true;
  pendulumPivot.add(hookBlock);

  const sheave = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.26, 12), steelMat);
  sheave.rotation.x = Math.PI * 0.5;
  sheave.position.set(0, -hookDrop - 0.06, 0);
  pendulumPivot.add(sheave);

  // Forged steel hook
  const hookRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.032, 8, 14, Math.PI * 1.45), steelMat);
  hookRing.position.set(0, -hookDrop - 0.36, 0);
  hookRing.rotation.z = Math.PI * 0.85;
  pendulumPivot.add(hookRing);

  // Sub-group rotated slightly to align parallel with the timber frame ridge below!
  const loadWrap = new THREE.Group();
  const frameYaw = -0.32;
  loadWrap.rotation.y = frameYaw - craneYaw;
  const beamY = -hookDrop - 1.32;

  // Angled steel rigging slings from hook down to load beam straps
  const hookAttach = new THREE.Vector3(0, -hookDrop - 0.42, 0);
  loadWrap.add(makeCable(hookAttach, new THREE.Vector3(-0.88, beamY + 0.14, 0), 0.016, steelMat));
  loadWrap.add(makeCable(hookAttach, new THREE.Vector3(0.88, beamY + 0.14, 0), 0.016, steelMat));

  // Strapped double timber beam load
  const beamLen = 2.75;
  for (const bz of [-0.085, 0.085]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(beamLen, 0.20, 0.15), timberMat);
    b.position.set(0, beamY, bz);
    b.castShadow = true;
    b.receiveShadow = true;
    loadWrap.add(b);
  }
  for (const sx of [-0.88, 0.88]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.25, 0.35), strapMat);
    strap.position.set(sx, beamY, 0);
    loadWrap.add(strap);
  }

  pendulumPivot.add(loadWrap);
  crane.add(pendulumPivot);
  group.add(crane);

  // ============================================================================
  // 2. HALF-BUILT TIMBER FRAME HOUSE
  // ============================================================================
  const frame = new THREE.Group();
  frame.name = 'timber_frame_house';
  const frameGroundY = getGroundHeight(frameX, frameZ);
  frame.position.set(frameX, frameGroundY - 0.04, frameZ);
  frame.rotation.y = frameYaw;

  const fW = 3.95; // long axis (X)
  const fD = 2.95; // gable width (Z)
  const foundH = 0.44;
  const wallH = 1.62;
  const wallThick = 0.28;

  // Cobblestone foundation perimeter walls
  const foundMat = new THREE.MeshStandardMaterial({
    map: stoneTex.map,
    bumpMap: stoneTex.bumpMap,
    bumpScale: 0.085,
    roughness: 0.92,
  });

  const makeWallSeg = (w, h, d, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), foundMat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };
  frame.add(makeWallSeg(fW, foundH, wallThick, 0, foundH * 0.5, fD * 0.5 - wallThick * 0.5));
  frame.add(makeWallSeg(fW, foundH, wallThick, 0, foundH * 0.5, -fD * 0.5 + wallThick * 0.5));
  frame.add(makeWallSeg(wallThick, foundH, fD - wallThick * 2, -fW * 0.5 + wallThick * 0.5, foundH * 0.5, 0));
  frame.add(makeWallSeg(wallThick, foundH, fD - wallThick * 2, fW * 0.5 - wallThick * 0.5, foundH * 0.5, 0));

  // Decorative protruding cobblestone cap blocks around foundation perimeter for chunky miniature look
  const cobGeo = new THREE.BoxGeometry(0.32, 0.20, 0.30);
  const cobMatA = new THREE.MeshStandardMaterial({ color: 0xa49c93, roughness: 0.92 });
  const cobMatB = new THREE.MeshStandardMaterial({ color: 0x8d857d, roughness: 0.92 });
  for (let i = 0; i < 11; i++) {
    const x = -fW * 0.45 + (i / 10) * fW * 0.9;
    for (const sz of [-1, 1]) {
      const c = new THREE.Mesh(cobGeo, (i + (sz > 0 ? 1 : 0)) % 2 === 0 ? cobMatA : cobMatB);
      c.scale.set(0.95 + rand() * 0.16, 0.9 + rand() * 0.18, 0.96);
      c.position.set(x, foundH - 0.1, sz * (fD * 0.5 - 0.13));
      c.castShadow = true;
      c.receiveShadow = true;
      frame.add(c);
    }
  }
  for (let i = 0; i < 7; i++) {
    const z = -fD * 0.4 + (i / 6) * fD * 0.8;
    for (const sx of [-1, 1]) {
      const c = new THREE.Mesh(cobGeo, (i + (sx > 0 ? 1 : 0)) % 2 === 0 ? cobMatB : cobMatA);
      c.scale.set(0.96, 0.9 + rand() * 0.18, 0.98 + rand() * 0.16);
      c.position.set(sx * (fW * 0.5 - 0.13), foundH - 0.1, z);
      c.castShadow = true;
      c.receiveShadow = true;
      frame.add(c);
    }
  }

  // Interior floor gravel bed
  const innerFloor = new THREE.Mesh(
    new THREE.BoxGeometry(fW - 0.52, 0.14, fD - 0.52),
    new THREE.MeshStandardMaterial({ color: 0x877b70, roughness: 0.95 })
  );
  innerFloor.position.y = 0.08;
  innerFloor.receiveShadow = true;
  frame.add(innerFloor);

  const sillY = foundH + 0.06;
  const topPlateY = sillY + wallH;
  const halfFX = fW * 0.5 - 0.14;
  const halfFZ = fD * 0.5 - 0.14;

  // Sill plates around perimeter
  const sillBeam = (w, d, x, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.11, d), timberMat);
    m.position.set(x, sillY, z);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };
  frame.add(sillBeam(fW - 0.12, 0.16, 0, halfFZ));
  frame.add(sillBeam(fW - 0.12, 0.16, 0, -halfFZ));
  frame.add(sillBeam(0.16, fD - 0.12, -halfFX, 0));
  frame.add(sillBeam(0.16, fD - 0.12, halfFX, 0));

  // Exposed grid of interior floor joists
  for (let i = 1; i <= 5; i++) {
    const jx = -halfFX + (i / 6) * (halfFX * 2);
    const joist = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, fD - 0.3), timberDarkMat);
    joist.position.set(jx, sillY - 0.04, 0);
    joist.castShadow = true;
    joist.receiveShadow = true;
    frame.add(joist);
  }
  for (const jz of [-0.52, 0.52]) {
    const cross = new THREE.Mesh(new THREE.BoxGeometry(fW - 0.3, 0.10, 0.11), timberDarkMat);
    cross.position.set(0, sillY - 0.04, jz);
    cross.castShadow = true;
    cross.receiveShadow = true;
    frame.add(cross);
  }

  // Vertical posts along perimeter walls (4 corners + mid-wall posts)
  const postXs = [-halfFX, -halfFX * 0.33, halfFX * 0.33, halfFX];
  for (const px of postXs) {
    for (const pz of [-halfFZ, halfFZ]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, wallH, 0.16), timberMat);
      post.position.set(px, sillY + wallH * 0.5, pz);
      post.castShadow = true;
      post.receiveShadow = true;
      frame.add(post);
    }
  }
  // Center posts on gable ends
  for (const sx of [-1, 1]) {
    const gp = new THREE.Mesh(new THREE.BoxGeometry(0.15, wallH, 0.15), timberMat);
    gp.position.set(sx * halfFX, sillY + wallH * 0.5, 0);
    gp.castShadow = true;
    gp.receiveShadow = true;
    frame.add(gp);
  }

  // Horizontal top plates
  const plateBeam = (w, d, x, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.15, d), timberMat);
    m.position.set(x, topPlateY, z);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };
  frame.add(plateBeam(fW - 0.06, 0.18, 0, halfFZ));
  frame.add(plateBeam(fW - 0.06, 0.18, 0, -halfFZ));
  frame.add(plateBeam(0.18, fD - 0.06, -halfFX, 0));
  frame.add(plateBeam(0.18, fD - 0.06, halfFX, 0));

  // Diagonal knee braces for authentic timber-frame silhouette
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      // Corner braces along X wall
      frame.add(
        makeStrut(
          new THREE.Vector3(sx * halfFX, topPlateY - 0.52, sz * halfFZ),
          new THREE.Vector3(sx * (halfFX - 0.52), topPlateY - 0.04, sz * halfFZ),
          0.085,
          timberMat
        )
      );
      // Corner braces along Z gable wall
      frame.add(
        makeStrut(
          new THREE.Vector3(sx * halfFX, topPlateY - 0.52, sz * halfFZ),
          new THREE.Vector3(sx * halfFX, topPlateY - 0.04, sz * (halfFZ - 0.48)),
          0.085,
          timberMat
        )
      );
    }
  }

  // Long diagonal wind braces on back/side bays
  frame.add(
    makeStrut(
      new THREE.Vector3(-halfFX, sillY + 0.08, -halfFZ),
      new THREE.Vector3(-halfFX * 0.33, topPlateY - 0.06, -halfFZ),
      0.08,
      timberDarkMat
    )
  );
  frame.add(
    makeStrut(
      new THREE.Vector3(halfFX, sillY + 0.08, halfFZ),
      new THREE.Vector3(halfFX * 0.33, topPlateY - 0.06, halfFZ),
      0.08,
      timberDarkMat
    )
  );

  // Two standing Gable Roof Trusses (at x = -halfFX and +halfFX)
  const gablePeakY = topPlateY + 1.08;
  for (const sx of [-1, 1]) {
    const gx = sx * halfFX;
    const peak = new THREE.Vector3(gx, gablePeakY, 0);
    const eaveL = new THREE.Vector3(gx, topPlateY + 0.02, -halfFZ - 0.14);
    const eaveR = new THREE.Vector3(gx, topPlateY + 0.02, halfFZ + 0.14);

    // Principal rafters
    frame.add(makeStrut(eaveL, peak, 0.135, timberMat));
    frame.add(makeStrut(eaveR, peak, 0.135, timberMat));
    // King post
    frame.add(makeStrut(new THREE.Vector3(gx, topPlateY, 0), peak, 0.125, timberMat));
    // Inner diagonal struts
    frame.add(makeStrut(new THREE.Vector3(gx, topPlateY + 0.04, 0), new THREE.Vector3(gx, topPlateY + 0.56, -0.68), 0.095, timberMat));
    frame.add(makeStrut(new THREE.Vector3(gx, topPlateY + 0.04, 0), new THREE.Vector3(gx, topPlateY + 0.56, 0.68), 0.095, timberMat));
  }

  // Partial collar rafters on the back end leaving the center open for the suspended beam!
  for (const rx of [-halfFX * 0.33, halfFX * 0.33]) {
    frame.add(
      makeStrut(
        new THREE.Vector3(rx, topPlateY + 0.04, -halfFZ - 0.06),
        new THREE.Vector3(rx, topPlateY + 0.58, -halfFZ * 0.45),
        0.095,
        timberDarkMat
      )
    );
  }

  group.add(frame);

  // ============================================================================
  // 3. LUMBER STACKS (3 bundles matching reference image)
  // ============================================================================
  function createLumberStack({ x, z, ry, len, cols, tiers, plankH = 0.095, plankW = 0.16, loose = true }) {
    const sg = new THREE.Group();
    const gy = getGroundHeight(x, z);
    sg.position.set(x, gy - 0.02, z);
    sg.rotation.y = ry;

    const totalW = cols * (plankW + 0.015);
    const skidH = 0.09;

    // Cross skids underneath
    for (const sx of [-len * 0.36, 0, len * 0.36]) {
      const skid = new THREE.Mesh(new THREE.BoxGeometry(0.11, skidH, totalW + 0.06), timberDarkMat);
      skid.position.set(sx, skidH * 0.5, 0);
      skid.castShadow = true;
      skid.receiveShadow = true;
      sg.add(skid);
    }

    const plankGeo = new THREE.BoxGeometry(len, plankH, plankW);
    for (let t = 0; t < tiers; t++) {
      const py = skidH + plankH * 0.5 + t * (plankH + 0.008);
      for (let c = 0; c < cols; c++) {
        const pz = -(cols - 1) * (plankW + 0.015) * 0.5 + c * (plankW + 0.015);
        const shade = (t + c) % 2 === 0 ? timberMat : timberDarkMat;
        const p = new THREE.Mesh(plankGeo, shade);
        p.position.set((rand() - 0.5) * 0.04, py, pz);
        p.castShadow = true;
        p.receiveShadow = true;
        sg.add(p);
      }
    }

    const stackH = tiers * (plankH + 0.008);
    // Dark steel binding straps
    for (const bx of [-len * 0.30, len * 0.30]) {
      const band = new THREE.Mesh(
        new THREE.BoxGeometry(0.045, stackH + 0.03, totalW + 0.02),
        strapMat
      );
      band.position.set(bx, skidH + stackH * 0.5, 0);
      sg.add(band);
    }

    if (loose) {
      const topPlank = new THREE.Mesh(new THREE.BoxGeometry(len * 0.88, plankH * 0.9, plankW * 1.1), timberMat);
      topPlank.position.set(0.08, skidH + stackH + plankH * 0.48, 0.04);
      topPlank.rotation.y = 0.08;
      topPlank.castShadow = true;
      topPlank.receiveShadow = true;
      sg.add(topPlank);
    }

    return sg;
  }

  // Stack 1: Shorter square pile near crane base
  group.add(createLumberStack({ x: -0.45, z: -0.55, ry: -0.42, len: 1.25, cols: 5, tiers: 4, loose: true }));
  // Stack 2: Mid long bundle left
  group.add(createLumberStack({ x: 0.82, z: 0.48, ry: -0.36, len: 1.78, cols: 3, tiers: 4, loose: false }));
  // Stack 3: Foreground larger parallel long bundle right
  group.add(createLumberStack({ x: 1.55, z: 1.42, ry: -0.36, len: 2.08, cols: 4, tiers: 4, loose: true }));

  // ============================================================================
  // 4. WOODEN SAWHORSE / WORKBENCH
  // ============================================================================
  const sh = new THREE.Group();
  sh.name = 'wooden_sawhorse';
  const shX = 4.35;
  const shZ = 1.45;
  sh.position.set(shX, getGroundHeight(shX, shZ) - 0.02, shZ);
  sh.rotation.y = -0.26;

  const shLen = 1.48;
  const shH = 0.74;
  // Top plank
  const shTop = new THREE.Mesh(new THREE.BoxGeometry(shLen, 0.095, 0.34), timberMat);
  shTop.position.y = shH;
  shTop.castShadow = true;
  shTop.receiveShadow = true;
  sh.add(shTop);

  // 4 angled A-frame legs
  for (const sx of [-shLen * 0.38, shLen * 0.38]) {
    for (const sz of [-1, 1]) {
      sh.add(
        makeStrut(
          new THREE.Vector3(sx, 0, sz * 0.32),
          new THREE.Vector3(sx, shH - 0.04, sz * 0.09),
          0.075,
          timberDarkMat
        )
      );
    }
    // Horizontal cross-bar on each A-frame
    sh.add(
      makeStrut(
        new THREE.Vector3(sx, 0.28, -0.22),
        new THREE.Vector3(sx, 0.28, 0.22),
        0.055,
        timberMat
      )
    );
  }
  // Long stretcher beam linking A-frames
  const stretcher = new THREE.Mesh(new THREE.BoxGeometry(shLen * 0.78, 0.065, 0.065), timberDarkMat);
  stretcher.position.y = 0.28;
  stretcher.castShadow = true;
  sh.add(stretcher);

  // Tiny wooden mallet resting on sawhorse top
  const malletHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.28, 8), timberDarkMat);
  malletHandle.rotation.z = Math.PI * 0.5;
  malletHandle.rotation.y = 0.45;
  malletHandle.position.set(0.28, shH + 0.07, 0.02);
  sh.add(malletHandle);

  const malletHead = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.085, 0.14), new THREE.MeshStandardMaterial({ color: 0x8f5b30, roughness: 0.8 }));
  malletHead.position.set(0.15, shH + 0.09, -0.04);
  malletHead.rotation.y = 0.45;
  sh.add(malletHead);

  group.add(sh);

  function updateWind(time, windStrength) {
    // Gentle physical pendulum sway of the crane's suspended load beam
    const swayAmp = 0.008 + windStrength * 0.095;
    const swayZ = Math.sin(time * 0.92) * swayAmp + Math.sin(time * 1.48) * swayAmp * 0.35;
    const swayX = Math.cos(time * 0.76) * swayAmp * 0.55;
    // Steady slight downwind lean
    const leanZ = windStrength * 0.042;
    pendulumPivot.rotation.z = swayZ + leanZ;
    pendulumPivot.rotation.x = swayX - windStrength * 0.018;
    // Tiny subtle twist
    loadWrap.rotation.y = (frameYaw - craneYaw) + Math.sin(time * 0.65) * (0.012 + windStrength * 0.07);
  }

  return { group, updateWind };
}
