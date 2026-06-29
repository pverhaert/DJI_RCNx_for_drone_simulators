// Shared State for DJI Mini GPS Simulator
export const RTH_STATE = {
    INACTIVE: 0,
    CLIMB: 1,
    FLY: 2,
    LAND: 3
};

// Initial state values. Will be mutated by modules.
export const state = {
    STICK_MODE: 2,
    isCrashed: false,
    isLanded: true,
    gravityEnabled: true,
    audioEnabled: false,
    motorVolume: 0.2,
    gimbalHorizonLock: true,
    obstacleTypes: {
        gates: true,
        hollow_tunnels: true,
        sky_tunnels: true,
        open_buildings: true,
        cranes: true,
        turbines: true,
        pylons: true,
        scaffolds: true,
        bridges: true,
        barns: true,
        ruins: true,
        rocks: true,
        balloons: true,
        concrete_walls: true
    },
    obstacleDensity: 0.5, // multiplier: 0.1, 0.3, 0.5, 0.8, 1.0
    radarAudioEnabled: true,
    radarVolume: 0.8,
    autoBrakeEnabled: true,
    weatherPreset: 'day',
    isAutoBraking: false,
    activeBrakeObstacle: null,
    autoBrakeTimer: null,
    swayingCargos: [],
    
    // Academy
    academyEnabled: false,
    academyStep: 0,
    academyComplete: false,
    academyLastStepTime: 0,
    academyMarkers: [],
    _academyHoldStart: -1,
    
    // Flight dynamics & gimbal
    gimbalTilt: 0, // degrees
    dronePos: new THREE.Vector3(0, 0.072 / 2, 0),
    droneVel: new THREE.Vector3(0, 0, 0),
    currentYaw: 0,
    currentPitch: 0,
    currentRoll: 0,
    targetAltitude: 3.0,
    propRotAngle: 0,
    obstacles: [],
    windTurbines: [],
    
    // Speed Limit Settings
    maxThrottleSpeed: 5.0, // m/s (climb speed, DJI Mini 4 spec)
    maxPitchSpeed: 16.0,   // m/s (pitch flight speed, DJI Mini 4 spec)
    maxRollSpeed: 16.0,    // m/s (roll flight speed, DJI Mini 4 spec)
    maxYawSpeed: 200.0,    // deg/s (yaw rotation speed, DJI Mini 4 spec)
    
    // Audio / Timings
    lastRadarBeepTime: 0,
    rthPhase: RTH_STATE.INACTIVE,
    lastRTHBeepTime: 0,
    lastLandingPingTime: 0,
    
    // Trail / Grid
    trailEnabled: true,
    trailHistory: [],
    lastTrailTime: 0,
    
    // Views
    viewsSwapped: true,
    gamepadIndex: null,
    isFocused: true,

    // HUD overlays
    fpvLaserEnabled: true
};

// Persistent Settings Keys
const SETTINGS_KEY = 'mini_sim_settings';

export function loadSettings() {
    try {
        const parsed = JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {};
        // Apply to state object
        if (parsed.gravityEnabled !== undefined) state.gravityEnabled = parsed.gravityEnabled;
        if (parsed.audioEnabled !== undefined) state.audioEnabled = parsed.audioEnabled;
        if (parsed.gimbalHorizonLock !== undefined) state.gimbalHorizonLock = parsed.gimbalHorizonLock;
        if (parsed.obstacleTypes !== undefined) {
            state.obstacleTypes = { ...state.obstacleTypes, ...parsed.obstacleTypes };
        }
        if (parsed.radarAudioEnabled !== undefined) state.radarAudioEnabled = parsed.radarAudioEnabled;
        if (parsed.radarVolume !== undefined) state.radarVolume = parsed.radarVolume;
        if (parsed.motorVolume !== undefined) state.motorVolume = parsed.motorVolume;
        if (parsed.autoBrakeEnabled !== undefined) state.autoBrakeEnabled = parsed.autoBrakeEnabled;
        if (parsed.weatherPreset !== undefined) state.weatherPreset = parsed.weatherPreset;
        if (parsed.trailEnabled !== undefined) state.trailEnabled = parsed.trailEnabled;
        if (parsed.viewsSwapped !== undefined) state.viewsSwapped = parsed.viewsSwapped;
        if (parsed.maxThrottleSpeed !== undefined) state.maxThrottleSpeed = parsed.maxThrottleSpeed;
        if (parsed.maxPitchSpeed !== undefined) state.maxPitchSpeed = parsed.maxPitchSpeed;
        if (parsed.maxRollSpeed !== undefined) state.maxRollSpeed = parsed.maxRollSpeed;
        if (parsed.maxYawSpeed !== undefined) state.maxYawSpeed = parsed.maxYawSpeed;
        if (parsed.obstacleDensity !== undefined) state.obstacleDensity = parsed.obstacleDensity;
        if (parsed.fpvLaserEnabled !== undefined) state.fpvLaserEnabled = parsed.fpvLaserEnabled;
    } catch (e) {
        console.warn('Could not load settings from localStorage:', e);
    }
}

export function saveSettings(patch) {
    try {
        const current = JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {};
        const updated = { ...current, ...patch };
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(updated));
        
        // Also update local state object properties
        Object.keys(patch).forEach(key => {
            if (state[key] !== undefined) {
                if (key === 'obstacleTypes') {
                    state.obstacleTypes = { ...state.obstacleTypes, ...patch.obstacleTypes };
                } else {
                    state[key] = patch[key];
                }
            }
        });
    } catch (e) {
        console.warn('Could not save settings to localStorage:', e);
    }
}

