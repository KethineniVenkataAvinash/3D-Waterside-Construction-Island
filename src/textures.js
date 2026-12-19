import * as THREE from 'three';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function valueNoise2D(x, y, perm) {
  const xi = Math.floor(x) & 255;
  const yi = Math.floor(y) & 255;
  const xf = x - Math.floor(x);
  const yf = y - Math.floor(y);
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const aa = perm[(perm[xi] + yi) & 255] / 255;
  const ab = perm[(perm[xi] + ((yi + 1) & 255)) & 255] / 255;
  const ba = perm[(perm[(xi + 1) & 255] + yi) & 255] / 255;
  const bb = perm[(perm[(xi + 1) & 255] + ((yi + 1) & 255)) & 255] / 255;
  const x1 = aa + (ba - aa) * u;
  const x2 = ab + (bb - ab) * u;
  return x1 + (x2 - x1) * v;
}

function makePerm(seed) {
  const rand = mulberry32(seed);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = p[i];
    p[i] = p[j];
    p[j] = tmp;
  }
  return p;
}

function fbm(x, y, perm, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise2D(x * freq, y * freq, perm) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return sum / norm;
}

function configureRepeat(tex, rx = 1, ry = 1, isColor = true) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createWoodPlankTextures(options = {}) {
  const {
    seed = 101,
    baseRGB = [164, 102, 52],
    darkRGB = [110, 62, 28],
    plankCount = 8,
    size = 512,
    repeatX = 1,
    repeatY = 1,
  } = options;

  const rand = mulberry32(seed);
  const perm = makePerm(seed + 17);

  const colorCanvas = makeCanvas(size, size);
  const cCtx = colorCanvas.getContext('2d');
  const bumpCanvas = makeCanvas(size, size);
  const bCtx = bumpCanvas.getContext('2d');

  const plankH = size / plankCount;

  for (let p = 0; p < plankCount; p++) {
    const y0 = Math.floor(p * plankH);
    const y1 = Math.floor((p + 1) * plankH);
    const h = y1 - y0;
    const toneShift = (rand() - 0.5) * 28;
    const grainOffset = rand() * 80;

    const img = cCtx.createImageData(size, h);
    const bImg = bCtx.createImageData(size, h);

    for (let y = 0; y < h; y++) {
      const edgeDist = Math.min(y, h - 1 - y);
      const bevel = Math.min(1, edgeDist / 5.0);
      for (let x = 0; x < size; x++) {
        const n1 = fbm((x + grainOffset) * 0.018, (y + p * 31) * 0.14, perm, 3);
        const n2 = Math.sin((y * 0.55) + n1 * 7.5 + grainOffset) * 0.5 + 0.5;
        const fine = valueNoise2D(x * 0.09, y * 0.35 + p * 11, perm);
        const mix = Math.min(1, Math.max(0, n1 * 0.55 + n2 * 0.3 + fine * 0.15));

        const r = Math.min(255, Math.max(0, (darkRGB[0] + (baseRGB[0] - darkRGB[0]) * mix + toneShift) * (0.62 + 0.38 * bevel)));
        const g = Math.min(255, Math.max(0, (darkRGB[1] + (baseRGB[1] - darkRGB[1]) * mix + toneShift * 0.72) * (0.62 + 0.38 * bevel)));
        const b = Math.min(255, Math.max(0, (darkRGB[2] + (baseRGB[2] - darkRGB[2]) * mix + toneShift * 0.45) * (0.62 + 0.38 * bevel)));

        const idx = (y * size + x) * 4;
        img.data[idx] = r;
        img.data[idx + 1] = g;
        img.data[idx + 2] = b;
        img.data[idx + 3] = 255;

        const bv = Math.round((mix * 0.38 + bevel * 0.62) * 255);
        bImg.data[idx] = bv;
        bImg.data[idx + 1] = bv;
        bImg.data[idx + 2] = bv;
        bImg.data[idx + 3] = 255;
      }
    }
    cCtx.putImageData(img, 0, y0);
    bCtx.putImageData(bImg, 0, y0);

    // Subtle groove shadow line between planks
    cCtx.fillStyle = 'rgba(28, 16, 8, 0.52)';
    cCtx.fillRect(0, y0, size, 2);
    bCtx.fillStyle = 'rgb(20, 20, 20)';
    bCtx.fillRect(0, y0, size, 2);
  }

  return {
    map: configureRepeat(new THREE.CanvasTexture(colorCanvas), repeatX, repeatY, true),
    bumpMap: configureRepeat(new THREE.CanvasTexture(bumpCanvas), repeatX, repeatY, false),
  };
}

export function createSlateRoofTextures(size = 512) {
  const rand = mulberry32(202);
  const perm = makePerm(222);

  const cCanvas = makeCanvas(size, size);
  const cCtx = cCanvas.getContext('2d');
  const bCanvas = makeCanvas(size, size);
  const bCtx = bCanvas.getContext('2d');

  cCtx.fillStyle = '#333235';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#242424';
  bCtx.fillRect(0, 0, size, size);

  const rows = 12;
  const cols = 8;
  const rh = size / rows;
  const cw = size / cols;

  for (let r = 0; r < rows; r++) {
    const offsetX = (r % 2) * (cw * 0.5);
    const y = r * rh;
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + offsetX;
      const shade = 58 + Math.floor(rand() * 28);
      const warm = Math.floor((rand() - 0.3) * 8);
      const g = cCtx.createLinearGradient(0, y, 0, y + rh);
      g.addColorStop(0, `rgb(${shade + warm - 8}, ${shade - 8}, ${shade - 6})`);
      g.addColorStop(0.75, `rgb(${shade + warm + 6}, ${shade + 4}, ${shade + 6})`);
      g.addColorStop(1, `rgb(${Math.max(20, shade - 20)}, ${Math.max(20, shade - 20)}, ${Math.max(22, shade - 18)})`);

      cCtx.fillStyle = g;
      cCtx.fillRect(x + 1.5, y + 1, cw - 3, rh - 2.2);

      // Highlight top/bottom lip
      cCtx.fillStyle = 'rgba(255, 245, 230, 0.06)';
      cCtx.fillRect(x + 2, y + rh - 5, cw - 4, 2);

      // Subtle mineral speckles
      for (let s = 0; s < 14; s++) {
        const sx = x + 2 + rand() * (cw - 4);
        const sy = y + 2 + rand() * (rh - 4);
        const n = valueNoise2D(sx * 0.08, sy * 0.08, perm);
        cCtx.fillStyle = n > 0.5 ? 'rgba(210,200,190,0.08)' : 'rgba(20,18,20,0.12)';
        cCtx.fillRect(sx, sy, 2.5, 2.5);
      }

      const bg = bCtx.createLinearGradient(0, y, 0, y + rh);
      bg.addColorStop(0, 'rgb(95,95,95)');
      bg.addColorStop(0.9, 'rgb(215,215,215)');
      bg.addColorStop(1, 'rgb(30,30,30)');
      bCtx.fillStyle = bg;
      bCtx.fillRect(x + 1.5, y + 1, cw - 3, rh - 2);
    }
  }

  return {
    map: configureRepeat(new THREE.CanvasTexture(cCanvas), 2, 2, true),
    bumpMap: configureRepeat(new THREE.CanvasTexture(bCanvas), 2, 2, false),
  };
}

export function createStoneWallTextures(options = {}) {
  const {
    seed = 303,
    size = 512,
    rows = 8,
    cols = 5,
    baseLum = 158,
    mortarRGB = [82, 74, 67],
    warmth = 16,
    repeatX = 1,
    repeatY = 1,
  } = options;

  const rand = mulberry32(seed);
  const perm = makePerm(seed + 41);

  const cCanvas = makeCanvas(size, size);
  const cCtx = cCanvas.getContext('2d');
  const bCanvas = makeCanvas(size, size);
  const bCtx = bCanvas.getContext('2d');

  cCtx.fillStyle = `rgb(${mortarRGB[0]}, ${mortarRGB[1]}, ${mortarRGB[2]})`;
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = 'rgb(28, 28, 28)';
  bCtx.fillRect(0, 0, size, size);

  const rh = size / rows;
  const cw = size / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.5);
    const y = r * rh;
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + offset;
      const lum = baseLum + (rand() - 0.5) * 40;
      const wShift = (rand() - 0.3) * warmth;
      const pad = 4 + rand() * 3;
      const rad = 7 + rand() * 5;

      const drawRounded = (ctx, rx, ry, rw, rh2, rr) => {
        ctx.beginPath();
        ctx.moveTo(rx + rr, ry);
        ctx.lineTo(rx + rw - rr, ry);
        ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + rr);
        ctx.lineTo(rx + rw, ry + rh2 - rr);
        ctx.quadraticCurveTo(rx + rw, ry + rh2, rx + rw - rr, ry + rh2);
        ctx.lineTo(rx + rr, ry + rh2);
        ctx.quadraticCurveTo(rx, ry + rh2, rx, ry + rh2 - rr);
        ctx.lineTo(rx, ry + rr);
        ctx.quadraticCurveTo(rx, ry, rx + rr, ry);
        ctx.closePath();
      };

      drawRounded(cCtx, x + pad, y + pad, cw - pad * 2, rh - pad * 2, rad);
      const grad = cCtx.createLinearGradient(x, y, x + cw, y + rh);
      grad.addColorStop(0, `rgb(${Math.min(240, lum + wShift + 10)}, ${Math.min(235, lum + wShift * 0.4 + 6)}, ${Math.min(225, lum - wShift * 0.3 + 2)})`);
      grad.addColorStop(1, `rgb(${Math.max(40, lum + wShift - 18)}, ${Math.max(40, lum + wShift * 0.4 - 18)}, ${Math.max(38, lum - wShift * 0.3 - 16)})`);
      cCtx.fillStyle = grad;
      cCtx.fill();

      // Surface grain speckles
      cCtx.save();
      cCtx.clip();
      for (let i = 0; i < 36; i++) {
        const px = x + rand() * cw;
        const py = y + rand() * rh;
        const nv = valueNoise2D(px * 0.09, py * 0.09, perm);
        cCtx.fillStyle = nv > 0.5 ? 'rgba(255,248,236,0.12)' : 'rgba(52,44,36,0.14)';
        cCtx.fillRect(px, py, 4, 3);
      }
      cCtx.restore();

      drawRounded(bCtx, x + pad, y + pad, cw - pad * 2, rh - pad * 2, rad);
      bCtx.fillStyle = `rgb(${175 + Math.floor(rand() * 55)}, ${175 + Math.floor(rand() * 55)}, ${175 + Math.floor(rand() * 55)})`;
      bCtx.fill();
    }
  }

  return {
    map: configureRepeat(new THREE.CanvasTexture(cCanvas), repeatX, repeatY, true),
    bumpMap: configureRepeat(new THREE.CanvasTexture(bCanvas), repeatX, repeatY, false),
  };
}

export function createCraneYellowTexture(size = 256) {
  const perm = makePerm(404);
  const cCanvas = makeCanvas(size, size);
  const ctx = cCanvas.getContext('2d');
  const img = ctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm(x * 0.06, y * 0.06, perm, 3);
      const streak = valueNoise2D(x * 0.02, y * 0.25, perm);
      const s = 0.88 + n * 0.14 + streak * 0.06;
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.min(255, 240 * s);
      img.data[idx + 1] = Math.min(255, 178 * s);
      img.data[idx + 2] = Math.min(255, 28 * s);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return configureRepeat(new THREE.CanvasTexture(cCanvas), 2, 2, true);
}

export function createRockTextures(size = 256) {
  const perm = makePerm(505);
  const cCanvas = makeCanvas(size, size);
  const cCtx = cCanvas.getContext('2d');
  const bCanvas = makeCanvas(size, size);
  const bCtx = bCanvas.getContext('2d');

  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n1 = fbm(x * 0.032, y * 0.045, perm, 4);
      const n2 = fbm(x * 0.11 + 19, y * 0.08 + 7, perm, 3);
      const strata = Math.sin(y * 0.095 + n1 * 5.0) * 0.5 + 0.5;
      const v = n1 * 0.52 + n2 * 0.28 + strata * 0.2;

      const idx = (y * size + x) * 4;
      cImg.data[idx] = Math.round(118 + v * 68);
      cImg.data[idx + 1] = Math.round(100 + v * 58);
      cImg.data[idx + 2] = Math.round(83 + v * 46);
      cImg.data[idx + 3] = 255;

      const bv = Math.round(v * 255);
      bImg.data[idx] = bv;
      bImg.data[idx + 1] = bv;
      bImg.data[idx + 2] = bv;
      bImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  return {
    map: configureRepeat(new THREE.CanvasTexture(cCanvas), 1, 1, true),
    bumpMap: configureRepeat(new THREE.CanvasTexture(bCanvas), 1, 1, false),
  };
}

export function createSmokePuffTexture(size = 256) {
  const perm = makePerm(777);
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const half = size * 0.5;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const n = fbm(x * 0.032 + 3, y * 0.032 + 8, perm, 4);
      const n2 = fbm(x * 0.075 + 21, y * 0.075 + 14, perm, 3);
      const edge = Math.max(0, 1 - dist / (0.78 + n * 0.28));
      const alpha = Math.pow(edge, 1.85) * (0.68 + n2 * 0.32);

      // Gentle warm top-left puff shading
      const shade = Math.min(1, 0.84 + (-dx * 0.08 - dy * 0.14) + n2 * 0.12);
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.round(252 * shade);
      img.data[idx + 1] = Math.round(245 * shade);
      img.data[idx + 2] = Math.round(236 * shade);
      img.data[idx + 3] = Math.round(Math.min(1, alpha) * 255);
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a high-resolution world-mapped terrain texture covering
 * [-worldSpan, +worldSpan] in X and Z. Seamlessly blends mossy sunlit grass,
 * gravel path from cabin porch to jetty, construction yard pad, rocky earth,
 * damp shoreline pebbles, and submerged sandy-emerald seabed.
 */
export function createTerrainTextures(worldSpan, getBayDist, getGroundHeight) {
  const size = 1024;
  const perm = makePerm(909);
  const rand = mulberry32(911);

  const cCanvas = makeCanvas(size, size);
  const cCtx = cCanvas.getContext('2d');
  const bCanvas = makeCanvas(size, size);
  const bCtx = bCanvas.getContext('2d');

  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);

  // Path control polyline from cabin porch steps curving right onto jetty root
  const pathPts = [
    [-2.75, 1.2],
    [-2.05, 1.85],
    [-1.25, 2.55],
    [-0.55, 3.25],
    [-0.08, 3.95],
  ];

  function distToSegment(px, pz, ax, az, bx, bz) {
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    let t = lenSq > 0 ? ((px - ax) * abx + (pz - az) * abz) / lenSq : 0;
    t = Math.max(0, Math.min(1, t));
    const cx = ax + abx * t;
    const cz = az + abz * t;
    return Math.hypot(px - cx, pz - cz);
  }

  function smoothstep(edge0, edge1, x) {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  for (let py = 0; py < size; py++) {
    const z = ((py / (size - 1)) * 2 - 1) * worldSpan;
    for (let px = 0; px < size; px++) {
      const x = ((px / (size - 1)) * 2 - 1) * worldSpan;

      const bayD = getBayDist(x, z);
      const h = getGroundHeight(x, z);

      const nMacro = fbm(x * 0.35 + 12, z * 0.35 + 4, perm, 4);
      const nFine = fbm(x * 2.2 + 31, z * 2.2 + 17, perm, 3);
      const nMicro = valueNoise2D(x * 7.5, z * 7.5, perm);

      // 1. Base vibrant sunlit olive-moss grass
      let r = 116 + nMacro * 46 + (nFine - 0.5) * 24 + (nMicro - 0.5) * 14;
      let g = 132 + nMacro * 44 + (nFine - 0.5) * 22 + (nMicro - 0.5) * 14;
      let b = 48 + nMacro * 18 + (nFine - 0.5) * 12;
      let bump = 0.55 + (nFine - 0.5) * 0.32 + (nMicro - 0.5) * 0.16;

      // 2. Curved gravel path from cabin porch to jetty
      let minPathD = 999;
      for (let i = 0; i < pathPts.length - 1; i++) {
        const d = distToSegment(x, z, pathPts[i][0], pathPts[i][1], pathPts[i + 1][0], pathPts[i + 1][1]);
        if (d < minPathD) minPathD = d;
      }
      const pathNoise = (nMacro - 0.5) * 0.22;
      const pathMask = 1 - smoothstep(0.68, 1.05, minPathD + pathNoise);

      // 3. Branch path / broad gravel construction yard pad under crane, lumber, timber frame, sawhorse
      const padAngle = -0.34;
      const rx = (x - 2.4) * Math.cos(padAngle) - (z + 0.55) * Math.sin(padAngle);
      const rz = (x - 2.4) * Math.sin(padAngle) + (z + 0.55) * Math.cos(padAngle);
      const padEll = Math.sqrt((rx / 4.25) ** 2 + (rz / 2.65) ** 2);
      const padMask = 1 - smoothstep(0.76, 1.06, padEll + (nMacro - 0.5) * 0.26);

      // Connector between porch path and yard pad
      const connD = distToSegment(x, z, -1.6, 1.9, 0.8, 0.4);
      const connMask = 1 - smoothstep(0.95, 1.45, connD + (nMacro - 0.5) * 0.2);

      // Also small gravel patch around cabin porch base
      const porchD = Math.hypot((x + 2.8) * 0.9, (z - 1.1) * 1.1);
      const porchMask = 1 - smoothstep(0.85, 1.45, porchD + (nMacro - 0.5) * 0.2);

      const gravelMask = Math.max(pathMask, padMask, connMask, porchMask) * smoothstep(0.99, 1.08, bayD);

      if (gravelMask > 0.001) {
        // Warm pale beige-grey speckled gravel
        const peb = valueNoise2D(x * 11.2, z * 11.2, perm);
        const gr = 160 + nFine * 28 + (peb - 0.5) * 38;
        const gg = 148 + nFine * 24 + (peb - 0.5) * 34;
        const gb = 132 + nFine * 20 + (peb - 0.5) * 30;
        r = r * (1 - gravelMask) + gr * gravelMask;
        g = g * (1 - gravelMask) + gg * gravelMask;
        b = b * (1 - gravelMask) + gb * gravelMask;
        bump = bump * (1 - gravelMask) + (0.35 + peb * 0.65) * gravelMask;
      }

      // 4. Rocky earth blend near steep slopes (cliff rim / bank drop)
      if (h < 1.18 && bayD > 0.96) {
        const slopeMask = smoothstep(1.20, 0.45, h);
        const er = 136 + (nFine - 0.5) * 32;
        const eg = 112 + (nFine - 0.5) * 28;
        const eb = 84 + (nFine - 0.5) * 22;
        r = r * (1 - slopeMask * 0.85) + er * slopeMask * 0.85;
        g = g * (1 - slopeMask * 0.85) + eg * slopeMask * 0.85;
        b = b * (1 - slopeMask * 0.85) + eb * slopeMask * 0.85;
      }

      // 5. Damp shoreline sand/pebbles & submerged seabed
      if (bayD < 1.06) {
        const shoreMask = 1 - smoothstep(0.88, 1.06, bayD);
        // Warm damp sandy pebble transition
        const peb2 = valueNoise2D(x * 9.0 + 4, z * 9.0 + 9, perm);
        const sr = 142 + (nMacro - 0.5) * 24 + (peb2 - 0.5) * 28;
        const sg = 136 + (nMacro - 0.5) * 22 + (peb2 - 0.5) * 24;
        const sb = 104 + (nMacro - 0.5) * 20 + (peb2 - 0.5) * 20;
        r = r * (1 - shoreMask) + sr * shoreMask;
        g = g * (1 - shoreMask) + sg * shoreMask;
        b = b * (1 - shoreMask) + sb * shoreMask;

        if (h < 0.0) {
          const deepMask = smoothstep(0.0, -0.95, h);
          const dr = 84 + (nFine - 0.5) * 26;
          const dg = 122 + (nFine - 0.5) * 28;
          const db = 106 + (nFine - 0.5) * 24;
          r = r * (1 - deepMask * 0.72) + dr * deepMask * 0.72;
          g = g * (1 - deepMask * 0.72) + dg * deepMask * 0.72;
          b = b * (1 - deepMask * 0.72) + db * deepMask * 0.72;
        }
      }

      const idx = (py * size + px) * 4;
      cImg.data[idx] = Math.min(255, Math.max(0, Math.round(r)));
      cImg.data[idx + 1] = Math.min(255, Math.max(0, Math.round(g)));
      cImg.data[idx + 2] = Math.min(255, Math.max(0, Math.round(b)));
      cImg.data[idx + 3] = 255;

      const bv = Math.min(255, Math.max(0, Math.round(bump * 255)));
      bImg.data[idx] = bv;
      bImg.data[idx + 1] = bv;
      bImg.data[idx + 2] = bv;
      bImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  // Sprinkle crisp tiny gravel stones along paths & seabed pebbles
  for (let i = 0; i < 1200; i++) {
    const x = (rand() * 2 - 1) * worldSpan;
    const z = (rand() * 2 - 1) * worldSpan;
    const bayD = getBayDist(x, z);
    if (bayD > 0.99) continue; // only underwater pebble dots painted crisply
    const px = ((x / worldSpan) * 0.5 + 0.5) * size;
    const py = ((z / worldSpan) * 0.5 + 0.5) * size;
    const rad = 2 + rand() * 5.5;
    const shade = 105 + Math.floor(rand() * 68);
    cCtx.fillStyle = `rgba(${shade + 12}, ${shade + 8}, ${shade - 10}, 0.55)`;
    cCtx.beginPath();
    cCtx.ellipse(px, py, rad, rad * (0.7 + rand() * 0.4), rand() * Math.PI, 0, Math.PI * 2);
    cCtx.fill();
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.anisotropy = 4;
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}
