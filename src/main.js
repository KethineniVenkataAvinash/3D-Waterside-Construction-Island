import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import { buildIsland, BASE_BOTTOM_Y } from './terrain.js';
import { buildWater } from './water.js';
import { buildCabin } from './cabin.js';
import { buildConstruction } from './construction.js';
import { buildPineTrees, buildJetty, buildRowboat } from './nature.js';
import { buildSmoke } from './smoke.js';

// --- DOM Elements ---
const canvas = document.getElementById('scene-canvas');
const sunSlider = document.getElementById('sun');
const windSlider = document.getElementById('wind');

// --- Renderer ---
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

// --- Scene & Subtle Studio Backdrop ---
const scene = new THREE.Scene();
scene.background = new THREE.Color('#a79688');
scene.fog = new THREE.Fog('#ab9a8c', 44, 96);

// Soft radial studio cyclorama dome matching the warm taupe-grey backdrop of the diorama
const backdropGeo = new THREE.SphereGeometry(72, 32, 24);
const backdropUniforms = {
  uTopColor: { value: new THREE.Color('#a4958a') },
  uMidColor: { value: new THREE.Color('#c2b2a3') },
  uBottomColor: { value: new THREE.Color('#8f7f73') },
  uGlowColor: { value: new THREE.Color('#e8d2b4') },
  uSunDir: { value: new THREE.Vector3(-0.72, 0.48, 0.5).normalize() },
};
const backdropMat = new THREE.ShaderMaterial({
  uniforms: backdropUniforms,
  side: THREE.BackSide,
  depthWrite: false,
  vertexShader: /* glsl */ `
    varying vec3 vWorldDir;
    void main() {
      vWorldDir = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 uTopColor;
    uniform vec3 uMidColor;
    uniform vec3 uBottomColor;
    uniform vec3 uGlowColor;
    uniform vec3 uSunDir;
    varying vec3 vWorldDir;
    void main() {
      float h = vWorldDir.y;
      vec3 col = mix(uBottomColor, uMidColor, smoothstep(-0.35, 0.12, h));
      col = mix(col, uTopColor, smoothstep(0.12, 0.72, h));
      // Subtle warm directional studio haze behind the sun side
      float sunGlow = pow(max(dot(normalize(vWorldDir), normalize(uSunDir)), 0.0), 4.0);
      col += uGlowColor * sunGlow * 0.16;
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
});
const backdropDome = new THREE.Mesh(backdropGeo, backdropMat);
backdropDome.name = 'studio_backdrop';
scene.add(backdropDome);

// Soft studio floor plane under the floating diorama to catch gentle contact shadow
const shadowFloorMat = new THREE.ShadowMaterial({ opacity: 0.22, color: 0x3b2c20 });
const shadowFloor = new THREE.Mesh(new THREE.CircleGeometry(28, 48), shadowFloorMat);
shadowFloor.rotation.x = -Math.PI * 0.5;
shadowFloor.position.y = BASE_BOTTOM_Y - 0.08;
shadowFloor.receiveShadow = true;
scene.add(shadowFloor);

// Soft baked radial ambient occlusion shadow right beneath the island disc
function createBaseShadowTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.18, size / 2, size / 2, size * 0.5);
  g.addColorStop(0, 'rgba(38, 28, 20, 0.42)');
  g.addColorStop(0.68, 'rgba(42, 32, 24, 0.22)');
  g.addColorStop(1, 'rgba(42, 32, 24, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}
const baseAODisc = new THREE.Mesh(
  new THREE.PlaneGeometry(21.5, 21.5),
  new THREE.MeshBasicMaterial({
    map: createBaseShadowTexture(),
    transparent: true,
    depthWrite: false,
  })
);
baseAODisc.rotation.x = -Math.PI * 0.5;
baseAODisc.position.y = BASE_BOTTOM_Y - 0.06;
scene.add(baseAODisc);

// --- Procedural Warm Studio PMREM Environment (for subtle metal & glass sheen) ---
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#c5b6a6');

  const keyBox = new THREE.Mesh(
    new THREE.SphereGeometry(4, 16, 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff0d1').multiplyScalar(2.4) })
  );
  keyBox.position.set(-14, 11, 9);
  envScene.add(keyBox);

  const skyBand = new THREE.Mesh(
    new THREE.CylinderGeometry(20, 20, 14, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: '#d8cbbd', side: THREE.BackSide })
  );
  skyBand.position.y = 4;
  envScene.add(skyBand);

  const groundBand = new THREE.Mesh(
    new THREE.SphereGeometry(18, 16, 12),
    new THREE.MeshBasicMaterial({ color: '#7a6f62', side: THREE.BackSide })
  );
  groundBand.position.y = -12;
  envScene.add(groundBand);

  const envRT = pmrem.fromScene(envScene, 0.05);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.45;
  pmrem.dispose();
  keyBox.geometry.dispose();
  keyBox.material.dispose();
  skyBand.geometry.dispose();
  skyBand.material.dispose();
  groundBand.geometry.dispose();
  groundBand.material.dispose();
}

// --- Camera & OrbitControls ---
const camera = new THREE.PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.4, 160);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.enablePan = false;
controls.target.set(0.0, 2.35, -0.15);
controls.minDistance = 8.5;
controls.maxDistance = 52;
controls.minPolarAngle = 0.16;
controls.maxPolarAngle = Math.PI * 0.495;

// Responsive initial framing matching the elevated 3/4 reference picture view
function setInitialCamera() {
  const aspect = window.innerWidth / window.innerHeight;
  const fitBoost = aspect < 1.2 ? Math.min(1.85, 1.22 / Math.max(aspect, 0.58)) : 1.15;
  const baseOffset = new THREE.Vector3(2.4, 12.2, 23.8).multiplyScalar(fitBoost);
  camera.position.copy(controls.target).add(baseOffset);
  controls.update();
}
setInitialCamera();

// --- Lighting Rig ---
const hemiLight = new THREE.HemisphereLight('#f2e4cf', '#6e6456', 0.92);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight('#ffd599', 2.95);
sunLight.castShadow = true;
sunLight.shadow.mapSize.width = 2048;
sunLight.shadow.mapSize.height = 2048;
sunLight.shadow.camera.near = 2;
sunLight.shadow.camera.far = 68;
const dShadow = 13.5;
sunLight.shadow.camera.left = -dShadow;
sunLight.shadow.camera.right = dShadow;
sunLight.shadow.camera.top = dShadow;
sunLight.shadow.camera.bottom = -dShadow;
sunLight.shadow.bias = -0.00045;
sunLight.shadow.normalBias = 0.032;
sunLight.shadow.radius = 2.6;
scene.add(sunLight);

// Soft cool-taupe bounce fill from the opposite right/back side to match studio warmth
const fillLight = new THREE.DirectionalLight('#b9c4ce', 0.52);
fillLight.position.set(16, 10, -14);
scene.add(fillLight);

// --- Build World Assemblies ---
const island = buildIsland();
scene.add(island.group);

const water = buildWater();
scene.add(water.group);

const cabin = buildCabin();
scene.add(cabin.group);

const construction = buildConstruction();
scene.add(construction.group);

const pines = buildPineTrees();
scene.add(pines.group);

const jetty = buildJetty();
scene.add(jetty.group);
water.uniforms.uPilingA.value.set(jetty.pilingAWorld.x, jetty.pilingAWorld.z);
water.uniforms.uPilingB.value.set(jetty.pilingBWorld.x, jetty.pilingBWorld.z);

const rowboat = buildRowboat(jetty.getRopeAnchorWorld());
scene.add(rowboat.group);

const smoke = buildSmoke(cabin.getChimneyMouthWorld());
scene.add(smoke.group);

// --- Dynamic Sun & Wind State ---
let sunValue = Number(sunSlider.value) / 100;
let windStrength = Number(windSlider.value) / 100;

const sunDir = new THREE.Vector3(-0.78, 0.46, 0.42).normalize();
const sunColor = new THREE.Color('#ffd599');
const skyColor = new THREE.Color('#c2b2a3');
let sunElevFactor = 0.48; // 0 = low horizon, 1 = high midday

const cLowSun = new THREE.Color('#ffaa58');
const cMidSun = new THREE.Color('#ffe9c2');
const cGoldenSun = new THREE.Color('#ffd391');

const cTopHigh = new THREE.Color('#9e958e');
const cTopLow = new THREE.Color('#8e7a72');
const cMidHigh = new THREE.Color('#c9bdb0');
const cMidLow = new THREE.Color('#c4a083');
const cBotHigh = new THREE.Color('#8d8076');
const cBotLow = new THREE.Color('#776359');

function applySun(u) {
  // u = 0: low sunrise left, u ≈ 0.30: warm late-afternoon front-left (matches reference!),
  // u ≈ 0.62: bright high afternoon, u = 1.0: low amber sunset right
  const elev =
    u < 0.62
      ? THREE.MathUtils.lerp(0.20, 0.98, Math.pow(u / 0.62, 1.35))
      : THREE.MathUtils.lerp(0.98, 0.20, Math.pow((u - 0.62) / 0.38, 1.15));

  sunElevFactor = THREE.MathUtils.clamp((elev - 0.20) / 0.78, 0, 1);

  const horizX = -Math.cos(u * Math.PI); // -1 (left) -> +1 (right)
  const horizZ = 0.44 + Math.sin(u * Math.PI) * 0.22; // gentle forward tilt so front gable stays lit
  const horizLen = Math.hypot(horizX, horizZ);
  const cosE = Math.cos(elev);
  const sinE = Math.sin(elev);

  sunDir.set((horizX / horizLen) * cosE, sinE, (horizZ / horizLen) * cosE).normalize();

  const sunRadius = 30;
  sunLight.position.copy(sunDir).multiplyScalar(sunRadius);

  // Color temperature shifts harmoniously from amber horizon -> golden late afternoon -> warm midday
  if (sunElevFactor < 0.48) {
    sunColor.copy(cLowSun).lerp(cGoldenSun, sunElevFactor / 0.48);
  } else {
    sunColor.copy(cGoldenSun).lerp(cMidSun, (sunElevFactor - 0.48) / 0.52);
  }
  sunLight.color.copy(sunColor);
  sunLight.intensity = 2.4 + sunElevFactor * 0.95;

  // Hemisphere & fill adapt softly so shadowed sides stay sculpted and rich
  hemiLight.intensity = 0.72 + sunElevFactor * 0.38;
  hemiLight.color.copy(sunColor).lerp(new THREE.Color('#efe5d6'), 0.65);
  fillLight.intensity = 0.42 + (1 - sunElevFactor) * 0.22;

  // Soft studio cyclorama dome tints warmly at sunrise/sunset
  const warmMix = 1 - Math.pow(sunElevFactor, 0.8);
  backdropUniforms.uTopColor.value.copy(cTopHigh).lerp(cTopLow, warmMix);
  backdropUniforms.uMidColor.value.copy(cMidHigh).lerp(cMidLow, warmMix);
  backdropUniforms.uBottomColor.value.copy(cBotHigh).lerp(cBotLow, warmMix);
  backdropUniforms.uGlowColor.value.copy(sunColor);
  backdropUniforms.uSunDir.value.copy(sunDir);

  skyColor.copy(backdropUniforms.uMidColor.value);
  scene.background.copy(backdropUniforms.uTopColor.value).lerp(skyColor, 0.45);
  scene.fog.color.copy(scene.background);

  // Update shadow floor tint subtly
  shadowFloorMat.opacity = 0.17 + sunElevFactor * 0.08;
}

sunSlider.addEventListener('input', () => {
  sunValue = Number(sunSlider.value) / 100;
  applySun(sunValue);
});

windSlider.addEventListener('input', () => {
  windStrength = Number(windSlider.value) / 100;
});

applySun(sunValue);

// --- Responsive Resize Handling ---
function handleResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
}
window.addEventListener('resize', handleResize);

// --- Main Animation Loop (requestAnimationFrame timestamp driven) ---
let lastTime = null;
let elapsedTime = 0;

function animate(now) {
  requestAnimationFrame(animate);

  if (lastTime === null) lastTime = now;
  const dt = Math.min((now - lastTime) * 0.001, 0.05);
  lastTime = now;
  elapsedTime += dt;

  // Update animated world systems
  island.updateWind(elapsedTime, windStrength);
  pines.updateWind(elapsedTime, windStrength);
  construction.updateWind(elapsedTime, windStrength);
  rowboat.update(elapsedTime, windStrength);
  cabin.update(elapsedTime, sunElevFactor);
  smoke.update(dt, elapsedTime, windStrength, sunColor);
  water.update(elapsedTime, windStrength, sunDir, sunColor, skyColor, rowboat.boat.position);

  controls.update();
  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
