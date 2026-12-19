// The archipelago itself: island heightfields, nine landing strips,
// thirty-six thermals, villages, lighthouses, pines and cloud streets.
// All of it is seeded, so a route is the same sky every time it is flown.
import { ISLANDS } from './routes.js';

export function mulberry32(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DEG = Math.PI / 180;

// One strip per island, plus three short satellite strips on skerries,
// because the medal book promises nine places to put the wheels down.
export const STRIPS = ISLANDS.map((island, index) => {
  const side = island.heading * DEG + Math.PI / 2;
  const x = island.x + Math.sin(side) * island.radius * 0.42;
  const z = island.z + Math.cos(side) * island.radius * 0.42;
  return {
    id: `strip-${island.id}`, name: island.strip, island: island.id,
    x, z, heading: island.heading, length: 620 - index * 24, width: 46, alt: 14 + index * 3,
  };
}).concat([
  { id: 'strip-skerry-a', name: 'Gull Skerry', island: 'kestrel', x: 2400, z: 1200, heading: 96, length: 430, width: 38, alt: 9 },
  { id: 'strip-skerry-b', name: 'Widow Rock', island: 'mesa', x: -1800, z: 5600, heading: 201, length: 410, width: 38, alt: 11 },
  { id: 'strip-skerry-c', name: 'Ember Cay', island: 'ashfall', x: 3900, z: 8600, heading: 44, length: 450, width: 40, alt: 10 },
]);

function islandHeight(island, x, z) {
  const dx = x - island.x;
  const dz = z - island.z;
  const dist2 = dx * dx + dz * dz;
  const sigma = island.radius * 0.52;
  const dome = island.peak * Math.exp(-dist2 / (2 * sigma * sigma));
  if (dome < 0.4) return 0;
  const ridge = Math.sin(x * 0.004 + island.x) * Math.cos(z * 0.0034 - island.z);
  const detail = Math.sin(x * 0.017 + z * 0.011) * 0.5 + Math.sin(z * 0.023 - x * 0.006) * 0.5;
  const mesaFlat = island.biome === 'mesa' ? Math.min(dome, island.peak * 0.72) : dome;
  return Math.max(0, mesaFlat + (ridge * 26 + detail * 9) * Math.min(1, dome / 120));
}

export function terrainHeight(x, z) {
  let height = 0;
  for (const island of ISLANDS) height = Math.max(height, islandHeight(island, x, z));
  for (const strip of STRIPS) {
    const dx = x - strip.x;
    const dz = z - strip.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 980) {
      const blend = Math.max(0, 1 - dist / 980);
      const smooth = blend * blend * (3 - 2 * blend);
      height = height * (1 - smooth) + strip.alt * smooth;
    }
  }
  return height;
}

export function biomeAt(x, z) {
  let best = ISLANDS[0];
  let bestScore = -Infinity;
  for (const island of ISLANDS) {
    const score = island.peak - Math.hypot(x - island.x, z - island.z) * 0.22;
    if (score > bestScore) { bestScore = score; best = island; }
  }
  return best;
}

// Thirty-six thermals: six anchored over sunlit slopes on each island's
// windward side, the rest strung along the sea roads between islands.
export function buildThermals(seed = 7) {
  const random = mulberry32(seed * 7919 + 13);
  const thermals = [];
  for (const island of ISLANDS) {
    for (let i = 0; i < 4; i++) {
      const angle = random() * Math.PI * 2;
      const dist = island.radius * (0.35 + random() * 0.75);
      thermals.push({
        x: island.x + Math.sin(angle) * dist,
        z: island.z + Math.cos(angle) * dist,
        radius: 430 + random() * 210,
        strength: 4.4 + random() * 3.2,
        top: 1050 + random() * 650,
        phase: random() * Math.PI * 2,
      });
    }
  }
  for (let i = 0; i < 12; i++) {
    const a = ISLANDS[i % ISLANDS.length];
    const b = ISLANDS[(i + 2) % ISLANDS.length];
    const t = 0.25 + random() * 0.5;
    thermals.push({
      x: a.x + (b.x - a.x) * t + (random() - 0.5) * 900,
      z: a.z + (b.z - a.z) * t + (random() - 0.5) * 900,
      radius: 460 + random() * 220,
      strength: 3.6 + random() * 2.8,
      top: 950 + random() * 600,
      phase: random() * Math.PI * 2,
    });
  }
  return thermals;
}

export function thermalLiftAt(thermals, x, y, z) {
  let lift = 0;
  let strongest = null;
  for (const thermal of thermals) {
    const dist = Math.hypot(x - thermal.x, z - thermal.z);
    if (dist > thermal.radius || y > thermal.top) continue;
    const core = Math.cos((dist / thermal.radius) * Math.PI * 0.5);
    const ceilingFade = Math.min(1, Math.max(0, (thermal.top - y) / 260));
    const here = thermal.strength * Math.pow(core, 1.2) * ceilingFade;
    if (here > lift) { lift = here; strongest = thermal; }
  }
  return { lift, thermal: strongest };
}

// Villages, pines, lighthouses and postboxes, scattered where the land is
// kind enough to hold them. Lantern Town gets the dense, lit treatment.
export function buildProps(seed = 7) {
  const random = mulberry32(seed * 104729 + 5);
  const props = [];
  for (const island of ISLANDS) {
    const houses = island.biome === 'lantern' ? 150 : 26;
    for (let i = 0; i < houses; i++) {
      const angle = random() * Math.PI * 2;
      const dist = island.radius * (0.18 + random() * 0.5);
      const x = island.x + Math.sin(angle) * dist;
      const z = island.z + Math.cos(angle) * dist;
      const y = terrainHeight(x, z);
      if (y < 6 || y > island.peak * 0.78) continue;
      props.push({ kind: 'house', x, y, z, size: 15 + random() * 13, hue: random(), island: island.id });
    }
    const trees = island.biome === 'mesa' || island.biome === 'volcano' ? 46 : 150;
    for (let i = 0; i < trees; i++) {
      const angle = random() * Math.PI * 2;
      const dist = island.radius * (0.15 + random() * 0.72);
      const x = island.x + Math.sin(angle) * dist;
      const z = island.z + Math.cos(angle) * dist;
      const y = terrainHeight(x, z);
      if (y < 5) continue;
      props.push({ kind: island.biome === 'mesa' ? 'cactus' : 'pine', x, y, z, size: 13 + random() * 17, hue: random(), island: island.id });
    }
    const lightAngle = random() * Math.PI * 2;
    const lx = island.x + Math.sin(lightAngle) * island.radius * 0.78;
    const lz = island.z + Math.cos(lightAngle) * island.radius * 0.78;
    props.push({ kind: 'lighthouse', x: lx, y: Math.max(4, terrainHeight(lx, lz)), z: lz, size: 58, hue: random(), island: island.id });
    props.push({ kind: 'postbox', x: island.x + 120, y: terrainHeight(island.x + 120, island.z - 80), z: island.z - 80, size: 10, hue: 0, island: island.id });
    // Two windmills per island on the high pasture: their turning sails
    // tell a pilot the wind before the windsock does.
    for (let i = 0; i < 2; i++) {
      const angle = random() * Math.PI * 2;
      const dist = island.radius * (0.30 + random() * 0.30);
      const x = island.x + Math.sin(angle) * dist;
      const z = island.z + Math.cos(angle) * dist;
      const y = terrainHeight(x, z);
      if (y < 18) continue;
      props.push({ kind: 'windmill', x, y, z, size: 46 + random() * 14, hue: random(), island: island.id });
    }
  }
  // Eighteen sailboats working the sea roads between islands, white sails
  // and wakes, so the water crossings have traffic and a sense of speed.
  for (let i = 0; i < 18; i++) {
    const a = ISLANDS[i % ISLANDS.length];
    let placed = false;
    for (let attempt = 0; attempt < 60 && !placed; attempt++) {
      const x = -7200 + random() * 15800;
      const z = -2600 + random() * 15200;
      if (terrainHeight(x, z) > 3) continue;
      props.push({ kind: 'sailboat', x, y: 0, z, size: 34 + random() * 20, hue: random(), island: a.id });
      placed = true;
    }
  }
  return props;
}

export function buildClouds(seed = 7) {
  const random = mulberry32(seed * 31 + 101);
  const clouds = [];
  for (let i = 0; i < 84; i++) {
    clouds.push({
      x: -8000 + random() * 17000,
      z: -3000 + random() * 16000,
      y: 780 + random() * 720,
      size: 260 + random() * 520,
      puffs: 4 + Math.floor(random() * 4),
      drift: 1.5 + random() * 3,
    });
  }
  return clouds;
}

export function nearestStrip(x, z) {
  let best = STRIPS[0];
  let bestDist = Infinity;
  for (const strip of STRIPS) {
    const dist = Math.hypot(x - strip.x, z - strip.z);
    if (dist < bestDist) { bestDist = dist; best = strip; }
  }
  return { strip: best, dist: bestDist };
}

// How well a touchdown lines up with a strip: along-track and cross-track
// offsets in metres, and the heading error in degrees.
export function stripAlignment(strip, x, z, headingDeg) {
  const rad = strip.heading * DEG;
  const dx = x - strip.x;
  const dz = z - strip.z;
  const along = dx * Math.sin(rad) + dz * Math.cos(rad);
  const across = dx * Math.cos(rad) - dz * Math.sin(rad);
  let headingError = Math.abs(((headingDeg - strip.heading) % 360 + 540) % 360 - 180);
  headingError = Math.min(headingError, Math.abs(headingError - 180));
  return { along, across, headingError, onStrip: Math.abs(along) < strip.length / 2 && Math.abs(across) < strip.width };
}
