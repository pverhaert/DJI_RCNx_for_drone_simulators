// DJI Mini GPS simulator — Dual-camera: Pilot ground view + Drone FPV PiP
import { state, RTH_STATE, loadSettings, saveSettings } from './modules/state.js';
import {
    scene,
    mainCanvas,
    pipCanvas,
    mainRenderer,
    pipRenderer,
    pilotCam,
    droneCam,
    PILOT_POS
} from './modules/scene.js';
import {
    getTerrainHeight,
    buildWorld,
    targetRingMat,
    updateActiveBalloons,
    updateActiveTrees
} from './modules/world.js';
import {
    droneGroup,
    gimbalGroup,
    props,
    droneWidth,
    droneLength,
    droneHeight,
    droneRadius,
    droneSittingHeight
} from './modules/drone.js';
import {
    updatePhysics,
    setTargetRingMat,
    triggerCrash
} from './modules/physics.js';
import {
    initAudio,
    resumeAudio,
    muteAudio,
    playLandingPing
} from './modules/audio.js';
import {
    initRain,
    applyWeatherPreset,
    toggleWeather,
    updateWeatherUI,
    updateRainParticles,
    rainParticles
} from './modules/weather.js';
import {
    updateAcademyHUD,
    updateAcademyUI,
    toggleAcademy,
    stopAcademy,
    updateAcademy
} from './modules/academy.js';

// DOM Elements
const statusDot = document.getElementById('status-dot');
const statusText = document.getElementById('status-text');
const gravitySelect = document.getElementById('gravity-select');
const audioSelect = document.getElementById('audio-select');
const modeLayoutLabel = document.getElementById('mode-layout-label');
const resetBtn = document.getElementById('reset-btn');
const crashOverlay = document.getElementById('crash-overlay');
const focusOverlay = document.getElementById('focus-overlay');
const gimbalTiltLabel = document.getElementById('gimbal-tilt-label');
const pipWrapper = document.getElementById('pip-wrapper');
const pipSwapBtn = document.getElementById('pip-swap-btn');
const swapViewsBtn = document.getElementById('swap-views-btn');
const pipLabel = document.getElementById('pip-label');
const mainViewLabel = document.getElementById('main-view-label');
const pipViewLabel = document.getElementById('pip-view-label');
const randomizeBtn = document.getElementById('randomize-btn');
const randomizeSidebarBtn = document.getElementById('randomize-sidebar-btn');
const fullscreenBtn = document.getElementById('fullscreen-btn');
const fullscreenSidebarBtn = document.getElementById('fullscreen-sidebar-btn');
const simContainer = document.getElementById('sim-container');
const rthBtn = document.getElementById('rth-btn');
const trailBtn = document.getElementById('trail-btn');
const proModeBtn = document.getElementById('pro-mode-btn');
const radarAudioBtn = document.getElementById('radar-audio-btn');
const radarAudioSelect = document.getElementById('radar-audio-select');
const motorAudioBtn = document.getElementById('motor-audio-btn');
const autobrakeBtn = document.getElementById('autobrake-btn');
const autobrakeSelect = document.getElementById('autobrake-select');
const weatherBtn = document.getElementById('weather-btn');
const weatherSelect = document.getElementById('weather-select');
const densityBtn = document.getElementById('density-btn');
const densityFlyoutPanel = document.getElementById('density-flyout-panel');
const academyBtn = document.getElementById('academy-btn');
const settingsBtn = document.getElementById('settings-btn');
const closeDrawerBtn = document.getElementById('close-drawer-btn');
const settingsDrawer = document.getElementById('settings-drawer');
const gimbalModeSelect = document.getElementById('gimbal-mode-select');
const gimbalStabilizationBtn = document.getElementById('gimbal-stabilization-btn');
const fpvLaserBtn = document.getElementById('fpv-laser-btn');

// Speed limits controls
const speedBtn = document.getElementById('speed-btn');
const speedFlyoutPanel = document.getElementById('speed-flyout-panel');
const speedSliderThrottle = document.getElementById('speed-slider-throttle');
const speedValThrottle = document.getElementById('speed-val-throttle');
const speedSliderPitch = document.getElementById('speed-slider-pitch');
const speedValPitch = document.getElementById('speed-val-pitch');
const speedSliderRoll = document.getElementById('speed-slider-roll');
const speedValRoll = document.getElementById('speed-val-roll');
const speedSliderYaw = document.getElementById('speed-slider-yaw');
const speedValYaw = document.getElementById('speed-val-yaw');


// Altimeter / Speed telemetry HUD
const teleSpd = document.getElementById('telemetry-spd');
const teleAlt = document.getElementById('telemetry-alt');
const teleGpsState = document.getElementById('telemetry-state');
const hudGravity = document.getElementById('hud-gravity');

// Flight path visualizer variables
const maxTrailPoints = 150;
let trailMesh = null;
let trailGeometry = null;

// Initialize settings
loadSettings();

// Sync select elements and buttons to values
if (gravitySelect) gravitySelect.value = state.gravityEnabled ? '1' : '0';
if (audioSelect) audioSelect.value = state.audioEnabled ? '1' : '0';
if (hudGravity) hudGravity.innerText = state.gravityEnabled ? 'AUTO-HOVER' : 'ZERO-G FLOAT';
if (fpvLaserBtn) fpvLaserBtn.classList.toggle('active-state', state.fpvLaserEnabled);

// ── View Swap ──────────────────────────────────────────────────────────────
const mainCamBadge = document.querySelector('.pilot-cam-label');

function updateCameraAspects() {
    const mw = mainCanvas.clientWidth, mh = mainCanvas.clientHeight;
    const pw = pipCanvas.clientWidth, ph = pipCanvas.clientHeight;

    if (state.viewsSwapped) {
        droneCam.aspect = mw / mh;
        pilotCam.aspect = pw / ph;
    } else {
        pilotCam.aspect = mw / mh;
        droneCam.aspect = pw / ph;
    }
    pilotCam.updateProjectionMatrix();
    droneCam.updateProjectionMatrix();
}

function syncViewLabels() {
    if (state.viewsSwapped) {
        if (mainCamBadge) {
            mainCamBadge.textContent = 'DRONE CAM · FPV';
            mainCamBadge.style.color = 'rgba(16, 185, 129, 0.9)';
            mainCamBadge.style.textShadow = '0 0 6px rgba(16, 185, 129, 0.5)';
        }
        if (pipLabel) pipLabel.textContent = 'PILOT CAM · GROUND';
        if (mainViewLabel) {
            mainViewLabel.textContent = 'Drone Camera';
            mainViewLabel.style.color = 'var(--accent-green)';
        }
        if (pipViewLabel) {
            pipViewLabel.textContent = 'Pilot (Ground)';
            pipViewLabel.style.color = 'var(--accent-cyan)';
        }
    } else {
        if (mainCamBadge) {
            mainCamBadge.textContent = 'PILOT CAM · GROUND LEVEL';
            mainCamBadge.style.color = 'rgba(6, 182, 212, 0.8)';
            mainCamBadge.style.textShadow = '0 0 6px rgba(6, 182, 212, 0.4)';
        }
        if (pipLabel) pipLabel.textContent = 'DRONE CAM · FPV';
        if (mainViewLabel) {
            mainViewLabel.textContent = 'Pilot (Ground)';
            mainViewLabel.style.color = 'var(--accent-cyan)';
        }
        if (pipViewLabel) {
            pipViewLabel.textContent = 'Drone Camera';
            pipViewLabel.style.color = 'var(--accent-green)';
        }
    }
    updateCameraAspects();
}

function swapViews() {
    state.viewsSwapped = !state.viewsSwapped;
    saveSettings({ viewsSwapped: state.viewsSwapped });
    syncViewLabels();
}

// ── Fullscreen Mode ────────────────────────────────────────────────────────
function toggleFullscreen() {
    if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {
            simContainer.classList.toggle('fullscreen');
            setTimeout(handleResize, 350);
        });
    } else {
        document.exitFullscreen().catch(() => { });
    }
}

document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement) {
        simContainer.classList.add('fullscreen');
    } else {
        simContainer.classList.remove('fullscreen');
    }
    setTimeout(handleResize, 350);
});

// ── Obstacle Configuration ──────────────────────────────────────────────────
function syncObstacleButtons() {
    document.querySelectorAll('.obstacle-toggle-btn').forEach(btn => {
        const type = btn.getAttribute('data-obstacle');
        if (type && state.obstacleTypes[type] !== undefined) {
            btn.classList.toggle('active', state.obstacleTypes[type]);
        }
    });
}

function initObstacleButtons() {
    document.querySelectorAll('.obstacle-toggle-btn').forEach(btn => {
        btn.addEventListener('click', e => {
            e.stopPropagation();
            const type = btn.getAttribute('data-obstacle');
            if (type && state.obstacleTypes[type] !== undefined) {
                const updatedTypes = { ...state.obstacleTypes };
                updatedTypes[type] = !updatedTypes[type];
                saveSettings({ obstacleTypes: updatedTypes });
                syncObstacleButtons();
                randomizeWorld();
            }
        });
    });
}

// ── Randomize World ────────────────────────────────────────────────────────
function randomizeWorld() {
    buildWorld(Math.random());
    resetDrone();
}

// ── Reset ──────────────────────────────────────────────────────────────────
function resetDrone() {
    state.dronePos.set(0, droneSittingHeight, 0);
    state.droneVel.set(0, 0, 0);
    state.currentYaw = state.currentPitch = state.currentRoll = 0;
    state.targetAltitude = droneSittingHeight;
    state.isCrashed = false;
    state.isLanded = true;
    state.rthPhase = RTH_STATE.INACTIVE;
    state.trailHistory = [];
    if (trailGeometry) trailGeometry.setDrawRange(0, 0);
    if (teleGpsState) {
        teleGpsState.classList.remove('telemetry-rth-blink');
    }

    const mainHUD = document.getElementById('main-landing-hud');
    const pipHUD = document.getElementById('pip-landing-hud');
    if (mainHUD) mainHUD.style.display = 'none';
    if (pipHUD) pipHUD.style.display = 'none';

    if (crashOverlay) crashOverlay.style.display = 'none';

    // Clear auto-brake state
    state.isAutoBraking = false;
    state.activeBrakeObstacle = null;
    const autobrakeOverlay = document.getElementById('autobrake-overlay');
    if (autobrakeOverlay) autobrakeOverlay.style.display = 'none';
    const autobrakeDetails = document.getElementById('autobrake-details');
    if (autobrakeDetails) autobrakeDetails.innerHTML = "";

    console.log('DJI Mini spawned at landing pad.');
}

// ── Settings Drawer ────────────────────────────────────────────────────────
function toggleSettingsDrawer() {
    if (settingsDrawer) {
        settingsDrawer.classList.toggle('open');
        const isOpen = settingsDrawer.classList.contains('open');
        if (settingsBtn) {
            if (isOpen) {
                settingsBtn.classList.add('active-state');
            } else {
                settingsBtn.classList.remove('active-state');
            }
        }
    }
}

// ── Keyboard / Mouse controls ──────────────────────────────────────────────
const keysPressed = {};

window.addEventListener('keydown', e => {
    initAudio();
    resumeAudio();

    keysPressed[e.key.toLowerCase()] = true;
    if (e.key === 'r' || e.key === 'R') resetDrone();
    if (e.key === 'm' || e.key === 'M') {
        state.audioEnabled = !state.audioEnabled;
        if (audioSelect) audioSelect.value = state.audioEnabled ? '1' : '0';
        if (!state.audioEnabled) muteAudio();
        saveSettings({ audioEnabled: state.audioEnabled });
        updateMotorAudioUI();
    }
    if (e.key === 'v' || e.key === 'V') swapViews();
    if (e.key === 'n' || e.key === 'N') randomizeWorld();
    if (e.key === 'f' || e.key === 'F') toggleFullscreen();
    if (e.key === 'h' || e.key === 'H') toggleRTH();
    if (e.key === 't' || e.key === 'T') toggleTrail();
    if (e.key === 'o' || e.key === 'O') {
        state.radarAudioEnabled = !state.radarAudioEnabled;
        saveSettings({ radarAudioEnabled: state.radarAudioEnabled });
        updateRadarAudioUI();
    }
    if (e.key === 'g' || e.key === 'G') {
        state.gimbalHorizonLock = !state.gimbalHorizonLock;
        saveSettings({ gimbalHorizonLock: state.gimbalHorizonLock });
        updateGimbalUI();
    }
    if (e.key === 'b' || e.key === 'B') {
        state.autoBrakeEnabled = !state.autoBrakeEnabled;
        saveSettings({ autoBrakeEnabled: state.autoBrakeEnabled });
        updateAutoBrakeUI();
    }
    if (e.key === 'w' || e.key === 'W') toggleWeather();
    if (e.key === 'a' || e.key === 'A') toggleAcademy(resetDrone);
    if (e.key === 's' || e.key === 'S' || e.key === ',') toggleSettingsDrawer();
});

window.addEventListener('keyup', e => {
    keysPressed[e.key.toLowerCase()] = false;
});

// Select change listeners
if (gravitySelect) {
    gravitySelect.addEventListener('change', e => {
        state.gravityEnabled = parseInt(e.target.value, 10) === 1;
        if (hudGravity) hudGravity.innerText = state.gravityEnabled ? 'AUTO-HOVER' : 'ZERO-G FLOAT';
        saveSettings({ gravityEnabled: state.gravityEnabled });
    });
}

if (audioSelect) {
    audioSelect.addEventListener('change', e => {
        state.audioEnabled = parseInt(e.target.value, 10) === 1;
        if (!state.audioEnabled) muteAudio();
        saveSettings({ audioEnabled: state.audioEnabled });
        updateMotorAudioUI();
    });
}

if (gimbalModeSelect) {
    gimbalModeSelect.value = state.gimbalHorizonLock ? 'lock' : 'fpv';
    gimbalModeSelect.addEventListener('change', e => {
        state.gimbalHorizonLock = e.target.value === 'lock';
        saveSettings({ gimbalHorizonLock: state.gimbalHorizonLock });
        updateGimbalUI();
    });
}

// Button listeners
if (settingsBtn) settingsBtn.addEventListener('click', toggleSettingsDrawer);
if (closeDrawerBtn) closeDrawerBtn.addEventListener('click', toggleSettingsDrawer);
document.addEventListener('click', (e) => {
    if (settingsDrawer && settingsDrawer.classList.contains('open')) {
        if (!settingsDrawer.contains(e.target) && settingsBtn && !settingsBtn.contains(e.target)) {
            toggleSettingsDrawer();
        }
    }
});
// Speed limits sliders & UI updates

function updateSpeedUI() {
    if (speedSliderThrottle && speedValThrottle) {
        speedSliderThrottle.value = state.maxThrottleSpeed;
        speedValThrottle.innerText = `${Number(state.maxThrottleSpeed).toFixed(1)} m/s`;
    }
    if (speedSliderPitch && speedValPitch) {
        speedSliderPitch.value = state.maxPitchSpeed;
        speedValPitch.innerText = `${Number(state.maxPitchSpeed).toFixed(1)} m/s`;
    }
    if (speedSliderRoll && speedValRoll) {
        speedSliderRoll.value = state.maxRollSpeed;
        speedValRoll.innerText = `${Number(state.maxRollSpeed).toFixed(1)} m/s`;
    }
    if (speedSliderYaw && speedValYaw) {
        speedSliderYaw.value = state.maxYawSpeed;
        speedValYaw.innerText = `${Math.round(state.maxYawSpeed)}°/s`;
    }
}
updateSpeedUI();

if (speedSliderThrottle) {
    speedSliderThrottle.addEventListener('input', e => {
        const val = parseFloat(e.target.value);
        state.maxThrottleSpeed = val;
        if (speedValThrottle) speedValThrottle.innerText = `${val.toFixed(1)} m/s`;
        saveSettings({ maxThrottleSpeed: state.maxThrottleSpeed });
    });
}
if (speedSliderPitch) {
    speedSliderPitch.addEventListener('input', e => {
        const val = parseFloat(e.target.value);
        state.maxPitchSpeed = val;
        if (speedValPitch) speedValPitch.innerText = `${val.toFixed(1)} m/s`;
        saveSettings({ maxPitchSpeed: state.maxPitchSpeed });
    });
}
if (speedSliderRoll) {
    speedSliderRoll.addEventListener('input', e => {
        const val = parseFloat(e.target.value);
        state.maxRollSpeed = val;
        if (speedValRoll) speedValRoll.innerText = `${val.toFixed(1)} m/s`;
        saveSettings({ maxRollSpeed: state.maxRollSpeed });
    });
}
if (speedSliderYaw) {
    speedSliderYaw.addEventListener('input', e => {
        const val = parseFloat(e.target.value);
        state.maxYawSpeed = val;
        if (speedValYaw) speedValYaw.innerText = `${Math.round(val)}°/s`;
        saveSettings({ maxYawSpeed: state.maxYawSpeed });
    });
}

if (resetBtn) resetBtn.addEventListener('click', () => resetDrone());
if (rthBtn) rthBtn.addEventListener('click', () => toggleRTH());
if (trailBtn) trailBtn.addEventListener('click', () => toggleTrail());
if (gimbalStabilizationBtn) gimbalStabilizationBtn.addEventListener('click', () => {
    state.gimbalHorizonLock = !state.gimbalHorizonLock;
    saveSettings({ gimbalHorizonLock: state.gimbalHorizonLock });
    updateGimbalUI();
});
if (radarAudioBtn) radarAudioBtn.addEventListener('click', () => {
    state.radarAudioEnabled = !state.radarAudioEnabled;
    saveSettings({ radarAudioEnabled: state.radarAudioEnabled });
    updateRadarAudioUI();
});
if (radarAudioSelect) {
    radarAudioSelect.value = state.radarAudioEnabled ? '1' : '0';
    radarAudioSelect.addEventListener('change', e => {
        state.radarAudioEnabled = parseInt(e.target.value, 10) === 1;
        saveSettings({ radarAudioEnabled: state.radarAudioEnabled });
        updateRadarAudioUI();
    });
}

// Radar Volume Slider & Flyout Mute Button logic
const radarVolumeSlider = document.getElementById('radar-volume-slider');
const radarVolumeVal = document.getElementById('radar-volume-val');
const radarMuteBtn = document.getElementById('radar-mute-btn');

if (radarVolumeSlider) {
    if (state.radarVolume === undefined) state.radarVolume = 0.8;
    const volPercent = Math.round(state.radarVolume * 100);
    radarVolumeSlider.value = volPercent;
    if (radarVolumeVal) radarVolumeVal.innerText = `${volPercent}%`;

    radarVolumeSlider.addEventListener('input', e => {
        const val = parseInt(e.target.value, 10);
        state.radarVolume = val / 100;
        if (radarVolumeVal) radarVolumeVal.innerText = `${val}%`;
        saveSettings({ radarVolume: state.radarVolume });
    });
}

if (radarMuteBtn) {
    radarMuteBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        state.radarAudioEnabled = !state.radarAudioEnabled;
        saveSettings({ radarAudioEnabled: state.radarAudioEnabled });
        updateRadarAudioUI();
    });
}

if (motorAudioBtn) motorAudioBtn.addEventListener('click', () => {
    state.audioEnabled = !state.audioEnabled;
    if (!state.audioEnabled) muteAudio();
    saveSettings({ audioEnabled: state.audioEnabled });
    updateMotorAudioUI();
});

// Motor Volume Slider & Flyout Mute Button logic
const motorVolumeSlider = document.getElementById('motor-volume-slider');
const motorVolumeVal = document.getElementById('motor-volume-val');
const motorMuteBtn = document.getElementById('motor-mute-btn');

if (motorVolumeSlider) {
    if (state.motorVolume === undefined) state.motorVolume = 0.2;
    const volPercent = Math.round(state.motorVolume * 100);
    motorVolumeSlider.value = volPercent;
    if (motorVolumeVal) motorVolumeVal.innerText = `${volPercent}%`;

    motorVolumeSlider.addEventListener('input', e => {
        const val = parseInt(e.target.value, 10);
        state.motorVolume = val / 100;
        if (motorVolumeVal) motorVolumeVal.innerText = `${val}%`;
        saveSettings({ motorVolume: state.motorVolume });
    });
}

if (motorMuteBtn) {
    motorMuteBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        state.audioEnabled = !state.audioEnabled;
        if (!state.audioEnabled) muteAudio();
        saveSettings({ audioEnabled: state.audioEnabled });
        updateMotorAudioUI();
    });
}

if (autobrakeBtn) autobrakeBtn.addEventListener('click', () => {
    state.autoBrakeEnabled = !state.autoBrakeEnabled;
    saveSettings({ autoBrakeEnabled: state.autoBrakeEnabled });
    updateAutoBrakeUI();
});
if (fpvLaserBtn) fpvLaserBtn.addEventListener('click', () => {
    state.fpvLaserEnabled = !state.fpvLaserEnabled;
    saveSettings({ fpvLaserEnabled: state.fpvLaserEnabled });
    fpvLaserBtn.classList.toggle('active-state', state.fpvLaserEnabled);
});
if (autobrakeSelect) {
    autobrakeSelect.value = state.autoBrakeEnabled ? '1' : '0';
    autobrakeSelect.addEventListener('change', e => {
        state.autoBrakeEnabled = parseInt(e.target.value, 10) === 1;
        saveSettings({ autoBrakeEnabled: state.autoBrakeEnabled });
        updateAutoBrakeUI();
    });
}

if (weatherBtn) weatherBtn.addEventListener('click', () => toggleWeather());

// Weather presets buttons logic
document.querySelectorAll('.weather-preset-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const preset = btn.getAttribute('data-preset');
        if (!preset) return; // Ignore if it's not a weather preset button (e.g. sharing classes)
        state.weatherPreset = preset;
        saveSettings({ weatherPreset: state.weatherPreset });
        applyWeatherPreset(state.weatherPreset);
        updateWeatherUI();
    });
});

// Density presets buttons logic
function updateDensityUI() {
    document.querySelectorAll('.density-preset-btn').forEach(btn => {
        const val = parseFloat(btn.getAttribute('data-density'));
        if (Math.abs(state.obstacleDensity - val) < 0.05) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });
}

document.querySelectorAll('.density-preset-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const val = parseFloat(btn.getAttribute('data-density'));
        state.obstacleDensity = val;
        saveSettings({ obstacleDensity: val });
        updateDensityUI();
        randomizeWorld();
    });
});

if (weatherSelect) {
    weatherSelect.value = state.weatherPreset;
    weatherSelect.addEventListener('change', e => {
        state.weatherPreset = e.target.value;
        saveSettings({ weatherPreset: state.weatherPreset });
        applyWeatherPreset(state.weatherPreset);
        updateWeatherUI();
    });
}

if (academyBtn) academyBtn.addEventListener('click', () => toggleAcademy(resetDrone));
const academyCloseBtn = document.getElementById('academy-close-btn');
if (academyCloseBtn) academyCloseBtn.addEventListener('click', () => stopAcademy());

// View Swap listeners
if (pipSwapBtn) {
    pipSwapBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        swapViews();
    });
}
if (swapViewsBtn) swapViewsBtn.addEventListener('click', () => swapViews());
if (pipWrapper) {
    pipWrapper.addEventListener('click', (e) => {
        if (e.target !== pipSwapBtn && !pipSwapBtn.contains(e.target)) {
            swapViews();
        }
    });
}

// ── UI Updates Sync ────────────────────────────────────────────────────────
function updateRadarAudioUI() {
    if (radarAudioSelect) radarAudioSelect.value = state.radarAudioEnabled ? '1' : '0';
    if (radarAudioBtn) {
        radarAudioBtn.classList.toggle('active-state', state.radarAudioEnabled);
        radarAudioBtn.setAttribute('data-tooltip', `Toggle Radar Audio: ${state.radarAudioEnabled ? 'ON (O)' : 'OFF (O)'}`);
    }
    const radarMuteBtn = document.getElementById('radar-mute-btn');
    if (radarMuteBtn) {
        radarMuteBtn.classList.toggle('muted', !state.radarAudioEnabled);
        const unmutedIcon = radarMuteBtn.querySelector('.icon-unmuted');
        const mutedIcon = radarMuteBtn.querySelector('.icon-muted');
        if (unmutedIcon && mutedIcon) {
            unmutedIcon.style.display = state.radarAudioEnabled ? 'block' : 'none';
            mutedIcon.style.display = state.radarAudioEnabled ? 'none' : 'block';
        }
    }
}

function updateMotorAudioUI() {
    if (audioSelect) audioSelect.value = state.audioEnabled ? '1' : '0';
    if (motorAudioBtn) {
        motorAudioBtn.classList.toggle('active-state', state.audioEnabled);
        motorAudioBtn.setAttribute('data-tooltip', `Toggle Motor Audio: ${state.audioEnabled ? 'ON (M)' : 'OFF (M)'}`);
    }
    const motorMuteBtn = document.getElementById('motor-mute-btn');
    if (motorMuteBtn) {
        motorMuteBtn.classList.toggle('muted', !state.audioEnabled);
        const unmutedIcon = motorMuteBtn.querySelector('.icon-unmuted');
        const mutedIcon = motorMuteBtn.querySelector('.icon-muted');
        if (unmutedIcon && mutedIcon) {
            unmutedIcon.style.display = state.audioEnabled ? 'block' : 'none';
            mutedIcon.style.display = state.audioEnabled ? 'none' : 'block';
        }
    }
}

function updateAutoBrakeUI() {
    if (autobrakeSelect) autobrakeSelect.value = state.autoBrakeEnabled ? '1' : '0';
    if (autobrakeBtn) {
        autobrakeBtn.classList.toggle('active-state', state.autoBrakeEnabled);
        autobrakeBtn.setAttribute('data-tooltip', `Toggle Auto-Brake: ${state.autoBrakeEnabled ? 'ON (B)' : 'OFF (B)'}`);
    }
}

function updateGimbalUI() {
    if (gimbalModeSelect) gimbalModeSelect.value = state.gimbalHorizonLock ? 'lock' : 'fpv';
    if (gimbalStabilizationBtn) {
        gimbalStabilizationBtn.classList.toggle('active-state', state.gimbalHorizonLock);
        gimbalStabilizationBtn.setAttribute('data-tooltip', `Toggle Gimbal Horizon Lock: ${state.gimbalHorizonLock ? 'ON (G)' : 'OFF (G)'}`);
    }
}

function updateTrailUI() {
    if (trailBtn) {
        trailBtn.classList.toggle('active-state', state.trailEnabled);
        trailBtn.setAttribute('data-tooltip', `Toggle Flight Trail: ${state.trailEnabled ? 'ON (T)' : 'OFF (T)'}`);
    }
}

function toggleTrail() {
    state.trailEnabled = !state.trailEnabled;
    saveSettings({ trailEnabled: state.trailEnabled });
    if (!state.trailEnabled) {
        state.trailHistory = [];
        if (trailGeometry) trailGeometry.setDrawRange(0, 0);
    }
    updateTrailUI();
}

function toggleRTH() {
    if (state.isCrashed) return;
    if (state.rthPhase !== RTH_STATE.INACTIVE) {
        state.rthPhase = RTH_STATE.INACTIVE;
        console.log('RTH canceled. Manual control restored.');
    } else {
        if (state.isLanded) {
            console.log('Cannot RTH: Drone is landed.');
            return;
        }
        state.rthPhase = RTH_STATE.CLIMB;
        state.lastRTHBeepTime = performance.now();
        console.log('RTH initiated. Climbing to safe altitude.');
    }
}

// ── Gamepad Listeners ──────────────────────────────────────────────────────
window.addEventListener('gamepadconnected', e => {
    state.gamepadIndex = e.gamepad.index;
    if (statusDot) statusDot.classList.add('connected');
    if (statusText) statusText.innerText = 'Gamepad Active';
});

window.addEventListener('gamepaddisconnected', e => {
    if (state.gamepadIndex === e.gamepad.index) {
        state.gamepadIndex = null;
        if (statusDot) statusDot.classList.remove('connected');
        if (statusText) statusText.innerText = 'Gamepad Disconnected';
        muteAudio();
    }
});

// ── Focus Listeners ────────────────────────────────────────────────────────
document.body.addEventListener('click', () => {
    initAudio();
    resumeAudio();
    if (!state.isFocused) {
        state.isFocused = true;
        if (focusOverlay) focusOverlay.style.display = 'none';
    }
});

window.addEventListener('blur', () => {
    state.isFocused = false;
    if (focusOverlay) focusOverlay.style.display = 'flex';
    muteAudio();
});

// Fetch config from server
async function fetchConfig() {
    try {
        const r = await fetch('/api/config');
        if (r.ok) {
            const d = await r.json();
            state.STICK_MODE = d.STICK_MODE || 2;
            if (modeLayoutLabel) modeLayoutLabel.innerText = `Mode ${state.STICK_MODE}`;
        }
    } catch {
        console.warn('Could not reach API config. Defaulting to Mode 2.');
    }
}
fetchConfig();

// ── Resize ─────────────────────────────────────────────────────────────────
function handleResize() {
    const w = mainCanvas.clientWidth;
    const h = mainCanvas.clientHeight;
    mainRenderer.setSize(w, h, false);

    const pw = pipCanvas.clientWidth;
    const ph = pipCanvas.clientHeight;
    pipRenderer.setSize(pw, ph, false);

    updateCameraAspects();
}
window.addEventListener('resize', handleResize);
handleResize();

// ── Flight Trail (Feature 6) & Landing Grid (Feature 12) ──
function initTrail3D() {
    if (trailMesh) return;

    trailGeometry = new THREE.BufferGeometry();
    const positions = new Float32Array(maxTrailPoints * 2 * 3);
    const colors = new Float32Array(maxTrailPoints * 2 * 3);
    const alphas = new Float32Array(maxTrailPoints * 2);

    trailGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    trailGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    trailGeometry.setAttribute('alpha', new THREE.BufferAttribute(alphas, 1));

    const indices = [];
    for (let i = 0; i < maxTrailPoints - 1; i++) {
        const v0 = i * 2;
        const v1 = i * 2 + 1;
        const v2 = (i + 1) * 2;
        const v3 = (i + 1) * 2 + 1;
        indices.push(v0, v1, v2);
        indices.push(v2, v1, v3);
    }
    trailGeometry.setIndex(indices);

    const trailMaterial = new THREE.ShaderMaterial({
        vertexShader: `
            attribute float alpha;
            varying vec3 vColor;
            varying float vAlpha;
            void main() {
                vColor = color;
                vAlpha = alpha;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: `
            varying vec3 vColor;
            varying float vAlpha;
            void main() {
                gl_FragColor = vec4(vColor, vAlpha * 0.85);
            }
        `,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending
    });

    trailMesh = new THREE.Mesh(trailGeometry, trailMaterial);
    trailMesh.frustumCulled = false;
    scene.add(trailMesh);
}

function updateTrail() {
    if (!trailGeometry || !trailMesh) return;

    if (!state.trailEnabled || state.isCrashed || state.isLanded) {
        trailGeometry.setDrawRange(0, 0);
        return;
    }

    const now = performance.now();
    if (now - state.lastTrailTime > 40) {
        state.lastTrailTime = now;

        let shouldAdd = false;
        if (state.trailHistory.length === 0) {
            shouldAdd = true;
        } else {
            const lastPt = state.trailHistory[state.trailHistory.length - 1];
            const dist = state.dronePos.distanceTo(lastPt.pos);
            if (dist > 0.1) {
                shouldAdd = true;
            }
        }

        if (shouldAdd) {
            const speed = Math.sqrt(state.droneVel.x * state.droneVel.x + state.droneVel.z * state.droneVel.z) * 3.6;
            state.trailHistory.push({
                pos: state.dronePos.clone(),
                speed: speed
            });

            if (state.trailHistory.length > maxTrailPoints) {
                state.trailHistory.shift();
            }
        }
    }

    const len = state.trailHistory.length;
    if (len < 2) {
        trailGeometry.setDrawRange(0, 0);
        return;
    }

    const posAttr = trailGeometry.getAttribute('position');
    const colAttr = trailGeometry.getAttribute('color');
    const alpAttr = trailGeometry.getAttribute('alpha');
    const hOffset = 0.04;

    for (let i = 0; i < len; i++) {
        const pt = state.trailHistory[i];
        const v0 = i * 2;
        const v1 = i * 2 + 1;

        posAttr.setXYZ(v0, pt.pos.x, pt.pos.y + hOffset, pt.pos.z);
        posAttr.setXYZ(v1, pt.pos.x, pt.pos.y - hOffset, pt.pos.z);

        let r = 0.06, g = 0.72, b = 0.5;
        if (pt.speed > 25.0) {
            r = 0.94; g = 0.27; b = 0.27;
        } else if (pt.speed > 10.0) {
            r = 0.92; g = 0.70; b = 0.0;
        }

        colAttr.setXYZ(v0, r, g, b);
        colAttr.setXYZ(v1, r, g, b);

        const alphaVal = i / (len - 1);
        alpAttr.setX(v0, alphaVal);
        alpAttr.setX(v1, alphaVal);
    }

    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    alpAttr.needsUpdate = true;
    trailGeometry.setDrawRange(0, (len - 1) * 6);
}

function updateLandingGrid() {
    const distToPad = Math.sqrt(state.dronePos.x * state.dronePos.x + state.dronePos.z * state.dronePos.z);
    const groundY = getTerrainHeight(state.dronePos.x, state.dronePos.z);
    const altitudeAGL = state.dronePos.y - groundY - droneSittingHeight;

    const isDirectlyAbovePad = distToPad <= 3.5 && altitudeAGL <= 8.0 && !state.isLanded && !state.isCrashed;

    const mainHUD = document.getElementById('main-landing-hud');
    const pipHUD = document.getElementById('pip-landing-hud');

    if (!isDirectlyAbovePad) {
        if (mainHUD) mainHUD.style.display = 'none';
        if (pipHUD) pipHUD.style.display = 'none';
        return;
    }

    const activeHUD = state.viewsSwapped ? mainHUD : pipHUD;
    const inactiveHUD = state.viewsSwapped ? pipHUD : mainHUD;

    if (inactiveHUD) inactiveHUD.style.display = 'none';
    if (activeHUD) activeHUD.style.display = 'flex';

    const altVals = document.querySelectorAll('.landing-alt-val');
    const distVals = document.querySelectorAll('.landing-dist-val');
    altVals.forEach(el => el.innerText = Math.max(0, altitudeAGL).toFixed(1));
    distVals.forEach(el => el.innerText = distToPad.toFixed(1));

    const padCenter = new THREE.Vector3(0, 0.01, 0);
    droneCam.updateMatrixWorld(true);
    droneCam.matrixWorldInverse.copy(droneCam.matrixWorld).invert();
    const projected = padCenter.clone().project(droneCam);

    const markerId = state.viewsSwapped ? 'main-landing-marker' : 'pip-landing-marker';
    const marker = document.getElementById(markerId);

    if (marker) {
        if (projected.z <= 1 && Math.abs(projected.x) <= 1.2 && Math.abs(projected.y) <= 1.2) {
            const svgX = (projected.x * 0.5 + 0.5) * 100;
            const svgY = (-projected.y * 0.5 + 0.5) * 100;
            if (!isNaN(svgX) && !isNaN(svgY) && isFinite(svgX) && isFinite(svgY)) {
                marker.setAttribute('transform', `translate(${svgX - 50}, ${svgY - 50})`);
                marker.style.display = 'block';
            } else {
                marker.style.display = 'none';
            }
        } else {
            marker.style.display = 'none';
        }
    }

    let pingInterval = 150 + (distToPad / 3.5) * 750;
    if (pingInterval < 150) pingInterval = 150;
    if (pingInterval > 900) pingInterval = 900;

    const now = performance.now();
    if (now - state.lastLandingPingTime > pingInterval) {
        state.lastLandingPingTime = now;
        playLandingPing();
    }
}

// ── Initializations ────────────────────────────────────────────────────────
setTargetRingMat(targetRingMat);
initTrail3D();
initRain();
initObstacleButtons();
buildWorld(Math.random());
resetDrone();
applyWeatherPreset(state.weatherPreset);

syncViewLabels();
syncObstacleButtons();
updateRadarAudioUI();
updateMotorAudioUI();
updateAutoBrakeUI();
updateGimbalUI();
updateTrailUI();
updateWeatherUI();
updateAcademyUI();
updateDensityUI();

// ── Main loop ──────────────────────────────────────────────────────────────
let lastTime = performance.now();
let lastTitleUpdateTime = 0;

function animate() {
    requestAnimationFrame(animate);

    const now = performance.now();
    let dt = (now - lastTime) / 1000;
    lastTime = now;
    if (dt > 0.1) dt = 0.1;

    // Update document title with animated drone position relative to Home
    if (now - lastTitleUpdateTime > 100) {
        lastTitleUpdateTime = now;
        const dist = state.dronePos.distanceTo(new THREE.Vector3(0, droneSittingHeight, 0));
        const trackLen = 12;
        const maxDist = 300; // Distance at which the drone reaches the right edge
        const index = Math.min(trackLen - 1, Math.floor((dist / maxDist) * trackLen));
        const track = Array(trackLen).fill('_');
        track[index] = '🛸';
        document.title = `H${track.join('')} ${Math.round(dist)}m`;
    }

    // Rain Animation
    updateRainParticles(dt);

    // Trail
    updateTrail();

    // Landing Grid
    updateLandingGrid();

    // Active balloons drifting & bobbing animation
    updateActiveBalloons(dt);

    // Active trees swaying gently in the wind
    updateActiveTrees(dt);

    // Physics update
    updatePhysics(dt, keysPressed, updateAcademy);

    // Render loop
    if (state.viewsSwapped) {
        droneGroup.visible = false;
        mainRenderer.render(scene, droneCam);

        droneGroup.visible = true;
        pipRenderer.render(scene, pilotCam);
    } else {
        droneGroup.visible = true;
        mainRenderer.render(scene, pilotCam);

        droneGroup.visible = false;
        pipRenderer.render(scene, droneCam);

        droneGroup.visible = true;
    }
}
animate();
