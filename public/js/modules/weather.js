// Weather and Time of Day Preset System
import { state, saveSettings } from './state.js';
import { scene, sky, skyUniforms, dirLight, ambientLight, fillLight, mainRenderer, pipRenderer } from './scene.js';
import { droneSearchlight } from './drone.js';
import { getTerrainHeight } from './world.js';

export const WEATHER_PRESETS = ['day', 'sunset', 'night', 'rain'];
export const WEATHER_LABELS = { day: 'Sunny Day', sunset: 'Sunset', night: 'Night', rain: 'Foggy Rain' };

export let rainParticles = null;
const rainCount = 1500;

const weatherSelect = document.getElementById('weather-select');
const weatherBtn = document.getElementById('weather-btn');
const terrainMesh = scene.children.find(c => c.geometry && c.geometry.type === 'PlaneGeometry');
const lakeMesh = scene.children.find(c => c.geometry && c.geometry.type === 'CircleGeometry');

export function initRain() {
    if (rainParticles) return;
    const geom = new THREE.BufferGeometry();
    const positions = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount * 3; i += 3) {
        positions[i] = (Math.random() - 0.5) * 120;
        positions[i + 1] = Math.random() * 80;
        positions[i + 2] = (Math.random() - 0.5) * 120;
    }
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.PointsMaterial({
        color: 0x9ca3af,
        size: 0.22,
        transparent: true,
        opacity: 0.45
    });

    rainParticles = new THREE.Points(geom, mat);
    scene.add(rainParticles);
    rainParticles.visible = (state.weatherPreset === 'rain');
}

export function applyWeatherPreset(preset) {
    if (preset === 'day') {
        sky.visible = true;
        scene.background = null;
        skyUniforms['turbidity'].value = 2.2;
        skyUniforms['rayleigh'].value = 3.2;
        skyUniforms['mieCoefficient'].value = 0.005;
        skyUniforms['mieDirectionalG'].value = 0.88;
        skyUniforms['sunPosition'].value.set(120, 220, -80).normalize();

        dirLight.color.setHex(0xfff4e0);
        dirLight.intensity = 1.1;
        dirLight.position.set(120, 220, -80);

        ambientLight.color.setHex(0xffffff);
        ambientLight.intensity = 0.55;

        fillLight.color.setHex(0xc8e8ff);
        fillLight.intensity = 0.3;

        scene.fog = new THREE.FogExp2(0x9ec4e8, 0.004);
        if (terrainMesh) terrainMesh.material.color.setHex(0x4a7c40);
        if (lakeMesh) lakeMesh.material.color.setHex(0x1e6fa8);

        mainRenderer.toneMappingExposure = 0.5;
        pipRenderer.toneMappingExposure = 0.5;
        droneSearchlight.intensity = 0.0;
        if (rainParticles) rainParticles.visible = false;

    } else if (preset === 'sunset') {
        sky.visible = true;
        scene.background = null;
        skyUniforms['turbidity'].value = 10.0;
        skyUniforms['rayleigh'].value = 3.0;
        skyUniforms['mieCoefficient'].value = 0.005;
        skyUniforms['mieDirectionalG'].value = 0.7;
        skyUniforms['sunPosition'].value.set(200, 15, -80).normalize();

        dirLight.color.setHex(0xff8c42);
        dirLight.intensity = 0.75;
        dirLight.position.set(200, 15, -80);

        ambientLight.color.setHex(0xffb86c);
        ambientLight.intensity = 0.35;

        fillLight.color.setHex(0xff6b6b);
        fillLight.intensity = 0.2;

        scene.fog = new THREE.FogExp2(0xe8944a, 0.005);
        if (terrainMesh) terrainMesh.material.color.setHex(0x6b7c3a);
        if (lakeMesh) lakeMesh.material.color.setHex(0xc1440e);

        mainRenderer.toneMappingExposure = 0.38;
        pipRenderer.toneMappingExposure = 0.38;
        droneSearchlight.intensity = 0.0;
        if (rainParticles) rainParticles.visible = false;

    } else if (preset === 'night') {
        sky.visible = false;
        scene.background = new THREE.Color(0x03050f);
        skyUniforms['sunPosition'].value.set(0, -1, 0);

        dirLight.color.setHex(0x4466bb);
        dirLight.intensity = 0.08;
        dirLight.position.set(-100, 200, 50);

        ambientLight.color.setHex(0x1a2040);
        ambientLight.intensity = 0.18;

        fillLight.color.setHex(0x203060);
        fillLight.intensity = 0.1;

        scene.fog = new THREE.FogExp2(0x020408, 0.018);
        if (terrainMesh) terrainMesh.material.color.setHex(0x1a2a18);
        if (lakeMesh) lakeMesh.material.color.setHex(0x0a1830);

        mainRenderer.toneMappingExposure = 0.28;
        pipRenderer.toneMappingExposure = 0.28;
        droneSearchlight.intensity = 1.8;
        if (rainParticles) rainParticles.visible = false;

    } else if (preset === 'rain') {
        sky.visible = true;
        scene.background = null;
        skyUniforms['turbidity'].value = 20.0;
        skyUniforms['rayleigh'].value = 1.0;
        skyUniforms['mieCoefficient'].value = 0.05;
        skyUniforms['mieDirectionalG'].value = 0.5;
        skyUniforms['sunPosition'].value.set(50, 30, -50).normalize();

        dirLight.color.setHex(0xb0c4cc);
        dirLight.intensity = 0.4;
        dirLight.position.set(50, 80, -50);

        ambientLight.color.setHex(0x7a8d9a);
        ambientLight.intensity = 0.5;

        fillLight.color.setHex(0x8090a0);
        fillLight.intensity = 0.15;

        scene.fog = new THREE.FogExp2(0x8899aa, 0.022);
        if (terrainMesh) terrainMesh.material.color.setHex(0x3b5c38);
        if (lakeMesh) lakeMesh.material.color.setHex(0x2a4a58);

        mainRenderer.toneMappingExposure = 0.55;
        pipRenderer.toneMappingExposure = 0.55;
        droneSearchlight.intensity = 0.6;
        if (rainParticles) rainParticles.visible = true;
    }
}

export function updateRainParticles(dt) {
    if (state.weatherPreset === 'rain' && rainParticles) {
        const positions = rainParticles.geometry.attributes.position.array;
        for (let i = 0; i < rainCount * 3; i += 3) {
            positions[i + 1] -= 32 * dt;

            const worldX = positions[i];
            const worldY = positions[i + 1];
            const worldZ = positions[i + 2];

            const dx = worldX - state.dronePos.x;
            const dz = worldZ - state.dronePos.z;

            if (worldY < getTerrainHeight(worldX, worldZ) || Math.abs(dx) > 60 || Math.abs(dz) > 60) {
                positions[i] = state.dronePos.x + (Math.random() - 0.5) * 120;
                positions[i + 1] = state.dronePos.y + 40 + Math.random() * 40;
                positions[i + 2] = state.dronePos.z + (Math.random() - 0.5) * 120;
            }
        }
        rainParticles.geometry.attributes.position.needsUpdate = true;
    }
}

export function toggleWeather() {
    const idx = WEATHER_PRESETS.indexOf(state.weatherPreset);
    state.weatherPreset = WEATHER_PRESETS[(idx + 1) % WEATHER_PRESETS.length];
    saveSettings({ weatherPreset: state.weatherPreset });
    applyWeatherPreset(state.weatherPreset);
    updateWeatherUI();
}

export function updateWeatherUI() {
    if (weatherSelect) weatherSelect.value = state.weatherPreset;
    if (weatherBtn) {
        const label = WEATHER_LABELS[state.weatherPreset] || 'Day';
        weatherBtn.setAttribute('data-tooltip', `Cycle Weather: ${label} (W)`);
        weatherBtn.classList.toggle('active-state', state.weatherPreset !== 'day');
    }
    document.querySelectorAll('.weather-preset-btn').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-preset') === state.weatherPreset);
    });
}
export { rainCount };
