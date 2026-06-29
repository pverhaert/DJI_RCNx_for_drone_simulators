import { SerialPort } from 'serialport';
import ViGEmClient from 'vigemclient';
import chalk from 'chalk';
import 'dotenv/config';
import readline from 'readline';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { exec } from 'child_process';

// --- CONFIGURATION & ENV ---
const SHOW_DEBUG = process.env.SHOW_DEBUG === '1';
const SHOW_GT20 = process.env.SHOW_GT20 === '1';
const BAUD_RATE = parseInt(process.env.BAUD_RATE || '921600', 10);
const PORT = parseInt(process.env.PORT || '9647', 10);
let STICK_DEADZONE_RAW = parseInt(process.env.STICK_DEADZONE_RAW || '15', 10);
let STICK_MODE = parseInt(process.env.STICK_MODE || '2', 10);
let EXPO_LX = parseFloat(process.env.EXPO_LX || process.env.STICK_EXPO || '0.4');
let EXPO_LY = parseFloat(process.env.EXPO_LY || process.env.STICK_EXPO || '0.4');
let EXPO_RX = parseFloat(process.env.EXPO_RX || process.env.STICK_EXPO || '0.4');
let EXPO_RY = parseFloat(process.env.EXPO_RY || process.env.STICK_EXPO || '0.4');
let STICK_SMOOTHING = parseFloat(process.env.STICK_SMOOTHING || '0.0');
let AUDIO_ALERTS = process.env.AUDIO_ALERTS !== '0';

// Low-pass filter (EMA) states
let smoothLX = 0;
let smoothLY = 0;
let smoothRX = 0;
let smoothRY = 0;

function playSpeedModeBeep(isSlow) {
    if (!AUDIO_ALERTS) return;
    const frequency = isSlow ? 400 : 800;
    const duration = 150;
    exec(`powershell -c "[console]::beep(${frequency}, ${duration})"`, (error) => {
        if (error && SHOW_DEBUG) {
            console.warn(`[Beep Error] Could not play audio alert: ${error.message}`);
        }
    });
}

// --- SPEED MODE TOGGLE KEYBOARD LISTENER ---
let isSlowMode = false;
let hasWokenUp = false;
let linesPrinted = 0; // Visualizer lines counter
let SLOW_MODE_SCALE = parseFloat(process.env.SLOW_MODE_SCALE || '0.5');
let SLOW_MODE_TOGGLE_KEY = (process.env.SLOW_MODE_TOGGLE_KEY || 'space').toLowerCase();

try {
    readline.emitKeypressEvents(process.stdin);
    if (process.stdin.isTTY) {
        process.stdin.setRawMode(true);
    }
    process.stdin.on('keypress', (str, key) => {
        if (key.ctrl && key.name === 'c') {
            process.emit('SIGINT');
            return;
        }
        if (key.name === SLOW_MODE_TOGGLE_KEY || str === SLOW_MODE_TOGGLE_KEY) {
            isSlowMode = !isSlowMode;
            linesPrinted = 0; // Reset visualizer line count so it prints a new block below status change
            if (isSlowMode) {
                console.log(chalk.cyan(`\n⚙️  Speed Mode Toggled: CINE (Slow Speed - Scale: ${SLOW_MODE_SCALE * 100}%)`));
            } else {
                console.log(chalk.green(`\n⚡ Speed Mode Toggled: NORMAL / SPORT (Full Speed - Scale: 100%)`));
            }
            playSpeedModeBeep(isSlowMode);
        }
        if (key.name === 'a' || str === 'a') {
            linesPrinted = 0;
            console.log(chalk.yellow('\n🎮 Manual Button A Tap Sent (Waking up browser Gamepad API)...'));
            if (gamepad) {
                gamepad.button.A.setValue(true);
                gamepad.update();
                setTimeout(() => {
                    gamepad.button.A.setValue(false);
                    gamepad.update();
                }, 200);
            }
        }
    });
} catch (e) {
    console.log(chalk.yellow("⚠️ Keyboard speed/button toggle could not be initialized (non-interactive terminal)."));
}

const buttons = {
    'A': 'A', 'B': 'B', 'X': 'X', 'Y': 'Y',
    'START': 'START', 'BACK': 'BACK',
    'LB': 'LEFT_SHOULDER', 'RB': 'RIGHT_SHOULDER',
    'LT': 'LEFT_THUMB', 'RT': 'RIGHT_THUMB'
};

const rawButtonR = (process.env.CAMERA_RIGHT_BUTTON || 'B').toUpperCase();
const rawButtonL = (process.env.CAMERA_LEFT_BUTTON || 'A').toUpperCase();

const button_r = buttons[rawButtonR] || 'B';
const button_l = buttons[rawButtonL] || 'A';

let cameraRollSensitivity = parseFloat(process.env.CAMERA_ROLL_SENSITIVITY || '0.2') * 32000;
const CAMERA_RIGHT_SENSITIVITY = Math.max(1000, Math.min(cameraRollSensitivity, 32000));
const CAMERA_LEFT_SENSITIVITY = CAMERA_RIGHT_SENSITIVITY * -1;

// Recognized DJI driver port names (Supports RC-N1, RC-N2, and RC-N3)
const DJI_PORT_DESCRIPTIONS = [
    'DJI USB VCOM For Protocol',
    'DEVICE USB VCOM For Protocol',
    'DJI RC-N2',
    'DJI RC-N3'
];

// --- STATISTICS ---
let state = { rx: 0, ry: 0, lx: 0, ly: 0, camera: 0 };
let stats = {
    readBits: 0, readPackets: 0, readMeasurePackets: 0, readTime: 0,
    sentBits: 0, sentPackets: 0, sentTime: 0,
    maxTimeDelta: 0, timeSumBetweenPackets: 0,
    num2099: 0, sum2099: 0,
    num0002: 0, sum0002: 0, num0204: 0, sum0204: 0,
    num0407: 0, sum0407: 0, num0720: 0, sum0720: 0
};

const startTest = new Date();
const nsTimeStartGlobal = process.hrtime.bigint();
let endOfPacketTimePrev = null;
let animation = 0;

// --- INITIALIZE VIRTUAL GAMEPAD ---
let gamepad;
try {
    const client = new ViGEmClient();
    client.connect();
    gamepad = client.createX360Controller();
    gamepad.updateMode = 'manual'; // Batch multiple axis updates to avoid sending redundant IPC driver calls per frame
    gamepad.connect();
} catch (err) {
    console.error(chalk.red("\n❌ Failed to initialize ViGEmBus driver."));
    console.log(chalk.yellow("Please ensure that the ViGEmBus driver system-service is installed properly on your computer.\n"));
    process.exit(1);
}

// --- UPDATE .ENV FILE CONFIGURATION UTILITY ---
function updateEnvFile(config) {
    const envPath = path.join(process.cwd(), '.env');
    let envContent = '';

    try {
        if (fs.existsSync(envPath)) {
            envContent = fs.readFileSync(envPath, 'utf8');
        }
    } catch (e) {
        console.error('Error reading .env file:', e.message);
    }

    const setOrReplace = (content, key, value) => {
        const regex = new RegExp(`^${key}=.*$`, 'm');
        if (regex.test(content)) {
            return content.replace(regex, `${key}=${value}`);
        } else {
            return content + (content.endsWith('\n') ? '' : '\n') + `${key}=${value}\n`;
        }
    };

    let updatedContent = envContent;
    updatedContent = setOrReplace(updatedContent, 'STICK_MODE', config.STICK_MODE);
    updatedContent = setOrReplace(updatedContent, 'STICK_DEADZONE_RAW', config.STICK_DEADZONE_RAW);
    updatedContent = setOrReplace(updatedContent, 'EXPO_LX', config.EXPO_LX);
    updatedContent = setOrReplace(updatedContent, 'EXPO_LY', config.EXPO_LY);
    updatedContent = setOrReplace(updatedContent, 'EXPO_RX', config.EXPO_RX);
    updatedContent = setOrReplace(updatedContent, 'EXPO_RY', config.EXPO_RY);
    updatedContent = setOrReplace(updatedContent, 'STICK_SMOOTHING', config.STICK_SMOOTHING);
    updatedContent = setOrReplace(updatedContent, 'SLOW_MODE_SCALE', config.SLOW_MODE_SCALE);
    updatedContent = setOrReplace(updatedContent, 'SLOW_MODE_TOGGLE_KEY', config.SLOW_MODE_TOGGLE_KEY);
    updatedContent = setOrReplace(updatedContent, 'AUDIO_ALERTS', config.AUDIO_ALERTS);

    try {
        fs.writeFileSync(envPath, updatedContent, 'utf8');
    } catch (e) {
        console.error('Error writing to .env file:', e.message);
    }
}

// --- EMBEDDED HTTP WEB SERVER ON PORT 9647 ---
const webServer = http.createServer((req, res) => {
    const url = req.url;

    // Map clean route URLs to their actual files inside the public/ folder
    let targetUrl = url;
    if (targetUrl === '/' || targetUrl === '/index.html') {
        targetUrl = '/index.html';
    } else if (targetUrl === '/mini' || targetUrl === '/mini_simulator.html') {
        targetUrl = '/mini_simulator.html';
    }

    // Serve static files from the public folder
    if (!targetUrl.startsWith('/api') && req.method === 'GET') {
        const filePath = path.join(process.cwd(), 'public', targetUrl.replace(/^\//, ''));

        // Determine MIME Type based on file extension
        const ext = path.extname(filePath).toLowerCase();
        const mimeTypes = {
            '.html': 'text/html',
            '.css': 'text/css',
            '.js': 'application/javascript',
            '.json': 'application/json',
            '.png': 'image/png',
            '.jpg': 'image/jpeg',
            '.gif': 'image/gif',
            '.ico': 'image/x-icon'
        };
        const contentType = mimeTypes[ext] || 'application/octet-stream';

        fs.readFile(filePath, (err, data) => {
            if (err) {
                res.writeHead(404, { 'Content-Type': 'text/plain' });
                res.end('Not Found');
            } else {
                res.writeHead(200, { 'Content-Type': contentType });
                res.end(data);
            }
        });
        return;
    } else if (url === '/api/config' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
        res.end(JSON.stringify({
            STICK_MODE,
            STICK_DEADZONE_RAW,
            EXPO_LX,
            EXPO_LY,
            EXPO_RX,
            EXPO_RY,
            STICK_SMOOTHING,
            SLOW_MODE_SCALE,
            SLOW_MODE_TOGGLE_KEY,
            AUDIO_ALERTS: AUDIO_ALERTS ? 1 : 0
        }));
    } else if (url === '/api/config' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => { body += chunk; });
        req.on('end', () => {
            try {
                const config = JSON.parse(body);

                if (config.STICK_MODE !== undefined) STICK_MODE = parseInt(config.STICK_MODE, 10);
                if (config.STICK_DEADZONE_RAW !== undefined) STICK_DEADZONE_RAW = parseInt(config.STICK_DEADZONE_RAW, 10);
                if (config.EXPO_LX !== undefined) EXPO_LX = parseFloat(config.EXPO_LX);
                if (config.EXPO_LY !== undefined) EXPO_LY = parseFloat(config.EXPO_LY);
                if (config.EXPO_RX !== undefined) EXPO_RX = parseFloat(config.EXPO_RX);
                if (config.EXPO_RY !== undefined) EXPO_RY = parseFloat(config.EXPO_RY);
                if (config.STICK_SMOOTHING !== undefined) STICK_SMOOTHING = parseFloat(config.STICK_SMOOTHING);
                if (config.SLOW_MODE_SCALE !== undefined) SLOW_MODE_SCALE = parseFloat(config.SLOW_MODE_SCALE);
                if (config.SLOW_MODE_TOGGLE_KEY !== undefined) SLOW_MODE_TOGGLE_KEY = config.SLOW_MODE_TOGGLE_KEY.toLowerCase();
                if (config.AUDIO_ALERTS !== undefined) AUDIO_ALERTS = parseInt(config.AUDIO_ALERTS, 10) !== 0;

                updateEnvFile({
                    STICK_MODE,
                    STICK_DEADZONE_RAW,
                    EXPO_LX,
                    EXPO_LY,
                    EXPO_RX,
                    EXPO_RY,
                    STICK_SMOOTHING,
                    SLOW_MODE_SCALE,
                    SLOW_MODE_TOGGLE_KEY,
                    AUDIO_ALERTS: AUDIO_ALERTS ? 1 : 0
                });

                res.writeHead(200, {
                    'Content-Type': 'application/json',
                    'Access-Control-Allow-Origin': '*',
                    'Access-Control-Allow-Headers': 'Content-Type'
                });
                res.end(JSON.stringify({ success: true }));

                linesPrinted = 0; // Force full terminal redraw on setting updates
                console.log(chalk.cyan(`\n⚙️ Config updated from Web UI: Mode ${STICK_MODE}, Expo (LX:${EXPO_LX}, LY:${EXPO_LY}, RX:${EXPO_RX}, RY:${EXPO_RY}), Smoothing ${STICK_SMOOTHING}, Deadzone ${STICK_DEADZONE_RAW}, SlowScale ${SLOW_MODE_SCALE}, AudioAlerts ${AUDIO_ALERTS}`));
            } catch (e) {
                res.writeHead(400, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
                res.end(JSON.stringify({ error: 'Invalid JSON body' }));
            }
        });
    } else if (req.method === 'OPTIONS') {
        res.writeHead(204, {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type'
        });
        res.end();
    } else {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not Found');
    }
});

webServer.listen(PORT, () => {
    console.log(chalk.cyan(`📡 Visualizer web server active at `) + chalk.underline.bold.cyan(`http://localhost:${PORT}/`));
});

// --- DJI INPUT PARSER ---
function parseInput(buffer, offset) {
    // DJI Range: min 364 -> Xbox -32767, center 1024 -> 0, max 1684 -> 32767
    const inputToInt = buffer.readUInt16LE(offset);
    return Math.floor((inputToInt - 1024) * (32767 + 32768) / (1684 - 364));
}

// --- DJI STICK INPUT PARSER WITH DEADZONE AND EXPO ---
function parseStickInput(buffer, offset, expo) {
    const raw = buffer.readUInt16LE(offset);

    // Clamp raw input to valid range [364, 1684]
    const clampedRaw = Math.max(364, Math.min(raw, 1684));

    let delta = clampedRaw - 1024;
    const maxDelta = 660; // 1684 - 1024

    if (Math.abs(delta) <= STICK_DEADZONE_RAW) {
        return 0;
    }

    // Normalize to -1.0 to 1.0 range, accounting for deadzone
    let normalized;
    if (delta > 0) {
        normalized = (delta - STICK_DEADZONE_RAW) / (maxDelta - STICK_DEADZONE_RAW);
    } else {
        normalized = (delta + STICK_DEADZONE_RAW) / (maxDelta - STICK_DEADZONE_RAW);
    }

    // Apply cubic exponential curve (Expo)
    let curved = (1 - expo) * normalized + expo * Math.pow(normalized, 3);

    // Apply speed scale if slow mode is active
    if (isSlowMode) {
        curved *= SLOW_MODE_SCALE;
    }

    // Scale to Xbox axis limits: [-32768, 32767]
    if (curved >= 0) {
        return Math.floor(curved * 32767);
    } else {
        return Math.floor(curved * 32768);
    }
}

// --- STICK VISUALIZER FUNCTIONS ---
function makeProgressBar(value, minVal = -32768, maxVal = 32767, width = 20) {
    const halfWidth = width / 2;
    const normalized = value < 0
        ? (value / Math.abs(minVal)) // -1.0 to 0.0
        : (value / maxVal);          // 0.0 to 1.0

    const fillCount = Math.round(normalized * halfWidth);

    let bar = '';
    // Left side (negative)
    if (fillCount < 0) {
        const fill = '█'.repeat(Math.abs(fillCount));
        const empty = '░'.repeat(halfWidth - Math.abs(fillCount));
        bar += empty + chalk.cyan(fill);
    } else {
        bar += '░'.repeat(halfWidth);
    }

    // Center divider
    bar += chalk.gray('|');

    // Right side (positive)
    if (fillCount > 0) {
        const fill = '█'.repeat(fillCount);
        const empty = '░'.repeat(halfWidth - fillCount);
        bar += chalk.green(fill) + empty;
    } else {
        bar += '░'.repeat(halfWidth);
    }

    return `[${bar}]`;
}

function updateStickVisualizer() {
    if (!SHOW_DEBUG) return;

    // Move cursor up if we already printed lines
    if (linesPrinted > 0) {
        process.stdout.write(`\x1b[${linesPrinted}A`);
    }

    const lxBar = makeProgressBar(state.lx);
    const lyBar = makeProgressBar(state.ly);
    const rxBar = makeProgressBar(state.rx);
    const ryBar = makeProgressBar(state.ry);
    const camBar = makeProgressBar(state.camera);

    const modeText = isSlowMode
        ? chalk.cyan(`CINE (Slow - Scale: ${SLOW_MODE_SCALE * 100}%)`)
        : chalk.green(`NORMAL / SPORT (Full - Scale: 100%)`);

    let output = '';
    output += `\r\x1b[K${chalk.white.bold('🎮 DJI STICK TELEMETRY VISUALIZER')} [Layout: Mode ${STICK_MODE}] [Speed: ${modeText}]\n`;
    output += `\r\x1b[KLX:  ${lxBar} ${String(state.lx).padStart(6)}\n`;
    output += `\r\x1b[KLY:  ${lyBar} ${String(state.ly).padStart(6)}\n`;
    output += `\r\x1b[KRX:  ${rxBar} ${String(state.rx).padStart(6)}\n`;
    output += `\r\x1b[KRY:  ${ryBar} ${String(state.ry).padStart(6)}\n`;
    output += `\r\x1b[KCam: ${camBar} ${String(state.camera).padStart(6)}\n`;

    process.stdout.write(output);
    linesPrinted = 6;
}

// Update virtual gamepad inputs sent to Windows
function updateGamepad() {
    // Node.js vigemclient expects float values in range [-1.0, 1.0], whereas Python's vgamepad expects integers [-32768, 32767].
    // Divide by 32767 (for positive range) or 32768 (for negative range) to normalize correctly.
    const lxVal = state.lx >= 0 ? state.lx / 32767 : state.lx / 32768;
    const lyVal = state.ly >= 0 ? state.ly / 32767 : state.ly / 32768;
    const rxVal = state.rx >= 0 ? state.rx / 32767 : state.rx / 32768;
    const ryVal = state.ry >= 0 ? state.ry / 32767 : state.ry / 32768;

    gamepad.axis.leftX.setValue(Math.max(-1.0, Math.min(1.0, lxVal)));
    gamepad.axis.leftY.setValue(Math.max(-1.0, Math.min(1.0, lyVal)));
    gamepad.axis.rightX.setValue(Math.max(-1.0, Math.min(1.0, rxVal)));
    gamepad.axis.rightY.setValue(Math.max(-1.0, Math.min(1.0, ryVal)));

    if (state.camera >= CAMERA_RIGHT_SENSITIVITY) {
        gamepad.button[button_l].setValue(false);
        gamepad.button[button_r].setValue(true);
    } else if (state.camera <= CAMERA_LEFT_SENSITIVITY) {
        gamepad.button[button_r].setValue(false);
        gamepad.button[button_l].setValue(true);
    } else {
        gamepad.button[button_r].setValue(false);
        gamepad.button[button_l].setValue(false);
    }
    gamepad.update();
}

// --- SCAN FOR COM PORTS AND INITIALIZE CONNECTION ---
let currentSerialPort = null;
let scanAnimationIndex = 0;
let isScanningPrinted = false;
let watchdogTimer = null;

// Watchdog timer: If no packet is received for 25ms, send a new query ping to recover the loop immediately.
function resetWatchdog(serialPort) {
    if (watchdogTimer) {
        clearTimeout(watchdogTimer);
    }
    watchdogTimer = setTimeout(() => {
        if (serialPort && serialPort.isOpen) {
            if (SHOW_DEBUG) {
                process.stdout.write(chalk.yellow(' [WD] '));
            }
            sendPingPacket(serialPort);
            resetWatchdog(serialPort);
        }
    }, 25);
}

async function findAndOpenPort() {
    let ports = [];
    try {
        ports = await SerialPort.list();
    } catch (e) {
        console.error(chalk.red(`\n⚠️ Error listing COM ports: ${e.message}`));
    }

    const foundPort = ports.find(p =>
        DJI_PORT_DESCRIPTIONS.some(desc =>
            p.friendlyName?.toLowerCase().includes(desc.toLowerCase()) ||
            p.pnpId?.toLowerCase().includes(desc.toLowerCase())
        )
    );

    if (!foundPort) {
        const animChars = ["-", "/", "|", "\\"];
        const anim = animChars[scanAnimationIndex];
        scanAnimationIndex = (scanAnimationIndex + 1) % 4;

        process.stdout.write(`\r📡 Scanning for DJI Controller (turned on & connected via USB)... [${chalk.cyan(anim)}]`);
        isScanningPrinted = true;

        setTimeout(findAndOpenPort, 2000);
        return;
    }

    if (isScanningPrinted) {
        process.stdout.write('\r\x1b[K'); // Clear scanning line
        isScanningPrinted = false;
    }

    const portName = foundPort.path;
    console.log(chalk.green(`\n🤖 Found DJI device: ${foundPort.friendlyName || portName}`));
    console.log(`Opening serial connection at ${BAUD_RATE} baud...`);

    try {
        currentSerialPort = new SerialPort({ path: portName, baudRate: BAUD_RATE });
    } catch (err) {
        console.error(chalk.red(`\n❌ Failed to open port ${portName}: ${err.message}`));
        console.log(`Retrying scanning in 2 seconds...`);
        setTimeout(findAndOpenPort, 2000);
        return;
    }

    currentSerialPort.on('open', () => {
        console.log(chalk.green(`🤖 ${foundPort.friendlyName || portName} successfully opened!`));
        console.log(chalk.blue('🎮 Your DJI Controller is running in Xbox-emulation. Happy flying!'));
        console.log(chalk.yellow(`🖥️  Open visualizer dashboard at: `) + chalk.underline.bold.yellow(`http://localhost:${PORT}/`));
        console.log(chalk.gray('Press Ctrl+C in this terminal window to stop.\n'));

        if (!SHOW_DEBUG) {
            console.log(chalk.italic.green('Detailed debug logs are disabled for maximum input loop performance.\n'));
        }

        // Programmatically pulse Button A to wake up browser Gamepad API
        if (gamepad) {
            console.log(chalk.yellow('⚡ Initial wake-up pulse sent to gamepad...'));
            gamepad.button.A.setValue(true);
            gamepad.update();
            setTimeout(() => {
                gamepad.button.A.setValue(false);
                gamepad.update();
            }, 300);
        }

        // Start the communication loop by sending the first query request (ping)
        sendPingPacket(currentSerialPort);
        resetWatchdog(currentSerialPort);
    });

    let byteBuffer = Buffer.alloc(0);

    // Event listener: triggers immediately whenever raw data packets arrive from USB
    currentSerialPort.on('data', (chunk) => {
        const nsTimeReadStart = process.hrtime.bigint();
        byteBuffer = Buffer.concat([byteBuffer, chunk]);
        stats.readTime += Number(process.hrtime.bigint() - nsTimeReadStart);

        while (byteBuffer.length > 0) {
            const headerIndex = byteBuffer.indexOf(0x55);

            if (headerIndex === -1) {
                byteBuffer = Buffer.alloc(0);
                break;
            }

            if (headerIndex > 0) {
                byteBuffer = byteBuffer.subarray(headerIndex);
            }

            if (byteBuffer.length < 3) {
                break; // Awaiting more data to parse packet length safely
            }

            const ph = byteBuffer.readUInt16LE(1);
            const pl = 0x03FF & ph; // 10-bit packet size mask

            // Frame check: Validate packet size to avoid stalling on corrupted headers
            if (pl < 6 || pl > 120) {
                byteBuffer = byteBuffer.subarray(1); // Discard invalid 0x55 byte and search again
                continue;
            }

            if (byteBuffer.length < pl) {
                break; // Complete packet hasn't arrived yet, await next data chunk
            }

            const packet = byteBuffer.subarray(0, pl);
            byteBuffer = byteBuffer.subarray(pl);

            const endOfPacketTime = process.hrtime.bigint();
            stats.readPackets++;
            stats.readBits += pl * 9;

            if (pl === 38) {
                handleMeasurePacket(packet, endOfPacketTime);
            } else if (SHOW_DEBUG && pl !== 14 && pl !== 19) {
                process.stdout.write(chalk.red(` [UnexpectedSize: ${pl}] `));
            }

            // Packet parsed successfully: Reset watchdog timer and request next telemetry frame
            resetWatchdog(currentSerialPort);
            sendPingPacket(currentSerialPort);
        }
    });

    currentSerialPort.on('close', () => {
        console.log(chalk.yellow(`\n⚠️ DJI Controller disconnected (Serial Port closed).`));
        cleanupAndRestartScan();
    });

    currentSerialPort.on('error', (err) => {
        console.error(chalk.red(`\n⚠️ Serial port error occurred: ${err.message}`));
        cleanupAndRestartScan();
    });
}

function cleanupAndRestartScan() {
    if (watchdogTimer) {
        clearTimeout(watchdogTimer);
        watchdogTimer = null;
    }

    // Reset filter states
    smoothLX = smoothLY = smoothRX = smoothRY = 0;

    // Reset virtual gamepad inputs to neutral so virtual sticks don't get stuck in their last positions
    if (gamepad) {
        try {
            gamepad.resetInputs();
            gamepad.update();
            console.log(chalk.gray('🎮 Virtual controller inputs reset to neutral.'));
        } catch (e) {
            console.log(chalk.red(`Error resetting gamepad: ${e.message}`));
        }
    }

    if (currentSerialPort) {
        try {
            if (currentSerialPort.isOpen) {
                currentSerialPort.close();
            }
        } catch (e) { }
        currentSerialPort = null;
    }

    linesPrinted = 0; // Reset terminal visualizer offset
    console.log(chalk.blue('📡 Returning to auto-scan loop...'));
    setTimeout(findAndOpenPort, 2000);
}

function sendPingPacket(serialPort) {
    if (!serialPort || !serialPort.isOpen) return;

    const nsTimeWrite = process.hrtime.bigint();
    const pingBytes = Buffer.from('550d04330a06eb344006017424', 'hex');

    serialPort.write(pingBytes, () => {
        stats.sentTime += Number(process.hrtime.bigint() - nsTimeWrite);
        stats.sentPackets++;
        stats.sentBits += 117;
    });

    if (SHOW_DEBUG) {
        const animChars = ["-", "/", "-", "\\", "|"];
        process.stdout.write(`\r${chalk.green(animChars[animation])}`);
        animation = (animation + 1) % 5;
    }
}

function handleMeasurePacket(packet, endOfPacketTime) {
    stats.readMeasurePackets++;

    if (stats.readMeasurePackets === 1) {
        endOfPacketTimePrev = endOfPacketTime;
    } else {
        const timeDelta = Number(endOfPacketTime - endOfPacketTimePrev);
        stats.timeSumBetweenPackets += timeDelta;
        endOfPacketTimePrev = endOfPacketTime;

        if (timeDelta > stats.maxTimeDelta) stats.maxTimeDelta = timeDelta;

        const msDelta = timeDelta / 1_000_000;

        if (timeDelta <= 2_000_000) { stats.num0002++; stats.sum0002 += timeDelta; }
        else if (timeDelta <= 4_000_000) { stats.num0204++; stats.sum0204 += timeDelta; }
        else if (timeDelta <= 7_000_000) { stats.num0407++; stats.sum0407 += timeDelta; }
        else if (timeDelta <= 20_000_000) { stats.num0720++; stats.sum0720 += timeDelta; }
        else {
            stats.num2099++; stats.sum2099 += timeDelta;
            if (SHOW_GT20 && SHOW_DEBUG) {
                console.log(chalk.cyan(`\n\n⚠️ Packet Jitter >20ms: ${msDelta.toFixed(2)} ms`));
            }
        }
    }

    const oldState = { ...state };

    // Decouple stick and wheel inputs directly from the 38-byte DJI frame array offsets
    const rawRX = parseStickInput(packet, 13, EXPO_RX);
    const rawRY = parseStickInput(packet, 16, EXPO_RY);
    const rawLY = parseStickInput(packet, 19, EXPO_LY);
    const rawLX = parseStickInput(packet, 22, EXPO_LX);
    state.camera = parseInput(packet, 25);

    // Apply low-pass smoothing filter (EMA)
    const alpha = 1 - STICK_SMOOTHING;
    smoothLX = Math.round(alpha * rawLX + STICK_SMOOTHING * smoothLX);
    smoothLY = Math.round(alpha * rawLY + STICK_SMOOTHING * smoothLY);
    smoothRX = Math.round(alpha * rawRX + STICK_SMOOTHING * smoothRX);
    smoothRY = Math.round(alpha * rawRY + STICK_SMOOTHING * smoothRY);

    // Automatically trigger a brief Button A press to register the gamepad in the browser when stick input is first detected
    if (!hasWokenUp && (Math.abs(smoothRX) > 4000 || Math.abs(smoothRY) > 4000 || Math.abs(smoothLX) > 4000 || Math.abs(smoothLY) > 4000)) {
        hasWokenUp = true;
        if (gamepad) {
            gamepad.button.A.setValue(true);
            gamepad.update();
            setTimeout(() => {
                gamepad.button.A.setValue(false);
                gamepad.update();
            }, 300);
        }
    }

    if (STICK_MODE === 1) {
        // Mode 1: Swap Left Stick Vertical (Throttle) and Right Stick Vertical (Pitch)
        state.lx = smoothLX;
        state.ly = smoothRY; // Pitch on Left Stick Y
        state.rx = smoothRX;
        state.ry = smoothLY; // Throttle on Right Stick Y
    } else {
        // Mode 2 (Default):
        state.lx = smoothLX;
        state.ly = smoothLY; // Throttle on Left Stick Y
        state.rx = smoothRX;
        state.ry = smoothRY; // Pitch on Right Stick Y
    }

    updateGamepad();

    if (SHOW_DEBUG && (oldState.lx !== state.lx || oldState.ly !== state.ly || oldState.rx !== state.rx || oldState.ry !== state.ry || oldState.camera !== state.camera)) {
        updateStickVisualizer();
    }
}

// --- CLEANUP EXIT AND PERFORMANCE SUMMARY OVERVIEW ---
function handleExit(serialPort) {
    if (watchdogTimer) {
        clearTimeout(watchdogTimer);
        watchdogTimer = null;
    }
    console.log(chalk.red('\n\n🛑 Stopping loop and tearing down virtual connections...'));

    if (serialPort && serialPort.isOpen) {
        try {
            serialPort.close();
        } catch (e) { }
    }

    if (gamepad) {
        try {
            gamepad.disconnect();
            console.log(chalk.gray('🎮 Virtual controller unplugged.'));
        } catch (e) { }
    }

    const nsTimeStopGlobal = process.hrtime.bigint();
    const totalTimeSec = Number(nsTimeStopGlobal - nsTimeStartGlobal) / 1_000_000_000;

    console.log("\n================ PERFORMANCE LOG ================");
    console.log("Start :", startTest);
    console.log("Stop  :", new Date());
    console.log(chalk.yellow(`Total execution time (s)             = ${totalTimeSec.toFixed(2).padStart(19)}`));
    console.log(chalk.white(`Total raw read execution time (s)    = ${(stats.readTime / 1_000_000_000).toFixed(2).padStart(19)}`));
    console.log(`Total raw write execution time (s)   = ${(stats.sentTime / 1_000_000_000).toFixed(2).padStart(19)}`);

    const countMinusOne = stats.readMeasurePackets - 1 || 1;
    console.log(chalk.white(`AVG measure packet difference (ms)    = ${(stats.timeSumBetweenPackets / 1_000_000 / countMinusOne).toFixed(2).padStart(19)}`));
    console.log(`MAX measure packet difference (ms)    = ${(stats.maxTimeDelta / 1_000_000).toFixed(2).padStart(19)}`);

    const printLine = (label, count, sum, color) => {
        const pct = ((count / countMinusOne) * 100).toFixed(2);
        const avg = count > 0 ? (sum / count / 1_000_000).toFixed(2) : "0.00";
        console.log(color(`Count [${label.padEnd(10)}]                 = ${String(count).padStart(16)}    ( ${pct.padStart(6)}% )`));
        if (count > 0) {
            console.log(color(`↳ AVG difference for ${label.padEnd(10)}    = ${avg.padStart(19)} ms`));
        }
    };

    printLine("< 2 ms", stats.num0002, stats.sum0002, chalk.yellow);
    printLine("2 - 4 ms", stats.num0204, stats.sum0204, chalk.white);
    printLine("4 - 7 ms", stats.num0407, stats.sum0407, chalk.yellow);
    printLine("7 - 20 ms", stats.num0720, stats.sum0720, chalk.white);
    printLine("> 20 ms", stats.num2099, stats.sum2099, chalk.yellow);
    console.log("=================================================\n");

    process.exit();
}

process.on('SIGINT', () => handleExit(currentSerialPort));

findAndOpenPort();