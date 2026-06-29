# Collision Detection — DJI RC-N Simulator

> Bronbestanden: `physics.js` · `drone.js` · `world.js`

---

## 1. Afmetingen en vorm van de drone

De drone is gebaseerd op **echte DJI Mini-afmetingen** (ingeklapt met propellers):

| Parameter | Constante | Waarde |
|---|---|---|
| Breedte (`droneWidth`) | propeller-span links↔rechts | **0.362 m** |
| Lengte (`droneLength`) | neus tot staart | **0.251 m** |
| Hoogte (`droneHeight`) | onder tot boven | **0.072 m** |
| `droneRadius` | `droneWidth / 2` | **0.181 m** |
| `droneSittingHeight` | `droneHeight / 2` | **0.036 m** |

### Collision-representatie (huidige implementatie)

De collision engine gebruikt **twee verschillende bounding volumes** afhankelijk van het obstakeltype:

```
Voor RONDE obstakels (cylinder/sphere):
  → Drone = cirkel met straal droneRadius = 0.181 m (XZ-vlak)
  → Hoogte = ±droneHeight/2 = ±0.036 m rondom het middelpunt

Voor RECHTHOEKIGE obstakels (box):
  → Drone = geroteerde rechthoek (AABB in obstakels lokale ruimte)
  → halfW = (droneWidth/2)·|cos(relYaw)| + (droneLength/2)·|sin(relYaw)|
  → halfD = (droneWidth/2)·|sin(relYaw)| + (droneLength/2)·|cos(relYaw)|
```

> **Belangrijk**: Er is géén uniforme bolrepresentatie voor de drone. De droneRadius wordt enkel in het XZ-vlak gebruikt; verticaal wordt droneHeight/2 gebruikt.

---

## 2. Wanneer treedt een collision op?

### 2.1 Grond-collision

```
Trigger: dronePos.y < terrainHeight(x, z) + droneSittingHeight
         → dronePos.y < terrain + 0.036 m

Gevolg (droneVel.y < -2.2 m/s) → CRASH
Gevolg (langzamer)              → LANDED (zachte landing)
```

Bij een holle tunnel wordt de **effectieve grond** herberekend:
```
effectiveGroundY = max(terrainHeight, tunnelBottomY)
tunnelBottomY    = obs.groundY − obs.radius
```

### 2.2 Radar-drempelwaarden (visuele waarschuwing)

| Afstand | Kleur | Actie |
|---|---|---|
| > 12.0 m | — | Geen radar-indicatie |
| 5.0 – 12.0 m | 🟢 Groen | Radar actief, beep bij < 5 m |
| 2.0 – 5.0 m | 🟡 Geel | Radar rood/geel, frequentere beeps |
| 0.0 – 2.0 m | 🔴 Rood | Innerste radar-ring actief |
| ≤ 0 (overlap) | 💥 | Auto-brake of crash |

### 2.3 Auto-brake vs. Crash

- **Auto-brake** (`autoBrakeEnabled = true`): drone stopt, velocity = 0, drone wordt 0.4–0.5 m teruggeduwd.
- **Crash** (`autoBrakeEnabled = false`, of val > 2.2 m/s op grond): `isCrashed = true`, crashgeluid.

Auto-brake wordt opgeheven wanneer:
- Drone beweegt > 1.0 m weg van het obstakel, **of**
- Er geen nieuwe collision is geweest gedurende **5 seconden**.

---

## 3. Obstakeltypes en collision-formules

### 3.1 `cylinder` — Cilindrisch obstakel

**Gebruikt voor:** boomstammen, pyloon-kolommen, brugpijlers, scaffold-palen, windturbinekolom, hangkabels van brug, power-grid draden.

**Obstakeldata:** `{ x, z, groundY, radius, height }`

#### Collision-check (horizontaal + verticaal):

```
distCenter = sqrt((obs.x - dronePos.x)^2 + (obs.z - dronePos.z)^2)

insideY = (dronePos.y - droneHeight/2) <= obs.height
        AND (dronePos.y + droneHeight/2) >= obs.groundY

COLLISION = distCenter < (obs.radius + droneRadius) AND insideY
```

#### Radarafstand (oppervlakte-afstand):

```
surfaceDist = max(0, distCenter - obs.radius - droneRadius)
```

**Visueel voorbeeld:**
```
   [drone] <---- distCenter ----> [cilinderhart]
           <-droneR->             <-obs.radius->

   Collision zodra: distCenter < obs.radius + droneRadius
```

---

### 3.2 `box` — Rechthoekige constructie

**Gebruikt voor:** schuren, betonnen muren, ruïnes, vloerplaten gebouwen, brugdek, pylon-armen, kraanlichaam, scaffold-platen, brugbarrières.

**Obstakeldata:** `{ type:'box', x, z, groundY, w, d, h, yaw }`

#### Transformatie naar lokale ruimte van het obstakel:

```
cosYaw = cos(-obs.yaw)
sinYaw = sin(-obs.yaw)
dx = obs.x - dronePos.x
dz = obs.z - dronePos.z

localX = dx*cosYaw - dz*sinYaw    (dwars)
localZ = dx*sinYaw + dz*cosYaw    (langs)
```

#### Drone-bounding box in lokale ruimte (rekening houdend met yaw-verschil):

```
relYaw = currentYaw - obs.yaw
halfW  = (droneWidth/2)*|cos(relYaw)| + (droneLength/2)*|sin(relYaw)|
halfD  = (droneWidth/2)*|sin(relYaw)| + (droneLength/2)*|cos(relYaw)|
```

#### Collision-check:

```
insideX = |localX| < (obs.w/2 + halfW)
insideZ = |localZ| < (obs.d/2 + halfD)
insideY = (dronePos.y - droneHeight/2) <= (obs.groundY + obs.h)
        AND (dronePos.y + droneHeight/2) >= obs.groundY

COLLISION = insideX AND insideZ AND insideY
```

#### Radarafstand — nearest-point op box:

```
clampedX = clamp(localX, -obs.w/2, obs.w/2)
clampedZ = clamp(localZ, -obs.d/2, obs.d/2)
localDx  = localX - clampedX
localDz  = localZ - clampedZ
surfaceDist = max(0, sqrt(localDx^2 + localDz^2) - droneRadius)
```

> **Bijzonderheid voor dunne platen (obsHeight <= 1.0 m, drone eronder):**
> De radar-verticale match gebruikt: `(dronePos.y + droneHeight/2) >= (obs.groundY - 1.5)`.
> Dit vermijdt dat een brug-vloer horizontale radar triggert wanneer de drone ver eronder vliegt.

---

### 3.3 `hollow_tunnel` — Holle buis (grond- en skytunnel)

**Gebruikt voor:** betonnen grondstudie-tunnel, gekleurde sky-tunnels.

**Obstakeldata:** `{ type:'hollow_tunnel', x, z, groundY, radius, length, yaw }`

#### Transformatie naar tunnel-lokale ruimte:

```
axisDir = (sin(obs.yaw), 0, cos(obs.yaw))   <- richting van de tunnel-as

localX = dx*cos(-obs.yaw) - dz*sin(-obs.yaw)  (perp. tunnel-as, horizontaal)
localZ = dx*sin(-obs.yaw) + dz*cos(-obs.yaw)  (langs tunnel-as)
localY = dronePos.y - obs.groundY              (verticaal)
```

#### Afstand tot de tunnel-as (cilindrisch):

```
distToAxis = sqrt(localX^2 + localY^2)
```

#### Collision-condities (alleen actief binnen de tunnel-lengte):

```
Actief als: |localZ| < obs.length / 2

Binnenste-wandbotsing:
  distToAxis > (obs.radius - droneRadius) AND distToAxis <= obs.radius

Buitenste-wandbotsing:
  distToAxis > obs.radius AND distToAxis < (obs.radius + droneRadius)
```

#### Radarafstand via ray-cylinder intersection (getDistanceToTunnel()):

De radar schiet **4 stralen** (voor, achter, links, rechts) vanuit de drone:

```
Stel rayDir = richting van de straal (eenheidsvector)
     v      = dronePos - obsPos (in wereldruimte)

a = (rayDir x axisDir)
b = (v x axisDir)

A = a.dot(a)
B = 2*(a.dot(b))
C = b.dot(b) - obs.radius^2

disc = B^2 - 4*A*C

t1 = (-B - sqrt(disc)) / (2*A)
t2 = (-B + sqrt(disc)) / (2*A)

Geldige t: t > 0 en de intersectie valt binnen de tunnellengte:
  |(intersectPt - obsPos).dot(axisDir)| <= obs.length / 2

radarDist = min(geldige t) - droneRadius
```

#### Terugduwrichting bij auto-brake:

```
Binnenin buis (distToAxis < obs.radius):
  → Push NAAR de as (perpDir = lokale richting naar as)

Buiten buis (distToAxis >= obs.radius):
  → Push WEG van de as (perpDir = -lokale richting naar as)

Verplaatsing = 0.5 m in perpDir (teruggeconverteerd naar wereldruimte)
```

---

### 3.4 Sphere-achtige obstakels (geen expliciet `type`-veld)

**Gebruikt voor:** bomen (bladermassa), rotsblokken, heissballonenvloeistof, windturbinekolom.

**Obstakeldata:** `{ x, z, groundY, radius, height }` *(geen type-veld)*

Zelfde formule als cylinder:

```
distCenter  = sqrt(dx^2 + dz^2)
insideY     = (dronePos.y - droneHeight/2) <= obs.height
            AND (dronePos.y + droneHeight/2) >= obs.groundY
COLLISION   = distCenter < (obs.radius + droneRadius) AND insideY
surfaceDist = max(0, distCenter - obs.radius - droneRadius)
```

---

## 4. Radar-richtingsberekening (4-sector systeem)

De radar meet afstanden in **4 windrichtingen** relatief aan de drone-yaw:

```
angle = atan2(lx, lz)      <- hoek van obstakel in drone-lokale ruimte

|angle| <= pi/4   (+/-45°)  -> FRONT
|angle| >= 3*pi/4 (+/-135°) -> BACK
angle < 0 (links)           -> LEFT
angle > 0 (rechts)          -> RIGHT
```

Elke sector houdt het **minimum** van alle obstakels bij. De radar-UI toont sectorkleur op basis van de dichtstbijzijnde afstand.

---

## 5. Overzichtstabel obstakels

| Obstakel | Type | Collision-methode | Moeilijkheidsgraad | Bijzonderheden |
|---|---|---|---|---|
| **Bomen (eik)** | sphere | distCenter + insideY | ⭐⭐ | radius 3.2×scale |
| **Bomen (den)** | sphere | distCenter + insideY | ⭐⭐ | radius 1.8×scale |
| **Rotsblokken** | sphere | distCenter + insideY | ⭐ | radius vast 4 m, h = +3.5 m |
| **Windturbine** | sphere | distCenter + insideY | ⭐⭐ | r=1.8, h=+32 m; bladen visueel maar NIET in collision |
| **Schuur / silo** | box | AABB in lokale ruimte | ⭐⭐ | yaw-geroteerd, bounding box vergroot (×1.4/×1.1/×2.5) |
| **Pyloon-toren** | box | AABB in lokale ruimte | ⭐⭐⭐ | lattice-structuur: 1 centrale box + 3 arm-boxen |
| **Pyloon-draden** | cylinder | distCenter + insideY | ⭐⭐⭐⭐ | radius slechts 0.18 m; 8 segmenten × 8 draden |
| **Ruïnemuren** | box | AABB per blok | ⭐⭐⭐ | meerdere boxen per ruïne, elk met eigen yaw |
| **Scaffold** | cylinder + box | gemengd | ⭐⭐⭐ | 4 dunne palen (r=0.15) + horizontale platen (box) |
| **Brug-dek** | box (dun) | AABB + ceiling-check | ⭐⭐⭐ | h=0.3 m, speciaal ceiling-radar-algoritme |
| **Brugpijlers** | cylinder | distCenter + insideY | ⭐⭐ | r=0.48 m |
| **Brughangkabels** | cylinder | distCenter + insideY | ⭐⭐⭐⭐ | r=0.09 m, heel dun! |
| **Luchtballon (omhulsel)** | sphere | distCenter + insideY | ⭐⭐ | r=5.2, dynamisch bewegend per frame |
| **Luchtballon (mand)** | box | AABB in lokale ruimte | ⭐⭐ | meezwevend met ballon |
| **Fly-through gate** | — | GEEN | ⭐⭐⭐ | Torus ring: geen collision; alleen 2 palen (cylinder r=0.45) |
| **Open gebouw (kolommen)** | cylinder | distCenter + insideY | ⭐⭐⭐ | 8 kolommen (r=0.45), 4 vloerplaten (box) |
| **Open gebouw (vloeren)** | box (dun) | AABB + ceiling-check | ⭐⭐⭐ | h=0.5 m; bedoeling is er doorheen te vliegen |
| **Betonnen muur** | box | AABB in lokale ruimte | ⭐⭐ | breedte 15–21 m, dikte 1.8 m |
| **Kraan** | box | AABB in lokale ruimte | ⭐⭐⭐ | 2 boxen: torso + swingende container |
| **Swingende container** | box | AABB, dynamisch | ⭐⭐⭐⭐ | positie + groundY update per frame via sinus-animatie |
| **Grondtunnel (beton)** | hollow_tunnel | ray-cylinder + axis-dist | ⭐⭐⭐⭐ | r=3.0, l=12 m, zowel binnen- als buitenwand |
| **Sky-tunnel (neon)** | hollow_tunnel | ray-cylinder + axis-dist | ⭐⭐⭐⭐⭐ | r=5.0, l=15 m, zwevend op 14–26 m hoogte |

**Moeilijkheidsgraad** = complexiteit van de collision-detectielogica (niet de vliegmoeilijkheid).

---

## 6. Dynamische obstakels (runtime positie-update)

### Luchtballon

Elke frame wordt de obstakelreferentie bijgewerkt:

```js
b.obs.x       = newX;              // drift in XZ
b.obs.z       = newZ;
b.obs.groundY = newY - 8.5;        // basket-niveau
b.obs.height  = newY + 6.0;        // bovenkant ballon
```

De collision-engine leest `state.obstacles[]` dynamisch, dus dit werkt transparant.

### Swingende kraan-container

```js
c.obstacleRef.x       = worldBaseX + localZ * sin(yaw);
c.obstacleRef.z       = worldBaseZ + localZ * cos(yaw);
c.obstacleRef.groundY = anchorY + localY - 0.7;

// localZ = anchorLocalZ + 5.6 * sin(swingAngle)
// localY = -5.6 * cos(swingAngle)
// swingAngle = 0.45 * sin(elapsed * speed + phase)
```

---

## 7. Grond-tunnel: speciale grond-interactie

Wanneer de drone **binnenin** een grondtunnel vliegt, wordt de effectieve grond verhoogd:

```
insideTunnel = |localZ| < length/2 AND distToAxis < obs.radius

effectiveGroundY = max(terrainHeight, tunnelBottomY)
tunnelBottomY    = obs.groundY - obs.radius

→ De drone kan niet door de onderkant van de buis vallen/landen
```

---

## 8. Aanbevelingen voor verbeterde collision-nauwkeurigheid

### Aanbeveling 1: Uniforme bolvorm voor de drone ⭐⭐⭐ (Sterk aanbevolen)

**Huidige situatie**: De drone gebruikt een asymmetrische bounding volume:
- Horizontaal: `droneRadius = 0.181 m` (cirkel in XZ-vlak)
- Verticaal: `droneHeight/2 = 0.036 m` (erg klein — slechts 3.6 cm!)

Hierdoor kunnen objecten van boven of onder de drone erdoorheen gaan zonder botsing.

**Voorstel: uniforme bol** met vaste straal vanuit het middelpunt:

```js
// Voorgestelde waarde in drone.js:
export const droneCollisionRadius = 0.22; // m
// Motivatie: sqrt(0.181^2 + 0.036^2) ≈ 0.184 -> afgerond + propellerbuffer = 0.22 m
```

**Collision wordt dan voor ALLE obstakeltypes gelijk:**

```
distToSurface = distance(droneCenter, closestPointOnObstacle)
COLLISION = distToSurface < droneCollisionRadius
```

**Voordelen:**
- Eén uniforme formule voor alle obstakels
- Geen yaw-correctie meer nodig (bol draait niet mee)
- Verticale botsingen (boven/onder) automatisch meegenomen
- Propeller-impact realistischer
- Holle tunnel: al deels zo geïmplementeerd (distToAxis = 2D bol)

**Nadeel:**
- Iets grotere collision-zone dan de werkelijke drone-body in smalle openingen

---

### Aanbeveling 2: Propeller-tip als bounding sphere straal ⭐⭐

In `drone.js` staan de propellermotoren op `x = ±0.71 m` (na schaling).
De huidige `droneRadius = 0.181 m` is slechts de halve behuizing — niet de propellerspan.

```js
// drone.js — huidige waarden:
export const droneRadius = droneWidth / 2;  // 0.181 m  ← te klein!

// Aanbevolen:
export const droneRadius = 0.22;            // m (propeller-tip afstand na schaling)
```

---

### Aanbeveling 3: Drie-dimensionale terugduw voor holle tunnels ⭐⭐

De holle tunnel berekent `distToAxis` correct in 2D (X + Y), maar de **terugduw bij auto-brake** zet de Y-component nu incompleet om:

```js
// Huidige code (physics.js, triggerAutoBrake):
state.dronePos.y += perpDirY * 0.5;   // Y wordt WEL bijgewerkt
// maar de worldDirX/Z worden apart berekend zonder de Y-component

// Aanbeveling: controleer of perpDirY correct in tunnel-lokale ruimte
// wordt teruggezet naar wereldcoördinaten bij schuine tunnels (yaw ≠ 0)
```

---

### Aanbeveling 4: Echte torus-collision voor fly-through gates ⭐⭐⭐

Momenteel hebben gate-ringen **GEEN collision** — alleen de 2 steunpalen.
Een drone kan door de rand van de ring vliegen zonder botsing.

**Voorstel: Torus SDF (Signed Distance Function):**

```js
// Punt p = drone positie in gate lokale ruimte (gate-as = Z)
// gateRadius = grote straal van de torus (5–9 m)
// tubeRadius = dikte van de ring (0.38 m)

const q_r = Math.sqrt(p.x * p.x + p.y * p.y) - gateRadius;
const dist = Math.sqrt(q_r * q_r + p.z * p.z) - tubeRadius;

COLLISION = dist < droneCollisionRadius
```

---

### Aanbeveling 5: Roterende windturbine-bladen in collision ⭐⭐⭐

De windturbinebladen (3× 11 m lang) **roteren visueel maar hebben géén collision**.

**Voorstel:** Voeg per blade een dynamische cylinder-obstacle toe:

```js
// Per frame, in de updatePhysics-loop voor windturbines:
wt.bladesGroup.children.forEach((bGroup, i) => {
    const angle = wt.bladesGroup.rotation.z + (i / 3) * Math.PI * 2;
    const midDist = 5.5; // halverwege de blad
    const bladeObsRef = wt.bladeObstacles[i];
    bladeObsRef.x = wt.x + Math.sin(angle) * midDist;
    // NOTE: bladen roteren in YZ-vlak (bladesGroup.rotation.z)
    bladeObsRef.groundY = wt.groundY + wt.hubHeight + Math.cos(angle) * midDist - 0.5;
    bladeObsRef.height  = bladeObsRef.groundY + 1.0;
});
```

---

### Aanbeveling 6: Spatiale partitionering voor performance ⭐⭐

Bij hoge obstacle-density kunnen er **1000+ obstakels** tegelijk in `state.obstacles[]` zitten.
Nu worden ze **allemaal elke frame doorlopen** (O(n) per frame).

**Voorstel: uniform grid:**

```
Celgrootte: 20×20 m
Grid-lookup per frame: alleen cellen rondom de drone (3×3 cellen = 9 × gemiddeld N/gridsize obs.)

Verwachte speedup: 10× tot 50× minder collision-checks
Implementatie: herbereken grid bij buildWorld(), update per frame voor dynamische obs.
```

---

## 9. Samenvatting collision-flow (per frame)

```
updatePhysics(dt)
 |
 +-- 1. Update swingende objecten (kraan-cargo, ballonnen)
 +-- 2. Verwerk stick-inputs + RTH-logica
 +-- 3. Update dronePos += droneVel * dt
 |
 +-- 4. GROND-COLLISION
 |       insideTunnel? -> effectiveGroundY = max(terrain, tunnelBottom)
 |       dronePos.y < effectiveGroundY + 0.036?
 |         vel.y < -2.2 m/s -> CRASH
 |         anders            -> LAND
 |
 +-- 5. OBSTAKEL-LOOP (forEach obs in state.obstacles)
         |
         +-- hollow_tunnel -> |localZ| < length/2?
         |                      distToAxis check -> inner/outer wall
         |                      + ray-cast voor 4-richtingen radar
         |
         +-- box -> lokale AABB-check (insideX AND insideZ AND insideY)
         |           + nearest-point voor radar
         |
         +-- sphere/cylinder -> distCenter + insideY
                                + surfaceDist voor radar
         
         -> collision? autoBrakeEnabled? -> triggerAutoBrake / triggerCrash
         -> radarafstand updaten (frontMin / backMin / leftMin / rightMin)

 +-- 6. Radar-UI updaten (4 sectoren)
 +-- 7. Auto-brake opheffen indien > 1.0 m van obstakel of > 5 sec geen collision
```

---

*Analyse gebaseerd op broncode: `physics.js` (1072 regels) · `drone.js` (205 regels) · `world.js` (1520 regels)*
