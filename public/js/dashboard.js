// Dashboard telemetry logic
let gamepadIndex = null;
const RADIUS = 110; // Stick circle boundary half-size

// DOM elements
const statusCard = document.getElementById('status-card');
const statusDot = document.getElementById('status-dot');
const statusText = document.getElementById('status-text');
const disconnectedOverlay = document.getElementById('disconnected-overlay');
const connectedTelemetry = document.getElementById('connected-telemetry');

const leftStickCap = document.getElementById('left-stick-cap');
const leftStickVector = document.getElementById('left-stick-vector');
const leftStickVals = document.getElementById('left-stick-vals');

const rightStickCap = document.getElementById('right-stick-cap');
const rightStickVector = document.getElementById('right-stick-vector');
const rightStickVals = document.getElementById('right-stick-vals');

const dialFill = document.getElementById('dial-fill');
const dialVal = document.getElementById('dial-val');

// Config DOM elements
const stickModeSelect = document.getElementById('stick-mode-select');
const deadzoneRange = document.getElementById('deadzone-range');
const deadzoneVal = document.getElementById('deadzone-val');
const smoothingRange = document.getElementById('smoothing-range');
const smoothingVal = document.getElementById('smoothing-val');

const expoLxRange = document.getElementById('expo-lx-range');
const expoLxVal = document.getElementById('expo-lx-val');
const expoLyRange = document.getElementById('expo-ly-range');
const expoLyVal = document.getElementById('expo-ly-val');
const expoRxRange = document.getElementById('expo-rx-range');
const expoRxVal = document.getElementById('expo-rx-val');
const expoRyRange = document.getElementById('expo-ry-range');
const expoRyVal = document.getElementById('expo-ry-val');

const slowscaleRange = document.getElementById('slowscale-range');
const slowscaleVal = document.getElementById('slowscale-val');
const toggleKeyInput = document.getElementById('toggle-key-input');
const audioAlertsSelect = document.getElementById('audio-alerts-select');
const saveConfigBtn = document.getElementById('save-config-btn');
const saveStatus = document.getElementById('save-status');

// Live deflection tracking for graphs
let liveLX = 0;
let liveLY = 0;
let liveRX = 0;
let liveRY = 0;

// Virtual mouse hover preview values
let virtualLX = null;
let virtualLY = null;
let virtualRX = null;
let virtualRY = null;

// Handle gamepad connections
window.addEventListener("gamepadconnected", (e) => {
    console.log("Gamepad connected at index %d: %s. %d buttons, %d axes.",
        e.gamepad.index, e.gamepad.id,
        e.gamepad.buttons.length, e.gamepad.axes.length);
    
    if (gamepadIndex === null) {
        gamepadIndex = e.gamepad.index;
        updateStatus(true);
    }
});

window.addEventListener("gamepaddisconnected", (e) => {
    if (gamepadIndex === e.gamepad.index) {
        gamepadIndex = null;
        updateStatus(false);
        
        // Try to find another connected gamepad
        const gamepads = navigator.getGamepads();
        for (let gp of gamepads) {
            if (gp) {
                gamepadIndex = gp.index;
                updateStatus(true);
                break;
            }
        }
    }
});

function updateStatus(connected) {
    const controllerPanel = document.querySelector('.panel.controller-view');
    if (connected) {
        statusDot.classList.add('connected');
        statusCard.classList.add('connected');
        statusText.innerText = "Connected: Xbox 360 Controller emulated";
        statusText.style.color = "var(--accent-green)";
        disconnectedOverlay.classList.remove('active');
        controllerPanel.classList.remove('disconnected');
    } else {
        statusDot.classList.remove('connected');
        statusCard.classList.remove('connected');
        statusText.innerText = "Awaiting Gamepad Connection...";
        statusText.style.color = "var(--text-main)";
        disconnectedOverlay.classList.add('active');
        controllerPanel.classList.add('disconnected');
        
        // Reset sticks to neutral center visually
        leftStickCap.style.transform = 'none';
        leftStickVector.style.width = '0px';
        leftStickVals.innerText = 'X: 0.00, Y: 0.00';
        rightStickCap.style.transform = 'none';
        rightStickVector.style.width = '0px';
        rightStickVals.innerText = 'X: 0.00, Y: 0.00';
        
        dialVal.innerText = '0.00';
        dialFill.style.width = '0%';
        dialFill.style.left = '50%';
        
        for (let i = 0; i < 8; i++) {
            const btnElement = document.getElementById(`btn-${i}`);
            if (btnElement) btnElement.classList.remove('active');
        }
    }
}

// Main animation loop
function updateGamepadLoop() {
    // Actively scan for gamepads if none is connected yet
    if (gamepadIndex === null) {
        const gamepads = navigator.getGamepads();
        for (let i = 0; i < gamepads.length; i++) {
            if (gamepads[i]) {
                gamepadIndex = i;
                updateStatus(true);
                break;
            }
        }
    }

    if (gamepadIndex !== null) {
        const gamepads = navigator.getGamepads();
        const gp = gamepads[gamepadIndex];
        
        if (gp) {
            // Standard Xbox mapping
            let lx = gp.axes[0] || 0;
            let ly = gp.axes[1] || 0;
            let rx = gp.axes[2] || 0;
            let ry = gp.axes[3] || 0;
            
            if (gp.mapping === "standard") {
                lx = gp.axes[0];
                ly = gp.axes[1];
                rx = gp.axes[2];
                ry = gp.axes[3];
            }

            // Update Left Stick UI
            updateStickUI(leftStickCap, leftStickVector, leftStickVals, lx, ly);
            
            // Update Right Stick UI
            updateStickUI(rightStickCap, rightStickVector, rightStickVals, rx, ry);

            // Display dial state based on active button presses or triggers
            let dialPosition = 0; // -1 to 1
            if (gp.buttons[0]?.pressed) { // Mimics Button A (left)
                dialPosition = -1;
            } else if (gp.buttons[1]?.pressed) { // Mimics Button B (right)
                dialPosition = 1;
            }
            
            // Display dial
            dialVal.innerText = dialPosition.toFixed(2);
            dialFill.style.width = Math.abs(dialPosition) * 50 + "%";
            dialFill.style.left = dialPosition < 0 ? (50 - Math.abs(dialPosition) * 50) + "%" : "50%";

            // Process Buttons Highlight (first 8 buttons)
            for (let i = 0; i < 8; i++) {
                const btnElement = document.getElementById(`btn-${i}`);
                if (btnElement) {
                    if (gp.buttons[i]?.pressed) {
                        btnElement.classList.add('active');
                    } else {
                        btnElement.classList.remove('active');
                    }
                }
            }

            // Store live stick deflections
            liveLX = lx;
            liveLY = -ly; // Invert so UP is positive for user visual expectations
            liveRX = rx;
            liveRY = -ry; // Invert so UP is positive for user visual expectations
        } else {
            // Gamepad lost or disconnected
            gamepadIndex = null;
            updateStatus(false);
            liveLX = liveLY = liveRX = liveRY = 0;
        }
    } else {
        liveLX = liveLY = liveRX = liveRY = 0;
    }

    // Draw the two canvases
    const deadzoneValRaw = parseInt(deadzoneRange.value, 10);
    const normDeadzone = deadzoneValRaw / 660;

    const elx = parseFloat(expoLxRange.value);
    const ely = parseFloat(expoLyRange.value);
    const erx = parseFloat(expoRxRange.value);
    const ery = parseFloat(expoRyRange.value);

    // Left Stick canvas (draw dual curves: LX and LY)
    drawDualExpoCurve(
        'left-stick-canvas', 
        elx, 
        ely, 
        liveLX, 
        liveLY, 
        'Yaw (X)', 
        'Thr/Pit (Y)', 
        virtualLX, 
        virtualLY,
        normDeadzone
    );

    // Right Stick canvas (draw dual curves: RX and RY)
    drawDualExpoCurve(
        'right-stick-canvas', 
        erx, 
        ery, 
        liveRX, 
        liveRY, 
        'Roll (X)', 
        'Pit/Thr (Y)', 
        virtualRX, 
        virtualRY,
        normDeadzone
    );

    requestAnimationFrame(updateGamepadLoop);
}

function updateStickUI(capElement, vectorElement, textElement, x, y) {
    const renderX = Math.abs(x) < 0.01 ? 0 : x;
    const renderY = Math.abs(y) < 0.01 ? 0 : y;

    // Map sticks values to visual boundaries (offset cap from center of circle)
    const capX = renderX * (RADIUS - 24);
    const capY = renderY * (RADIUS - 24); // Note: Y-axis is inverted in browser Gamepad API (Up is -1.0)
    
    // Move Cap
    capElement.style.transform = `translate(${capX}px, ${capY}px)`;
    
    // Draw Vector line from center
    const angle = Math.atan2(capY, capX);
    const distance = Math.sqrt(capX * capX + capY * capY);
    vectorElement.style.width = `${distance}px`;
    vectorElement.style.transform = `rotate(${angle}rad)`;
    
    // Text values (standardize vertical display: up is positive for human convenience)
    textElement.innerText = `X: ${renderX.toFixed(2)}, Y: ${(-renderY).toFixed(2)}`;
}

function getCurvedValue(normalized, expo) {
    return (1 - expo) * normalized + expo * Math.pow(normalized, 3);
}

function getFullStickResponse(normalizedVal, normDeadzone, expo) {
    const absVal = Math.abs(normalizedVal);
    if (absVal <= normDeadzone) {
        return 0;
    }
    // Scale and map to range [0, 1] relative to deadzone
    const scaled = (absVal - normDeadzone) / (1 - normDeadzone);
    // Apply expo
    const curved = (1 - expo) * scaled + expo * Math.pow(scaled, 3);
    return normalizedVal >= 0 ? curved : -curved;
}

function drawDualExpoCurve(canvasId, expoX, expoY, liveX, liveY, labelX, labelY, virtualX, virtualY, normDeadzone) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    
    ctx.clearRect(0, 0, w, h);
    
    // Draw grid lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    
    // Vertical center line
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.stroke();
    
    // Horizontal center line
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    // Draw Linear Reference (dashed line from bottom-left to top-right)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(w, 0);
    ctx.stroke();
    ctx.setLineDash([]); // Reset

    // Shade Deadzone (centered vertical strip)
    const deadzoneWidthPx = normDeadzone * (w / 2);
    ctx.fillStyle = 'rgba(239, 68, 68, 0.07)';
    ctx.fillRect(w / 2 - deadzoneWidthPx, 0, deadzoneWidthPx * 2, h);
    
    // Label for Deadzone
    if (deadzoneWidthPx > 8) {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.4)';
        ctx.font = '8px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('DEADZONE', w / 2, 12);
    }

    // Draw Curve X (Cyan)
    ctx.strokeStyle = '#06b6d4';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let px = 0; px <= w; px++) {
        const nx = (px / w) * 2 - 1;
        const outputY = getFullStickResponse(nx, normDeadzone, expoX);
        const py = h - ((outputY + 1) / 2) * h;
        if (px === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Draw Curve Y (Green)
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let px = 0; px <= w; px++) {
        const nx = (px / w) * 2 - 1;
        const outputY = getFullStickResponse(nx, normDeadzone, expoY);
        const py = h - ((outputY + 1) / 2) * h;
        if (px === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Determine active tracking positions (prioritize virtual hover coordinates)
    const activeX = (virtualX !== null) ? virtualX : liveX;
    const activeY = (virtualY !== null) ? virtualY : liveY;

    // Draw active/virtual dot and tracking line for X
    if (activeX !== 0) {
        const outX = getFullStickResponse(activeX, normDeadzone, expoX);
        const dotX = ((activeX + 1) / 2) * w;
        const dotY = h - ((outX + 1) / 2) * h;
        
        // Draw dotted tracking lines
        ctx.strokeStyle = 'rgba(6, 182, 212, 0.25)';
        ctx.setLineDash([2, 2]);
        ctx.beginPath();
        ctx.moveTo(dotX, dotY);
        ctx.lineTo(dotX, h);
        ctx.moveTo(dotX, dotY);
        ctx.lineTo(0, dotY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Cyan dot
        ctx.shadowBlur = 10;
        ctx.shadowColor = '#06b6d4';
        ctx.fillStyle = '#06b6d4';
        ctx.beginPath();
        ctx.arc(dotX, dotY, 6, 0, 2 * Math.PI);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(dotX, dotY, 3, 0, 2 * Math.PI);
        ctx.fill();
    }

    // Draw active/virtual dot and tracking line for Y
    if (activeY !== 0) {
        const outY = getFullStickResponse(activeY, normDeadzone, expoY);
        const dotX = ((activeY + 1) / 2) * w;
        const dotY = h - ((outY + 1) / 2) * h;
        
        // Draw dotted tracking lines
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.25)';
        ctx.setLineDash([2, 2]);
        ctx.beginPath();
        ctx.moveTo(dotX, dotY);
        ctx.lineTo(dotX, h);
        ctx.moveTo(dotX, dotY);
        ctx.lineTo(0, dotY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Green dot
        ctx.shadowBlur = 10;
        ctx.shadowColor = '#10b981';
        ctx.fillStyle = '#10b981';
        ctx.beginPath();
        ctx.arc(dotX, dotY, 6, 0, 2 * Math.PI);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(dotX, dotY, 3, 0, 2 * Math.PI);
        ctx.fill();
    }

    // Text readouts inside the canvas
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.font = '10px monospace';
    ctx.textAlign = 'left';
    
    // X-axis stats (Cyan)
    ctx.fillStyle = '#06b6d4';
    const outValX = getFullStickResponse(activeX, normDeadzone, expoX);
    const displayPctX = Math.round(activeX * 100);
    const displayOutX = Math.round(outValX * 100);
    ctx.fillText(`${labelX}: In ${displayPctX >= 0 ? '+' : ''}${displayPctX}% ➔ Out ${displayOutX >= 0 ? '+' : ''}${displayOutX}%`, 8, h - 22);

    // Y-axis stats (Green)
    ctx.fillStyle = '#10b981';
    const outValY = getFullStickResponse(activeY, normDeadzone, expoY);
    const displayPctY = Math.round(activeY * 100);
    const displayOutY = Math.round(outValY * 100);
    ctx.fillText(`${labelY}: In ${displayPctY >= 0 ? '+' : ''}${displayPctY}% ➔ Out ${displayOutY >= 0 ? '+' : ''}${displayOutY}%`, 8, h - 8);

    // Label for the axes
    ctx.fillStyle = 'var(--text-muted)';
    ctx.font = '9px monospace';
    ctx.textAlign = 'right';
    ctx.fillText('Live Trace', w - 8, 14);
}

// Setup Virtual Mouse Hover event handlers for the stick graphs
function registerCanvasHover(canvasId, onHover, onLeave) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;

    canvas.addEventListener('mousemove', (e) => {
        const rect = canvas.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const normX = (mouseX / canvas.width) * 2 - 1;
        onHover(normX);
    });

    canvas.addEventListener('mouseleave', () => {
        onLeave();
    });
}

registerCanvasHover('left-stick-canvas', 
    (val) => { virtualLX = val; virtualLY = val; },
    () => { virtualLX = null; virtualLY = null; }
);

registerCanvasHover('right-stick-canvas', 
    (val) => { virtualRX = val; virtualRY = val; },
    () => { virtualRX = null; virtualRY = null; }
);

// Dynamic track color filling for inputs
function updateSliderBackground(slider) {
    const min = parseFloat(slider.min) || 0;
    const max = parseFloat(slider.max) || 1;
    const val = parseFloat(slider.value) || 0;
    const percentage = ((val - min) / (max - min)) * 100;
    
    let color = 'var(--accent-cyan)';
    if (slider.id === 'expo-ly-range' || slider.id === 'expo-ry-range') {
        color = 'var(--accent-green)';
    }
    
    slider.style.background = `linear-gradient(to right, ${color} 0%, ${color} ${percentage}%, rgba(255, 255, 255, 0.08) ${percentage}%, rgba(255, 255, 255, 0.08) 100%)`;
}

// Dynamic slider labels updating
deadzoneRange.addEventListener('input', (e) => {
    deadzoneVal.innerText = e.target.value;
    updateSliderBackground(e.target);
});
smoothingRange.addEventListener('input', (e) => {
    const val = parseFloat(e.target.value);
    if (val === 0) {
        smoothingVal.innerText = 'Disabled';
    } else {
        smoothingVal.innerText = Math.round(val * 100) + '%';
    }
    updateSliderBackground(e.target);
});
expoLxRange.addEventListener('input', (e) => {
    expoLxVal.innerText = parseFloat(e.target.value).toFixed(2);
    updateSliderBackground(e.target);
});
expoLyRange.addEventListener('input', (e) => {
    expoLyVal.innerText = parseFloat(e.target.value).toFixed(2);
    updateSliderBackground(e.target);
});
expoRxRange.addEventListener('input', (e) => {
    expoRxVal.innerText = parseFloat(e.target.value).toFixed(2);
    updateSliderBackground(e.target);
});
expoRyRange.addEventListener('input', (e) => {
    expoRyVal.innerText = parseFloat(e.target.value).toFixed(2);
    updateSliderBackground(e.target);
});
slowscaleRange.addEventListener('input', (e) => {
    slowscaleVal.innerText = Math.round(e.target.value * 100) + '%';
    updateSliderBackground(e.target);
});

// Load config from local Node.js API server
async function loadConfig() {
    try {
        const response = await fetch('/api/config');
        if (response.ok) {
            const config = await response.json();
            
            stickModeSelect.value = config.STICK_MODE;
            
            deadzoneRange.value = config.STICK_DEADZONE_RAW;
            deadzoneVal.innerText = config.STICK_DEADZONE_RAW;
            updateSliderBackground(deadzoneRange);
            
            expoLxRange.value = config.EXPO_LX;
            expoLxVal.innerText = parseFloat(config.EXPO_LX).toFixed(2);
            updateSliderBackground(expoLxRange);

            expoLyRange.value = config.EXPO_LY;
            expoLyVal.innerText = parseFloat(config.EXPO_LY).toFixed(2);
            updateSliderBackground(expoLyRange);

            expoRxRange.value = config.EXPO_RX;
            expoRxVal.innerText = parseFloat(config.EXPO_RX).toFixed(2);
            updateSliderBackground(expoRxRange);

            expoRyRange.value = config.EXPO_RY;
            expoRyVal.innerText = parseFloat(config.EXPO_RY).toFixed(2);
            updateSliderBackground(expoRyRange);
            
            smoothingRange.value = config.STICK_SMOOTHING || 0.0;
            const smVal = parseFloat(config.STICK_SMOOTHING || 0.0);
            if (smVal === 0) {
                smoothingVal.innerText = 'Disabled';
            } else {
                smoothingVal.innerText = Math.round(smVal * 100) + '%';
            }
            updateSliderBackground(smoothingRange);
            
            slowscaleRange.value = config.SLOW_MODE_SCALE;
            slowscaleVal.innerText = Math.round(config.SLOW_MODE_SCALE * 100) + '%';
            updateSliderBackground(slowscaleRange);
            
            toggleKeyInput.value = config.SLOW_MODE_TOGGLE_KEY;
            audioAlertsSelect.value = config.AUDIO_ALERTS !== undefined ? config.AUDIO_ALERTS : "1";
            
            // Update stick labels
            const stickMode = config.STICK_MODE;
            document.getElementById('left-stick-label').innerText = stickMode === 1 ? 'Left Stick (Yaw/Pitch)' : 'Left Stick (Yaw/Throttle)';
            document.getElementById('right-stick-label').innerText = stickMode === 1 ? 'Right Stick (Roll/Throttle)' : 'Right Stick (Roll/Pitch)';

            console.log('Flight configuration loaded from server.');
        }
    } catch (err) {
        console.warn('Could not contact API server to load settings: ', err.message);
    }
}

// Save config back to the API server
saveConfigBtn.addEventListener('click', async () => {
    saveConfigBtn.disabled = true;
    saveConfigBtn.style.transform = 'scale(0.96)';
    saveStatus.innerText = 'Applying changes...';
    saveStatus.style.color = 'var(--accent-cyan)';

    const configPayload = {
        STICK_MODE: parseInt(stickModeSelect.value, 10),
        STICK_DEADZONE_RAW: parseInt(deadzoneRange.value, 10),
        EXPO_LX: parseFloat(expoLxRange.value),
        EXPO_LY: parseFloat(expoLyRange.value),
        EXPO_RX: parseFloat(expoRxRange.value),
        EXPO_RY: parseFloat(expoRyRange.value),
        STICK_SMOOTHING: parseFloat(smoothingRange.value),
        SLOW_MODE_SCALE: parseFloat(slowscaleRange.value),
        SLOW_MODE_TOGGLE_KEY: toggleKeyInput.value.trim(),
        AUDIO_ALERTS: parseInt(audioAlertsSelect.value, 10)
    };

    try {
        const response = await fetch('/api/config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(configPayload)
        });

        if (response.ok) {
            saveStatus.innerText = 'Config Saved & Applied Successfully!';
            saveStatus.style.color = 'var(--accent-green)';
            
            // Update Mode layout label in visualizer UI if it changed
            const stickMode = configPayload.STICK_MODE;
            document.getElementById('left-stick-label').innerText = stickMode === 1 ? 'Left Stick (Yaw/Pitch)' : 'Left Stick (Yaw/Throttle)';
            document.getElementById('right-stick-label').innerText = stickMode === 1 ? 'Right Stick (Roll/Throttle)' : 'Right Stick (Roll/Pitch)';
        } else {
            saveStatus.innerText = 'Failed to apply configuration';
            saveStatus.style.color = 'var(--accent-red)';
        }
    } catch (err) {
        saveStatus.innerText = 'Server connection error';
        saveStatus.style.color = 'var(--accent-red)';
    } finally {
        setTimeout(() => {
            saveConfigBtn.disabled = false;
            saveConfigBtn.style.transform = 'none';
        }, 150);
        setTimeout(() => {
            saveStatus.innerText = '';
        }, 3000);
    }
});

// Detect Chromium-based browsers (Chrome, Edge, Brave, Opera, etc.)
const isChromium = /Chrome|Chromium|Edg|OPR/i.test(navigator.userAgent);
if (isChromium) {
    document.getElementById('browser-warning').style.display = 'block';
}

// Initialize Config
loadConfig();

// Initialize Lucide Icons
if (typeof lucide !== 'undefined') {
    lucide.createIcons();
}

// Start Loop
updateGamepadLoop();

