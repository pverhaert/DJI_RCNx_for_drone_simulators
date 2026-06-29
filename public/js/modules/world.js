// Procedural World Builder
import { scene } from './scene.js';
import { state } from './state.js';

// ── Terrain ────────────────────────────────────────────────────────────────
export const terrainSize = 1000;
export const terrainGeom = new THREE.PlaneGeometry(terrainSize, terrainSize, 140, 140);
const posAttr = terrainGeom.attributes.position;

for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    const dist = Math.sqrt(vx * vx + vy * vy);
    if (dist > 18) {
        const z = Math.sin(vx * 0.05) * Math.cos(vy * 0.05) * 2.2 + Math.sin(vx * 0.015) * 5.5;
        posAttr.setZ(i, z);
    } else {
        posAttr.setZ(i, 0.0);
    }
}
terrainGeom.computeVertexNormals();

export const terrainMat = new THREE.MeshStandardMaterial({
    color: 0x4a7c40, // natural grass green
    roughness: 0.92,
    metalness: 0.02
});
export const terrainMesh = new THREE.Mesh(terrainGeom, terrainMat);
terrainMesh.rotation.x = -Math.PI / 2;
terrainMesh.receiveShadow = true;
scene.add(terrainMesh);

export function getTerrainHeight(x, z) {
    const dist = Math.sqrt(x * x + z * z);
    if (dist <= 18) return 0.0;
    return Math.sin(x * 0.05) * Math.cos(z * 0.05) * 2.2 + Math.sin(x * 0.015) * 5.5;
}

// ── Lake ───────────────────────────────────────────────────────────────────
export const lakeGeom = new THREE.CircleGeometry(35, 32);
export const lakeMat = new THREE.MeshStandardMaterial({
    color: 0x1e6fa8,
    roughness: 0.08,
    metalness: 0.9,
    transparent: true,
    opacity: 0.88
});
export const lakeMesh = new THREE.Mesh(lakeGeom, lakeMat);
lakeMesh.rotation.x = -Math.PI / 2;
lakeMesh.position.set(40, -1.8, 40);
scene.add(lakeMesh);

// ── Landing Pad ────────────────────────────────────────────────────────────
export const padGeom = new THREE.RingGeometry(2.5, 3.0, 32);
export const padMat = new THREE.MeshStandardMaterial({ color: 0x10b981, side: THREE.DoubleSide, roughness: 0.8, metalness: 0.1 });
export const padMesh = new THREE.Mesh(padGeom, padMat);
padMesh.rotation.x = Math.PI / 2;
padMesh.position.y = 0.01;
scene.add(padMesh);

const padInnerCanvas = document.createElement('canvas');
padInnerCanvas.width = 128;
padInnerCanvas.height = 128;
const padCtx = padInnerCanvas.getContext('2d');
padCtx.strokeStyle = '#10b981';
padCtx.lineWidth = 16;
padCtx.lineCap = 'square';
padCtx.beginPath();
padCtx.moveTo(25, 15); padCtx.lineTo(25, 113);
padCtx.moveTo(103, 15); padCtx.lineTo(103, 113);
padCtx.moveTo(25, 64); padCtx.lineTo(103, 64);
padCtx.stroke();
const padText = new THREE.CanvasTexture(padInnerCanvas);
export const padTextMat = new THREE.MeshBasicMaterial({ map: padText, transparent: true, side: THREE.DoubleSide });
export const padTextMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), padTextMat);
padTextMesh.rotation.x = Math.PI / 2;
padTextMesh.position.set(0, 0.02, 0);
scene.add(padTextMesh);

// ── Ground Target Projector (altitude depth aid) ───────────────────────────
export const targetGroup = new THREE.Group();
targetGroup.position.y = 0.05;
scene.add(targetGroup);

export const targetRingGeom = new THREE.RingGeometry(0.8, 1.0, 32);
export const targetRingMat = new THREE.MeshBasicMaterial({
    color: 0xef4444, transparent: true, opacity: 0.8, side: THREE.DoubleSide
});
export const targetRing = new THREE.Mesh(targetRingGeom, targetRingMat);
targetRing.rotation.x = Math.PI / 2;
targetGroup.add(targetRing);

export const targetDotMat = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.8 });
export const targetDot = new THREE.Mesh(new THREE.CircleGeometry(0.15, 16), targetDotMat);
targetDot.rotation.x = Math.PI / 2;
targetGroup.add(targetDot);

// Adding crosshairs to target indicator
export const targetCrossH = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.05), targetRingMat);
targetCrossH.rotation.x = Math.PI / 2;
targetGroup.add(targetCrossH);

export const targetCrossV = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 2.4), targetRingMat);
targetCrossV.rotation.x = Math.PI / 2;
targetGroup.add(targetCrossV);

// Dynamic Objects Registry
const dynamicObjects = [];
let worldObstacles = [];
const pylonCenters = [];
export const activeBalloons = [];
export const activeTrees = [];

export function clearWorld() {
    dynamicObjects.forEach(obj => scene.remove(obj));
    dynamicObjects.length = 0;
    state.windTurbines.length = 0;
    worldObstacles.length = 0;
    pylonCenters.length = 0;
    state.swayingCargos.length = 0;
    activeBalloons.length = 0;
    activeTrees.length = 0;
}

// Seeded RNG (mulberry32)
function makeRng(seed) {
    let s = seed | 0;
    return function () {
        s |= 0; s = s + 0x6D2B79F5 | 0;
        let t = Math.imul(s ^ s >>> 15, 1 | s);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

function addDynamic(obj) {
    dynamicObjects.push(obj);
    scene.add(obj);
    return obj;
}

function addBox(w, h, d, color, roughness = 0.8, metalness = 0) {
    return new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({ color, roughness, metalness })
    );
}

function addCyl(rt, rb, h, segs, color, roughness = 0.8) {
    return new THREE.Mesh(
        new THREE.CylinderGeometry(rt, rb, h, segs),
        new THREE.MeshStandardMaterial({ color, roughness })
    );
}

const SAFE_R = 20;

function safeSpot(rng, minR, maxR) {
    let x, z, attempts = 0;
    do {
        const angle = rng() * Math.PI * 2;
        const rSq = minR * minR + rng() * (maxR * maxR - minR * minR);
        const r = Math.sqrt(rSq);
        x = Math.cos(angle) * r;
        z = Math.sin(angle) * r;
        attempts++;
    } while (Math.sqrt(x * x + z * z) < SAFE_R && attempts < 20);
    return { x, z };
}

// Spawners
function spawnTree(rng, x, z) {
    const groundY = getTerrainHeight(x, z);
    const treeGroup = new THREE.Group();
    treeGroup.position.set(x, groundY, z);
    const isPine = rng() > 0.45;
    const scale = 0.7 + rng() * 0.8;

    if (isPine) {
        const trunk = addCyl(0.22 * scale, 0.4 * scale, 4.5 * scale, 8, 0x5c2d18);
        trunk.position.y = 2.25 * scale;
        trunk.castShadow = true;
        treeGroup.add(trunk);

        for (let i = 0; i < 5; i++) {
            const width = (2.6 - i * 0.45) * scale;
            const height = (2.2 - i * 0.25) * scale;
            const cone = new THREE.Mesh(
                new THREE.ConeGeometry(width, height, 8),
                new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.85 })
            );
            cone.position.y = (2.8 + i * 1.6) * scale;
            cone.rotation.y = i * 0.45;
            cone.castShadow = true;
            treeGroup.add(cone);
        }
        worldObstacles.push({ x, z, groundY, radius: 1.8 * scale, height: groundY + 12 * scale });
    } else {
        const trunk = addCyl(0.35 * scale, 0.5 * scale, 6 * scale, 8, 0x5c2d18);
        trunk.position.y = 3 * scale;
        trunk.castShadow = true;
        treeGroup.add(trunk);

        const leafColors = [0x166534, 0x15803d, 0x1e3a1e];
        for (let i = 0; i < 4; i++) {
            const leafColor = leafColors[i % leafColors.length];
            const size = (2.2 + rng() * 0.8) * scale;
            const leaves = new THREE.Mesh(
                new THREE.SphereGeometry(size, 8, 8),
                new THREE.MeshStandardMaterial({ color: leafColor, roughness: 0.82 })
            );
            leaves.position.set(
                (rng() - 0.5) * 1.5 * scale,
                (7 + i * 1.4) * scale,
                (rng() - 0.5) * 1.5 * scale
            );
            leaves.castShadow = true;
            treeGroup.add(leaves);
        }
        worldObstacles.push({ x, z, groundY, radius: 3.2 * scale, height: groundY + 12 * scale });
    }
    addDynamic(treeGroup);

    // Register active tree for gentle wind swaying animation
    activeTrees.push({
        group: treeGroup,
        swaySpeed: 0.8 + rng() * 0.6,
        swayAmp: 0.015 + rng() * 0.015,
        phase: rng() * 100
    });
}

let treeGlobalTime = 0;
export function updateActiveTrees(dt) {
    treeGlobalTime += dt;
    activeTrees.forEach(t => {
        // Sway the entire tree group rotation gently around X and Z axes from base anchor
        t.group.rotation.z = Math.sin(treeGlobalTime * t.swaySpeed + t.phase) * t.swayAmp;
        t.group.rotation.x = Math.cos(treeGlobalTime * t.swaySpeed + t.phase) * t.swayAmp * 0.7;
    });
}

function spawnWindTurbine(rng, x, z) {
    const groundY = getTerrainHeight(x, z);
    const g = new THREE.Group();
    g.position.set(x, groundY, z);

    const metalMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.28, metalness: 0.75 });
    const darkAccentMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4 });

    const deck = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.8, 1, 8), darkAccentMat);
    deck.position.y = 0.5;
    deck.castShadow = true;
    g.add(deck);

    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 1.2, 30, 10), metalMat);
    tower.position.y = 15;
    tower.castShadow = true;
    g.add(tower);

    const nacelle = addBox(2.8, 1.6, 4.2, 0xf8fafc, 0.35, 0.45);
    nacelle.position.set(0.5, 30.8, 0);
    nacelle.castShadow = true;
    g.add(nacelle);

    const sensorPole = addCyl(0.04, 0.04, 0.8, 4, 0x334155);
    sensorPole.position.set(0.5, 32.0, -1.2);
    g.add(sensorPole);
    const sensorVane = addBox(0.4, 0.08, 0.08, 0xef4444);
    sensorVane.position.set(0.5, 32.4, -1.2);
    g.add(sensorVane);

    const hub = addCyl(0.65, 0.65, 0.9, 10, 0xe2e8f0, 0.3);
    hub.rotation.z = Math.PI / 2;
    hub.position.set(0.5, 31.2, 2.35);
    g.add(hub);

    const bladesGroup = new THREE.Group();
    bladesGroup.position.set(0.5, 31.2, 2.8);

    const bladeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.1 });
    const redStripeMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 });

    for (let i = 0; i < 3; i++) {
        const bGroup = new THREE.Group();
        bGroup.rotation.z = (i / 3) * Math.PI * 2;

        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.48, 11, 0.16), bladeMat);
        blade.position.y = 5.5;
        blade.rotation.y = 0.08;
        blade.castShadow = true;
        bGroup.add(blade);

        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.2, 0.18), redStripeMat);
        stripe.position.y = 10.4;
        bGroup.add(stripe);

        bladesGroup.add(bGroup);
    }
    g.add(bladesGroup);

    addDynamic(g);
    worldObstacles.push({ x, z, groundY, radius: 1.8, height: groundY + 32 });
    state.windTurbines.push({ bladesGroup, speed: 0.008 + rng() * 0.006 });
}

function spawnBarn(rng, x, z) {
    const groundY = getTerrainHeight(x, z);
    const yaw = rng() * Math.PI * 2;
    const g = new THREE.Group();
    g.position.set(x, groundY, z);
    g.rotation.y = yaw;

    const w = 10 + rng() * 4, h = 5 + rng() * 2, d = 14 + rng() * 4;
    const color = [0x92400e, 0x7f1d1d, 0x78350f][Math.floor(rng() * 3)];
    const roofColor = 0x1c1917;

    const body = addBox(w, h, d, color, 0.85);
    body.position.y = h / 2;
    body.castShadow = body.receiveShadow = true;
    g.add(body);

    const roof = new THREE.Mesh(
        new THREE.CylinderGeometry(0, w * 0.65, h * 0.8, 4, 1),
        new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.9 })
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.y = h + (h * 0.8) / 2;
    roof.castShadow = true;
    g.add(roof);

    const siloW = w * 0.35;
    const siloH = h * 2.2;
    const siloGroup = new THREE.Group();
    siloGroup.position.set(w * 0.62, 0, d * 0.22);

    const siloTower = new THREE.Mesh(
        new THREE.CylinderGeometry(siloW, siloW, siloH, 10),
        new THREE.MeshStandardMaterial({ color: 0xa1a1aa, metalness: 0.75, roughness: 0.3 })
    );
    siloTower.position.y = siloH / 2;
    siloTower.castShadow = true;
    siloGroup.add(siloTower);

    const dome = new THREE.Mesh(
        new THREE.SphereGeometry(siloW, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0x71717a, metalness: 0.6, roughness: 0.4 })
    );
    dome.position.y = siloH;
    dome.castShadow = true;
    siloGroup.add(dome);

    g.add(siloGroup);

    const doorW = w * 0.35;
    const doorH = h * 0.75;
    const door = addBox(doorW, doorH, 0.15, 0xf8fafc, 0.8);
    door.position.set(0, doorH / 2, d / 2 + 0.05);
    door.castShadow = true;
    g.add(door);

    const braceMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.8 });
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, doorH * 1.35, 0.18), braceMat);
    b1.rotation.z = Math.atan2(doorW, doorH);
    b1.position.set(0, doorH / 2, d / 2 + 0.15);
    g.add(b1);

    addDynamic(g);
    worldObstacles.push({
        type: 'box',
        x,
        z,
        groundY,
        w: w * 1.4,
        d: d * 1.1,
        h: h * 2.5,
        yaw
    });
}

function addLatticeBeam(group, x1, y1, z1, x2, y2, z2, radius, material) {
    const p1 = new THREE.Vector3(x1, y1, z1);
    const p2 = new THREE.Vector3(x2, y2, z2);
    const dist = p1.distanceTo(p2);
    const geom = new THREE.CylinderGeometry(radius, radius, dist, 4);
    const mesh = new THREE.Mesh(geom, material);
    const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
    mesh.position.copy(mid);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3().subVectors(p2, p1).normalize());
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
}

function spawnPylon(rng, x, z) {
    const groundY = getTerrainHeight(x, z);
    const g = new THREE.Group();
    g.position.set(x, groundY, z);
    const height = 24 + rng() * 8;
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x707f94, roughness: 0.5, metalness: 0.8 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.2, metalness: 0.9, transparent: true, opacity: 0.75 });

    const baseW = 4.0;
    const topW = 1.2;
    const numSections = 4;

    // Build lattice main tower body and diagonal cross-braces
    for (let j = 0; j < numSections; j++) {
        const hStart = height * (j / numSections);
        const hEnd = height * ((j + 1) / numSections);
        const wStart = baseW - (baseW - topW) * (j / numSections);
        const wEnd = baseW - (baseW - topW) * ((j + 1) / numSections);

        const halfS = wStart / 2;
        const halfE = wEnd / 2;

        // Legs
        for (let px of [-1, 1]) {
            for (let pz of [-1, 1]) {
                addLatticeBeam(g, px * halfS, hStart, pz * halfS, px * halfE, hEnd, pz * halfE, 0.08, metalMat);
            }
        }

        // Horizontal braces at the end of section
        addLatticeBeam(g, -halfE, hEnd, -halfE, halfE, hEnd, -halfE, 0.05, metalMat);
        addLatticeBeam(g, halfE, hEnd, -halfE, halfE, hEnd, halfE, 0.05, metalMat);
        addLatticeBeam(g, halfE, hEnd, halfE, -halfE, hEnd, halfE, 0.05, metalMat);
        addLatticeBeam(g, -halfE, hEnd, halfE, -halfE, hEnd, -halfE, 0.05, metalMat);

        // Diagonal face X-braces
        // Front face (pz = -1)
        addLatticeBeam(g, -halfS, hStart, -halfS, halfE, hEnd, -halfE, 0.04, metalMat);
        addLatticeBeam(g, halfS, hStart, -halfS, -halfE, hEnd, -halfE, 0.04, metalMat);
        // Back face (pz = 1)
        addLatticeBeam(g, -halfS, hStart, halfS, halfE, hEnd, halfE, 0.04, metalMat);
        addLatticeBeam(g, halfS, hStart, halfS, -halfE, hEnd, halfE, 0.04, metalMat);
        // Left face (px = -1)
        addLatticeBeam(g, -halfS, hStart, -halfS, -halfE, hEnd, halfE, 0.04, metalMat);
        addLatticeBeam(g, -halfS, hStart, halfS, -halfE, hEnd, -halfE, 0.04, metalMat);
        // Right face (px = 1)
        addLatticeBeam(g, halfS, hStart, -halfS, halfE, hEnd, halfE, 0.04, metalMat);
        addLatticeBeam(g, halfS, hStart, halfS, halfE, hEnd, -halfE, 0.04, metalMat);
    }

    // Cross-arm Heights
    const armH1 = height * 0.55;
    const armH2 = height * 0.72;
    const armH3 = height * 0.88;

    // Cross-arm Widths
    const armW1 = 10.0;
    const armW2 = 12.0;
    const armW3 = 10.0;

    const armHeights = [armH1, armH2, armH3];
    const armWidths = [armW1, armW2, armW3];

    // Build the 3 levels of cross-arms with diagonal structural supports
    for (let i = 0; i < 3; i++) {
        const armH = armHeights[i];
        const armW = armWidths[i];
        const halfArm = armW / 2;

        // Get tower width at this height
        const wAtH = baseW - (baseW - topW) * (armH / height);
        const halfT = wAtH / 2;

        // Left & Right horizontal arms
        addLatticeBeam(g, -halfT, armH, 0, -halfArm, armH, 0, 0.07, metalMat);
        addLatticeBeam(g, halfT, armH, 0, halfArm, armH, 0, 0.07, metalMat);

        // Angled support trusses
        addLatticeBeam(g, 0, armH - 1.2, 0, -halfArm, armH, 0, 0.05, metalMat);
        addLatticeBeam(g, 0, armH - 1.2, 0, halfArm, armH, 0, 0.05, metalMat);

        // Hanging Insulators
        for (let side of [-1, 1]) {
            const isolatorGeom = new THREE.CylinderGeometry(0.1, 0.1, 1.2, 6);
            const isolator = new THREE.Mesh(isolatorGeom, glassMat);
            isolator.position.set(side * halfArm, armH - 0.6, 0);
            isolator.castShadow = true;
            g.add(isolator);
        }
    }

    // Peak arm at top for shield wires
    addLatticeBeam(g, -0.6, height, 0, -1.5, height, 0, 0.06, metalMat);
    addLatticeBeam(g, 0.6, height, 0, 1.5, height, 0, 0.06, metalMat);
    addLatticeBeam(g, 0, height - 0.8, 0, -1.5, height, 0, 0.04, metalMat);
    addLatticeBeam(g, 0, height - 0.8, 0, 1.5, height, 0, 0.04, metalMat);

    addDynamic(g);

    // Collision Boundaries (Main central tower block + cross-arms + base corners)
    worldObstacles.push({
        type: 'box',
        x,
        z,
        groundY,
        w: baseW * 0.8,
        d: baseW * 0.8,
        h: height,
        yaw: 0
    });

    for (let i = 0; i < 3; i++) {
        worldObstacles.push({
            type: 'box',
            x,
            z,
            groundY: groundY + armHeights[i] - 0.1,
            w: armWidths[i],
            d: 0.4,
            h: 0.2,
            yaw: 0
        });
    }

    // Record the 8 sagging wire attachment coordinates for this pylon
    pylonCenters.push({
        x,
        z,
        groundY,
        height,
        wirePoints: [
            new THREE.Vector3(x - armW1 / 2, groundY + armH1 - 1.2, z), // Bottom Left
            new THREE.Vector3(x + armW1 / 2, groundY + armH1 - 1.2, z), // Bottom Right
            new THREE.Vector3(x - armW2 / 2, groundY + armH2 - 1.2, z), // Middle Left
            new THREE.Vector3(x + armW2 / 2, groundY + armH2 - 1.2, z), // Middle Right
            new THREE.Vector3(x - armW3 / 2, groundY + armH3 - 1.2, z), // Top Left
            new THREE.Vector3(x + armW3 / 2, groundY + armH3 - 1.2, z), // Top Right
            new THREE.Vector3(x - 1.5, groundY + height, z),            // Peak Left
            new THREE.Vector3(x + 1.5, groundY + height, z)             // Peak Right
        ]
    });
}

function spawnRuinWall(rng, x, z) {
    const groundY = getTerrainHeight(x, z);
    const yaw = rng() * Math.PI * 2;
    const g = new THREE.Group();
    g.position.set(x, groundY, z);
    g.rotation.y = yaw;

    const stoneColor = [0x78716c, 0x57534e, 0x6b7280][Math.floor(rng() * 3)];
    const mat = new THREE.MeshStandardMaterial({ color: stoneColor, roughness: 0.95 });
    const segments = 2 + Math.floor(rng() * 4);

    for (let i = 0; i < segments; i++) {
        const blockH = 1.5 + rng() * 2.5;
        const blockW = 1.8 + rng() * 0.8;
        const block = new THREE.Mesh(new THREE.BoxGeometry(blockW, blockH, 1.2 + rng() * 0.5), mat);
        const localX = i * 2.2 - segments;
        block.position.set(localX, blockH / 2, 0);
        block.rotation.y = (rng() - 0.5) * 0.15;
        block.castShadow = block.receiveShadow = true;
        g.add(block);

        const wx = x + localX * Math.cos(yaw);
        const wz = z + localX * Math.sin(yaw);
        worldObstacles.push({
            type: 'box',
            x: wx,
            z: wz,
            groundY,
            w: blockW,
            d: 1.5,
            h: blockH,
            yaw
        });
    }
    addDynamic(g);
}

function spawnRockCluster(rng, x, z) {
    const groundY = getTerrainHeight(x, z);
    const g = new THREE.Group();
    g.position.set(x, groundY, z);
    const count = 3 + Math.floor(rng() * 4);

    for (let i = 0; i < count; i++) {
        const r = 0.8 + rng() * 1.5;
        const rock = new THREE.Mesh(
            new THREE.SphereGeometry(r, 5, 4),
            new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.98 })
        );
        rock.position.set((rng() - 0.5) * 5, r * 0.5, (rng() - 0.5) * 5);
        rock.scale.set(1, 0.6 + rng() * 0.5, 1 + rng() * 0.4);
        rock.rotation.set(rng() * 0.5, rng() * Math.PI, rng() * 0.5);
        rock.castShadow = rock.receiveShadow = true;
        g.add(rock);
    }
    addDynamic(g);
    worldObstacles.push({ x, z, groundY, radius: 4, height: groundY + 3.5 });
}

function spawnScaffold(rng, x, z) {
    const groundY = getTerrainHeight(x, z);
    const g = new THREE.Group();
    g.position.set(x, groundY, z);
    const yaw = rng() * Math.PI;
    g.rotation.y = yaw;
    const mat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5, metalness: 0.6 });
    const floors = 2 + Math.floor(rng() * 3);
    const floorH = 4;
    const w = 6, d = 6;

    for (let px = -1; px <= 1; px += 2) {
        for (let pz = -1; pz <= 1; pz += 2) {
            const pole = addCyl(0.15, 0.15, floors * floorH, 6, 0xf59e0b, 0.5);
            pole.position.set(px * w / 2, (floors * floorH) / 2, pz * d / 2);
            g.add(pole);

            const poleX = x + (px * w / 2) * Math.cos(yaw) - (pz * d / 2) * Math.sin(yaw);
            const poleZ = z + (px * w / 2) * Math.sin(yaw) + (pz * d / 2) * Math.cos(yaw);
            worldObstacles.push({
                type: 'cylinder',
                x: poleX,
                z: poleZ,
                groundY,
                radius: 0.15,
                height: groundY + floors * floorH
            });
        }
    }

    for (let f = 0; f <= floors; f++) {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(w, 0.25, d), mat);
        plank.position.y = f * floorH;
        plank.castShadow = true;
        g.add(plank);

        worldObstacles.push({
            type: 'box',
            x,
            z,
            groundY: groundY + f * floorH - 0.125,
            w: w,
            d: d,
            h: 0.25,
            yaw
        });
    }
    addDynamic(g);
}

function spawnBridge(rng, x, z) {
    const groundY = getTerrainHeight(x, z);
    const yaw = rng() * Math.PI;
    
    const g = new THREE.Group();
    g.position.set(x, groundY, z);
    g.rotation.y = yaw;

    const span = 20 + rng() * 12;
    const roadHeight = 6.0 + rng() * 3.0;
    const roadWidth = 5.0;
    const towerHeight = 7.0 + span * 0.12; // Height above road deck
    
    // Materials
    const orangeColor = 0xe65f2b; // suspension bridge orange
    const orangeMat = new THREE.MeshStandardMaterial({ color: orangeColor, roughness: 0.4, metalness: 0.3 });
    const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.9, metalness: 0.1 });
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const cableMat = new THREE.MeshStandardMaterial({ color: 0xdddddd, roughness: 0.3, metalness: 0.8 });

    // Helper to rotate local coords to world coords
    const toWorld = (lx, lz) => {
        const wx = x + lx * Math.cos(yaw) - lz * Math.sin(yaw);
        const wz = z + lx * Math.sin(yaw) + lz * Math.cos(yaw);
        return { x: wx, z: wz };
    };

    // 1. Road Deck
    const deck = new THREE.Mesh(new THREE.BoxGeometry(span, 0.3, roadWidth), asphaltMat);
    deck.position.y = roadHeight;
    deck.castShadow = deck.receiveShadow = true;
    g.add(deck);

    // Road yellow center stripe
    const line = new THREE.Mesh(new THREE.PlaneGeometry(span, 0.08), lineMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(0, roadHeight + 0.16, 0);
    g.add(line);

    // Side safety barriers (orange)
    for (let side of [-1, 1]) {
        const barrier = new THREE.Mesh(new THREE.BoxGeometry(span, 0.4, 0.15), orangeMat);
        barrier.position.set(0, roadHeight + 0.2, side * (roadWidth / 2 - 0.08));
        barrier.castShadow = true;
        g.add(barrier);

        // Side barriers collision box
        const wPos = toWorld(0, side * (roadWidth / 2 - 0.08));
        worldObstacles.push({
            type: 'box',
            x: wPos.x,
            z: wPos.z,
            groundY: groundY + roadHeight,
            w: span,
            d: 0.15,
            h: 0.4,
            yaw
        });
    }

    // 2. Towers
    const towerX = span * 0.32;
    const towerZOffset = roadWidth / 2 - 0.2;
    
    for (let tx of [-towerX, towerX]) {
        // Base under deck to support towers
        for (let sz of [-1, 1]) {
            const colH = roadHeight + towerHeight;
            const column = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, colH, 8), orangeMat);
            column.position.set(tx, colH / 2, sz * towerZOffset);
            column.castShadow = column.receiveShadow = true;
            g.add(column);

            // Tower columns collision
            const wPos = toWorld(tx, sz * towerZOffset);
            worldObstacles.push({
                type: 'cylinder',
                x: wPos.x,
                z: wPos.z,
                groundY,
                radius: 0.48,
                height: groundY + colH
            });
        }
        
        // Cross Beams connecting left/right tower columns
        const crossBeam1 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.4, roadWidth - 0.4), orangeMat);
        crossBeam1.position.set(tx, roadHeight + towerHeight * 0.4, 0);
        crossBeam1.castShadow = true;
        g.add(crossBeam1);

        // crossbeam 1 collision box
        const h1 = roadHeight + towerHeight * 0.4;
        const cbPos = toWorld(tx, 0);
        worldObstacles.push({
            type: 'box',
            x: cbPos.x,
            z: cbPos.z,
            groundY: groundY + h1,
            w: 0.3,
            d: roadWidth - 0.4,
            h: 0.4,
            yaw
        });

        const crossBeam2 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.4, roadWidth - 0.4), orangeMat);
        crossBeam2.position.set(tx, roadHeight + towerHeight * 0.88, 0);
        crossBeam2.castShadow = true;
        g.add(crossBeam2);

        // crossbeam 2 collision box
        const h2 = roadHeight + towerHeight * 0.88;
        worldObstacles.push({
            type: 'box',
            x: cbPos.x,
            z: cbPos.z,
            groundY: groundY + h2,
            w: 0.3,
            d: roadWidth - 0.4,
            h: 0.4,
            yaw
        });

        // Top decorative bracing
        const topBrace = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.8, roadWidth - 0.4), orangeMat);
        topBrace.position.set(tx, roadHeight + towerHeight, 0);
        topBrace.castShadow = true;
        g.add(topBrace);

        // top brace collision box
        const h3 = roadHeight + towerHeight;
        worldObstacles.push({
            type: 'box',
            x: cbPos.x,
            z: cbPos.z,
            groundY: groundY + h3,
            w: 0.3,
            d: roadWidth - 0.4,
            h: 0.8,
            yaw
        });
    }

    // 3. Main Cables & Hangers
    const cableSegments = 24;
    const getCableHeight = (lx) => {
        if (Math.abs(lx) <= towerX) {
            // Parabolic curve in the center
            const normX = lx / towerX;
            return roadHeight + 0.5 + (towerHeight - 0.5) * normX * normX;
        } else {
            // Linear slope down to deck ends
            const extX = Math.abs(lx) - towerX;
            const maxExt = span / 2 - towerX;
            const t = Math.min(1.0, extX / Math.max(0.1, maxExt));
            return roadHeight + towerHeight * (1 - t) + 0.2 * t;
        }
    };

    // Draw main cables visually (left & right sides)
    for (let side of [-1, 1]) {
        let prevPt = null;
        for (let i = 0; i <= cableSegments; i++) {
            const lx = -span / 2 + (span * i / cableSegments);
            const ly = getCableHeight(lx);
            const lz = side * towerZOffset;

            if (prevPt) {
                // Draw line/cylinder segment between prevPt and current
                const ptA = new THREE.Vector3(prevPt.x, prevPt.y, prevPt.z);
                const ptB = new THREE.Vector3(lx, ly, lz);
                const dir = new THREE.Vector3().subVectors(ptB, ptA);
                const len = dir.length();
                
                const segment = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, len, 4), cableMat);
                segment.position.addVectors(ptA, ptB).multiplyScalar(0.5);
                segment.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
                g.add(segment);
            }
            prevPt = { x: lx, y: ly, z: lz };
        }
    }

    // 4. Vertical Hangers (Cables) & Collision registry
    const hangerStep = 2.0;
    const hangerRadius = 0.05;
    
    for (let lx = -span / 2 + 1.0; lx <= span / 2 - 1.0; lx += hangerStep) {
        // Skip hangers too close to the towers (towers already have columns)
        if (Math.abs(Math.abs(lx) - towerX) < 1.1) continue;

        const hangerHeight = getCableHeight(lx) - roadHeight;
        if (hangerHeight <= 0.15) continue;

        for (let side of [-1, 1]) {
            const lz = side * towerZOffset;
            
            // Visual hanger
            const hanger = new THREE.Mesh(new THREE.CylinderGeometry(hangerRadius, hangerRadius, hangerHeight, 4), cableMat);
            hanger.position.set(lx, roadHeight + hangerHeight / 2, lz);
            hanger.castShadow = true;
            g.add(hanger);

            // Collision hanger (thin cylinder)
            const wPos = toWorld(lx, lz);
            worldObstacles.push({
                type: 'cylinder',
                x: wPos.x,
                z: wPos.z,
                groundY: roadHeight,
                radius: hangerRadius + 0.04, // slight buffer for collision
                height: roadHeight + hangerHeight
            });
        }
    }

    // Deck Collision Box
    worldObstacles.push({
        type: 'box',
        x,
        z,
        groundY: roadHeight - 0.15,
        w: span,
        d: roadWidth,
        h: 0.3,
        yaw
    });

    addDynamic(g);
}

function spawnHotAirBalloon(rng, x, z) {
    const startY = 25 + rng() * 25; // float slightly higher (25m - 50m) for better flight dynamics
    const g = new THREE.Group();
    g.position.set(x, startY, z);
    const hue = rng();
    const balloonColor = new THREE.Color().setHSL(hue, 0.85, 0.55);
    const stripeColor = new THREE.Color().setHSL((hue + 0.5) % 1, 0.75, 0.45);

    const balloon = new THREE.Mesh(
        new THREE.SphereGeometry(5, 12, 10),
        new THREE.MeshStandardMaterial({ color: balloonColor, roughness: 0.5 })
    );
    balloon.castShadow = true;
    g.add(balloon);

    for (let i = 0; i < 4; i++) {
        const stripe = new THREE.Mesh(
            new THREE.BoxGeometry(0.8, 9.5, 0.8),
            new THREE.MeshStandardMaterial({ color: stripeColor, roughness: 0.5 })
        );
        stripe.position.set(Math.cos(i / 4 * Math.PI * 2) * 2.5, 0, Math.sin(i / 4 * Math.PI * 2) * 2.5);
        g.add(stripe);
    }

    const basket = new THREE.Mesh(
        new THREE.BoxGeometry(2.5, 1.5, 2.5),
        new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.9 })
    );
    basket.position.y = -7;
    basket.castShadow = true;
    g.add(basket);

    for (let i = 0; i < 4; i++) {
        const rope = addCyl(0.05, 0.05, 5, 3, 0x78350f, 0.9);
        rope.position.set(
            Math.cos(i / 4 * Math.PI * 2) * 1,
            -4.5,
            Math.sin(i / 4 * Math.PI * 2) * 1
        );
        g.add(rope);
    }

    addDynamic(g);
    
    // Create obstacle reference for collisions
    const obsRef = { x, z, groundY: startY - 8.5, radius: 5.2, height: startY + 6 };
    worldObstacles.push(obsRef);

    // Register active balloon instance for runtime physics and animation updates
    const speed = 1.0 + rng() * 2.5; // drift speed in m/s
    const angle = rng() * Math.PI * 2;
    activeBalloons.push({
        group: g,
        obs: obsRef,
        dx: Math.cos(angle) * speed,
        dz: Math.sin(angle) * speed,
        baseY: startY,
        bobSpeed: 0.15 + rng() * 0.2, // slow bobbing
        bobAmp: 3.0 + rng() * 5.0,     // bobbing amplitude
        timePhase: rng() * 100,
        time: 0
    });
}

export function updateActiveBalloons(dt) {
    const mapLimit = 480;
    activeBalloons.forEach(b => {
        b.time += dt;

        // 1. Slow drift in X/Z
        let newX = b.group.position.x + b.dx * dt;
        let newZ = b.group.position.z + b.dz * dt;

        // Wrap around map limits
        if (newX > mapLimit) newX = -mapLimit;
        else if (newX < -mapLimit) newX = mapLimit;

        if (newZ > mapLimit) newZ = -mapLimit;
        else if (newZ < -mapLimit) newZ = mapLimit;

        b.group.position.x = newX;
        b.group.position.z = newZ;

        // 2. Slow bobbing in Y (height)
        const newY = b.baseY + Math.sin(b.time * b.bobSpeed + b.timePhase) * b.bobAmp;
        b.group.position.y = newY;

        // 3. Sync associated obstacle properties dynamically for active collision updates!
        b.obs.x = newX;
        b.obs.z = newZ;
        b.obs.groundY = newY - 8.5; // accounts for basket level
        b.obs.height = newY + 6.0;  // accounts for top of balloon envelope
    });
}

function spawnFlyThroughGate(rng, x, z, elevated = false) {
    const groundY = getTerrainHeight(x, z);
    const yaw = rng() * Math.PI * 2;
    const radius = 5 + rng() * 4;
    const height = elevated ? (8 + rng() * 8) : (2 + rng() * 3);
    const colors = [0x10b981, 0x06b6d4, 0xf59e0b, 0xef4444, 0xa855f7];
    const color = colors[Math.floor(rng() * colors.length)];
    const neonMat = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.5, emissive: color, emissiveIntensity: 0.8 });

    const gateGroup = new THREE.Group();
    gateGroup.position.set(x, groundY + height + radius, z);
    gateGroup.rotation.y = yaw;

    const gate = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.38, 8, 36), neonMat);
    gate.castShadow = true;
    gateGroup.add(gate);

    const ribMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 });
    for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2;
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.95, 0.95), ribMat);
        rib.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
        rib.rotation.z = angle;
        gateGroup.add(rib);
    }

    addDynamic(gateGroup);

    for (let side of [-1, 1]) {
        const poleX = x + Math.cos(yaw) * side * radius;
        const poleZ = z - Math.sin(yaw) * side * radius;

        const trussGroup = new THREE.Group();
        trussGroup.position.set(poleX, groundY, poleZ);
        trussGroup.rotation.y = yaw;

        const p1 = addCyl(0.12, 0.16, height + radius, 6, 0x334155, 0.65);
        p1.position.set(0, (height + radius) / 2, -0.35);
        p1.rotation.x = 0.08;
        p1.castShadow = true;
        trussGroup.add(p1);

        const p2 = addCyl(0.12, 0.16, height + radius, 6, 0x334155, 0.65);
        p2.position.set(0, (height + radius) / 2, 0.35);
        p2.rotation.x = -0.08;
        p2.castShadow = true;
        trussGroup.add(p2);

        const strutCount = Math.floor(height / 2.5);
        for (let j = 1; j <= strutCount; j++) {
            const strutY = (height + radius) * (j / (strutCount + 1));
            const strut = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.08, 0.72), ribMat);
            strut.position.set(0, strutY, 0);
            trussGroup.add(strut);
        }

        addDynamic(trussGroup);

        worldObstacles.push({
            type: 'cylinder',
            x: poleX,
            z: poleZ,
            groundY,
            radius: 0.45,
            height: groundY + height + radius
        });
    }
}

// Pro Mode spawners
function spawnOpenBuilding(rng, x, z) {
    const groundY = getTerrainHeight(x, z);
    const yaw = rng() * Math.PI * 2;
    const g = new THREE.Group();
    g.position.set(x, groundY, z);
    g.rotation.y = yaw;

    const slabMat = new THREE.MeshStandardMaterial({ color: 0x44403c, roughness: 0.9 });
    const columnMat = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.8 });

    const floors = 3;
    const floorHeight = 5.5;
    const size = 18.0;
    const slabThickness = 0.5;

    const colOffsets = [-7.5, 0, 7.5];
    const colRadius = 0.35;

    for (let cx of colOffsets) {
        for (let cz of colOffsets) {
            if (cx === 0 && cz === 0) continue;

            const colHeight = floors * floorHeight;
            const column = new THREE.Mesh(
                new THREE.CylinderGeometry(colRadius, colRadius, colHeight, 8),
                columnMat
            );
            column.position.set(cx, colHeight / 2, cz);
            column.castShadow = column.receiveShadow = true;
            g.add(column);

            const cosY = Math.cos(yaw);
            const sinY = Math.sin(yaw);
            const wx = x + cx * cosY - cz * sinY;
            const wz = z + cx * sinY + cz * cosY;

            worldObstacles.push({
                type: 'cylinder',
                x: wx,
                z: wz,
                groundY,
                radius: colRadius + 0.1,
                height: groundY + colHeight
            });
        }
    }

    for (let f = 0; f <= floors; f++) {
        const floorY = f * floorHeight;
        const slab = new THREE.Mesh(
            new THREE.BoxGeometry(size, slabThickness, size),
            slabMat
        );
        slab.position.y = floorY + slabThickness / 2;
        slab.castShadow = slab.receiveShadow = true;
        g.add(slab);

        worldObstacles.push({
            type: 'box',
            x,
            z,
            groundY: groundY + floorY,
            w: size,
            d: size,
            h: slabThickness,
            yaw
        });
    }

    addDynamic(g);
}

function spawnCrane(rng, x, z) {
    const groundY = getTerrainHeight(x, z);
    const yaw = rng() * Math.PI * 2;
    const g = new THREE.Group();
    g.position.set(x, groundY, z);
    g.rotation.y = yaw;

    const metalMat = new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.6, roughness: 0.4 });

    const base = new THREE.Mesh(new THREE.BoxGeometry(2.4, 8, 2.4), metalMat);
    base.position.y = 4;
    base.castShadow = true;
    g.add(base);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.8, 1.8), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.2 }));
    cabin.position.set(0, 8.9, 0.4);
    g.add(cabin);

    const jib = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 9.0), metalMat);
    jib.position.set(0, 9.8, 2.5);
    jib.castShadow = true;
    g.add(jib);

    const cw = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.0, 2.2), new THREE.MeshStandardMaterial({ color: 0x475569 }));
    cw.position.set(0, 9.6, -1.8);
    cw.castShadow = true;
    g.add(cw);

    const cargoGroup = new THREE.Group();
    cargoGroup.position.set(0, 9.5, 5.0);

    const cable = addCyl(0.015, 0.015, 5, 4, 0x111111);
    cable.position.y = -2.5;
    cargoGroup.add(cable);

    const container = addBox(1.8, 1.2, 1.2, 0xd97706, 0.7);
    container.position.y = -5.6;
    container.castShadow = true;
    cargoGroup.add(container);

    g.add(cargoGroup);
    addDynamic(g);

    worldObstacles.push({
        type: 'box',
        x,
        z,
        groundY,
        w: 2.6,
        d: 2.6,
        h: 9.0,
        yaw
    });

    const cargoObs = {
        type: 'box',
        x: x + 5.0 * Math.sin(yaw),
        z: z + 5.0 * Math.cos(yaw),
        groundY: groundY + 9.5 - 6.2,
        w: 2.0,
        d: 1.4,
        h: 1.4,
        yaw
    };
    worldObstacles.push(cargoObs);

    state.swayingCargos.push({
        cargoGroup,
        obstacleRef: cargoObs,
        anchorLocalZ: 5.0,
        anchorY: groundY + 9.5,
        cableLength: 5,
        worldBaseX: x,
        worldBaseZ: z,
        yaw,
        phase: rng() * Math.PI * 2,
        speed: 1.2 + rng() * 0.8
    });
}

function spawnHollowTunnel(rng, x, z) {
    const groundY = getTerrainHeight(x, z);
    const yaw = rng() * Math.PI * 2;
    const g = new THREE.Group();
    g.position.set(x, groundY + 2.5, z);
    g.rotation.y = yaw;

    const radius = 3.0;
    const length = 12.0;

    const concreteMat = new THREE.MeshStandardMaterial({
        color: 0x78716c,
        roughness: 0.9,
        side: THREE.DoubleSide
    });

    const tube = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius, length, 12, 1, true),
        concreteMat
    );
    tube.rotation.x = Math.PI / 2;
    tube.castShadow = tube.receiveShadow = true;
    g.add(tube);

    const supMat = new THREE.MeshStandardMaterial({ color: 0x3b3b3b, roughness: 0.95 });
    for (let side of [-1, 1]) {
        const support = new THREE.Mesh(new THREE.BoxGeometry(radius * 2.2, 1.2, 2.0), supMat);
        support.position.set(0, -radius, side * (length / 2.6));
        support.castShadow = true;
        g.add(support);
    }

    addDynamic(g);

    worldObstacles.push({
        type: 'hollow_tunnel',
        x,
        z,
        groundY: groundY + 2.5,
        radius,
        length,
        yaw
    });
}

function spawnSkyTunnel(rng, x, y, z) {
    const yaw = rng() * Math.PI * 2;
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = yaw;

    const radius = 5.0; // 10m in diameter
    const length = 15.0;
    const colors = [0x0ea5e9, 0xd946ef, 0xf59e0b, 0x10b981, 0xef4444];
    const color = colors[Math.floor(rng() * colors.length)];

    const tunnelMat = new THREE.MeshStandardMaterial({
        color: color,
        roughness: 0.15,
        metalness: 0.1,
        transparent: true,
        opacity: 0.45,
        emissive: color,
        emissiveIntensity: 0.7,
        side: THREE.DoubleSide
    });

    const tube = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius, length, 16, 1, true),
        tunnelMat
    );
    tube.rotation.x = Math.PI / 2;
    g.add(tube);

    const ringMat = new THREE.MeshStandardMaterial({
        color: color,
        emissive: color,
        emissiveIntensity: 2.0,
        roughness: 0.1
    });

    // Add 6 glowing rings ("ribbles") along the length to help pilot judge distance
    const numRings = 6;
    for (let i = 0; i < numRings; i++) {
        const ringZ = -length / 2 + (length * i / (numRings - 1));
        const ring = new THREE.Mesh(
            new THREE.TorusGeometry(radius, 0.18, 8, 32),
            ringMat
        );
        ring.position.set(0, 0, ringZ);
        g.add(ring);
    }

    addDynamic(g);

    worldObstacles.push({
        type: 'hollow_tunnel',
        x,
        z,
        groundY: y,
        radius,
        length,
        yaw
    });
}

function spawnConcreteWall(rng, x, z) {
    const groundY = getTerrainHeight(x, z);
    const yaw = rng() * Math.PI * 2;
    const g = new THREE.Group();
    g.position.set(x, groundY, z);
    g.rotation.y = yaw;

    const w = 15.0 + rng() * 6.0;  // 15 - 21 meters wide
    const h = 7.0 + rng() * 4.0;    // 7 - 11 meters high
    const d = 1.2;                  // 1.2 meters thick

    const concreteMat = new THREE.MeshStandardMaterial({
        color: 0x8c8c8c,
        roughness: 0.9,
        metalness: 0.05
    });

    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), concreteMat);
    wall.position.y = h / 2;
    wall.castShadow = wall.receiveShadow = true;
    g.add(wall);

    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x5a5a5a, roughness: 0.85 });
    for (let side of [-1, 1]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.8, h + 0.5, 1.8), pillarMat);
        pillar.position.set(side * (w / 2 - 0.5), (h + 0.5) / 2, 0);
        pillar.castShadow = true;
        g.add(pillar);
    }

    addDynamic(g);

    worldObstacles.push({
        type: 'box',
        x,
        z,
        groundY,
        w: w,
        d: 1.8,
        h: h,
        yaw
    });
}

function createWire(a, b) {
    const dist = a.distanceTo(b);
    const numSegments = 8;
    const maxSag = Math.min(5.0, dist * 0.06); // 6% sag, max 5 meters
    const wireMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.6, metalness: 0.5 });

    const points = [];
    for (let i = 0; i <= numSegments; i++) {
        const t = i / numSegments;
        const pt = new THREE.Vector3().lerpVectors(a, b, t);
        const sag = maxSag * (1.0 - Math.pow(2 * t - 1, 2));
        pt.y -= sag;
        points.push(pt);
    }

    for (let i = 0; i < numSegments; i++) {
        const p1 = points[i];
        const p2 = points[i + 1];
        const segDist = p1.distanceTo(p2);
        const geom = new THREE.CylinderGeometry(0.045, 0.045, segDist, 4);
        const mesh = new THREE.Mesh(geom, wireMat);

        const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
        mesh.position.copy(mid);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3().subVectors(p2, p1).normalize());
        mesh.castShadow = true;
        
        addDynamic(mesh);

        // Segmented cylinder collision bounds
        worldObstacles.push({
            type: 'cylinder',
            x: mid.x,
            z: mid.z,
            groundY: mid.y - 0.15,
            radius: 0.18,
            height: mid.y + 0.15
        });
    }
}

function isPositionClear(x, z, minDist = 8.0) {
    for (let obs of worldObstacles) {
        const dx = obs.x - x;
        const dz = obs.z - z;
        if (Math.sqrt(dx * dx + dz * dz) < minDist) {
            return false;
        }
    }
    return true;
}

// Main world builder
export function buildWorld(seed) {
    clearWorld();
    const rng = makeRng(Math.floor(seed * 0xFFFFFF));

    const getClearSpot = (minR, maxR, minDist = 8.0) => {
        let p;
        let attempts = 0;
        do {
            p = safeSpot(rng, minR, maxR);
            attempts++;
        } while (!isPositionClear(p.x, p.z, minDist) && attempts < 15);
        return p;
    };

    const counts = {
        trees: Math.floor((240 + Math.floor(rng() * 240)) * state.obstacleDensity),
        turbines: Math.floor((24 + Math.floor(rng() * 36)) * state.obstacleDensity),
        barns: Math.floor((24 + Math.floor(rng() * 24)) * state.obstacleDensity),
        pylons: Math.floor((10 + Math.floor(rng() * 10)) * state.obstacleDensity),
        ruins: Math.floor((36 + Math.floor(rng() * 36)) * state.obstacleDensity),
        rocks: Math.floor((60 + Math.floor(rng() * 60)) * state.obstacleDensity),
        scaffolds: Math.floor((35 + Math.floor(rng() * 35)) * state.obstacleDensity),
        bridges: Math.floor((24 + Math.floor(rng() * 24)) * state.obstacleDensity),
        balloons: Math.floor((30 + Math.floor(rng() * 30)) * state.obstacleDensity),
        gates: Math.floor((110 + Math.floor(rng() * 110)) * state.obstacleDensity),
    };

    for (let i = 0; i < counts.trees; i++) { const p = getClearSpot(20, 480, 8.0); spawnTree(rng, p.x, p.z); }
    if (state.obstacleTypes.turbines) {
        for (let i = 0; i < counts.turbines; i++) { const p = getClearSpot(40, 480, 10.0); spawnWindTurbine(rng, p.x, p.z); }
    }
    if (state.obstacleTypes.barns) {
        for (let i = 0; i < counts.barns; i++) { const p = getClearSpot(30, 480, 12.0); spawnBarn(rng, p.x, p.z); }
    }
    if (state.obstacleTypes.pylons) {
        for (let i = 0; i < counts.pylons; i++) { const p = getClearSpot(25, 480, 10.0); spawnPylon(rng, p.x, p.z); }
    }
    if (state.obstacleTypes.ruins) {
        for (let i = 0; i < counts.ruins; i++) { const p = getClearSpot(20, 480, 8.0); spawnRuinWall(rng, p.x, p.z); }
    }
    if (state.obstacleTypes.rocks) {
        for (let i = 0; i < counts.rocks; i++) { const p = getClearSpot(15, 480, 6.0); spawnRockCluster(rng, p.x, p.z); }
    }
    if (state.obstacleTypes.scaffolds) {
        for (let i = 0; i < counts.scaffolds; i++) { const p = getClearSpot(25, 480, 8.0); spawnScaffold(rng, p.x, p.z); }
    }
    if (state.obstacleTypes.bridges) {
        for (let i = 0; i < counts.bridges; i++) { const p = getClearSpot(30, 480, 15.0); spawnBridge(rng, p.x, p.z); }
    }
    if (state.obstacleTypes.balloons) {
        for (let i = 0; i < counts.balloons; i++) { const p = getClearSpot(20, 480, 8.0); spawnHotAirBalloon(rng, p.x, p.z); }
    }
    if (state.obstacleTypes.gates) {
        for (let i = 0; i < counts.gates; i++) { const p = getClearSpot(15, 480, 8.0); spawnFlyThroughGate(rng, p.x, p.z, rng() > 0.4); }
    }

    // Dynamic Extras based on individual toggles
    if (state.obstacleTypes.cranes) {
        const craneCount = Math.floor((24 + Math.floor(rng() * 24)) * state.obstacleDensity);
        for (let i = 0; i < craneCount; i++) {
            const p = getClearSpot(25, 480, 10.0);
            spawnCrane(rng, p.x, p.z);
        }
    }

    if (state.obstacleTypes.hollow_tunnels) {
        const tunnelCount = Math.floor((35 + Math.floor(rng() * 35)) * state.obstacleDensity);
        for (let i = 0; i < tunnelCount; i++) {
            const p = getClearSpot(30, 480, 10.0);
            spawnHollowTunnel(rng, p.x, p.z);
        }
    }

    if (state.obstacleTypes.sky_tunnels) {
        const skyTunnelCount = Math.floor((50 + Math.floor(rng() * 50)) * state.obstacleDensity);
        for (let i = 0; i < skyTunnelCount; i++) {
            const p = getClearSpot(20, 480, 10.0);
            const y = 14 + rng() * 12;
            spawnSkyTunnel(rng, p.x, y, p.z);
        }
    }

    if (state.obstacleTypes.open_buildings) {
        const buildingCount = Math.floor((20 + Math.floor(rng() * 20)) * state.obstacleDensity);
        for (let i = 0; i < buildingCount; i++) {
            const p = getClearSpot(45, 480, 14.0);
            spawnOpenBuilding(rng, p.x, p.z);
        }
    }

    if (state.obstacleTypes.concrete_walls) {
        const wallCount = Math.floor((30 + Math.floor(rng() * 20)) * state.obstacleDensity);
        for (let i = 0; i < wallCount; i++) {
            const p = getClearSpot(25, 480, 10.0);
            spawnConcreteWall(rng, p.x, p.z);
        }
    }

    if (state.obstacleTypes.pylons) {
        const pylons = pylonCenters;
        // Sort pylons sequentially by Z-coordinate to form a continuous grid line
        pylons.sort((a, b) => a.z - b.z);

        for (let i = 0; i < pylons.length - 1; i++) {
            const py1 = pylons[i];
            const py2 = pylons[i + 1];
            const dist = Math.sqrt((py1.x - py2.x) ** 2 + (py1.z - py2.z) ** 2);
            if (dist > 180.0) continue; // Allow connections up to 180m between sequential pylons

            if (py1.wirePoints && py2.wirePoints) {
                for (let k = 0; k < 8; k++) {
                    createWire(py1.wirePoints[k], py2.wirePoints[k]);
                }
            }
        }
    }

    state.obstacles.length = 0;
    worldObstacles.forEach(o => state.obstacles.push(o));

    console.log(`World built with seed ${seed.toFixed(4)} — obstacles count: ${state.obstacles.length}`);
}
