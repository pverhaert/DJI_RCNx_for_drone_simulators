// Flight Kinematics and Collision Engine
import { state, RTH_STATE, saveSettings } from './state.js';
import { droneGroup, gimbalGroup, props, droneWidth, droneLength, droneHeight, droneRadius, droneSittingHeight, droneCollisionRadius } from './drone.js';
import { getTerrainHeight, targetGroup } from './world.js';
import { pilotCam, droneCam, PILOT_POS } from './scene.js';
import {
    setAudioOutput,
    playBeepForRadar,
    playAutoBrakeWarningSound,
    playLandingPing,
    playRTHBeep,
    playCrashNoise
} from './audio.js';

// Ray-Cylinder Intersection Helper for Hollow Tunnels
function getDistanceToTunnel(dronePos, rayDir, obs) {
    const axisDir = new THREE.Vector3(Math.sin(obs.yaw), 0, Math.cos(obs.yaw)).normalize();
    const obsPos = new THREE.Vector3(obs.x, obs.groundY, obs.z);
    const v = new THREE.Vector3().subVectors(dronePos, obsPos);
    
    const a = new THREE.Vector3().crossVectors(rayDir, axisDir);
    const b = new THREE.Vector3().crossVectors(v, axisDir);
    
    const A = a.lengthSq();
    const B = 2 * a.dot(b);
    const C = b.lengthSq() - obs.radius * obs.radius;
    
    if (A < 1e-6) return Infinity;
    
    const disc = B * B - 4 * A * C;
    if (disc < 0) return Infinity;
    
    const t1 = (-B - Math.sqrt(disc)) / (2 * A);
    const t2 = (-B + Math.sqrt(disc)) / (2 * A);
    
    let minDist = Infinity;
    for (let t of [t1, t2]) {
        if (t > 0) {
            const intersectPt = new THREE.Vector3().addVectors(dronePos, new THREE.Vector3().copy(rayDir).multiplyScalar(t));
            const distAlongAxis = new THREE.Vector3().subVectors(intersectPt, obsPos).dot(axisDir);
            if (Math.abs(distAlongAxis) <= obs.length / 2) {
                if (t < minDist) minDist = t;
            }
        }
    }
    
    return minDist;
}

export function getObstacleLabel(obs) {
    if (!obs) return "Unknown Obstacle";
    if (obs.type === 'hollow_tunnel') {
        return "Hollow Sky Tunnel";
    }
    if (obs.type === 'box') {
        if (obs.w === 18.0 && obs.h === 0.5) {
            return "Building Floor Slab";
        }
        if (obs.w > 12.0 && obs.h > 5.0 && obs.d === 1.2) {
            return "Concrete Wall";
        }
        if (obs.d === 0.4 && obs.h === 0.2) {
            return "Pylon Cross-Arm";
        }
        if (obs.w === 2.2 && obs.d === 2.2 && obs.h === 1.4) {
            return "Hot Air Balloon Basket";
        }
        if (obs.d === 1.5 && obs.h >= 1.0 && obs.h <= 5.0) {
            return "Stone Ruin Wall";
        }
        if (obs.w >= 12.0 && obs.d >= 12.0 && obs.h >= 10.0 && obs.h <= 20.0) {
            return "Red Barn / Silo";
        }
        if (obs.h > 20.0) {
            return "Power Pylon Tower";
        }
        if (obs.w && obs.d && obs.h) {
            if (obs.h <= 0.5) return "Bridge Roadbed";
            if (obs.h <= 1.5) return "Bridge Barrier";
            return "Structure Block";
        }
        return "Box Structure";
    }
    if (obs.type === 'cylinder') {
        if (obs.radius === 0.45) {
            return "Fly-Through Gate Strut";
        }
        if (obs.radius === 0.35 + 0.1) {
            return "Building Column";
        }
        if (obs.radius === 0.18) {
            return "Power Grid Wire";
        }
        return "Pillar / Column";
    }
    if (obs.radius) {
        if (obs.radius > 3.0 && obs.height && obs.height - obs.groundY < 15.0) {
            return "Large Oak Tree";
        }
        if (obs.radius > 1.5 && obs.radius < 2.0 && obs.height && obs.height - obs.groundY < 15.0) {
            return "Pine Tree";
        }
        if (obs.radius === 1.8 && obs.height && obs.height - obs.groundY > 30.0) {
            return "Wind Turbine Column";
        }
        if (obs.radius > 4.5 && obs.radius < 5.5) {
            return "Hot Air Balloon Envelope";
        }
        if (obs.radius === 4.0 && obs.height && obs.height - obs.groundY < 5.0) {
            return "Scaffolding Base";
        }
        return "Rock / Boulder";
    }
    return "Obstacle";
}

// DJI Flight Constants
const maxFlightSpeed = 14.0; // m/s
const maxClimbSpeed = 4.0;   // m/s
const maxTiltAngle = 0.4;    // rad

// DOM Elements
const hudGravity = document.getElementById('hud-gravity');
const hudSpeed = document.getElementById('hud-speed');
const hudVSpeed = document.getElementById('hud-vspeed');
const hudAlt = document.getElementById('hud-alt');
const teleSpd = document.getElementById('telemetry-spd');
const teleAlt = document.getElementById('telemetry-alt');
const teleGpsState = document.getElementById('telemetry-state');
const gimbalTiltLabel = document.getElementById('gimbal-tilt-label');
const rthBtn = document.getElementById('rth-btn');

// Minimap / Radar Compass
const minimapHomeGroup = document.getElementById('minimap-home-group');
const minimapCompassGroup = document.getElementById('minimap-compass-group');
const minimapDistanceText = document.getElementById('minimap-distance-text');

// 4-Direction Radar Overlay
const djiRadarFront = document.getElementById('dji-radar-front');
const djiRadarBack = document.getElementById('dji-radar-back');
const djiRadarLeft = document.getElementById('dji-radar-left');
const djiRadarRight = document.getElementById('dji-radar-right');

const djiRadarFrontLabel = document.getElementById('dji-radar-front-label');
const djiRadarBackLabel = document.getElementById('dji-radar-back-label');
const djiRadarLeftLabel = document.getElementById('dji-radar-left-label');
const djiRadarRightLabel = document.getElementById('dji-radar-right-label');

const djiRadarFrontOuter = document.getElementById('radar-front-outer');
const djiRadarFrontMid = document.getElementById('radar-front-mid');
const djiRadarFrontInner = document.getElementById('radar-front-inner');

const djiRadarBackOuter = document.getElementById('radar-back-outer');
const djiRadarBackMid = document.getElementById('radar-back-mid');
const djiRadarBackInner = document.getElementById('radar-back-inner');

const djiRadarLeftOuter = document.getElementById('radar-left-outer');
const djiRadarLeftMid = document.getElementById('radar-left-mid');
const djiRadarLeftInner = document.getElementById('radar-left-inner');

const djiRadarRightOuter = document.getElementById('radar-right-outer');
const djiRadarRightMid = document.getElementById('radar-right-mid');
const djiRadarRightInner = document.getElementById('radar-right-inner');

const crashOverlay = document.getElementById('crash-overlay');
let targetRingMat = null; // Defined in world.js, we will reference it

export function setTargetRingMat(mat) {
    targetRingMat = mat;
}

export function triggerCrash() {
    if (state.isCrashed) return;
    state.isCrashed = true;
    state.rthPhase = RTH_STATE.INACTIVE;
    if (teleGpsState) {
        teleGpsState.classList.remove('telemetry-rth-blink');
    }
    if (crashOverlay) {
        crashOverlay.style.display = 'flex';
    }
    playCrashNoise();
}

export function triggerAutoBrake(obs) {
    if (state.isCrashed) return;

    state.isCollidingThisFrame = true;

    // Play warning sound only once at the start of the collision
    if (!state.isAutoBraking) {
        playAutoBrakeWarningSound();
    }

    state.isAutoBraking = true;
    state.activeBrakeObstacle = obs;

    const overlay = document.getElementById('autobrake-overlay');
    if (overlay) {
        overlay.style.display = 'flex';
    }

    state.droneVel.set(0, 0, 0);

    if (obs && obs.type === 'hollow_tunnel') {
        // For hollow tubes: push drone TOWARD the axis (radially inward) when inside,
        // or AWAY from the axis (radially outward) when outside.
        const sinYaw = Math.sin(obs.yaw);
        const cosYaw = Math.cos(obs.yaw);
        const dx = obs.x - state.dronePos.x;
        const dz = obs.z - state.dronePos.z;
        const localX = dx * cosYaw - dz * sinYaw; // perpendicular offset (pointing towards axis in X)
        const localY = obs.groundY - state.dronePos.y; // perpendicular offset (pointing towards axis in Y)
        const distToAxis = Math.sqrt(localX * localX + localY * localY);
        if (distToAxis > 0.01) {
            let perpDirX = localX / distToAxis;
            let perpDirY = localY / distToAxis;

            // If the drone is outside the tube, we want to push it away from the axis (radially outward)
            if (distToAxis >= obs.radius) {
                perpDirX = -perpDirX;
                perpDirY = -perpDirY;
            }

            // Move drone 0.5m in the push direction
            // perpDirX is in tunnel-local space; convert back to world XZ
            const worldDirX = perpDirX * cosYaw;
            const worldDirZ = -perpDirX * sinYaw;
            state.dronePos.x += worldDirX * 0.5;
            state.dronePos.y += perpDirY * 0.5;
            state.dronePos.z += worldDirZ * 0.5;
        }
    } else if (obs) {
        const dx = state.dronePos.x - obs.x;
        const dz = state.dronePos.z - obs.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        if (dist > 0.01) {
            state.dronePos.x += (dx / dist) * 0.4;
            state.dronePos.z += (dz / dist) * 0.4;
        } else {
            state.dronePos.z -= 0.4;
        }
    } else {
        state.dronePos.z -= 0.4;
    }
}

export function updatePhysics(dt, keysPressed, updateAcademyCallback) {
    state.isCollidingThisFrame = false;
    // Update dynamic cargo swaying
    if (state.obstacleTypes.cranes) {
        const elapsed = performance.now() / 1000;
        state.swayingCargos.forEach(c => {
            const angle = 0.45 * Math.sin(elapsed * c.speed + c.phase);
            c.cargoGroup.rotation.x = angle;

            const localZ = c.anchorLocalZ + 5.6 * Math.sin(angle);
            const localY = -5.6 * Math.cos(angle);

            c.obstacleRef.x = c.worldBaseX + localZ * Math.sin(c.yaw);
            c.obstacleRef.z = c.worldBaseZ + localZ * Math.cos(c.yaw);
            c.obstacleRef.groundY = c.anchorY + localY - 0.7;
        });
    }

    let sticks = { throttle: 0, roll: 0, pitch: 0, yaw: 0 };
    let dialLeft = false;
    let dialRight = false;

    if (state.gamepadIndex !== null) {
        const gp = navigator.getGamepads()[state.gamepadIndex];
        if (gp) {
            let rx = gp.axes[0] || 0, ry = gp.axes[1] || 0;
            let lx = gp.axes[2] || 0, ly = gp.axes[3] || 0;
            if (state.STICK_MODE === 1) {
                sticks.yaw = rx; sticks.pitch = -ry;
                sticks.roll = lx; sticks.throttle = -ly;
            } else {
                sticks.yaw = rx; sticks.throttle = -ry;
                sticks.roll = lx; sticks.pitch = -ly;
            }
            dialLeft = gp.buttons[0]?.pressed || false;
            dialRight = gp.buttons[1]?.pressed || false;
        }
    }

    // Camera Tilt Controls (Arrows, page keys)
    const keyUp = keysPressed['arrowup'] || keysPressed['pageup'];
    const keyDown = keysPressed['arrowdown'] || keysPressed['pagedown'];

    if (dialRight || keyUp) {
        state.gimbalTilt = Math.min(20, state.gimbalTilt + 55 * dt);
    }
    if (dialLeft || keyDown) {
        state.gimbalTilt = Math.max(-90, state.gimbalTilt - 55 * dt);
    }

    if (state.isLanded) {
        if (sticks.throttle > 0.15) {
            state.isLanded = false;
            state.targetAltitude = state.dronePos.y + 0.2;
            state.droneVel.y = 0.2;
        }
    }

    // RTH logic
    if (state.rthPhase !== RTH_STATE.INACTIVE) {
        if (rthBtn) rthBtn.classList.add('active-state');
        if (teleGpsState) {
            teleGpsState.classList.add('telemetry-rth-blink');
        }
        sticks = { throttle: 0, roll: 0, pitch: 0, yaw: 0 };

        if (state.rthPhase === RTH_STATE.CLIMB) {
            const targetAlt = Math.max(15.0, state.dronePos.y);
            const altDiff = targetAlt - state.dronePos.y;

            if (altDiff > 0.15) {
                state.droneVel.y = THREE.MathUtils.lerp(state.droneVel.y, 2.5, 0.15);
                if (teleGpsState) {
                    teleGpsState.innerText = 'RTH: CLIMBING';
                    teleGpsState.style.color = 'var(--accent-yellow)';
                }
            } else {
                state.droneVel.y = THREE.MathUtils.lerp(state.droneVel.y, 0, 0.15);
                state.rthPhase = RTH_STATE.FLY;
                state.targetAltitude = state.dronePos.y;
                console.log('RTH safe altitude reached. Flying home.');
            }
            state.droneVel.x = THREE.MathUtils.lerp(state.droneVel.x, 0, 0.2);
            state.droneVel.z = THREE.MathUtils.lerp(state.droneVel.z, 0, 0.2);

            state.currentPitch = THREE.MathUtils.lerp(state.currentPitch, 0, 0.1);
            state.currentRoll = THREE.MathUtils.lerp(state.currentRoll, 0, 0.1);
        }
        else if (state.rthPhase === RTH_STATE.FLY) {
            const dirX = 0 - state.dronePos.x;
            const dirZ = 0 - state.dronePos.z;
            const dist = Math.sqrt(dirX * dirX + dirZ * dirZ);

            const hoverClimb = (state.targetAltitude - state.dronePos.y) * 2.2;
            state.droneVel.y = THREE.MathUtils.lerp(state.droneVel.y, hoverClimb, 0.15);

            if (dist > 0.2) {
                const targetYaw = Math.atan2(dirX, dirZ);

                let diffYaw = targetYaw - state.currentYaw;
                while (diffYaw < -Math.PI) diffYaw += Math.PI * 2;
                while (diffYaw > Math.PI) diffYaw -= Math.PI * 2;
                state.currentYaw += diffYaw * 0.08;

                if (Math.abs(diffYaw) > 0.15) {
                    state.droneVel.x = THREE.MathUtils.lerp(state.droneVel.x, 0, 0.15);
                    state.droneVel.z = THREE.MathUtils.lerp(state.droneVel.z, 0, 0.15);

                    state.currentPitch = THREE.MathUtils.lerp(state.currentPitch, 0, 0.1);
                    state.currentRoll = THREE.MathUtils.lerp(state.currentRoll, 0, 0.1);

                    if (teleGpsState) {
                        teleGpsState.innerText = 'RTH: ALIGNING';
                        teleGpsState.style.color = 'var(--accent-yellow)';
                    }
                } else {
                    const fwd = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), state.currentYaw);
                    const cruiseSpeed = Math.min(8.0, dist * 1.2);
                    state.droneVel.x = THREE.MathUtils.lerp(state.droneVel.x, fwd.x * cruiseSpeed, 0.1);
                    state.droneVel.z = THREE.MathUtils.lerp(state.droneVel.z, fwd.z * cruiseSpeed, 0.1);

                    state.currentPitch = THREE.MathUtils.lerp(state.currentPitch, 0.18, 0.1);
                    state.currentRoll = THREE.MathUtils.lerp(state.currentRoll, 0, 0.1);

                    if (teleGpsState) {
                        teleGpsState.innerText = 'RTH: FLYING HOME';
                        teleGpsState.style.color = 'var(--accent-yellow)';
                    }
                }
            } else {
                state.rthPhase = RTH_STATE.LAND;
                console.log('RTH arrived over home. Landing.');
            }
        }
        else if (state.rthPhase === RTH_STATE.LAND) {
            let diffYaw = 0 - state.currentYaw;
            while (diffYaw < -Math.PI) diffYaw += Math.PI * 2;
            while (diffYaw > Math.PI) diffYaw -= Math.PI * 2;
            state.currentYaw += diffYaw * 0.08;

            state.droneVel.x = 0;
            state.droneVel.z = 0;
            state.dronePos.x = THREE.MathUtils.lerp(state.dronePos.x, 0, 0.1);
            state.dronePos.z = THREE.MathUtils.lerp(state.dronePos.z, 0, 0.1);

            state.droneVel.y = THREE.MathUtils.lerp(state.droneVel.y, -1.0, 0.15);

            state.currentPitch = THREE.MathUtils.lerp(state.currentPitch, 0, 0.1);
            state.currentRoll = THREE.MathUtils.lerp(state.currentRoll, 0, 0.1);

            if (teleGpsState) {
                teleGpsState.innerText = 'RTH: LANDING';
                teleGpsState.style.color = 'var(--accent-yellow)';
            }
        }

        const nowTime = performance.now();
        if (nowTime - state.lastRTHBeepTime > 1500) {
            state.lastRTHBeepTime = nowTime;
            playRTHBeep();
        }
    } else {
        // Manual flight controls
        if (rthBtn) rthBtn.classList.remove('active-state');
        if (teleGpsState) {
            teleGpsState.classList.remove('telemetry-rth-blink');
        }
        let climbRateTarget = 0;
        if (state.isLanded) {
            climbRateTarget = 0;
            state.droneVel.set(0, 0, 0);
            if (teleGpsState) {
                teleGpsState.innerText = 'LANDED';
                teleGpsState.style.color = 'var(--accent-green)';
            }
        } else {
            if (Math.abs(sticks.throttle) > 0.12) {
                climbRateTarget = sticks.throttle * state.maxThrottleSpeed;
                state.targetAltitude = state.dronePos.y;
                if (teleGpsState) {
                    teleGpsState.innerText = climbRateTarget > 0 ? 'CLIMBING' : 'DESCENDING';
                    teleGpsState.style.color = 'var(--accent-cyan)';
                }
            } else {
                if (state.gravityEnabled) {
                    climbRateTarget = (state.targetAltitude - state.dronePos.y) * 2.2;
                }
                if (teleGpsState) {
                    teleGpsState.innerText = 'AUTO-HOVER';
                    teleGpsState.style.color = 'var(--accent-green)';
                }
            }
        }
        state.droneVel.y = THREE.MathUtils.lerp(state.droneVel.y, climbRateTarget, 0.15);

        // Horizontal velocity
        if (state.isLanded) {
            state.droneVel.x = 0;
            state.droneVel.z = 0;
        } else if (Math.abs(sticks.roll) < 0.08 && Math.abs(sticks.pitch) < 0.08) {
            const damping = state.weatherPreset === 'rain' ? 0.04 : 0.15;
            state.droneVel.x = THREE.MathUtils.lerp(state.droneVel.x, 0, damping);
            state.droneVel.z = THREE.MathUtils.lerp(state.droneVel.z, 0, damping);
        } else {
            const fwd = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), state.currentYaw);
            const rgt = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), state.currentYaw);
            let targetVelX = (fwd.x * sticks.pitch * state.maxPitchSpeed + rgt.x * sticks.roll * state.maxRollSpeed);
            let targetVelZ = (fwd.z * sticks.pitch * state.maxPitchSpeed + rgt.z * sticks.roll * state.maxRollSpeed);

            if (state.isAutoBraking && state.activeBrakeObstacle) {
                const toObsX = state.activeBrakeObstacle.x - state.dronePos.x;
                const toObsZ = state.activeBrakeObstacle.z - state.dronePos.z;
                const len = Math.sqrt(toObsX * toObsX + toObsZ * toObsZ);
                if (len > 0.01) {
                    const dirX = toObsX / len;
                    const dirZ = toObsZ / len;
                    const dot = targetVelX * dirX + targetVelZ * dirZ;
                    if (dot > 0) {
                        targetVelX -= dot * dirX;
                        targetVelZ -= dot * dirZ;
                    }
                }
            }

            state.droneVel.x = THREE.MathUtils.lerp(state.droneVel.x, targetVelX, 0.08);
            state.droneVel.z = THREE.MathUtils.lerp(state.droneVel.z, targetVelZ, 0.08);
            if (teleGpsState) {
                teleGpsState.innerText = 'GPS FLYING';
                teleGpsState.style.color = 'var(--accent-yellow)';
            }
        }
    }

    if (state.isFocused) setAudioOutput(state.isLanded ? 0 : sticks.throttle, sticks.pitch, sticks.roll);
    if (state.isCrashed) return;

    const currentGroundY = getTerrainHeight(state.dronePos.x, state.dronePos.z);

    // Ground target projector update
    targetGroup.position.set(state.dronePos.x, currentGroundY + 0.05, state.dronePos.z);
    const droneAGL = state.dronePos.y - currentGroundY;
    const shadowScale = 1.0 + Math.min(9.0, droneAGL * 0.25);
    const shadowOpacity = Math.max(0.12, 0.85 - droneAGL * 0.025);
    targetGroup.scale.set(shadowScale, 1.0, shadowScale);
    if (targetRingMat) {
        targetRingMat.opacity = shadowOpacity;
    }
    targetGroup.visible = !state.isLanded && !state.isCrashed;

    // Yaw & Visual Tilts
    if (state.rthPhase === RTH_STATE.INACTIVE) {
        state.currentYaw += -sticks.yaw * (state.maxYawSpeed * Math.PI / 180) * dt;
        state.currentPitch = THREE.MathUtils.lerp(state.currentPitch, sticks.pitch * maxTiltAngle, 0.1);
        state.currentRoll = THREE.MathUtils.lerp(state.currentRoll, sticks.roll * maxTiltAngle, 0.1);
    }

    droneGroup.rotation.set(0, 0, 0);
    droneGroup.rotateY(state.currentYaw);
    droneGroup.rotateX(state.currentPitch);
    droneGroup.rotateZ(state.currentRoll);

    // Props
    const spinSpeed = state.isLanded ? 0 : (0.4 + sticks.throttle * 0.15);
    state.propRotAngle += spinSpeed;
    props.forEach(p => { p.rotation.y = state.propRotAngle; });

    // Rotate wind turbine blades
    state.windTurbines.forEach(wt => {
        if (wt.bladesGroup) {
            wt.bladesGroup.rotation.z += wt.speed;
        }
    });

    state.dronePos.add(state.droneVel.clone().multiplyScalar(dt));

    // Ground collision (accounting for hollow tunnel bottom floor)
    let insideTunnel = false;
    let tunnelBottomY = -Infinity;
    state.obstacles.forEach(obs => {
        if (obs.type === 'hollow_tunnel') {
            const dx = obs.x - state.dronePos.x;
            const dz = obs.z - state.dronePos.z;
            const sinYaw = Math.sin(obs.yaw);
            const cosYaw = Math.cos(obs.yaw);
            const localX = dx * cosYaw - dz * sinYaw;
            const localZ = dx * sinYaw + dz * cosYaw;
            if (Math.abs(localZ) < (obs.length / 2)) {
                const distToAxis = Math.sqrt(localX * localX + (state.dronePos.y - obs.groundY) * (state.dronePos.y - obs.groundY));
                if (distToAxis < obs.radius) {
                    insideTunnel = true;
                    const bottomAtPos = obs.groundY - obs.radius;
                    if (bottomAtPos > tunnelBottomY) {
                        tunnelBottomY = bottomAtPos;
                    }
                }
            }
        }
    });

    const effectiveGroundY = insideTunnel ? Math.max(currentGroundY, tunnelBottomY) : currentGroundY;

    if (state.dronePos.y < effectiveGroundY + droneSittingHeight) {
        state.dronePos.y = effectiveGroundY + droneSittingHeight;
        if (state.droneVel.y < -2.2) {
            triggerCrash();
        } else {
            if (!state.isLanded) {
                state.isLanded = true;
                state.droneVel.set(0, 0, 0);
                state.targetAltitude = state.dronePos.y;
                state.rthPhase = RTH_STATE.INACTIVE;
            }
        }
        state.droneVel.y = 0;
    }

    // Obstacle collisions and Radar distances
    let frontMin = Infinity;
    let backMin = Infinity;
    let leftMin = Infinity;
    let rightMin = Infinity;

    let closestObsDist = Infinity;
    let closestObsLx = 0;
    let closestObsLz = 0;

    state.obstacles.forEach(obs => {
        const dx = obs.x - state.dronePos.x;
        const dz = obs.z - state.dronePos.z;
        const distCenter = Math.sqrt(dx * dx + dz * dz);

        let radius = 2.0;
        let obsHeight = 10.0;
        let isBox = obs.type === 'box';

        if (isBox) {
            radius = Math.max(obs.w, obs.d) / 2;
            obsHeight = obs.h;
        } else {
            radius = obs.radius || 4.0;
            obsHeight = obs.height || 10.0;
        }

        // Collision Check
        if (obs.type === 'hollow_tunnel') {
            const sinYaw = Math.sin(obs.yaw);
            const cosYaw = Math.cos(obs.yaw);
            const localZ = dx * sinYaw + dz * cosYaw;
            const localX = dx * cosYaw - dz * sinYaw;
            const localY = state.dronePos.y - obs.groundY;
            
            // Only check wall collision when strictly inside the tube length (no entrance padding).
            // Using + droneCollisionRadius caused the entrance rim to falsely trigger wall collisions.
            if (Math.abs(localZ) < obs.length / 2) {
                const distToAxis = Math.sqrt(localX * localX + localY * localY);

                // Inner wall: drone inside tube, touching wall from inside → push toward axis
                if (distToAxis > (obs.radius - droneCollisionRadius) && distToAxis <= obs.radius) {
                    if (state.autoBrakeEnabled) triggerAutoBrake(obs); else triggerCrash();
                }
                // Outer wall: drone outside tube, touching wall from outside → push away
                else if (distToAxis > obs.radius && distToAxis < (obs.radius + droneCollisionRadius)) {
                    if (state.autoBrakeEnabled) triggerAutoBrake(obs); else triggerCrash();
                }

                // Radar Proximity Tracking — always active (inside or outside the tube)
                const fwd = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), state.currentYaw);
                const bwd = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), state.currentYaw);
                const lft = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), state.currentYaw);
                const rgt = new THREE.Vector3(-1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), state.currentYaw);

                const dFront = getDistanceToTunnel(state.dronePos, fwd, obs) - droneCollisionRadius;
                const dBack  = getDistanceToTunnel(state.dronePos, bwd, obs) - droneCollisionRadius;
                const dLeft  = getDistanceToTunnel(state.dronePos, lft, obs) - droneCollisionRadius;
                const dRight = getDistanceToTunnel(state.dronePos, rgt, obs) - droneCollisionRadius;

                if (dFront >= 0 && dFront < 12.0) { if (dFront < frontMin) frontMin = dFront; }
                if (dBack  >= 0 && dBack  < 12.0) { if (dBack  < backMin)  backMin  = dBack;  }
                if (dLeft  >= 0 && dLeft  < 12.0) { if (dLeft  < leftMin)  leftMin  = dLeft;  }
                if (dRight >= 0 && dRight < 12.0) { if (dRight < rightMin) rightMin = dRight;  }

                const dists = [dFront, dBack, dLeft, dRight].filter(d => d >= 0);
                if (dists.length > 0) {
                    const minTunnelD = Math.min(...dists);
                    if (minTunnelD < closestObsDist) {
                        closestObsDist = minTunnelD;
                        if (minTunnelD === dLeft)       { closestObsLx = -1; closestObsLz = 0; }
                        else if (minTunnelD === dRight) { closestObsLx =  1; closestObsLz = 0; }
                        else if (minTunnelD === dFront) { closestObsLx =  0; closestObsLz = 1; }
                        else                            { closestObsLx =  0; closestObsLz = -1; }
                    }
                }
            }
            return;
        } else if (isBox) {
            const cosYaw = Math.cos(-obs.yaw);
            const sinYaw = Math.sin(-obs.yaw);
            const localX = dx * cosYaw - dz * sinYaw;
            const localZ = dx * sinYaw + dz * cosYaw;

            const clampedX = Math.max(-obs.w / 2, Math.min(obs.w / 2, localX));
            const clampedZ = Math.max(-obs.d / 2, Math.min(obs.d / 2, localZ));
            const clampedY = Math.max(obs.groundY, Math.min(obs.groundY + obsHeight, state.dronePos.y));

            const localDx = localX - clampedX;
            const localDz = localZ - clampedZ;
            const dy = state.dronePos.y - clampedY;

            const distToSurface = Math.sqrt(localDx * localDx + localDz * localDz + dy * dy);

            if (distToSurface < droneCollisionRadius) {
                if (state.autoBrakeEnabled) triggerAutoBrake(obs); else triggerCrash();
            }
        } else {
            const topY = obs.height || (obs.groundY + 10.0);
            const hDist = Math.max(0, distCenter - radius);
            const clampedY = Math.max(obs.groundY, Math.min(topY, state.dronePos.y));
            const vDist = Math.abs(state.dronePos.y - clampedY);

            const distToSurface = Math.sqrt(hDist * hDist + vDist * vDist);

            if (distToSurface < droneCollisionRadius) {
                if (state.autoBrakeEnabled) triggerAutoBrake(obs); else triggerCrash();
            }
        }

        // Radar Proximity Tracking
        let surfaceDist = Infinity;
        let closeDx = dx;
        let closeDz = dz;

        const obsMinY = obs.groundY;
        const obsMaxY = isBox ? (obs.groundY + obsHeight) : (obs.height || (obs.groundY + 10.0));
        const droneMinY = state.dronePos.y - droneCollisionRadius;
        const droneMaxY = state.dronePos.y + droneCollisionRadius;
        const verticalOverlap = (droneMaxY >= obsMinY) && (droneMinY <= obsMaxY);

        if (isBox) {
            const cosYaw = Math.cos(-obs.yaw);
            const sinYaw = Math.sin(-obs.yaw);
            const localX = dx * cosYaw - dz * sinYaw;
            const localZ = dx * sinYaw + dz * cosYaw;

            const insideX = Math.abs(localX) <= (obs.w / 2);
            const insideZ = Math.abs(localZ) <= (obs.d / 2);

            if (insideX && insideZ) {
                // Drone is inside the horizontal footprint of the slab.
                // If there's no vertical overlap, it doesn't block horizontally (it's a ceiling/floor).
                if (!verticalOverlap) {
                    surfaceDist = Infinity;
                } else {
                    surfaceDist = 0;
                }
            } else {
                const clampedX = Math.max(-obs.w / 2, Math.min(obs.w / 2, localX));
                const clampedZ = Math.max(-obs.d / 2, Math.min(obs.d / 2, localZ));
                const localDx = localX - clampedX;
                const localDz = localZ - clampedZ;
                surfaceDist = Math.max(0, Math.sqrt(localDx * localDx + localDz * localDz) - droneCollisionRadius);

                // Calculate closest point on the box boundary in world space
                const closeWorldX = obs.x + clampedX * Math.cos(obs.yaw) - clampedZ * Math.sin(obs.yaw);
                const closeWorldZ = obs.z + clampedX * Math.sin(obs.yaw) + clampedZ * Math.cos(obs.yaw);
                closeDx = closeWorldX - state.dronePos.x;
                closeDz = closeWorldZ - state.dronePos.z;
            }
        } else {
            surfaceDist = Math.max(0, distCenter - radius - droneCollisionRadius);
        }

        const marginY = 0.5; // reduced from 4.0 to prevent false triggers when well above the bridge/obstacle
        
        let verticalMatch = false;
        if (isBox && obsHeight <= 1.0 && state.dronePos.y < obs.groundY) {
            // Underneath a thin slab/ceiling (like building floors): only match if close to underside
            verticalMatch = (state.dronePos.y + droneCollisionRadius) >= (obs.groundY - 1.5);
        } else {
            verticalMatch = (state.dronePos.y - droneCollisionRadius) <= (obsMaxY + marginY) && (state.dronePos.y + droneCollisionRadius) >= (obsMinY - marginY);
        }

        if (verticalMatch && surfaceDist < 12.0) {
            if (surfaceDist < 5.0) {
                console.log(`Obstacle Near: type=${obs.type}, distCenter=${distCenter.toFixed(2)}, surfaceDist=${surfaceDist.toFixed(2)}, verticalMatch=${verticalMatch}, obsMinY=${obsMinY.toFixed(2)}, obsMaxY=${obsMaxY.toFixed(2)}, droneY=${state.dronePos.y.toFixed(2)}`);
            }
            const cosY = Math.cos(state.currentYaw);
            const sinY = Math.sin(state.currentYaw);
            const lx = -closeDx * cosY - closeDz * sinY;
            const lz = closeDx * sinY + closeDz * cosY;

            if (surfaceDist < closestObsDist) {
                closestObsDist = surfaceDist;
                closestObsLx = lx;
                closestObsLz = lz;
            }

            const angle = Math.atan2(lx, lz);
            const absAngle = Math.abs(angle);

            if (absAngle <= Math.PI / 4) {
                if (surfaceDist < frontMin) frontMin = surfaceDist;
            } else if (absAngle >= 3 * Math.PI / 4) {
                if (surfaceDist < backMin) backMin = surfaceDist;
            } else if (angle < 0) {
                if (surfaceDist < leftMin) leftMin = surfaceDist;
            } else {
                if (surfaceDist < rightMin) rightMin = surfaceDist;
            }
        }
    });

    // Radar Sectors UI update
    function updateRadarSector(sectorEl, labelEl, outerPath, midPath, innerPath, dist, prefix) {
        if (!sectorEl) return;

        if (dist < 12.0 && !state.isCrashed) {
            sectorEl.classList.add('active');

            if (labelEl) {
                labelEl.innerText = `${prefix}: ${dist.toFixed(1)} m`;
                labelEl.className = 'dji-radar-label';
                if (dist < 2.0) {
                    labelEl.classList.add('red');
                } else if (dist < 5.0) {
                    labelEl.classList.add('yellow');
                } else {
                    labelEl.classList.add('green');
                }
            }

            const colorClass = dist < 2.0 ? 'red' : (dist < 5.0 ? 'yellow' : 'green');

            if (outerPath) {
                outerPath.style.display = 'block';
                outerPath.setAttribute('class', `radar-arch-fill outer ${colorClass}`);
            }

            if (midPath) {
                if (dist < 5.0) {
                    midPath.style.display = 'block';
                    midPath.setAttribute('class', `radar-arch-fill mid ${dist < 2.0 ? 'red' : 'yellow'}`);
                } else {
                    midPath.style.display = 'none';
                }
            }

            if (innerPath) {
                if (dist < 2.0) {
                    innerPath.style.display = 'block';
                    innerPath.setAttribute('class', 'radar-arch-fill inner red');
                } else {
                    innerPath.style.display = 'none';
                }
            }
        } else {
            sectorEl.classList.remove('active');
        }
    }

    updateRadarSector(djiRadarFront, djiRadarFrontLabel, djiRadarFrontOuter, djiRadarFrontMid, djiRadarFrontInner, frontMin, 'FRONT');
    updateRadarSector(djiRadarBack, djiRadarBackLabel, djiRadarBackOuter, djiRadarBackMid, djiRadarBackInner, backMin, 'REAR');
    updateRadarSector(djiRadarLeft, djiRadarLeftLabel, djiRadarLeftOuter, djiRadarLeftMid, djiRadarLeftInner, leftMin, 'LEFT');
    updateRadarSector(djiRadarRight, djiRadarRightLabel, djiRadarRightOuter, djiRadarRightMid, djiRadarRightInner, rightMin, 'RIGHT');

    const closestDist = Math.min(frontMin, backMin, leftMin, rightMin);

    if (closestDist < 5.0 && !state.isCrashed && state.radarAudioEnabled) {
        let panVal = 0;
        if (closestObsDist < Infinity) {
            const denom = Math.sqrt(closestObsLx * closestObsLx + closestObsLz * closestObsLz);
            if (denom > 0.01) {
                panVal = closestObsLx / denom;
            }
        }
        playBeepForRadar(closestDist, panVal);
    }

    // Drone visual replication
    droneGroup.position.copy(state.dronePos);

    // Update DJI Minimap / Radar compass pointing to Home (0, 0)
    if (minimapHomeGroup && minimapDistanceText) {
        const distToHome = Math.sqrt(state.dronePos.x * state.dronePos.x + state.dronePos.z * state.dronePos.z);
        minimapDistanceText.innerText = `${distToHome.toFixed(1)} m`;

        const dx = 0 - state.dronePos.x;
        const dz = 0 - state.dronePos.z;
        const worldAngleToHome = Math.atan2(dx, dz);
        const relativeAngleToHome = worldAngleToHome - state.currentYaw;
        const rotDeg = (relativeAngleToHome * 180 / Math.PI);

        if (!isNaN(rotDeg) && isFinite(rotDeg)) {
            minimapHomeGroup.setAttribute('transform', `translate(50, 50) rotate(${rotDeg})`);
        }
    }

    if (minimapCompassGroup) {
        const compassDeg = (-state.currentYaw * 180 / Math.PI);
        if (!isNaN(compassDeg) && isFinite(compassDeg)) {
            minimapCompassGroup.setAttribute('transform', `translate(50, 50) rotate(${compassDeg})`);
        }
    }

    // Rotate gimbal
    const gimbalTiltRad = THREE.MathUtils.degToRad(state.gimbalTilt);
    if (gimbalGroup) {
        gimbalGroup.rotation.x = gimbalTiltRad;
    }

    droneGroup.updateMatrixWorld(true);

    // Update DRONE camera
    const noseLocal = new THREE.Vector3(0, 0.03, 0.07);
    if (gimbalGroup) {
        noseLocal.applyMatrix4(gimbalGroup.matrixWorld);
    } else {
        noseLocal.applyMatrix4(droneGroup.matrixWorld);
    }
    droneCam.position.copy(noseLocal);

    if (state.gimbalHorizonLock) {
        droneCam.rotation.order = 'YXZ';
        droneCam.rotation.y = state.currentYaw + Math.PI;
        droneCam.rotation.x = gimbalTiltRad;
        droneCam.rotation.z = 0;
    } else {
        droneCam.quaternion.copy(droneGroup.quaternion);
        droneCam.rotateY(Math.PI);
        droneCam.rotateX(gimbalTiltRad);
    }

    // Update PILOT camera
    pilotCam.position.set(PILOT_POS.x, PILOT_POS.y, PILOT_POS.z);
    pilotCam.lookAt(state.dronePos.x, state.dronePos.y, state.dronePos.z);

    // Update Flight Path Vector Laser Line
    const fpvOverlay = document.getElementById('hud-fpv-vector-overlay');
    const fpvLaserLine = document.getElementById('hud-fpv-laser-line');
    const fpvLaserCore = document.getElementById('hud-fpv-laser-core');
    const fpvTipDot = document.getElementById('hud-fpv-tip-dot');
    const fpvGrad = document.getElementById('laser-grad');
    const fpvGlowGrad = document.getElementById('laser-glow-grad');

    if (fpvOverlay && fpvLaserLine && fpvLaserCore && fpvTipDot) {
        if (state.fpvLaserEnabled && state.viewsSwapped && !state.isCrashed && !state.isLanded) {
            const speed = state.droneVel.length();
            const activeInput = Math.abs(sticks.pitch) > 0.05 || Math.abs(sticks.roll) > 0.05;

            let targetX = 0; // NDC
            let targetY = 0;

            if (activeInput && speed > 0.2) {
                const velDirection = state.droneVel.clone().normalize();
                const targetPoint = droneCam.position.clone().add(velDirection.multiplyScalar(10));

                droneCam.updateMatrixWorld(true);
                droneCam.matrixWorldInverse.copy(droneCam.matrixWorld).invert();
                const projected = targetPoint.project(droneCam);

                if (projected.z <= 1) {
                    const blend = Math.min(1.0, Math.max(0.0, (speed - 0.2) / 0.8));
                    targetX = projected.x * blend;
                    targetY = projected.y * blend;
                }
            }

            // Clamp within 90% of screen
            const clampedX = Math.max(-0.9, Math.min(0.9, targetX));
            const clampedY = Math.max(-0.9, Math.min(0.9, targetY));

            // Convert NDC [-1,1] to SVG viewBox [0,100] coords
            const svgX = (clampedX * 0.5 + 0.5) * 100;
            const svgY = (-clampedY * 0.5 + 0.5) * 100;

            if (!isNaN(svgX) && isFinite(svgX)) {
                const xs = svgX.toFixed(2);
                const ys = svgY.toFixed(2);

                // Line endpoints
                fpvLaserLine.setAttribute('x2', xs);
                fpvLaserLine.setAttribute('y2', ys);
                fpvLaserCore.setAttribute('x2', xs);
                fpvLaserCore.setAttribute('y2', ys);
                fpvTipDot.setAttribute('cx', xs);
                fpvTipDot.setAttribute('cy', ys);

                // Update gradient direction so the fade always goes center → tip
                if (fpvGrad) { fpvGrad.setAttribute('x2', xs); fpvGrad.setAttribute('y2', ys); }
                if (fpvGlowGrad) { fpvGlowGrad.setAttribute('x2', xs); fpvGlowGrad.setAttribute('y2', ys); }

                fpvOverlay.style.display = 'block';
            } else {
                fpvOverlay.style.display = 'none';
            }
        } else {
            fpvOverlay.style.display = 'none';
        }
    }

    // HUD labels updates
    const hSpd = Math.abs(Math.round(Math.sqrt(state.droneVel.x ** 2 + state.droneVel.z ** 2) * 3.6));
    if (hudSpeed) hudSpeed.innerText = hSpd.toFixed(1);
    if (teleSpd) teleSpd.innerText = hSpd.toFixed(1) + ' km/h';
    if (hudVSpeed) hudVSpeed.innerText = (state.droneVel.y >= 0 ? '+' : '') + state.droneVel.y.toFixed(1);
    const altM = Math.max(0, state.dronePos.y - currentGroundY - droneSittingHeight);
    if (hudAlt) hudAlt.innerText = altM.toFixed(1);
    if (teleAlt) teleAlt.innerText = altM.toFixed(1) + ' m';

    if (gimbalTiltLabel) gimbalTiltLabel.innerText = `${Math.round(state.gimbalTilt)}°`;

    // Update Obstacle Auto-Brake Overlay Details
    const overlayDetails = document.getElementById('autobrake-details');
    if (overlayDetails) {
        if (state.isAutoBraking && state.activeBrakeObstacle) {
            const obs = state.activeBrakeObstacle;
            const name = getObstacleLabel(obs);
            
            // Calculate distance to this specific obstacle
            let distStr = "";
            if (obs.type === 'hollow_tunnel') {
                const dx = obs.x - state.dronePos.x;
                const dz = obs.z - state.dronePos.z;
                const sinYaw = Math.sin(obs.yaw);
                const cosYaw = Math.cos(obs.yaw);
                const localX = dx * cosYaw - dz * sinYaw;
                const localY = state.dronePos.y - obs.groundY;
                const distToAxis = Math.sqrt(localX * localX + localY * localY);
                const wallDist = Math.abs(distToAxis - obs.radius);
                distStr = `${wallDist.toFixed(2)}m to wall`;
            } else if (obs.type === 'box') {
                const dx = obs.x - state.dronePos.x;
                const dz = obs.z - state.dronePos.z;
                const cosYaw = Math.cos(-obs.yaw);
                const sinYaw = Math.sin(-obs.yaw);
                const localX = dx * cosYaw - dz * sinYaw;
                const localZ = dx * sinYaw + dz * cosYaw;
                
                const clampedX = Math.max(-obs.w / 2, Math.min(obs.w / 2, localX));
                const clampedZ = Math.max(-obs.d / 2, Math.min(obs.d / 2, localZ));
                const localDx = localX - clampedX;
                const localDz = localZ - clampedZ;
                const surfaceDist = Math.max(0, Math.sqrt(localDx * localDx + localDz * localDz) - droneCollisionRadius);
                distStr = `${surfaceDist.toFixed(2)}m to surface`;
            } else {
                const dx = obs.x - state.dronePos.x;
                const dz = obs.z - state.dronePos.z;
                const distCenter = Math.sqrt(dx * dx + dz * dz);
                const radius = obs.radius || 4.0;
                const surfaceDist = Math.max(0, distCenter - radius - droneCollisionRadius);
                distStr = `${surfaceDist.toFixed(2)}m to surface`;
            }
            
            // Add radar distances for context
            const fDist = frontMin < 12 ? `${frontMin.toFixed(1)}m` : "Clear";
            const bDist = backMin < 12 ? `${backMin.toFixed(1)}m` : "Clear";
            const lDist = leftMin < 12 ? `${leftMin.toFixed(1)}m` : "Clear";
            const rDist = rightMin < 12 ? `${rightMin.toFixed(1)}m` : "Clear";
            
            overlayDetails.innerHTML = `
                <div style="margin-top: 0.4rem; color: #ffeb3b; font-size: 1.2rem; font-weight: 700;">
                    NEARBY: ${name} (${distStr})
                </div>
                <div style="margin-top: 0.4rem; font-size: 0.95rem; font-weight: 600; color: #fff; display: flex; gap: 1.2rem; opacity: 0.95;">
                    <span>FRONT: ${fDist}</span>
                    <span>REAR: ${bDist}</span>
                    <span>LEFT: ${lDist}</span>
                    <span>RIGHT: ${rDist}</span>
                </div>
            `;
        }
    }
    const nowTime = performance.now();
    if (state.isCollidingThisFrame) {
        state.lastAutoBrakeCollisionTime = nowTime;
    }

    // Determine if the user has "corrected the drone" (steered to a safe distance > 1.0m from the obstacle)
    let hasCorrected = false;
    if (state.isAutoBraking && state.activeBrakeObstacle) {
        const obs = state.activeBrakeObstacle;
        const dx = obs.x - state.dronePos.x;
        const dz = obs.z - state.dronePos.z;
        let activeObsDist = Infinity;
        if (obs.type === 'hollow_tunnel') {
            const sinYaw = Math.sin(obs.yaw);
            const cosYaw = Math.cos(obs.yaw);
            const localX = dx * cosYaw - dz * sinYaw;
            const localY = state.dronePos.y - obs.groundY;
            const distToAxis = Math.sqrt(localX * localX + localY * localY);
            activeObsDist = Math.abs(distToAxis - obs.radius);
        } else if (obs.type === 'box') {
            const cosYaw = Math.cos(-obs.yaw);
            const sinYaw = Math.sin(-obs.yaw);
            const localX = dx * cosYaw - dz * sinYaw;
            const localZ = dx * sinYaw + dz * cosYaw;
            const clampedX = Math.max(-obs.w / 2, Math.min(obs.w / 2, localX));
            const clampedZ = Math.max(-obs.d / 2, Math.min(obs.d / 2, localZ));
            const localDx = localX - clampedX;
            const localDz = localZ - clampedZ;
            activeObsDist = Math.max(0, Math.sqrt(localDx * localDx + localDz * localDz) - droneCollisionRadius);
        } else {
            const distCenter = Math.sqrt(dx * dx + dz * dz);
            const radius = obs.radius || 4.0;
            activeObsDist = Math.max(0, distCenter - radius - droneCollisionRadius);
        }
        if (activeObsDist > 1.0) {
            hasCorrected = true;
        }
    }

    // Clear auto-brake if the drone has been corrected/steered away, 
    // OR if 5000ms (5 seconds) have passed without any new collisions.
    const timeSinceLastCollision = nowTime - (state.lastAutoBrakeCollisionTime || 0);
    const shouldClearBrake = hasCorrected || (timeSinceLastCollision > 5000);

    if (state.isAutoBraking && shouldClearBrake) {
        state.isAutoBraking = false;
        state.activeBrakeObstacle = null;
        const overlay = document.getElementById('autobrake-overlay');
        if (overlay) overlay.style.display = 'none';
        const overlayDetails = document.getElementById('autobrake-details');
        if (overlayDetails) overlayDetails.innerHTML = "";
    }

    // Academy steps check
    if (updateAcademyCallback) {
        updateAcademyCallback();
    }
}
export { targetGroup };
export { RTH_STATE };
