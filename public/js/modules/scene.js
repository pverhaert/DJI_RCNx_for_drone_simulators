// Three.js Scene Configuration
export const PILOT_POS = new THREE.Vector3(0, 1.65, -6.0); // 6m behind pad, eye height 1.65m

export const mainCanvas = document.getElementById('simulator-canvas');
export const pipCanvas = document.getElementById('drone-cam-canvas');

// Single renderer renders both views into their respective canvases
export const mainRenderer = new THREE.WebGLRenderer({ canvas: mainCanvas, antialias: true });
mainRenderer.setPixelRatio(window.devicePixelRatio);
mainRenderer.shadowMap.enabled = true;
mainRenderer.shadowMap.type = THREE.PCFSoftShadowMap;
mainRenderer.toneMapping = THREE.ACESFilmicToneMapping;
mainRenderer.toneMappingExposure = 0.5;

export const pipRenderer = new THREE.WebGLRenderer({ canvas: pipCanvas, antialias: true, alpha: true });
pipRenderer.setPixelRatio(window.devicePixelRatio);
pipRenderer.shadowMap.enabled = false;
pipRenderer.toneMapping = THREE.ACESFilmicToneMapping;
pipRenderer.toneMappingExposure = 0.5;

export const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x9ec4e8, 0.004); // Real horizon-blue fog blending

// ── Procedural Sky (Preetham Atmospheric Scattering via THREE.Sky) ──────────
export const sky = new THREE.Sky();
sky.scale.setScalar(450000);
scene.add(sky);

export const skyUniforms = sky.material.uniforms;
skyUniforms['turbidity'].value = 2.2; // High atmospheric clarity
skyUniforms['rayleigh'].value = 3.2; // Strong Rayleigh scattering for rich gradient
skyUniforms['mieCoefficient'].value = 0.005;
skyUniforms['mieDirectionalG'].value = 0.88;

// Sun direction
export const sunPosition = new THREE.Vector3(120, 220, -80).normalize();
skyUniforms['sunPosition'].value.copy(sunPosition);

// ── Cameras ────────────────────────────────────────────────────────────────
// Main: Pilot standing at take-off
export const pilotCam = new THREE.PerspectiveCamera(68, mainCanvas.clientWidth / mainCanvas.clientHeight, 0.1, 1000);
pilotCam.position.copy(PILOT_POS);
pilotCam.lookAt(new THREE.Vector3(0, 3, 0));

// PiP: Drone's onboard camera (tilted down by gimbal angle)
export const droneCam = new THREE.PerspectiveCamera(70, pipCanvas.clientWidth / pipCanvas.clientHeight, 0.1, 800);

// ── Lights ─────────────────────────────────────────────────────────────────
export const ambientLight = new THREE.AmbientLight(0xffffff, 0.55);
scene.add(ambientLight);

export const dirLight = new THREE.DirectionalLight(0xfff4e0, 1.1); // Warm sunlight
dirLight.position.set(120, 220, -80);
dirLight.castShadow = true;
dirLight.shadow.mapSize.width = 2048;
dirLight.shadow.mapSize.height = 2048;
dirLight.shadow.camera.near = 0.5;
dirLight.shadow.camera.far = 500;
const d = 80;
dirLight.shadow.camera.left = -d;
dirLight.shadow.camera.right = d;
dirLight.shadow.camera.top = d;
dirLight.shadow.camera.bottom = -d;
dirLight.shadow.bias = -0.0003;
scene.add(dirLight);

// Soft fill light from opposite side
export const fillLight = new THREE.DirectionalLight(0xc8e8ff, 0.3);
fillLight.position.set(-80, 60, 60);
scene.add(fillLight);
