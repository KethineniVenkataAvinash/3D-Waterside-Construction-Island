import * as THREE from 'three';
import {
  mulberry32,
  createWoodPlankTextures,
  createSlateRoofTextures,
  createStoneWallTextures,
} from './textures.js';
import { getGroundHeight } from './terrain.js';

export function buildCabin() {
  const group = new THREE.Group();
  group.name = 'cabin_root';

  const cabinX = -4.4;
  const cabinZ = 0.2;
  const groundY = getGroundHeight(cabinX, cabinZ);
  group.position.set(cabinX, groundY - 0.04, cabinZ);
  group.rotation.y = -0.62;

  const rand = mulberry32(616);

  // Materials
  const wallWoodTex = createWoodPlankTextures({
    seed: 12,
    baseRGB: [176, 108, 56],
    darkRGB: [118, 66, 30],
    plankCount: 9,
    size: 512,
    repeatX: 1,
    repeatY: 1,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallWoodTex.map,
    bumpMap: wallWoodTex.bumpMap,
    bumpScale: 0.045,
    roughness: 0.78,
    metalness: 0.03,
  });

  const trimWoodMat = new THREE.MeshStandardMaterial({
    color: 0x6f4021,
    roughness: 0.75,
    metalness: 0.04,
  });

  const warmBeamTex = createWoodPlankTextures({
    seed: 18,
    baseRGB: [162, 102, 54],
    darkRGB: [108, 62, 30],
    plankCount: 5,
    size: 256,
  });
  const porchWoodMat = new THREE.MeshStandardMaterial({
    map: warmBeamTex.map,
    bumpMap: warmBeamTex.bumpMap,
    bumpScale: 0.035,
    roughness: 0.8,
    metalness: 0.02,
  });

  const roofTex = createSlateRoofTextures(512);
  const roofMat = new THREE.MeshStandardMaterial({
    map: roofTex.map,
    bumpMap: roofTex.bumpMap,
    bumpScale: 0.08,
    color: 0xffffff,
    roughness: 0.76,
    metalness: 0.10,
  });

  const stoneTex = createStoneWallTextures({
    seed: 33,
    size: 512,
    rows: 8,
    cols: 4,
    baseLum: 162,
    mortarRGB: [88, 80, 72],
    warmth: 20,
    repeatX: 1,
    repeatY: 1,
  });
  const chimneyMat = new THREE.MeshStandardMaterial({
    map: stoneTex.map,
    bumpMap: stoneTex.bumpMap,
    bumpScale: 0.085,
    roughness: 0.9,
    metalness: 0.02,
  });

  const plinthMat = new THREE.MeshStandardMaterial({
    map: stoneTex.map,
    bumpMap: stoneTex.bumpMap,
    bumpScale: 0.07,
    color: 0xc9bfb5,
    roughness: 0.92,
  });

  const windowGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffe49c,
    emissive: 0xffa634,
    emissiveIntensity: 1.9,
    roughness: 0.25,
    metalness: 0.05,
  });

  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x353230,
    roughness: 0.55,
    metalness: 0.72,
  });

  // Dimensions
  const W = 2.7; // X width
  const L = 3.15; // Z length
  const plinthH = 0.26;
  const wallH = 1.92;
  const eaveY = plinthH + wallH;
  const peakH = 1.44;
  const ridgeY = eaveY + peakH;

  // --- Stone Plinth Base ---
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(W + 0.14, plinthH, L + 0.14), plinthMat);
  plinth.position.y = plinthH * 0.5;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  // --- Main Cabin Body ---
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, wallH, L), wallMat);
  body.position.y = plinthH + wallH * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // --- Gable Triangles (front +Z and back -Z) ---
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-W * 0.5, 0);
  gableShape.lineTo(W * 0.5, 0);
  gableShape.lineTo(0, peakH);
  gableShape.closePath();

  const gableGeo = new THREE.ExtrudeGeometry(gableShape, {
    depth: 0.22,
    bevelEnabled: false,
  });
  // Normalize UVs softly so planks read nicely horizontally across gable
  const gPos = gableGeo.attributes.position;
  const gUv = gableGeo.attributes.uv;
  for (let i = 0; i < gPos.count; i++) {
    gUv.setXY(i, gPos.getX(i) / W + 0.5, gPos.getY(i) / peakH);
  }

  const frontGable = new THREE.Mesh(gableGeo, wallMat);
  frontGable.position.set(0, eaveY, L * 0.5 - 0.22);
  frontGable.castShadow = true;
  frontGable.receiveShadow = true;
  group.add(frontGable);

  const backGable = new THREE.Mesh(gableGeo, wallMat);
  backGable.position.set(0, eaveY, -L * 0.5);
  backGable.castShadow = true;
  backGable.receiveShadow = true;
  group.add(backGable);

  // --- Corner Log Ends / Vertical Corner Trim ---
  const cornerCoords = [
    [-W * 0.5, L * 0.5],
    [W * 0.5, L * 0.5],
    [-W * 0.5, -L * 0.5],
    [W * 0.5, -L * 0.5],
  ];
  cornerCoords.forEach(([cx, cz]) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, wallH + 0.06, 0.18), trimWoodMat);
    post.position.set(cx, plinthH + wallH * 0.5, cz);
    post.castShadow = true;
    post.receiveShadow = true;
    group.add(post);

    // Subtle protruding log notches for rustic miniature charm
    for (let k = 0; k < 5; k++) {
      const notch = new THREE.Mesh(
        new THREE.CylinderGeometry(0.065, 0.065, 0.34, 8),
        trimWoodMat
      );
      notch.rotation.x = Math.PI * 0.5;
      notch.position.set(cx, plinthH + 0.28 + k * 0.36, cz + (cz > 0 ? 0.06 : -0.06));
      notch.castShadow = true;
      group.add(notch);
    }
  });

  // --- Pitched Slate Shingle Roof ---
  const overhangZ = 0.40;
  const overhangX = 0.34;
  const roofLen = L + overhangZ * 2;
  const halfSpan = W * 0.5 + overhangX;
  const slopeAngle = Math.atan2(peakH, W * 0.5);
  const slopeLen = halfSpan / Math.cos(slopeAngle);
  const roofThick = 0.13;

  const makeRoofSlope = (side) => {
    const geo = new THREE.BoxGeometry(slopeLen, roofThick, roofLen);
    const mesh = new THREE.Mesh(geo, roofMat);
    const centerDist = slopeLen * 0.5 - 0.04;
    mesh.position.set(
      side * Math.cos(slopeAngle) * centerDist,
      ridgeY - Math.sin(slopeAngle) * centerDist + 0.04,
      0
    );
    mesh.rotation.z = -side * slopeAngle;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  group.add(makeRoofSlope(-1));
  group.add(makeRoofSlope(1));

  // Ridge cap beam
  const ridgeCap = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.14, roofLen + 0.04),
    new THREE.MeshStandardMaterial({ color: 0x3b3a3d, roughness: 0.78 })
  );
  ridgeCap.position.set(0, ridgeY + 0.11, 0);
  ridgeCap.castShadow = true;
  group.add(ridgeCap);

  // Decorative wooden fascia boards along front & back gable overhangs
  for (const sZ of [-1, 1]) {
    for (const sX of [-1, 1]) {
      const fascia = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.05, 0.16, 0.08), trimWoodMat);
      const centerDist = slopeLen * 0.5 - 0.04;
      fascia.position.set(
        sX * Math.cos(slopeAngle) * centerDist,
        ridgeY - Math.sin(slopeAngle) * centerDist - 0.01,
        sZ * (L * 0.5 + overhangZ - 0.02)
      );
      fascia.rotation.z = -sX * slopeAngle;
      fascia.castShadow = true;
      group.add(fascia);
    }
  }

  // Decorative gable truss brackets under front (+Z) overhang
  const frontTrussZ = L * 0.5 + 0.22;
  const kingPost = new THREE.Mesh(new THREE.BoxGeometry(0.11, peakH * 0.56, 0.11), trimWoodMat);
  kingPost.position.set(0, ridgeY - peakH * 0.29, frontTrussZ);
  kingPost.castShadow = true;
  group.add(kingPost);

  for (const side of [-1, 1]) {
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.62, 0.09), trimWoodMat);
    brace.position.set(side * 0.28, ridgeY - 0.44, frontTrussZ);
    brace.rotation.z = -side * 0.72;
    brace.castShadow = true;
    group.add(brace);
  }

  // --- Window Helper (Glowing Pane + Recessed Frame + Mullions + Sill) ---
  function createWindow(w, h, cols = 2, rows = 2, hasBox = false) {
    const wg = new THREE.Group();
    const frameDepth = 0.11;
    const frameThick = 0.075;

    // Glowing glass pane
    const pane = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, h - 0.04, 0.04), windowGlowMat);
    pane.position.z = 0.01;
    wg.add(pane);

    // Outer frame bars
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, frameThick, frameDepth), trimWoodMat);
    topBar.position.set(0, h * 0.5, 0.03);
    topBar.castShadow = true;
    wg.add(topBar);

    const botBar = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, frameThick * 1.15, frameDepth + 0.06), trimWoodMat);
    botBar.position.set(0, -h * 0.5, 0.05);
    botBar.castShadow = true;
    wg.add(botBar);

    for (const s of [-1, 1]) {
      const sideBar = new THREE.Mesh(new THREE.BoxGeometry(frameThick, h, frameDepth), trimWoodMat);
      sideBar.position.set(s * w * 0.5, 0, 0.03);
      sideBar.castShadow = true;
      wg.add(sideBar);
    }

    // Mullions
    for (let c = 1; c < cols; c++) {
      const mx = -w * 0.5 + (c / cols) * w;
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.038, h - 0.02, 0.06), trimWoodMat);
      m.position.set(mx, 0, 0.035);
      wg.add(m);
    }
    for (let r = 1; r < rows; r++) {
      const my = -h * 0.5 + (r / rows) * h;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w - 0.02, 0.038, 0.06), trimWoodMat);
      m.position.set(0, my, 0.035);
      wg.add(m);
    }

    // Optional Flower Box under window
    if (hasBox) {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.12, 0.18, 0.22),
        new THREE.MeshStandardMaterial({ color: 0x5d371d, roughness: 0.85 })
      );
      box.position.set(0, -h * 0.5 - 0.12, 0.12);
      box.castShadow = true;
      wg.add(box);

      const leafMat = new THREE.MeshStandardMaterial({ color: 0x4f7828, roughness: 0.9, flatShading: true });
      const flowerColors = [0xe85a6a, 0xffc64b, 0xfff0d4, 0xd84654];
      const leafGeo = new THREE.DodecahedronGeometry(0.085, 0);
      const flGeo = new THREE.DodecahedronGeometry(0.045, 0);

      for (let i = 0; i < 8; i++) {
        const fx = -w * 0.42 + (i / 7) * w * 0.84;
        const leaf = new THREE.Mesh(leafGeo, leafMat);
        leaf.position.set(fx, -h * 0.5 - 0.01, 0.13 + (rand() - 0.5) * 0.08);
        leaf.scale.set(1.1, 0.85, 1.0);
        wg.add(leaf);

        if (i % 1 === 0) {
          const fl = new THREE.Mesh(
            flGeo,
            new THREE.MeshStandardMaterial({
              color: flowerColors[i % flowerColors.length],
              roughness: 0.7,
            })
          );
          fl.position.set(fx + (rand() - 0.5) * 0.04, -h * 0.5 + 0.06, 0.16 + (rand() - 0.5) * 0.05);
          wg.add(fl);
        }
      }
    }

    return wg;
  }

  // Front gable (+Z) windows: lower wide double window w/ flower box + upper attic window
  const frontLowerWin = createWindow(1.12, 0.72, 4, 2, true);
  frontLowerWin.position.set(0, plinthH + 1.15, L * 0.5 + 0.01);
  group.add(frontLowerWin);

  const frontUpperWin = createWindow(0.68, 0.64, 2, 2, false);
  frontUpperWin.position.set(0, eaveY + 0.52, L * 0.5 + 0.01);
  group.add(frontUpperWin);

  // Back gable (-Z) windows
  const backLowerWin = createWindow(0.86, 0.66, 2, 2, false);
  backLowerWin.rotation.y = Math.PI;
  backLowerWin.position.set(0, plinthH + 1.12, -L * 0.5 - 0.01);
  group.add(backLowerWin);

  // Left wall (-X) window
  const leftWin = createWindow(0.76, 0.64, 2, 2, false);
  leftWin.rotation.y = -Math.PI * 0.5;
  leftWin.position.set(-W * 0.5 - 0.01, plinthH + 1.12, 0.2);
  group.add(leftWin);

  // Porch wall (+X) window (on the front half, left of door from viewer)
  const porchWin = createWindow(0.74, 0.66, 2, 2, false);
  porchWin.rotation.y = Math.PI * 0.5;
  porchWin.position.set(W * 0.5 + 0.01, plinthH + 1.14, 0.68);
  group.add(porchWin);

  // --- Front Porch (+X side, facing gravel path & jetty) ---
  const porchDepth = 0.96;
  const porchLen = 2.65;
  const porchZ = -0.15;
  const deckY = 0.30;

  const porchGroup = new THREE.Group();
  porchGroup.position.set(W * 0.5, 0, porchZ);

  // Deck platform
  const deck = new THREE.Mesh(new THREE.BoxGeometry(porchDepth, 0.14, porchLen), porchWoodMat);
  deck.position.set(porchDepth * 0.5, deckY - 0.07, 0);
  deck.castShadow = true;
  deck.receiveShadow = true;
  porchGroup.add(deck);

  // Deck support skirt
  const skirt = new THREE.Mesh(
    new THREE.BoxGeometry(porchDepth - 0.08, deckY - 0.1, porchLen - 0.12),
    new THREE.MeshStandardMaterial({ color: 0x56351c, roughness: 0.9 })
  );
  skirt.position.set(porchDepth * 0.5, (deckY - 0.1) * 0.5, 0);
  skirt.receiveShadow = true;
  porchGroup.add(skirt);

  // 3 Wooden Porch Steps descending outward (+X)
  for (let s = 0; s < 3; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 1.05), porchWoodMat);
    step.position.set(porchDepth + 0.12 + s * 0.24, deckY - 0.08 - s * 0.105, -0.35);
    step.castShadow = true;
    step.receiveShadow = true;
    porchGroup.add(step);
  }

  // Porch posts & header beam
  const postH = eaveY - deckY - 0.24;
  for (const pz of [-porchLen * 0.44, porchLen * 0.44]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, postH, 0.12), trimWoodMat);
    p.position.set(porchDepth - 0.10, deckY + postH * 0.5, pz);
    p.castShadow = true;
    p.receiveShadow = true;
    porchGroup.add(p);

    // Corner knee brace
    const kb = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 0.08), trimWoodMat);
    kb.position.set(porchDepth - 0.10, deckY + postH - 0.16, pz + (pz > 0 ? -0.14 : 0.14));
    kb.rotation.x = pz > 0 ? 0.78 : -0.78;
    porchGroup.add(kb);
  }

  // Porch shed roof awning
  const awning = new THREE.Mesh(new THREE.BoxGeometry(porchDepth + 0.34, 0.11, porchLen + 0.26), roofMat);
  awning.position.set(porchDepth * 0.5 + 0.08, deckY + postH + 0.08, 0);
  awning.rotation.z = -0.24;
  awning.castShadow = true;
  awning.receiveShadow = true;
  porchGroup.add(awning);

  // Header beam
  const header = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, porchLen + 0.06), trimWoodMat);
  header.position.set(porchDepth - 0.10, deckY + postH - 0.05, 0);
  header.castShadow = true;
  porchGroup.add(header);

  // Timber front door
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.38, 0.78), trimWoodMat);
  doorFrame.position.set(0.02, deckY + 0.69, -0.35);
  porchGroup.add(doorFrame);

  const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.28, 0.66), porchWoodMat);
  doorPanel.position.set(0.045, deckY + 0.66, -0.35);
  doorPanel.castShadow = true;
  doorPanel.receiveShadow = true;
  porchGroup.add(doorPanel);

  // Brass doorknob
  const knob = new THREE.Mesh(
    new THREE.SphereGeometry(0.036, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xe2b150, metalness: 0.78, roughness: 0.28 })
  );
  knob.position.set(0.10, deckY + 0.62, -0.14);
  porchGroup.add(knob);

  // Hanging glowing porch lantern (right beside the door!)
  const lanternGroup = new THREE.Group();
  lanternGroup.position.set(0.19, deckY + 1.28, 0.14);

  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.035, 0.035), ironMat);
  bracket.position.set(-0.08, 0.08, 0);
  lanternGroup.add(bracket);

  const lCap = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.09, 6), ironMat);
  lCap.position.y = 0.02;
  lanternGroup.add(lCap);

  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffe49c,
    emissive: 0xff9f28,
    emissiveIntensity: 3.2,
    roughness: 0.2,
  });
  const lGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.048, 0.13, 6), lanternGlowMat);
  lGlass.position.y = -0.07;
  lanternGroup.add(lGlass);

  const lBase = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.035, 6), ironMat);
  lBase.position.y = -0.14;
  lanternGroup.add(lBase);

  porchGroup.add(lanternGroup);

  // Warm cozy PointLight spilling from the porch lantern & windows
  const porchLight = new THREE.PointLight(0xffa947, 4.2, 5.2, 2);
  porchLight.position.set(0.32, deckY + 1.18, 0.14);
  porchLight.castShadow = false;
  porchGroup.add(porchLight);

  group.add(porchGroup);

  // Subtle warm glow spilling out under front gable window onto firewood
  const gableLight = new THREE.PointLight(0xffaa44, 2.2, 3.8, 2);
  gableLight.position.set(0, plinthH + 1.05, L * 0.5 + 0.55);
  group.add(gableLight);

  // --- Stone Chimney (rising from +X/+Z roof slope near ridge) ---
  const chimneyX = 0.54;
  const chimneyZ = 0.55;
  const chimneyBaseY = 2.0;
  const chimneyTopY = 4.38;
  const chH = chimneyTopY - chimneyBaseY;

  const chimneyBody = new THREE.Mesh(new THREE.BoxGeometry(0.66, chH, 0.66), chimneyMat);
  chimneyBody.position.set(chimneyX, chimneyBaseY + chH * 0.5, chimneyZ);
  chimneyBody.castShadow = true;
  chimneyBody.receiveShadow = true;
  group.add(chimneyBody);

  // Chimney crown cap
  const chimneyCap = new THREE.Mesh(new THREE.BoxGeometry(0.80, 0.18, 0.80), chimneyMat);
  chimneyCap.position.set(chimneyX, chimneyTopY + 0.06, chimneyZ);
  chimneyCap.castShadow = true;
  chimneyCap.receiveShadow = true;
  group.add(chimneyCap);

  // Dark inner flue opening
  const flue = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.12, 0.46),
    new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.98 })
  );
  flue.position.set(chimneyX, chimneyTopY + 0.12, chimneyZ);
  group.add(flue);

  // Anchor node exactly at chimney mouth top for smoke emitter
  const chimneyMouth = new THREE.Object3D();
  chimneyMouth.position.set(chimneyX, chimneyTopY + 0.19, chimneyZ);
  group.add(chimneyMouth);

  // --- Stacked Firewood Pile (against front gable wall under flower box) ---
  const woodStack = new THREE.Group();
  woodStack.position.set(-0.35, 0.02, L * 0.5 + 0.34);

  const barkMat = new THREE.MeshStandardMaterial({ color: 0x6b4426, roughness: 0.92 });
  const endGrainMat = new THREE.MeshStandardMaterial({ color: 0xd4aa79, roughness: 0.84 });
  const logGeo = new THREE.CylinderGeometry(0.088, 0.088, 0.46, 9);
  logGeo.rotateX(Math.PI * 0.5);

  const logMats = [barkMat, endGrainMat, endGrainMat];
  const rowCounts = [8, 7, 6, 4];
  let ly = 0.09;
  for (let r = 0; r < rowCounts.length; r++) {
    const cnt = rowCounts[r];
    const startX = -(cnt - 1) * 0.18 * 0.5;
    for (let i = 0; i < cnt; i++) {
      const log = new THREE.Mesh(logGeo, logMats);
      log.position.set(
        startX + i * 0.18 + (rand() - 0.5) * 0.018,
        ly + (rand() - 0.5) * 0.012,
        (rand() - 0.5) * 0.06
      );
      log.scale.set(0.85 + rand() * 0.3, 0.85 + rand() * 0.3, 0.9 + rand() * 0.2);
      log.castShadow = true;
      log.receiveShadow = true;
      woodStack.add(log);
    }
    ly += 0.155;
  }
  group.add(woodStack);

  // --- Wooden Stave Barrel (right beside firewood at front-right corner) ---
  const barrel = new THREE.Group();
  barrel.position.set(0.88, 0.0, L * 0.5 + 0.40);

  const barrelProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.24, 0.0),
    new THREE.Vector2(0.295, 0.32),
    new THREE.Vector2(0.24, 0.64),
    new THREE.Vector2(0.21, 0.64),
    new THREE.Vector2(0.20, 0.59),
    new THREE.Vector2(0.0, 0.59),
  ];
  const barrelGeo = new THREE.LatheGeometry(barrelProfile, 16);
  const barrelMesh = new THREE.Mesh(barrelGeo, porchWoodMat);
  barrelMesh.castShadow = true;
  barrelMesh.receiveShadow = true;
  barrel.add(barrelMesh);

  for (const [hy, hr] of [[0.11, 0.266], [0.32, 0.299], [0.53, 0.266]]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(hr, 0.016, 6, 18), ironMat);
    hoop.rotation.x = Math.PI * 0.5;
    hoop.position.y = hy;
    barrel.add(hoop);
  }
  group.add(barrel);

  function update(time, sunElevationFactor) {
    // Cozy lantern & window glow intensifies softly as sun gets lower (sunset / golden hour)
    const warmth = 0.85 + (1 - Math.max(0, Math.min(1, sunElevationFactor))) * 0.65;
    const flicker = 1 + Math.sin(time * 7.2) * 0.04 + Math.sin(time * 13.5) * 0.025;
    porchLight.intensity = 3.8 * warmth * flicker;
    gableLight.intensity = 2.0 * warmth * flicker;
    lanternGlowMat.emissiveIntensity = 3.1 * warmth * flicker;
    windowGlowMat.emissiveIntensity = (1.55 + (1 - sunElevationFactor) * 0.95) * (0.97 + 0.03 * flicker);
  }

  function getChimneyMouthWorld(out = new THREE.Vector3()) {
    group.updateMatrixWorld(true);
    return chimneyMouth.getWorldPosition(out);
  }

  return { group, getChimneyMouthWorld, update };
}
