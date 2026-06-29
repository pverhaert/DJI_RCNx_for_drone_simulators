// Web Audio Synthesizer and Alerts
import { state } from './state.js';

let audioCtx = null;
let osc = null;
let gainNode = null;

export function initAudio() {
    if (audioCtx) return;
    try {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        osc = audioCtx.createOscillator();
        gainNode = audioCtx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(90, audioCtx.currentTime);
        gainNode.gain.setValueAtTime(0.0, audioCtx.currentTime);
        osc.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        osc.start();
        console.log('Audio Context initialized successfully.');
    } catch (e) {
        console.warn('Audio Context failed:', e.message);
    }
}

export function resumeAudio() {
    if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
}

export function muteAudio() {
    if (gainNode && audioCtx) {
        gainNode.gain.setTargetAtTime(0, audioCtx.currentTime, 0.05);
    }
}

export function setAudioOutput(throttle, pitch, roll) {
    if (!audioCtx || !state.audioEnabled || state.isCrashed || state.isLanded || !state.isFocused) {
        muteAudio();
        return;
    }
    const deflection = Math.sqrt(pitch * pitch + roll * roll);
    const normThrottle = Math.max(-1, Math.min(1, throttle));
    const engineEffort = Math.max(0.1, Math.min(1, 0.35 + normThrottle * 0.4 + deflection * 0.2));
    osc.frequency.setTargetAtTime(90 + engineEffort * 240, audioCtx.currentTime, 0.04);
    const baseGain = 0.01 + engineEffort * 0.03;
    const vol = state.motorVolume !== undefined ? state.motorVolume : 0.2;
    gainNode.gain.setTargetAtTime(baseGain * vol, audioCtx.currentTime, 0.04);
}

export function playCrashNoise() {
    if (!audioCtx || !state.audioEnabled) return;
    try {
        const sz = audioCtx.sampleRate * 0.4;
        const buf = audioCtx.createBuffer(1, sz, audioCtx.sampleRate);
        const dat = buf.getChannelData(0);
        for (let i = 0; i < sz; i++) dat[i] = Math.random() * 2 - 1;
        const src = audioCtx.createBufferSource();
        src.buffer = buf;
        const flt = audioCtx.createBiquadFilter();
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(180, audioCtx.currentTime);
        const g = audioCtx.createGain();
        g.gain.setValueAtTime(0.25, audioCtx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.35);
        src.connect(flt); flt.connect(g); g.connect(audioCtx.destination);
        src.start();
    } catch (e) { }
}

export function playRTHBeep() {
    if (!audioCtx || !state.audioEnabled || state.isCrashed) return;
    try {
        const osc1 = audioCtx.createOscillator();
        const gain1 = audioCtx.createGain();
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(1000, audioCtx.currentTime);
        gain1.gain.setValueAtTime(0.04, audioCtx.currentTime);
        gain1.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.12);
        osc1.connect(gain1); gain1.connect(audioCtx.destination);
        osc1.start(); osc1.stop(audioCtx.currentTime + 0.15);

        setTimeout(() => {
            if (!audioCtx || !state.audioEnabled || state.isCrashed || state.rthPhase === 0) return; // RTH_STATE.INACTIVE
            try {
                const osc2 = audioCtx.createOscillator();
                const gain2 = audioCtx.createGain();
                osc2.type = 'sine';
                osc2.frequency.setValueAtTime(1000, audioCtx.currentTime);
                gain2.gain.setValueAtTime(0.04, audioCtx.currentTime);
                gain2.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.12);
                osc2.connect(gain2); gain2.connect(audioCtx.destination);
                osc2.start(); osc2.stop(audioCtx.currentTime + 0.15);
            } catch (e) { }
        }, 220);
    } catch (e) { }
}

export function playLandingPing() {
    if (!audioCtx || !state.audioEnabled || state.isCrashed || state.isLanded) return;
    try {
        const oscNode = audioCtx.createOscillator();
        const gainLvl = audioCtx.createGain();
        oscNode.type = 'sine';
        oscNode.frequency.setValueAtTime(260, audioCtx.currentTime);
        gainLvl.gain.setValueAtTime(0.04, audioCtx.currentTime);
        gainLvl.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.12);
        oscNode.connect(gainLvl);
        gainLvl.connect(audioCtx.destination);
        oscNode.start();
        oscNode.stop(audioCtx.currentTime + 0.15);
    } catch (e) { }
}

export function playAutoBrakeWarningSound() {
    if (!audioCtx || state.isCrashed) return;
    try {
        const now = audioCtx.currentTime;
        [0, 0.18].forEach(delay => {
            const oscNode = audioCtx.createOscillator();
            const gainLvl = audioCtx.createGain();
            oscNode.type = 'sine';
            oscNode.frequency.setValueAtTime(1400, now + delay);
            gainLvl.gain.setValueAtTime(0.08, now + delay);
            gainLvl.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.1);
            oscNode.connect(gainLvl);
            gainLvl.connect(audioCtx.destination);
            oscNode.start(now + delay);
            oscNode.stop(now + delay + 0.12);
        });
    } catch (e) {}
}

export function playBeepForRadar(dist, panVal) {
    if (!audioCtx || state.isCrashed) return;

    let interval = 800;
    if (dist < 1.0) {
        interval = 120;
    } else if (dist < 2.0) {
        interval = 250;
    } else if (dist < 3.5) {
        interval = 500;
    } else if (dist < 5.0) {
        interval = 800; // slow warning beep in yellow space
    }

    const now = performance.now();
    if (now - state.lastRadarBeepTime > interval) {
        state.lastRadarBeepTime = now;
        try {
            const oscNode = audioCtx.createOscillator();
            const gainLvl = audioCtx.createGain();
            oscNode.type = 'sine';
            oscNode.frequency.setValueAtTime(dist < 2.0 ? 1200 : 900, audioCtx.currentTime);
            gainLvl.gain.setValueAtTime(0.06 * (state.radarVolume !== undefined ? state.radarVolume : 0.8), audioCtx.currentTime);
            gainLvl.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.08);

            if (audioCtx.createStereoPanner) {
                const pannerNode = audioCtx.createStereoPanner();
                pannerNode.pan.setValueAtTime(panVal, audioCtx.currentTime);
                oscNode.connect(pannerNode);
                pannerNode.connect(gainLvl);
            } else {
                oscNode.connect(gainLvl);
            }

            gainLvl.connect(audioCtx.destination);
            oscNode.start();
            oscNode.stop(audioCtx.currentTime + 0.1);
        } catch (e) { }
    }
}

export function playAcademyStepSound() {
    if (!audioCtx) return;
    try {
        const now = audioCtx.currentTime;
        [0, 0.14].forEach((delay, i) => {
            const oscNode = audioCtx.createOscillator();
            const gainNode = audioCtx.createGain();
            oscNode.type = 'sine';
            oscNode.frequency.setValueAtTime(880 + i * 220, now + delay);
            gainNode.gain.setValueAtTime(0.07, now + delay);
            gainNode.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.18);
            oscNode.connect(gainNode); gainNode.connect(audioCtx.destination);
            oscNode.start(now + delay); oscNode.stop(now + delay + 0.2);
        });
    } catch (e) {}
}

export function playAcademyCompleteSound() {
    if (!audioCtx) return;
    try {
        const now = audioCtx.currentTime;
        [523, 659, 784, 1047].forEach((freq, i) => {
            const oscNode = audioCtx.createOscillator();
            const gainNode = audioCtx.createGain();
            oscNode.type = 'sine';
            oscNode.frequency.setValueAtTime(freq, now + i * 0.16);
            gainNode.gain.setValueAtTime(0.08, now + i * 0.16);
            gainNode.gain.exponentialRampToValueAtTime(0.001, now + i * 0.16 + 0.28);
            oscNode.connect(gainNode); gainNode.connect(audioCtx.destination);
            oscNode.start(now + i * 0.16); oscNode.stop(now + i * 0.16 + 0.3);
        });
    } catch (e) {}
}
