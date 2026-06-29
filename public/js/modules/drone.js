// Drone 3D Model Constructor
import { scene } from './scene.js';

// Real DJI Mini dimensions unfolded with propellers: 251 x 362 x 72 mm
export const droneWidth = 0.362;            // meters
export const droneLength = 0.251;           // meters
export const droneHeight = 0.072;           // meters
export const droneRadius = droneWidth / 2;  // 0.181 meters
export const droneSittingHeight = droneHeight / 2; // 0.036 meters
export const droneCollisionRadius = 0.22;   // 0.22 meters for uniform sphere collision

export const droneGroup = new THREE.Group();
scene.add(droneGroup);

// Forward nose searchlight spotlight
export const droneSearchlight = new THREE.SpotLight(0xffffff, 0.0, 80, Math.PI / 4, 0.5, 0.8);
droneSearchlight.position.set(0, 0.03, 0.45);
droneSearchlight.castShadow = true;
droneSearchlight.shadow.bias = -0.001;
droneSearchlight.shadow.mapSize.width = 512;
droneSearchlight.shadow.mapSize.height = 512;
export const searchlightTarget = new THREE.Object3D();
searchlightTarget.position.set(0, -15, 30);
droneGroup.add(searchlightTarget);
droneSearchlight.target = searchlightTarget;
droneGroup.add(droneSearchlight);

// Detailed PBR Materials
const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5, metalness: 0.12 });
const darkDetailMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.1 });
const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.12, metalness: 0.9 });
const goldMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.3, metalness: 0.9 });
const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0ea5e9, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.5, transmission: 0.9 });

// Nose Taper
const noseMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 0.45, 10), bodyMat);
noseMesh.rotation.x = Math.PI / 2;
noseMesh.position.set(0, 0.03, 0.38);
noseMesh.scale.set(1, 0.72, 1);
noseMesh.castShadow = true;
droneGroup.add(noseMesh);

// Sensor Eyes
for (let side of [-1, 1]) {
    const sensorEye = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.04, 10), darkDetailMat);
    sensorEye.rotation.x = Math.PI / 2;
    sensorEye.rotation.y = side * 0.15;
    sensorEye.position.set(side * 0.14, 0.09, 0.52);
    droneGroup.add(sensorEye);
}

// Center Main Deck
const deckMesh = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.22, 0.72), bodyMat);
deckMesh.position.set(0, 0.04, -0.08);
deckMesh.castShadow = true;
droneGroup.add(deckMesh);

// Tail Taper
const tailMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.14, 0.55, 8), bodyMat);
tailMesh.rotation.x = Math.PI / 2;
tailMesh.position.set(0, 0.03, -0.55);
tailMesh.scale.set(0.92, 0.68, 1);
tailMesh.castShadow = true;
droneGroup.add(tailMesh);

// Top Canopy
const canopyMesh = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.08, 0.82), darkDetailMat);
canopyMesh.position.set(0, 0.15, -0.12);
canopyMesh.castShadow = true;
droneGroup.add(canopyMesh);

// Front landing legs
for (let side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.38, 6), bodyMat);
    leg.position.set(side * 0.71, -0.1, 0.61);
    leg.rotation.z = -side * 0.08;
    leg.castShadow = true;
    droneGroup.add(leg);

    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.14), darkDetailMat);
    foot.position.set(side * 0.72, -0.28, 0.61);
    foot.castShadow = true;
    droneGroup.add(foot);
}

// Rear bumpers
for (let side of [-1, 1]) {
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.1), darkDetailMat);
    bumper.position.set(side * 0.16, -0.1, -0.42);
    bumper.castShadow = true;
    droneGroup.add(bumper);
}

// Gimbal Group
export const gimbalGroup = new THREE.Group();
gimbalGroup.position.set(0, -0.06, 0.65);
droneGroup.add(gimbalGroup);

const gimbalBracket = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.24, 6), chromeMat);
gimbalBracket.rotation.z = Math.PI / 2;
gimbalBracket.position.set(0, -0.05, -0.05);
gimbalBracket.castShadow = true;
gimbalGroup.add(gimbalBracket);

const camModuleMesh = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), darkDetailMat);
camModuleMesh.position.set(0, 0, 0);
camModuleMesh.scale.set(1, 0.9, 1.15);
camModuleMesh.castShadow = true;
gimbalGroup.add(camModuleMesh);

const hoodMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 12), chromeMat);
hoodMesh.rotation.x = Math.PI / 2;
hoodMesh.position.set(0, 0, 0.12);
gimbalGroup.add(hoodMesh);

const lensMesh = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 12), glassMat);
lensMesh.position.set(0, 0, 0.13);
gimbalGroup.add(lensMesh);

// Arms
const armDefs = [
    [0.5, 0.04, 0.4, Math.PI / 4],
    [-0.5, 0.04, 0.4, -Math.PI / 4],
    [0.5, 0.04, -0.4, -Math.PI / 4],
    [-0.5, 0.04, -0.4, Math.PI / 4]
];
armDefs.forEach(([x, y, z, ry]) => {
    const armGeom = new THREE.CylinderGeometry(0.045, 0.07, 0.65, 8);
    const arm = new THREE.Mesh(armGeom, bodyMat);
    arm.position.set(x * 0.6, y, z * 0.6);
    arm.rotation.z = Math.PI / 2;
    arm.rotation.y = ry;
    arm.castShadow = true;
    droneGroup.add(arm);
});

// Props & Motors Assembly
export const props = [];
const propPositions = [
    { x: 0.71, y: 0.1, z: 0.61 },
    { x: -0.71, y: 0.1, z: 0.61 },
    { x: 0.71, y: 0.1, z: -0.61 },
    { x: -0.71, y: 0.1, z: -0.61 }
];

const propMat = new THREE.MeshStandardMaterial({ color: 0x1a1d20, roughness: 0.65 });
const tipMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.5, metalness: 0.2 });

propPositions.forEach(pos => {
    const motorGroup = new THREE.Group();
    motorGroup.position.set(pos.x, pos.y - 0.06, pos.z);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 10), chromeMat);
    base.castShadow = true;
    motorGroup.add(base);

    const windings = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.04, 8), goldMat);
    windings.position.y = 0.04;
    motorGroup.add(windings);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 10), chromeMat);
    cap.position.y = 0.08;
    cap.castShadow = true;
    motorGroup.add(cap);

    const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.04, 6), chromeMat);
    nut.position.y = 0.11;
    motorGroup.add(nut);

    droneGroup.add(motorGroup);

    const pGroup = new THREE.Group();
    pGroup.position.set(pos.x, pos.y + 0.05, pos.z);

    const pHub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 8), darkDetailMat);
    pHub.castShadow = true;
    pGroup.add(pHub);

    for (let direction of [-1, 1]) {
        const bladeGroup = new THREE.Group();
        bladeGroup.position.set(0, 0.01, 0);

        const bladeMesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.008, 0.045), propMat);
        bladeMesh.position.x = direction * 0.13;
        bladeMesh.rotation.y = direction * 0.08;
        bladeMesh.castShadow = true;
        bladeGroup.add(bladeMesh);

        const tipMesh = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.009, 0.045), tipMat);
        tipMesh.position.x = direction * 0.26;
        bladeGroup.add(tipMesh);

        pGroup.add(bladeGroup);
    }

    droneGroup.add(pGroup);
    props.push(pGroup);
});

// Scale the drone group to real DJI Mini dimensions
droneGroup.scale.set(
    droneWidth / 1.92,
    droneHeight / 0.25,
    droneLength / 1.72
);
