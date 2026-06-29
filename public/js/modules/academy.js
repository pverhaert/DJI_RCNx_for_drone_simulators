// Flight Academy Tutorials
import { state, RTH_STATE } from './state.js';
import { scene } from './scene.js';
import { droneSittingHeight } from './drone.js';
import { playAcademyStepSound, playAcademyCompleteSound } from './audio.js';

let ACADEMY_STEPS = [];
let _academyAnimTime = performance.now();

export function buildAcademySteps() {
    const T = 20;

    const cardinals = [
        { name: 'north',  x:  0,     z:  1    },
        { name: 'east',   x:  1,     z:  0    },
        { name: 'south',  x:  0,     z: -1    },
        { name: 'west',   x: -1,     z:  0    },
    ].sort(() => Math.random() - 0.5);

    const diags = [
        { name: 'north-east', x:  0.707, z:  0.707 },
        { name: 'north-west', x: -0.707, z:  0.707 },
        { name: 'south-east', x:  0.707, z: -0.707 },
        { name: 'south-west', x: -0.707, z: -0.707 },
    ].sort(() => Math.random() - 0.5);

    const [d0, d1, d2, d3] = cardinals;
    const wDist = [
        22 + Math.floor(Math.random() * 10),
        28 + Math.floor(Math.random() * 10),
        22 + Math.floor(Math.random() * 10),
        30 + Math.floor(Math.random() * 12),
    ];

    const hgDir  = cardinals[Math.floor(Math.random() * 4)];
    const hgDist = 32 + Math.floor(Math.random() * 10);
    const hgPx = hgDir.x * hgDist, hgPz = hgDir.z * hgDist;

    const gDist = [24 + Math.floor(Math.random() * 10), 28 + Math.floor(Math.random() * 10)];
    const lrDist = [48 + Math.floor(Math.random() * 10), 50 + Math.floor(Math.random() * 12), 42 + Math.floor(Math.random() * 10)];

    const slDir = d3;
    const perp = { x: -slDir.z, z: slDir.x };
    const sBase = 28 + Math.floor(Math.random() * 8);
    const sStep = 14;
    const sOff  = 12 + Math.floor(Math.random() * 5);
    const sl1 = new THREE.Vector3(slDir.x *  sBase               + perp.x *  sOff, 0, slDir.z *  sBase               + perp.z *  sOff);
    const sl2 = new THREE.Vector3(slDir.x * (sBase + sStep)      + perp.x * -sOff, 0, slDir.z * (sBase + sStep)      + perp.z * -sOff);
    const sl3 = new THREE.Vector3(slDir.x * (sBase + sStep * 2)  + perp.x *  sOff, 0, slDir.z * (sBase + sStep * 2)  + perp.z *  sOff);

    ACADEMY_STEPS = [
        {
            title: `STEP 1 / ${T} — TAKE OFF`,
            instruction: 'Power up the motors and climb to at least 2 meters altitude.',
            hint: '💡 Push the throttle stick up slowly (left stick in Mode 2)',
            check: () => !state.isLanded && (state.dronePos.y - droneSittingHeight) >= 1.8,
            markerPos: null, markerColor: null, markerType: null,
        },
        {
            title: `STEP 2 / ${T} — HOVER CHECK`,
            instruction: 'Hold a stable hover above the launch pad for 3 seconds.',
            hint: '💡 Stay within 4m of the pad at 2–6m altitude — tiny corrections only!',
            check: () => {
                const dist = Math.sqrt(state.dronePos.x ** 2 + state.dronePos.z ** 2);
                const alt  = state.dronePos.y - droneSittingHeight;
                if (dist <= 4.5 && alt >= 1.5 && alt <= 6.5) {
                    if (state._academyHoldStart < 0) state._academyHoldStart = performance.now();
                    return (performance.now() - state._academyHoldStart) >= 3000;
                }
                state._academyHoldStart = -1;
                return false;
            },
            markerPos: null, markerColor: null, markerType: null,
        },
        {
            title: `STEP 3 / ${T} — CLIMB TO 10M`,
            instruction: 'Ascend to at least 10 meters above the ground.',
            hint: '💡 Hold the throttle stick up and watch the ALT display on the HUD',
            check: () => (state.dronePos.y - droneSittingHeight) >= 9.5,
            markerPos: null, markerColor: null, markerType: null,
        },
        {
            title: `STEP 4 / ${T} — WAYPOINT ALPHA`,
            instruction: `Fly ${wDist[0]}m ${d0.name} to the orange beacon marker.`,
            hint: `💡 Head ${d0.name} — look for the tall glowing orange pole`,
            check: () => { const dx = state.dronePos.x - d0.x * wDist[0], dz = state.dronePos.z - d0.z * wDist[0]; return Math.sqrt(dx**2 + dz**2) < 7; },
            markerPos: new THREE.Vector3(d0.x * wDist[0], 0, d0.z * wDist[0]), markerColor: 0xff6600, markerType: 'beacon',
        },
        {
            title: `STEP 5 / ${T} — WAYPOINT BRAVO`,
            instruction: `Fly ${wDist[1]}m ${d1.name} to the orange beacon marker.`,
            hint: `💡 Head ${d1.name} — look for the tall glowing orange pole`,
            check: () => { const dx = state.dronePos.x - d1.x * wDist[1], dz = state.dronePos.z - d1.z * wDist[1]; return Math.sqrt(dx**2 + dz**2) < 7; },
            markerPos: new THREE.Vector3(d1.x * wDist[1], 0, d1.z * wDist[1]), markerColor: 0xff6600, markerType: 'beacon',
        },
        {
            title: `STEP 6 / ${T} — WAYPOINT CHARLIE`,
            instruction: `Fly ${wDist[2]}m ${d2.name} to the orange beacon marker.`,
            hint: `💡 Head ${d2.name} — look for the tall glowing orange pole`,
            check: () => { const dx = state.dronePos.x - d2.x * wDist[2], dz = state.dronePos.z - d2.z * wDist[2]; return Math.sqrt(dx**2 + dz**2) < 7; },
            markerPos: new THREE.Vector3(d2.x * wDist[2], 0, d2.z * wDist[2]), markerColor: 0xff6600, markerType: 'beacon',
        },
        {
            title: `STEP 7 / ${T} — WAYPOINT DELTA`,
            instruction: `Fly ${wDist[3]}m ${d3.name} to the orange beacon marker.`,
            hint: `💡 Head ${d3.name} — look for the tall glowing orange pole`,
            check: () => { const dx = state.dronePos.x - d3.x * wDist[3], dz = state.dronePos.z - d3.z * wDist[3]; return Math.sqrt(dx**2 + dz**2) < 7; },
            markerPos: new THREE.Vector3(d3.x * wDist[3], 0, d3.z * wDist[3]), markerColor: 0xff6600, markerType: 'beacon',
        },
        {
            title: `STEP 8 / ${T} — RETURN TO BASE`,
            instruction: 'Navigate back to the launch pad (within 6 meters).',
            hint: '💡 Look for the green pulsing rings on the ground — that is home!',
            check: () => Math.sqrt(state.dronePos.x**2 + state.dronePos.z**2) < 6.0,
            markerPos: new THREE.Vector3(0, 0, 0), markerColor: 0x10b981, markerType: 'land',
        },
        {
            title: `STEP 9 / ${T} — HIGH CLIMB`,
            instruction: 'Ascend to at least 18 meters above the ground.',
            hint: '💡 Hold throttle up steadily — keep an eye on obstacles!',
            check: () => (state.dronePos.y - droneSittingHeight) >= 17.5,
            markerPos: null, markerColor: null, markerType: null,
        },
        {
            title: `STEP 10 / ${T} — HIGH ALTITUDE GATE`,
            instruction: `Fly through the elevated gate ${hgDist}m ${hgDir.name} — it is at 12m altitude!`,
            hint: '💡 Keep high altitude and fly to the violet ring — it has a tall pole below it',
            check: () => {
                const dx = state.dronePos.x - hgPx, dz = state.dronePos.z - hgPz;
                const alt = state.dronePos.y - droneSittingHeight;
                return Math.sqrt(dx**2 + dz**2) < 8.0 && alt > 8.0;
            },
            markerPos: new THREE.Vector3(hgPx, 0, hgPz), markerColor: 0xaa00ff, markerType: 'gate', gateHeight: 12.0,
        },
        {
            title: `STEP 11 / ${T} — CONTROLLED DESCENT`,
            instruction: 'Descend to under 5 meters altitude without crashing.',
            hint: '💡 Gradually reduce throttle — keep it slow and controlled',
            check: () => { const alt = state.dronePos.y - droneSittingHeight; return alt < 5.0 && !state.isCrashed; },
            markerPos: null, markerColor: null, markerType: null,
        },
        {
            title: `STEP 12 / ${T} — GATE RUN 1`,
            instruction: `Fly through the blue gate ring ${gDist[0]}m ${d0.name}.`,
            hint: `💡 Head ${d0.name} and fly through the big rotating blue ring`,
            check: () => { const dx = state.dronePos.x - d0.x * gDist[0], dz = state.dronePos.z - d0.z * gDist[0]; return Math.sqrt(dx**2 + dz**2) < 6.5; },
            markerPos: new THREE.Vector3(d0.x * gDist[0], 0, d0.z * gDist[0]), markerColor: 0x00aaff, markerType: 'gate',
        },
        {
            title: `STEP 13 / ${T} — GATE RUN 2`,
            instruction: `Fly through the second gate ring ${gDist[1]}m ${d1.name}.`,
            hint: `💡 Head ${d1.name} and fly through the big rotating blue ring`,
            check: () => { const dx = state.dronePos.x - d1.x * gDist[1], dz = state.dronePos.z - d1.z * gDist[1]; return Math.sqrt(dx**2 + dz**2) < 6.5; },
            markerPos: new THREE.Vector3(d1.x * gDist[1], 0, d1.z * gDist[1]), markerColor: 0x00aaff, markerType: 'gate',
        },
        {
            title: `STEP 14 / ${T} — LONG RANGE ALPHA`,
            instruction: `Push your limits — fly ${lrDist[0]}m ${d2.name} to the beacon.`,
            hint: `💡 Keep heading ${d2.name} — the pole will appear on the horizon`,
            check: () => { const dx = state.dronePos.x - d2.x * lrDist[0], dz = state.dronePos.z - d2.z * lrDist[0]; return Math.sqrt(dx**2 + dz**2) < 9; },
            markerPos: new THREE.Vector3(d2.x * lrDist[0], 0, d2.z * lrDist[0]), markerColor: 0xff6600, markerType: 'beacon',
        },
        {
            title: `STEP 15 / ${T} — LONG RANGE BRAVO`,
            instruction: `Cross to the other side — fly ${lrDist[1]}m ${d3.name}.`,
            hint: `💡 Head ${d3.name} — maximum range navigation!`,
            check: () => { const dx = state.dronePos.x - d3.x * lrDist[1], dz = state.dronePos.z - d3.z * lrDist[1]; return Math.sqrt(dx**2 + dz**2) < 9; },
            markerPos: new THREE.Vector3(d3.x * lrDist[1], 0, d3.z * lrDist[1]), markerColor: 0xff6600, markerType: 'beacon',
        },
        {
            title: `STEP 16 / ${T} — DIAGONAL SPRINT`,
            instruction: `Fly ${lrDist[2]}m ${diags[0].name} to the gold diagonal beacon.`,
            hint: `💡 Combine forward and sideways movement for a diagonal flight path`,
            check: () => { const dx = state.dronePos.x - diags[0].x * lrDist[2], dz = state.dronePos.z - diags[0].z * lrDist[2]; return Math.sqrt(dx**2 + dz**2) < 9; },
            markerPos: new THREE.Vector3(diags[0].x * lrDist[2], 0, diags[0].z * lrDist[2]), markerColor: 0xffaa00, markerType: 'beacon',
        },
        {
            title: `STEP 17 / ${T} — SLALOM GATE 1`,
            instruction: 'Begin the slalom! Fly through the first teal gate.',
            hint: `💡 Head roughly ${slDir.name} and weave through the 3 sequential gates`,
            check: () => { const dx = state.dronePos.x - sl1.x, dz = state.dronePos.z - sl1.z; return Math.sqrt(dx**2 + dz**2) < 6.5; },
            markerPos: sl1, markerColor: 0x00ddaa, markerType: 'gate',
        },
        {
            title: `STEP 18 / ${T} — SLALOM GATE 2`,
            instruction: 'Keep going! Fly through the second slalom gate.',
            hint: '💡 Weave to the other side for the next teal gate',
            check: () => { const dx = state.dronePos.x - sl2.x, dz = state.dronePos.z - sl2.z; return Math.sqrt(dx**2 + dz**2) < 6.5; },
            markerPos: sl2, markerColor: 0x00ddaa, markerType: 'gate',
        },
        {
            title: `STEP 19 / ${T} — SLALOM GATE 3`,
            instruction: 'Final weave! Fly through the third and last slalom gate.',
            hint: '💡 One more weave and the slalom is done!',
            check: () => { const dx = state.dronePos.x - sl3.x, dz = state.dronePos.z - sl3.z; return Math.sqrt(dx**2 + dz**2) < 6.5; },
            markerPos: sl3, markerColor: 0x00ddaa, markerType: 'gate',
        },
        {
            title: `STEP 20 / ${T} — FINAL LANDING`,
            instruction: 'Return to the launch pad and land safely to complete the academy!',
            hint: '💡 Navigate home and lower your throttle gently onto the green pad',
            check: () => state.isLanded && Math.sqrt(state.dronePos.x**2 + state.dronePos.z**2) < 4.5,
            markerPos: new THREE.Vector3(0, 0, 0), markerColor: 0x10b981, markerType: 'land',
        },
    ];
}

function _makePulseRing(color, phase) {
    const mesh = new THREE.Mesh(
        new THREE.RingGeometry(0.9, 1.5, 48),
        new THREE.MeshBasicMaterial({
            color,
            transparent: true,
            opacity: 0.0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
        })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.userData.phase = phase;
    return mesh;
}

export function createAcademyMarkers() {
    state.academyMarkers.forEach(m => { if (m) scene.remove(m); });
    state.academyMarkers.length = 0;

    ACADEMY_STEPS.forEach((step) => {
        if (!step.markerPos) { state.academyMarkers.push(null); return; }

        const group = new THREE.Group();
        group.position.copy(step.markerPos);
        group.visible = false;
        group.userData.pulseRings = [];

        const C = step.markerColor;

        if (step.markerType === 'gate') {
            const GATE_H = step.gateHeight !== undefined ? step.gateHeight : 4.5;
            const GATE_R = 6.0;

            const outerRing = new THREE.Mesh(
                new THREE.TorusGeometry(GATE_R, 0.38, 8, 64),
                new THREE.MeshBasicMaterial({
                    color: C,
                    transparent: true,
                    opacity: 1.0,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                })
            );
            outerRing.position.y = GATE_H;
            group.add(outerRing);

            const innerRing = new THREE.Mesh(
                new THREE.TorusGeometry(GATE_R, 0.12, 6, 64),
                new THREE.MeshBasicMaterial({
                    color: 0xffffff,
                    transparent: true,
                    opacity: 0.85,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                })
            );
            innerRing.position.y = GATE_H;
            group.add(innerRing);

            const pole = new THREE.Mesh(
                new THREE.CylinderGeometry(0.1, 0.1, GATE_H, 6),
                new THREE.MeshBasicMaterial({ color: C, transparent: true, opacity: 0.7 })
            );
            pole.position.y = GATE_H / 2;
            group.add(pole);

            for (let p = 0; p < 3; p++) {
                const pr = _makePulseRing(C, p / 3);
                pr.position.y = 0.05;
                group.add(pr);
                group.userData.pulseRings.push(pr);
            }

        } else if (step.markerType === 'beacon') {
            const POLE_H = 9.0;

            const pole = new THREE.Mesh(
                new THREE.CylinderGeometry(0.12, 0.12, POLE_H, 6),
                new THREE.MeshBasicMaterial({
                    color: C,
                    transparent: true,
                    opacity: 0.85,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                })
            );
            pole.position.y = POLE_H / 2;
            group.add(pole);

            const sphere = new THREE.Mesh(
                new THREE.SphereGeometry(1.8, 12, 10),
                new THREE.MeshBasicMaterial({
                    color: C,
                    transparent: true,
                    opacity: 1.0,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                })
            );
            sphere.position.y = POLE_H + 1.0;
            group.userData.sphereMesh = sphere;
            group.add(sphere);

            const orbitRing = new THREE.Mesh(
                new THREE.TorusGeometry(3.5, 0.18, 6, 32),
                new THREE.MeshBasicMaterial({
                    color: C,
                    transparent: true,
                    opacity: 0.9,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                })
            );
            orbitRing.rotation.x = Math.PI / 2;
            orbitRing.position.y = POLE_H + 1.0;
            group.userData.orbitRing = orbitRing;
            group.add(orbitRing);

            for (let p = 0; p < 4; p++) {
                const pr = _makePulseRing(C, p / 4);
                pr.position.y = 0.05;
                group.add(pr);
                group.userData.pulseRings.push(pr);
            }

        } else if (step.markerType === 'land') {
            const dot = new THREE.Mesh(
                new THREE.CircleGeometry(0.7, 32),
                new THREE.MeshBasicMaterial({
                    color: C,
                    transparent: true,
                    opacity: 0.9,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                    side: THREE.DoubleSide,
                })
            );
            dot.rotation.x = -Math.PI / 2;
            dot.position.y = 0.04;
            group.add(dot);

            const staticRing = new THREE.Mesh(
                new THREE.RingGeometry(1.2, 1.8, 48),
                new THREE.MeshBasicMaterial({
                    color: C,
                    transparent: true,
                    opacity: 0.9,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                    side: THREE.DoubleSide,
                })
            );
            staticRing.rotation.x = -Math.PI / 2;
            staticRing.position.y = 0.04;
            group.add(staticRing);

            for (let p = 0; p < 5; p++) {
                const pr = _makePulseRing(C, p / 5);
                pr.position.y = 0.04;
                group.add(pr);
                group.userData.pulseRings.push(pr);
            }
        }

        scene.add(group);
        state.academyMarkers.push(group);
    });
}

export function startAcademy(resetDroneCallback) {
    buildAcademySteps();
    state.academyEnabled = true;
    state.academyStep = 0;
    state.academyComplete = false;
    state.academyLastStepTime = performance.now();
    _academyAnimTime = performance.now();
    
    if (resetDroneCallback) {
        resetDroneCallback();
    }
    
    createAcademyMarkers();
    if (state.academyMarkers[state.academyStep]) {
        state.academyMarkers[state.academyStep].visible = true;
    }
    
    const hud = document.getElementById('academy-hud');
    const completeOverlay = document.getElementById('academy-complete-overlay');
    if (hud) hud.style.display = 'flex';
    if (completeOverlay) completeOverlay.style.display = 'none';
    
    updateAcademyHUD();
    updateAcademyUI();
}

export function stopAcademy() {
    state.academyEnabled = false;
    state.academyComplete = false;
    state.academyMarkers.forEach(m => { if (m) scene.remove(m); });
    state.academyMarkers.length = 0;
    
    const hud = document.getElementById('academy-hud');
    const completeOverlay = document.getElementById('academy-complete-overlay');
    if (hud) hud.style.display = 'none';
    if (completeOverlay) completeOverlay.style.display = 'none';
    
    updateAcademyUI();
}

export function completeAcademyStep() {
    const panel = document.querySelector('.academy-panel');
    if (panel) {
        panel.style.boxShadow = '0 0 0 2px #10b981, 0 0 30px rgba(16,185,129,0.6)';
        setTimeout(() => { if (panel) panel.style.boxShadow = ''; }, 550);
    }
    playAcademyStepSound();
    state._academyHoldStart = -1;
    if (state.academyMarkers[state.academyStep]) {
        state.academyMarkers[state.academyStep].visible = false;
    }
    state.academyStep++;
    state.academyLastStepTime = performance.now();

    if (state.academyStep >= ACADEMY_STEPS.length) {
        state.academyComplete = true;
        playAcademyCompleteSound();
        const hud = document.getElementById('academy-hud');
        const completeOverlay = document.getElementById('academy-complete-overlay');
        if (hud) hud.style.display = 'none';
        if (completeOverlay) completeOverlay.style.display = 'flex';
    } else {
        if (state.academyMarkers[state.academyStep]) {
            state.academyMarkers[state.academyStep].visible = true;
        }
        updateAcademyHUD();
    }
}

export function updateAcademy() {
    if (!state.academyEnabled || state.academyComplete) return;

    const now = performance.now();
    const dt = Math.min((now - _academyAnimTime) / 1000, 0.05);
    _academyAnimTime = now;
    const t = now / 1000;

    state.academyMarkers.forEach((marker, i) => {
        if (!marker || !marker.visible) return;
        const step = ACADEMY_STEPS[i];

        if (step.markerType === 'gate') {
            marker.rotation.y += 0.004;
            if (marker.userData.pulseRings) {
                marker.userData.pulseRings.forEach(pr => {
                    pr.userData.phase = (pr.userData.phase + dt * 0.45) % 1.0;
                    const s = 0.5 + pr.userData.phase * 22;
                    pr.scale.x = s; pr.scale.z = s;
                    pr.material.opacity = (1.0 - pr.userData.phase) * 0.75;
                });
            }
        } else if (step.markerType === 'beacon') {
            if (marker.userData.orbitRing) {
                marker.userData.orbitRing.rotation.z += 0.012;
            }
            if (marker.userData.sphereMesh) {
                const s = 1.0 + 0.22 * Math.sin(t * 3.0);
                marker.userData.sphereMesh.scale.setScalar(s);
                marker.userData.sphereMesh.material.opacity = 0.75 + 0.25 * Math.sin(t * 3.0);
            }
            if (marker.userData.pulseRings) {
                marker.userData.pulseRings.forEach(pr => {
                    pr.userData.phase = (pr.userData.phase + dt * 0.38) % 1.0;
                    const s = 0.5 + pr.userData.phase * 28;
                    pr.scale.x = s; pr.scale.z = s;
                    pr.material.opacity = (1.0 - pr.userData.phase) * 0.8;
                });
            }
        } else if (step.markerType === 'land') {
            if (marker.userData.pulseRings) {
                marker.userData.pulseRings.forEach(pr => {
                    pr.userData.phase = (pr.userData.phase + dt * 0.55) % 1.0;
                    const s = 0.5 + pr.userData.phase * 18;
                    pr.scale.x = s; pr.scale.z = s;
                    pr.material.opacity = (1.0 - pr.userData.phase) * 0.85;
                });
            }
        }
    });

    if (now - state.academyLastStepTime < 700) return;
    const step = ACADEMY_STEPS[state.academyStep];
    if (!step) return;

    try {
        if (step.check()) {
            completeAcademyStep();
        }
    } catch (e) {}
}

export function updateAcademyHUD() {
    if (state.academyStep >= ACADEMY_STEPS.length) return;
    const step = ACADEMY_STEPS[state.academyStep];
    const total = ACADEMY_STEPS.length;
    const titleEl = document.getElementById('academy-title');
    const instrEl = document.getElementById('academy-instruction');
    const hintEl = document.getElementById('academy-hint');
    const dotsEl = document.getElementById('academy-dots');
    
    if (titleEl) titleEl.innerText = step.title;
    if (instrEl) instrEl.innerText = step.instruction;
    if (hintEl) hintEl.innerText = step.hint;
    
    if (dotsEl) {
        if (total > 8) {
            const pct = Math.round((state.academyStep / total) * 100);
            dotsEl.innerHTML = `
                <div style="width:100%;background:rgba(255,255,255,0.06);border-radius:6px;height:5px;overflow:hidden;">
                    <div style="width:${pct}%;background:#6366f1;height:100%;border-radius:6px;box-shadow:0 0 8px rgba(99,102,241,0.8);transition:width 0.45s ease;"></div>
                </div>
                <div style="font-size:0.68rem;color:#475569;text-align:center;margin-top:0.3rem;">${state.academyStep} / ${total} steps complete</div>
            `;
        } else {
            dotsEl.innerHTML = '';
            ACADEMY_STEPS.forEach((_, i) => {
                const dot = document.createElement('div');
                dot.className = 'academy-dot' + (i < state.academyStep ? ' done' : i === state.academyStep ? ' current' : '');
                dotsEl.appendChild(dot);
            });
        }
    }
}

export function toggleAcademy(resetDroneCallback) {
    if (state.academyEnabled) stopAcademy(); else startAcademy(resetDroneCallback);
}

export function updateAcademyUI() {
    const academyBtn = document.getElementById('academy-btn');
    if (academyBtn) {
        academyBtn.classList.toggle('active-state', state.academyEnabled);
        academyBtn.setAttribute('data-tooltip', `Flight Academy Tutorial${state.academyEnabled ? ': Running (A)' : ' (A)'}`);
    }
}
