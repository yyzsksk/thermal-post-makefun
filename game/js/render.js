// Painter for THERMAL POST: a hand-rolled perspective renderer on canvas.
// Sky, ocean, low-poly island heightfields, strips with lit edges, gold
// delivery rings, spiral thermals with birds in them, villages, cloud
// streets, and the little mail plane herself, chase or cockpit.
import { terrainHeight, biomeAt, STRIPS } from './world.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

function mixColor(hexA, hexB, t) {
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const r = Math.round(lerp(a >> 16, b >> 16, t));
  const g = Math.round(lerp((a >> 8) & 255, (b >> 8) & 255, t));
  const bl = Math.round(lerp(a & 255, b & 255, t));
  return `rgb(${r},${g},${bl})`;
}

function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(Math.round((n >> 16) * amount), 0, 255);
  const g = clamp(Math.round(((n >> 8) & 255) * amount), 0, 255);
  const b = clamp(Math.round((n & 255) * amount), 0, 255);
  return `rgb(${r},${g},${b})`;
}

// Camera basis from the flight state. Forward is the nose direction on the
// compass; the view pitches a little with the plane and rolls at half bank,
// so the horizon leans without ever fighting the pilot.
export function makeCamera(flight, width, height, mode) {
  const heading = flight.heading;
  const forward = { x: Math.sin(heading), z: Math.cos(heading) };
  const right = { x: Math.cos(heading), z: -Math.sin(heading) };
  const back = mode === 'cockpit' ? 2 : 36;
  const up = mode === 'cockpit' ? 3.2 : 12.5;
  return {
    x: flight.x - forward.x * back,
    y: flight.y + up,
    z: flight.z - forward.z * back,
    forward, right,
    focal: height * 1.02,
    cx: width / 2,
    horizon: height * (mode === 'cockpit' ? 0.44 : 0.47) + flight.pitch * height * 0.55,
    roll: -flight.bank * (mode === 'cockpit' ? 0.82 : 0.42),
    width, height,
  };
}

export function project(camera, x, y, z) {
  const dx = x - camera.x;
  const dz = z - camera.z;
  const camX = dx * camera.right.x + dz * camera.right.z;
  const camZ = dx * camera.forward.x + dz * camera.forward.z;
  if (camZ < 6) return null;
  let sx = camera.cx + (camX / camZ) * camera.focal;
  let sy = camera.horizon - ((y - camera.y) / camZ) * camera.focal;
  const ox = sx - camera.cx;
  const oy = sy - camera.height / 2;
  const cos = Math.cos(camera.roll);
  const sin = Math.sin(camera.roll);
  sx = camera.cx + ox * cos - oy * sin;
  sy = camera.height / 2 + ox * sin + oy * cos;
  return { x: sx, y: sy, depth: camZ, scale: camera.focal / camZ };
}

function polygon(ctx, points, fill) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export function drawSky(ctx, camera, state) {
  const { width, height } = camera;
  const sun = state.sun;                       // 0 = afternoon, 1 = night
  const top = mixColor('#3d6fa8', '#101a38', sun);
  const mid = mixColor('#8fc3e0', '#3a4470', sun);
  const low = mixColor('#f6c177', '#c65b3a', Math.min(1, sun * 1.15));
  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, top);
  gradient.addColorStop(0.52, mid);
  gradient.addColorStop(0.78, low);
  gradient.addColorStop(1, mixColor('#e8906a', '#59304a', sun));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  // Stars come out as dusk deepens; positions are fixed so they never swim.
  if (sun > 0.45) {
    ctx.fillStyle = `rgba(255,246,220,${(sun - 0.45) * 1.5})`;
    for (let i = 0; i < 130; i++) {
      const sx = (i * 173.3) % width;
      const sy = (i * 97.7) % (height * 0.55);
      ctx.fillRect(sx, sy, i % 7 === 0 ? 2.4 : 1.4, 1.4);
    }
  }

  // The sun herself, low in the west, with a halo the whole sky borrows.
  const sunBearing = 262 * Math.PI / 180;
  let rel = sunBearing - state.flight.heading;
  rel = Math.atan2(Math.sin(rel), Math.cos(rel));
  if (Math.abs(rel) < 1.25) {
    const sx = camera.cx + Math.tan(rel) * camera.focal;
    const sy = camera.horizon - height * (0.34 - sun * 0.30);
    const glow = ctx.createRadialGradient(sx, sy, 8, sx, sy, height * 0.62);
    glow.addColorStop(0, 'rgba(255,214,140,0.85)');
    glow.addColorStop(0.25, 'rgba(255,170,90,0.35)');
    glow.addColorStop(1, 'rgba(255,150,80,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
    ctx.beginPath();
    ctx.arc(sx, sy, height * 0.040, 0, Math.PI * 2);
    ctx.fillStyle = sun > 0.8 ? '#e8e4d2' : '#fff0c0';
    ctx.fill();
  }
  state.sunScreenX = Math.abs(rel) < 1.25 ? camera.cx + Math.tan(rel) * camera.focal : -9999;
}

export function drawOcean(ctx, camera, state) {
  const { width, height } = camera;
  const gradient = ctx.createLinearGradient(0, camera.horizon, 0, height);
  gradient.addColorStop(0, mixColor('#4d84a8', '#1d2c50', state.sun));
  gradient.addColorStop(0.4, mixColor('#2f6488', '#16233f', state.sun));
  gradient.addColorStop(1, mixColor('#1d4a68', '#0d1628', state.sun));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, Math.max(0, camera.horizon - 2), width, height);
  const haze = ctx.createLinearGradient(0, camera.horizon - 46, 0, camera.horizon + 30);
  haze.addColorStop(0, 'rgba(246,193,119,0)');
  haze.addColorStop(0.62, `rgba(246,193,119,${0.30 - state.sun * 0.14})`);
  haze.addColorStop(1, 'rgba(246,193,119,0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, camera.horizon - 46, width, 76);

  // Sun glitter: a broken path of light under the sun, plus whitecaps that
  // drift with the world so speed over water reads at a glance.
  ctx.save();
  for (let i = 0; i < 90; i++) {
    const row = (i * 61.7 + state.time * 26) % 100 / 100;
    const y = camera.horizon + Math.pow(row, 1.7) * (height - camera.horizon);
    const spread = 26 + row * width * 0.30;
    const x = state.sunScreenX + Math.sin(i * 12.9898) * spread;
    if (x < -40 || x > width + 40) continue;
    ctx.fillStyle = `rgba(255,205,130,${0.34 * (1 - row * 0.6)})`;
    ctx.fillRect(x, y, 14 + row * 66, 2.2);
  }
  ctx.fillStyle = 'rgba(230,244,255,0.20)';
  for (let i = 0; i < 70; i++) {
    const wx = Math.sin(i * 78.233) * 9000 + state.flight.x * 0.92;
    const wz = Math.cos(i * 39.425) * 9000 + state.flight.z * 0.92;
    const p = project(camera, wx, 0.4, wz);
    if (!p || p.y < camera.horizon) continue;
    ctx.fillRect(p.x, p.y, clamp(p.scale * 9, 2, 30), 1.8);
  }
  ctx.restore();
}

// The island heightfields as a camera-space mesh: rows reach to the horizon,
// flat-shaded by height, slope and biome, with snow and ash where they belong.
export function drawTerrain(ctx, camera, state) {
  const rows = [];
  const rowCount = 36;
  const colCount = 44;
  for (let r = 0; r <= rowCount; r++) {
    const dist = 46 * Math.pow(1.205, r);            // 46 m .. about 6.4 km
    const row = [];
    for (let c = 0; c <= colCount; c++) {
      const across = (c / colCount - 0.5) * dist * 2.5;
      const wx = camera.x + camera.forward.x * dist + camera.right.x * across;
      const wz = camera.z + camera.forward.z * dist + camera.right.z * across;
      const wy = terrainHeight(wx, wz);
      row.push({ wx, wz, wy, p: project(camera, wx, wy, wz) });
    }
    rows.push(row);
  }
  for (let r = rowCount - 1; r >= 0; r--) {
    for (let c = 0; c < colCount; c++) {
      const a = rows[r][c];
      const b = rows[r][c + 1];
      const d = rows[r + 1][c + 1];
      const e = rows[r + 1][c];
      const peak = Math.max(a.wy, b.wy, d.wy, e.wy);
      if (peak < 1.2 || !a.p || !b.p || !d.p || !e.p) continue;
      const island = biomeAt((a.wx + d.wx) / 2, (a.wz + d.wz) / 2);
      const palette = island.palette;
      let base = peak < 14 ? palette.low : peak < island.peak * 0.42 ? palette.mid
        : peak < island.peak * 0.78 ? palette.high : palette.rock;
      if (island.biome === 'fjord' && peak > 470) base = '#eef3f6';
      if (island.biome === 'volcano' && peak > 430) base = '#332e2b';
      // Lowland field patchwork: the worked land below the hills is a quilt
      // of wheat, pasture, plough and orchard, hedged in dark green, so a
      // pilot can read height and drift off the ground itself.
      const worked = peak >= 14 && peak < island.peak * 0.34
        && (island.biome === 'atoll' || island.biome === 'pine' || island.biome === 'lantern');
      if (worked) {
        const fx = Math.floor((a.wx + 4000) / 340);
        const fz = Math.floor((a.wz + 4000) / 340);
        const pick = Math.abs((fx * 73856093) ^ (fz * 19349663)) % 5;
        base = ['#8fbf5a', '#d9b95e', '#6da34e', '#b5c46a', '#7c9a4a'][pick];
      }
      const slope = Math.abs(a.wy - d.wy) / Math.max(30, (rows[r + 1][0].p.depth - a.p.depth));
      // Directional light: west faces catch the low sun, east faces fall
      // into blue shade, so ridges model instead of reading as flat facets.
      const westFace = clamp(((a.wy + e.wy) - (b.wy + d.wy)) / 90, -0.16, 0.16);
      const grain = 0.94 + ((Math.sin(a.wx * 12.9898 + a.wz * 78.233) * 43758.5453) % 1 + 1) % 1 * 0.12;
      const sunShade = clamp((1.06 - slope * 0.55 - state.sun * 0.48 + westFace) * grain, 0.34, 1.18);
      polygon(ctx, [a.p, b.p, d.p, e.p], shade(base, sunShade));
      if (worked && a.p.depth < 2600) {
        ctx.strokeStyle = 'rgba(46,84,44,0.45)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(a.p.x, a.p.y);
        ctx.lineTo(b.p.x, b.p.y);
        ctx.stroke();
      }
      if (peak < 16 && peak >= 1.2) {
        ctx.strokeStyle = 'rgba(255,248,225,0.5)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(a.p.x, a.p.y);
        ctx.lineTo(b.p.x, b.p.y);
        ctx.stroke();
      }
    }
  }
}

export function drawStrips(ctx, camera, state) {
  for (const strip of STRIPS) {
    const dist = Math.hypot(strip.x - state.flight.x, strip.z - state.flight.z);
    if (dist > 5600) continue;
    const rad = strip.heading * Math.PI / 180;
    const along = { x: Math.sin(rad), z: Math.cos(rad) };
    const across = { x: Math.cos(rad), z: -Math.sin(rad) };
    const corner = (a, c) => project(camera,
      strip.x + along.x * a + across.x * c * 1.5, strip.alt + 9,
      strip.z + along.z * a + across.z * c * 1.5);
    const corners = [
      corner(-strip.length / 2, -strip.width / 2), corner(-strip.length / 2, strip.width / 2),
      corner(strip.length / 2, strip.width / 2), corner(strip.length / 2, -strip.width / 2),
    ];
    if (corners.some((p) => !p)) continue;
    polygon(ctx, corners, mixColor('#4a4a52', '#2c2c38', state.sun));
    // Centreline dashes and threshold bars, the pilot's punctuation.
    ctx.fillStyle = 'rgba(255,244,205,0.92)';
    for (let a = -strip.length / 2 + 34; a < strip.length / 2 - 20; a += 74) {
      const p1 = corner(a, -2.4);
      const p2 = corner(a, 2.4);
      const p3 = corner(a + 34, 2.4);
      const p4 = corner(a + 34, -2.4);
      if (p1 && p2 && p3 && p4) polygon(ctx, [p1, p2, p3, p4], 'rgba(255,244,205,0.9)');
    }
    // Edge lights: amber beads that own the dusk.
    for (let a = -strip.length / 2; a <= strip.length / 2; a += strip.length / 9) {
      for (const side of [-1, 1]) {
        const p = corner(a, side * (strip.width / 2 + 4));
        if (!p) continue;
        const r = clamp(p.scale * 2.6, 1.6, 7);
        const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3.2);
        glow.addColorStop(0, 'rgba(255,196,92,0.95)');
        glow.addColorStop(1, 'rgba(255,160,60,0)');
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(p.x, p.y, r * 3.2, 0, Math.PI * 2); ctx.fill();
      }
    }
    // PAPI glidepath lights beside the threshold and a ladder of approach
    // gates on the extended centreline: two white, two red means she is
    // riding the slope home; all red and the pines are coming up to meet her.
    if (dist < 3200) {
      const rel = Math.atan2(state.flight.x - strip.x, state.flight.z - strip.z);
      const slope = (state.flight.y - strip.alt) / Math.max(200, dist);
      for (let i = 0; i < 4; i++) {
        const p = corner(-strip.length / 2 + 40, strip.width / 2 + 16 + i * 11);
        if (!p) continue;
        const white = slope > 0.055 + i * 0.022;
        const r = clamp(p.scale * 3.4, 2, 8);
        const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3);
        glow.addColorStop(0, white ? 'rgba(255,250,230,0.98)' : 'rgba(255,70,50,0.98)');
        glow.addColorStop(1, 'rgba(255,120,60,0)');
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(p.x, p.y, r * 3, 0, Math.PI * 2); ctx.fill();
        void rel;
      }
      for (let gate = 1; gate <= 4; gate++) {
        const back = strip.length / 2 + gate * 260;
        const gy = strip.alt + gate * 260 * 0.088;
        const left = project(camera,
          strip.x - along.x * back - across.x * 52, gy, strip.z - along.z * back - across.z * 52);
        const right = project(camera,
          strip.x - along.x * back + across.x * 52, gy, strip.z - along.z * back + across.z * 52);
        if (!left || !right) continue;
        ctx.strokeStyle = `rgba(140,255,190,${0.75 - gate * 0.13})`;
        ctx.lineWidth = clamp(left.scale * 4, 1.6, 5);
        ctx.beginPath();
        ctx.moveTo(left.x, left.y);
        ctx.lineTo(right.x, right.y);
        ctx.stroke();
        for (const end of [left, right]) {
          ctx.beginPath();
          ctx.arc(end.x, end.y, clamp(end.scale * 3, 1.8, 6), 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(170,255,205,0.95)';
          ctx.fill();
        }
      }
    }
    const label = project(camera, strip.x, strip.alt + 66, strip.z);
    if (label && dist < 3400) {
      ctx.font = `700 ${clamp(label.scale * 15, 11, 21)}px 'Trebuchet MS', sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(20,26,44,0.72)';
      const w = ctx.measureText(strip.name.toUpperCase()).width + 18;
      ctx.fillRect(label.x - w / 2, label.y - 15, w, 24);
      ctx.fillStyle = '#ffe2a0';
      ctx.fillText(strip.name.toUpperCase(), label.x, label.y + 3);
    }
  }
}

export function drawThermals(ctx, camera, state) {
  for (const thermal of state.thermals) {
    const dist = Math.hypot(thermal.x - state.flight.x, thermal.z - state.flight.z);
    if (dist > 2400) continue;
    const near = clamp(1 - dist / 2400, 0.08, 1);
    // A golden helix ribbon winds up the core: the free altitude has a
    // visible road, and banking along it is the whole game in one image.
    // Only nearby columns wear the ribbon; distant ones keep their rings,
    // so a sky full of thermals never turns into scribble.
    if (dist < 1650) {
    ctx.beginPath();
    let helixStarted = false;
    for (let i = 0; i <= 72; i++) {
      const t = i / 72;
      const angle = thermal.phase + state.time * 0.45 + t * Math.PI * 6;
      const r = thermal.radius * 0.42 * (1 - t * 0.30);
      const p = project(camera,
        thermal.x + Math.sin(angle) * r, 50 + t * thermal.top, thermal.z + Math.cos(angle) * r);
      if (!p) { helixStarted = false; continue; }
      if (!helixStarted) { ctx.moveTo(p.x, p.y); helixStarted = true; }
      else ctx.lineTo(p.x, p.y);
    }
    ctx.strokeStyle = `rgba(255,206,96,${0.38 * near})`;
    ctx.lineWidth = clamp(2600 / Math.max(300, dist) * 2.2, 1.4, 5);
    ctx.shadowColor = 'rgba(255,180,60,0.8)';
    ctx.shadowBlur = 10 * near;
    ctx.stroke();
    ctx.shadowBlur = 0;
    }
    // Stacked, slowly turning ellipses: rising air made visible.
    for (let level = 0; level < 7; level++) {
      const y = 60 + level * (thermal.top / 7) + Math.sin(state.time * 0.9 + thermal.phase + level) * 14;
      const centre = project(camera, thermal.x, y, thermal.z);
      if (!centre) continue;
      const radius = thermal.radius * 0.55 * (1 - level * 0.055) * centre.scale;
      if (radius < 4) continue;
      ctx.beginPath();
      ctx.ellipse(centre.x, centre.y, radius, radius * 0.24, camera.roll, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,240,205,${0.16 * near})`;
      ctx.lineWidth = clamp(centre.scale * 3.2, 1, 4.5);
      ctx.stroke();
    }
    // The cumulus cap every real thermal wears: a bright cauliflower lid
    // parked on top of the column, readable from the next island.
    const cap = dist < 2000 ? project(camera, thermal.x, thermal.top + 90, thermal.z) : null;
    if (cap) {
      const cs = thermal.radius * 0.85 * cap.scale;
      if (cs > 10) {
        for (let i = 0; i < 6; i++) {
          const ox = (i - 2.5) * cs * 0.30;
          const oy = Math.sin(i * 2.1 + thermal.phase) * cs * 0.08 - Math.abs(i - 2.5) * cs * 0.03;
          const rr = cs * (0.34 - Math.abs(i - 2.5) * 0.045);
          const grad = ctx.createRadialGradient(cap.x + ox, cap.y + oy - rr * 0.35, rr * 0.1, cap.x + ox, cap.y + oy, rr);
          grad.addColorStop(0, `rgba(255,250,238,${0.88 * near})`);
          grad.addColorStop(0.75, `rgba(250,220,190,${0.55 * near})`);
          grad.addColorStop(1, 'rgba(245,205,175,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.ellipse(cap.x + ox, cap.y + oy, rr * 1.35, rr * 0.62, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    // Motes spiralling up the core.
    ctx.fillStyle = `rgba(255,226,160,${0.75 * near})`;
    for (let i = 0; i < 16; i++) {
      const t = (state.time * 0.055 + i / 16 + thermal.phase) % 1;
      const angle = thermal.phase + t * Math.PI * 5 + i;
      const r = thermal.radius * 0.62 * (1 - t * 0.35);
      const p = project(camera,
        thermal.x + Math.sin(angle) * r, 40 + t * thermal.top, thermal.z + Math.cos(angle) * r);
      if (!p) continue;
      ctx.beginPath();
      ctx.arc(p.x, p.y, clamp(p.scale * 3, 1.2, 4.6), 0, Math.PI * 2);
      ctx.fill();
    }
    // Birds know where the free altitude is; they circle and say so.
    ctx.strokeStyle = `rgba(38,42,58,${0.85 * near})`;
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const angle = state.time * 0.5 + thermal.phase + i * 1.26;
      const r = thermal.radius * 0.48;
      const p = project(camera,
        thermal.x + Math.sin(angle) * r,
        thermal.top * 0.55 + Math.sin(state.time + i) * 26,
        thermal.z + Math.cos(angle) * r);
      if (!p) continue;
      const wing = clamp(p.scale * 9, 3, 15);
      const flap = Math.sin(state.time * 6 + i * 2) * wing * 0.32;
      ctx.beginPath();
      ctx.moveTo(p.x - wing, p.y + flap);
      ctx.quadraticCurveTo(p.x, p.y - wing * 0.34, p.x + wing, p.y + flap);
      ctx.stroke();
    }
  }
}

export function drawRings(ctx, camera, state) {
  state.targets.forEach((target, index) => {
    if (target.done || index > state.activeTarget) return;
    const active = index === state.activeTarget;
    const dist = Math.hypot(target.x - state.flight.x, target.z - state.flight.z);
    if (dist > 6200) return;
    const pulse = 1 + Math.sin(state.time * 3.2) * (active ? 0.045 : 0.015);
    const points = [];
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const localX = Math.cos(a) * target.radius * pulse;
      const localY = Math.sin(a) * target.radius * pulse;
      const p = project(camera,
        target.x + localX * Math.cos(target.heading),
        target.y + localY,
        target.z - localX * Math.sin(target.heading));
      if (!p) return;
      points.push(p);
    }
    ctx.beginPath();
    points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = active ? 'rgba(255,190,64,0.13)' : 'rgba(255,220,150,0.05)';
    ctx.fill();
    ctx.strokeStyle = active ? '#ffc23e' : 'rgba(255,205,110,0.55)';
    ctx.lineWidth = active ? clamp(points[0].scale * 7, 3, 13) : 3;
    ctx.shadowColor = 'rgba(255,170,40,0.9)';
    ctx.shadowBlur = active ? 18 : 6;
    ctx.stroke();
    ctx.shadowBlur = 0;
    // The active ring hangs in a pillar of light with chevrons climbing it,
    // so the next delivery reads across a whole sea road, not just up close.
    if (active) {
      const foot = project(camera, target.x, Math.max(2, target.y - 620), target.z);
      const head = project(camera, target.x, target.y + 300, target.z);
      if (foot && head) {
        const beamW = clamp(head.scale * 30, 5, 46);
        const beam = ctx.createLinearGradient(0, head.y, 0, foot.y);
        beam.addColorStop(0, 'rgba(255,205,90,0)');
        beam.addColorStop(0.45, 'rgba(255,205,90,0.20)');
        beam.addColorStop(1, 'rgba(255,180,70,0.05)');
        ctx.fillStyle = beam;
        ctx.fillRect(head.x - beamW / 2, head.y, beamW, foot.y - head.y);
        ctx.fillStyle = 'rgba(255,224,150,0.85)';
        for (let i = 0; i < 4; i++) {
          const t = ((state.time * 0.22 + i / 4) % 1);
          const cy = foot.y - (foot.y - head.y) * t;
          const cw = beamW * (0.5 + t * 0.4);
          ctx.beginPath();
          ctx.moveTo(head.x - cw, cy);
          ctx.lineTo(head.x, cy - cw * 0.55);
          ctx.lineTo(head.x + cw, cy);
          ctx.lineTo(head.x, cy - cw * 0.18);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
    // A letter emblem at the hub of the active ring: this is the job.
    if (active) {
      const hub = project(camera, target.x, target.y, target.z);
      if (hub) {
        const s = clamp(hub.scale * 26, 9, 44);
        ctx.save();
        ctx.translate(hub.x, hub.y);
        ctx.rotate(Math.sin(state.time * 2) * 0.08);
        ctx.fillStyle = '#fff6dd';
        ctx.strokeStyle = '#b03a1e';
        ctx.lineWidth = 2;
        ctx.fillRect(-s * 0.72, -s * 0.48, s * 1.44, s * 0.96);
        ctx.strokeRect(-s * 0.72, -s * 0.48, s * 1.44, s * 0.96);
        ctx.beginPath();
        ctx.moveTo(-s * 0.72, -s * 0.48);
        ctx.lineTo(0, s * 0.12);
        ctx.lineTo(s * 0.72, -s * 0.48);
        ctx.stroke();
        ctx.restore();
      }
    }
  });
}

export function drawProps(ctx, camera, state) {
  const visible = [];
  for (const prop of state.props) {
    const dist = Math.hypot(prop.x - state.flight.x, prop.z - state.flight.z);
    if (dist < 3600) visible.push({ prop, dist });
  }
  visible.sort((a, b) => b.dist - a.dist);
  for (const { prop } of visible) {
    const base = project(camera, prop.x, prop.y, prop.z);
    if (!base) continue;
    const s = prop.size * base.scale;
    if (s < 1.6) continue;
    if (prop.kind === 'pine') {
      ctx.fillStyle = '#5a4230';
      ctx.fillRect(base.x - s * 0.05, base.y - s * 0.34, s * 0.1, s * 0.34);
      for (let layer = 0; layer < 3; layer++) {
        const w = s * (0.62 - layer * 0.15);
        const yBase = base.y - s * (0.28 + layer * 0.30);
        polygon(ctx, [
          { x: base.x - w / 2, y: yBase }, { x: base.x + w / 2, y: yBase },
          { x: base.x, y: yBase - s * 0.52 },
        ], shade('#2f5a3c', 0.82 + prop.hue * 0.36 - state.sun * 0.3));
      }
    } else if (prop.kind === 'cactus') {
      ctx.strokeStyle = shade('#4d7a4a', 1 - state.sun * 0.3);
      ctx.lineWidth = Math.max(2, s * 0.16);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(base.x, base.y - s);
      ctx.moveTo(base.x, base.y - s * 0.55);
      ctx.lineTo(base.x - s * 0.34, base.y - s * 0.55);
      ctx.lineTo(base.x - s * 0.34, base.y - s * 0.82);
      ctx.moveTo(base.x, base.y - s * 0.42);
      ctx.lineTo(base.x + s * 0.32, base.y - s * 0.42);
      ctx.lineTo(base.x + s * 0.32, base.y - s * 0.7);
      ctx.stroke();
    } else if (prop.kind === 'house') {
      const w = s * 1.75;
      const wall = ['#f2e3c2', '#e8c9a0', '#dfe6ea', '#f0d2b8'][Math.floor(prop.hue * 4) % 4];
      ctx.fillStyle = shade(wall, 1 - state.sun * 0.36);
      ctx.fillRect(base.x - w / 2, base.y - s * 0.62, w, s * 0.62);
      polygon(ctx, [
        { x: base.x - w * 0.62, y: base.y - s * 0.62 },
        { x: base.x + w * 0.62, y: base.y - s * 0.62 },
        { x: base.x, y: base.y - s * 1.08 },
      ], shade(prop.island === 'lantern' ? '#8a3b2e' : '#7a4a34', 1 - state.sun * 0.3));
      // Lit windows: somebody down there is waiting for a letter.
      if (state.sun > 0.55) {
        const glow = ctx.createRadialGradient(base.x, base.y - s * 0.4, 0, base.x, base.y - s * 0.4, s * 1.15);
        glow.addColorStop(0, `rgba(255,190,90,${(state.sun - 0.55) * 0.75})`);
        glow.addColorStop(1, 'rgba(255,190,90,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(base.x, base.y - s * 0.4, s * 1.15, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = `rgba(255,205,110,${0.35 + state.sun * 0.65})`;
      const win = Math.max(1.6, s * 0.13);
      ctx.fillRect(base.x - w * 0.28, base.y - s * 0.44, win, win * 1.25);
      ctx.fillRect(base.x + w * 0.14, base.y - s * 0.44, win, win * 1.25);
    } else if (prop.kind === 'lighthouse') {
      const w = s * 0.30;
      for (let band = 0; band < 5; band++) {
        ctx.fillStyle = band % 2 ? '#c8432b' : '#f4ecd8';
        const y0 = base.y - s * (band / 5);
        const taper = 1 - band * 0.09;
        ctx.fillRect(base.x - w * taper / 2, y0 - s / 5, w * taper, s / 5 + 1);
      }
      ctx.fillStyle = '#26355c';
      ctx.fillRect(base.x - w * 0.42, base.y - s * 1.12, w * 0.84, s * 0.14);
      const lampY = base.y - s * 1.05;
      const beamAngle = state.time * 0.55 + prop.hue * 6;
      const beam = ctx.createLinearGradient(base.x, lampY, base.x + Math.cos(beamAngle) * s * 7, lampY + Math.sin(beamAngle) * s * 1.6);
      beam.addColorStop(0, `rgba(255,230,160,${0.16 + state.sun * 0.4})`);
      beam.addColorStop(1, 'rgba(255,230,160,0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(base.x, lampY);
      ctx.lineTo(base.x + Math.cos(beamAngle) * s * 7, lampY + Math.sin(beamAngle) * s * 1.6 - s * 0.5);
      ctx.lineTo(base.x + Math.cos(beamAngle) * s * 7, lampY + Math.sin(beamAngle) * s * 1.6 + s * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(base.x, lampY, Math.max(2, s * 0.09), 0, Math.PI * 2);
      ctx.fillStyle = '#ffe9a8';
      ctx.fill();
    } else if (prop.kind === 'windmill') {
      const w = s * 0.34;
      polygon(ctx, [
        { x: base.x - w / 2, y: base.y }, { x: base.x + w / 2, y: base.y },
        { x: base.x + w * 0.30, y: base.y - s }, { x: base.x - w * 0.30, y: base.y - s },
      ], shade('#f0e2c4', 1 - state.sun * 0.32));
      polygon(ctx, [
        { x: base.x - w * 0.42, y: base.y - s }, { x: base.x + w * 0.42, y: base.y - s },
        { x: base.x, y: base.y - s * 1.22 },
      ], shade('#8a4a34', 1 - state.sun * 0.3));
      const hubY = base.y - s * 0.94;
      const spin = state.time * (0.7 + prop.hue) + prop.hue * 9;
      for (let blade = 0; blade < 4; blade++) {
        const a = spin + blade * Math.PI / 2;
        const tipX = base.x + Math.cos(a) * s * 0.62;
        const tipY = hubY + Math.sin(a) * s * 0.62;
        ctx.strokeStyle = shade('#e8dcc0', 1 - state.sun * 0.25);
        ctx.lineWidth = Math.max(2, s * 0.07);
        ctx.beginPath();
        ctx.moveTo(base.x, hubY);
        ctx.lineTo(tipX, tipY);
        ctx.stroke();
        ctx.fillStyle = 'rgba(250,240,214,0.92)';
        ctx.fillRect(tipX - s * 0.05, tipY - s * 0.05, s * 0.10, s * 0.16);
      }
      ctx.beginPath();
      ctx.arc(base.x, hubY, Math.max(2, s * 0.06), 0, Math.PI * 2);
      ctx.fillStyle = '#6a4230';
      ctx.fill();
    } else if (prop.kind === 'sailboat') {
      const drift = Math.sin(state.time * 0.12 + prop.hue * 20) * 26;
      const bx = base.x + drift * base.scale * 0.4;
      const heel = Math.sin(state.time * 0.8 + prop.hue * 12) * s * 0.05;
      // Wake: a fading V astern.
      ctx.strokeStyle = 'rgba(235,248,255,0.55)';
      ctx.lineWidth = Math.max(1.4, s * 0.045);
      ctx.beginPath();
      ctx.moveTo(bx, base.y);
      ctx.lineTo(bx - s * 1.5, base.y + s * 0.20);
      ctx.moveTo(bx, base.y);
      ctx.lineTo(bx - s * 1.5, base.y - s * 0.06);
      ctx.stroke();
      // Hull and two white sails, lit amber at dusk.
      polygon(ctx, [
        { x: bx - s * 0.55, y: base.y }, { x: bx + s * 0.62, y: base.y },
        { x: bx + s * 0.38, y: base.y + s * 0.16 }, { x: bx - s * 0.34, y: base.y + s * 0.16 },
      ], shade('#7a3b2a', 1 - state.sun * 0.3));
      const sail = shade('#fdf6e0', 1 - state.sun * 0.22);
      polygon(ctx, [
        { x: bx + heel, y: base.y - s * 1.25 }, { x: bx, y: base.y - s * 0.05 },
        { x: bx + s * 0.52, y: base.y - s * 0.05 },
      ], sail);
      polygon(ctx, [
        { x: bx + heel, y: base.y - s * 1.10 }, { x: bx - s * 0.05, y: base.y - s * 0.05 },
        { x: bx - s * 0.44, y: base.y - s * 0.05 },
      ], shade('#f3e3bc', 1 - state.sun * 0.22));
      ctx.strokeStyle = '#5a4230';
      ctx.lineWidth = Math.max(1.4, s * 0.04);
      ctx.beginPath();
      ctx.moveTo(bx + heel, base.y - s * 1.28);
      ctx.lineTo(bx, base.y);
      ctx.stroke();
    } else if (prop.kind === 'postbox') {
      ctx.fillStyle = '#b03a1e';
      ctx.fillRect(base.x - s * 0.3, base.y - s, s * 0.6, s);
      ctx.fillStyle = '#fff6dd';
      ctx.fillRect(base.x - s * 0.18, base.y - s * 0.82, s * 0.36, s * 0.12);
    }
  }
}

export function drawClouds(ctx, camera, state) {
  const sorted = state.clouds
    .map((cloud) => ({ cloud, dist: Math.hypot(cloud.x - state.flight.x, cloud.z - state.flight.z) }))
    .filter((entry) => entry.dist < 9000)
    .sort((a, b) => b.dist - a.dist);
  for (const { cloud } of sorted) {
    const driftX = (state.time * cloud.drift) % 400;
    const centre = project(camera, cloud.x + driftX, cloud.y, cloud.z);
    if (!centre) continue;
    const s = cloud.size * 0.62 * centre.scale;
    if (s < 8) continue;
    for (let i = 0; i < cloud.puffs; i++) {
      const offset = (i - cloud.puffs / 2) * s * 0.34;
      const puffY = centre.y + Math.sin(i * 2.4 + cloud.x) * s * 0.07;
      const puffR = s * (0.30 - Math.abs(i - cloud.puffs / 2) * 0.035);
      const grad = ctx.createRadialGradient(centre.x + offset, puffY - puffR * 0.3, puffR * 0.1, centre.x + offset, puffY, puffR);
      grad.addColorStop(0, `rgba(255,244,226,${0.62 - state.sun * 0.18})`);
      grad.addColorStop(0.7, `rgba(244,205,180,${0.34 - state.sun * 0.10})`);
      grad.addColorStop(1, 'rgba(240,190,170,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(centre.x + offset, puffY, puffR * 1.55, puffR * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// The mail plane from behind and slightly above: cream wings with red tips,
// a long postal fuselage, struts, gear, mail sacks and a blurred propeller.
export function drawPlaneChase(ctx, camera, state) {
  const { width, height } = camera;
  const flight = state.flight;
  const bob = Math.sin(state.time * 2.1) * 3;
  // Her shadow races over fields and water below: altitude you can see.
  const groundY = terrainHeight(flight.x, flight.z);
  const shadow = project(camera, flight.x + 60, Math.max(1.5, groundY + 1.5), flight.z + 40);
  if (shadow && flight.y - groundY < 900) {
    const fade = clamp(1 - (flight.y - groundY) / 900, 0.08, 0.5);
    const sw = clamp(shadow.scale * 150, 14, 190);
    ctx.save();
    ctx.translate(shadow.x, shadow.y);
    ctx.rotate(flight.bank * 0.4);
    ctx.fillStyle = `rgba(18,28,40,${fade})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, sw, sw * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, sw * 0.05, sw * 0.16, sw * 0.30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  ctx.translate(width / 2, height * 0.675 + bob - flight.pitch * 46);
  ctx.rotate(flight.bank * 0.62);
  const s = height / 720 * 0.99;

  // Wingtip vortices when she is working: banked hard or riding a thermal.
  if (Math.abs(flight.bank) > 0.45 || flight.inThermal) {
    ctx.strokeStyle = 'rgba(255,250,238,0.55)';
    ctx.lineWidth = 3 * s;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 252 * s, 6 * s);
      ctx.bezierCurveTo(side * 300 * s, 34 * s, side * 330 * s, 84 * s, side * 322 * s, 150 * s);
      ctx.stroke();
    }
  }

  // Main wing, tapered, tips painted in the chosen airframe's colours:
  // postal red for the Kestrel, fjord blue for the Swift, ember for the Dart.
  const paint = (flight.aircraft && flight.aircraft.paint) || '#c8432b';
  const trim = (flight.aircraft && flight.aircraft.trim) || '#26355c';
  const wing = ctx.createLinearGradient(-260 * s, 0, 260 * s, 0);
  wing.addColorStop(0, paint);
  wing.addColorStop(0.14, '#f3e5c3');
  wing.addColorStop(0.5, '#fbf0d2');
  wing.addColorStop(0.86, '#f3e5c3');
  wing.addColorStop(1, paint);
  polygon(ctx, [
    { x: -258 * s, y: 16 * s }, { x: -84 * s, y: -16 * s }, { x: 84 * s, y: -16 * s },
    { x: 258 * s, y: 16 * s }, { x: 238 * s, y: 34 * s }, { x: -238 * s, y: 34 * s },
  ], wing);
  ctx.strokeStyle = 'rgba(120,84,40,0.55)';
  ctx.lineWidth = 2 * s;
  // Rib stitching across both wings and postal roundels near the tips.
  ctx.strokeStyle = 'rgba(140,104,58,0.42)';
  ctx.lineWidth = 1.6 * s;
  for (let rib = 0; rib < 9; rib++) {
    const rx = (86 + rib * 19) * s;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * rx, (-13 + rib * 2.6) * s);
      ctx.lineTo(side * rx, (27 + rib * 0.8) * s);
      ctx.stroke();
    }
  }
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * 196 * s, 12 * s, 15 * s, 0, Math.PI * 2);
    ctx.fillStyle = '#26355c';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(side * 196 * s, 12 * s, 9.5 * s, 0, Math.PI * 2);
    ctx.fillStyle = '#fdf3d8';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(side * 196 * s, 12 * s, 4.5 * s, 0, Math.PI * 2);
    ctx.fillStyle = paint;
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(120,84,40,0.55)';
  ctx.lineWidth = 2 * s;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 96 * s, 22 * s);
    ctx.lineTo(side * 232 * s, 28 * s);
    ctx.stroke();
    // Struts down to the fuselage.
    ctx.beginPath();
    ctx.moveTo(side * 128 * s, 18 * s);
    ctx.lineTo(side * 26 * s, 74 * s);
    ctx.stroke();
  }
  // Navigation lights, winking.
  const blink = Math.sin(state.time * 5.2) > 0.2;
  ctx.beginPath(); ctx.arc(-254 * s, 18 * s, 5 * s, 0, Math.PI * 2);
  ctx.fillStyle = blink ? '#ff4a3a' : '#8a2a22'; ctx.fill();
  ctx.beginPath(); ctx.arc(254 * s, 18 * s, 5 * s, 0, Math.PI * 2);
  ctx.fillStyle = blink ? '#3aff7a' : '#1e6a3a'; ctx.fill();

  // Fuselage: a tapered postal tube with a red cheatline and registration.
  const body = ctx.createLinearGradient(0, -30 * s, 0, 110 * s);
  body.addColorStop(0, '#fdf3d8');
  body.addColorStop(0.55, '#eed9ae');
  body.addColorStop(1, '#c8a878');
  polygon(ctx, [
    { x: -30 * s, y: -26 * s }, { x: 30 * s, y: -26 * s }, { x: 40 * s, y: 34 * s },
    { x: 22 * s, y: 104 * s }, { x: -22 * s, y: 104 * s }, { x: -40 * s, y: 34 * s },
  ], body);
  ctx.fillStyle = paint;
  ctx.fillRect(-38 * s, 30 * s, 76 * s, 9 * s);
  ctx.fillStyle = trim;
  ctx.font = `700 ${17 * s}px 'Trebuchet MS', sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('POST·7', 0, 66 * s);

  // Canopy and the pilot's head, scarf streaming in the slipstream.
  ctx.beginPath();
  ctx.ellipse(0, -12 * s, 27 * s, 24 * s, 0, Math.PI, 0);
  ctx.fillStyle = 'rgba(120,180,215,0.85)';
  ctx.fill();
  ctx.strokeStyle = '#26355c';
  ctx.lineWidth = 3 * s;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -16 * s, 11 * s, 0, Math.PI * 2);
  ctx.fillStyle = '#e8b48c';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -21 * s, 11.5 * s, Math.PI * 1.05, Math.PI * 1.95);
  ctx.strokeStyle = '#6a4230';
  ctx.lineWidth = 6 * s;
  ctx.stroke();
  ctx.strokeStyle = '#d8542e';
  ctx.lineWidth = 5 * s;
  ctx.beginPath();
  ctx.moveTo(8 * s, -8 * s);
  ctx.quadraticCurveTo(34 * s, 2 * s + Math.sin(state.time * 9) * 5 * s, 52 * s, 16 * s);
  ctx.stroke();

  // Tailplane and fin, rudder striped like airmail edging.
  polygon(ctx, [
    { x: -96 * s, y: 96 * s }, { x: 96 * s, y: 96 * s },
    { x: 82 * s, y: 116 * s }, { x: -82 * s, y: 116 * s },
  ], '#f3e5c3');
  polygon(ctx, [
    { x: -7 * s, y: 104 * s }, { x: 7 * s, y: 104 * s },
    { x: 5 * s, y: 44 * s }, { x: -5 * s, y: 44 * s },
  ], '#c8432b');
  ctx.fillStyle = '#26355c';
  for (let i = 0; i < 3; i++) ctx.fillRect(-6 * s, (56 + i * 15) * s, 12 * s, 6 * s);

  // Landing gear with spatted wheels, and the mail sacks behind the wing.
  ctx.strokeStyle = '#4a3a2c';
  ctx.lineWidth = 5 * s;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 24 * s, 66 * s);
    ctx.lineTo(side * 58 * s, 118 * s);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(side * 60 * s, 126 * s, 13 * s, 19 * s, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#2c2c34';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(side * 60 * s, 126 * s, 6 * s, 9 * s, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#d8c9a0';
    ctx.fill();
  }
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * 44 * s, 52 * s, 17 * s, 23 * s, side * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = '#b89a68';
    ctx.fill();
    ctx.strokeStyle = '#8a6f45';
    ctx.lineWidth = 2 * s;
    ctx.stroke();
  }
  ctx.restore();
}

// Cockpit view: pillars, a long nose, the propeller arc, and the dashboard
// the HUD instruments are pinned to.
export function drawCockpitFrame(ctx, camera, state) {
  const { width, height } = camera;
  const flight = state.flight;
  const s = height / 720;
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate(flight.bank * 0.10);

  // Nose and cowling ahead, exhaust stubs either side.
  const nose = ctx.createLinearGradient(0, 40 * s, 0, 300 * s);
  nose.addColorStop(0, '#e8d3a2');
  nose.addColorStop(1, '#a8825c');
  polygon(ctx, [
    { x: -78 * s, y: 330 * s }, { x: -34 * s, y: 92 * s },
    { x: 34 * s, y: 92 * s }, { x: 78 * s, y: 330 * s },
  ], nose);
  ctx.fillStyle = '#c8432b';
  ctx.fillRect(-42 * s, 142 * s, 84 * s, 11 * s);

  // Propeller: a translucent disc with two ghost blades.
  const propY = 88 * s;
  ctx.beginPath();
  ctx.ellipse(0, propY, 118 * s, 108 * s, 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(240,235,220,${0.05 + flight.throttle * 0.08})`;
  ctx.fill();
  ctx.strokeStyle = 'rgba(70,52,36,0.5)';
  ctx.lineWidth = 7 * s;
  for (let i = 0; i < 2; i++) {
    const a = state.time * (6 + flight.throttle * 30) + i * Math.PI;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 16 * s, propY + Math.sin(a) * 14 * s);
    ctx.lineTo(Math.cos(a) * 114 * s, propY + Math.sin(a) * 104 * s);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(0, propY, 17 * s, 0, Math.PI * 2);
  ctx.fillStyle = '#8a2f22';
  ctx.fill();

  // Windscreen pillars and the glareshield.
  ctx.fillStyle = '#2c3448';
  polygon(ctx, [
    { x: -width / 2, y: -height / 2 }, { x: -width * 0.30, y: -height / 2 },
    { x: -width * 0.40, y: height * 0.24 }, { x: -width / 2, y: height * 0.30 },
  ], '#2c3448');
  polygon(ctx, [
    { x: width / 2, y: -height / 2 }, { x: width * 0.30, y: -height / 2 },
    { x: width * 0.40, y: height * 0.24 }, { x: width / 2, y: height * 0.30 },
  ], '#2c3448');
  ctx.fillRect(-width / 2, -height / 2, width, 34 * s);

  // Dashboard: dark crinkle paint, brass screws, a pinned route card.
  const dash = ctx.createLinearGradient(0, height * 0.20, 0, height / 2);
  dash.addColorStop(0, '#333d55');
  dash.addColorStop(1, '#171e30');
  ctx.fillStyle = dash;
  ctx.beginPath();
  ctx.moveTo(-width / 2, height / 2);
  ctx.lineTo(-width / 2, height * 0.30);
  ctx.quadraticCurveTo(0, height * 0.16, width / 2, height * 0.30);
  ctx.lineTo(width / 2, height / 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(216,164,65,0.65)';
  ctx.lineWidth = 3 * s;
  ctx.stroke();
  ctx.save();
  ctx.translate(width * 0.335, height * 0.345);
  ctx.rotate(0.05);
  ctx.fillStyle = '#f6ead2';
  ctx.fillRect(-74 * s, -46 * s, 148 * s, 92 * s);
  ctx.fillStyle = '#26355c';
  ctx.font = `700 ${15 * s}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.fillText(state.route ? state.route.name : 'THERMAL POST', 0, -20 * s);
  ctx.font = `${12.5 * s}px Georgia, serif`;
  ctx.fillStyle = '#6b543a';
  ctx.fillText(`${state.lettersDelivered}/${state.route ? state.route.letters : 18} letters`, 0, 4 * s);
  ctx.fillText('land before dusk', 0, 26 * s);
  ctx.restore();
  ctx.restore();
}

export function drawParcels(ctx, camera, state) {
  for (const parcel of state.parcels) {
    const p = project(camera, parcel.x, parcel.y, parcel.z);
    if (!p) continue;
    const s = clamp(p.scale * 7, 2, 16);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(parcel.spin);
    ctx.fillStyle = '#fff6dd';
    ctx.strokeStyle = '#b03a1e';
    ctx.lineWidth = 1.6;
    ctx.fillRect(-s, -s * 0.66, s * 2, s * 1.32);
    ctx.strokeRect(-s, -s * 0.66, s * 2, s * 1.32);
    ctx.beginPath();
    ctx.moveTo(-s, -s * 0.66);
    ctx.lineTo(0, s * 0.1);
    ctx.lineTo(s, -s * 0.66);
    ctx.stroke();
    ctx.restore();
    // Little parachute canopy once she is falling clear.
    if (parcel.chute) {
      ctx.beginPath();
      ctx.arc(p.x, p.y - s * 1.7, s * 1.5, Math.PI, 0);
      ctx.fillStyle = 'rgba(216,84,46,0.92)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(60,44,30,0.7)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(p.x - s * 1.5, p.y - s * 1.7);
      ctx.lineTo(p.x, p.y - s * 0.6);
      ctx.moveTo(p.x + s * 1.5, p.y - s * 1.7);
      ctx.lineTo(p.x, p.y - s * 0.6);
      ctx.stroke();
    }
  }
}

export function drawWeather(ctx, camera, state) {
  if (state.weather !== 'storm') return;
  const { width, height } = camera;
  ctx.fillStyle = 'rgba(38,48,72,0.30)';
  ctx.fillRect(0, 0, width, height);
  // A storm front banked across the horizon and one fork of lightning
  // stitching cloud to sea, frozen mid-flash for the screenshot sky.
  for (let i = 0; i < 9; i++) {
    const cx = width * (0.06 + i * 0.115);
    const cy = height * 0.24 + Math.sin(i * 1.7) * height * 0.030;
    const rr = height * (0.10 + (i % 3) * 0.025);
    const grad = ctx.createRadialGradient(cx, cy - rr * 0.3, rr * 0.1, cx, cy, rr);
    grad.addColorStop(0, 'rgba(74,86,112,0.62)');
    grad.addColorStop(0.75, 'rgba(52,62,88,0.40)');
    grad.addColorStop(1, 'rgba(48,58,84,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rr * 1.5, rr * 0.58, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const flash = 0.55 + 0.45 * Math.sin(state.time * 7.3);
  if (flash > 0.35) {
    const bx = width * 0.72;
    const by = height * 0.34;
    ctx.save();
    ctx.shadowColor = 'rgba(210,225,255,0.95)';
    ctx.shadowBlur = 22;
    ctx.strokeStyle = `rgba(240,246,255,${flash})`;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx - width * 0.018, by + height * 0.09);
    ctx.lineTo(bx + width * 0.012, by + height * 0.10);
    ctx.lineTo(bx - width * 0.026, by + height * 0.21);
    ctx.lineTo(bx - width * 0.004, by + height * 0.22);
    ctx.lineTo(bx - width * 0.034, by + height * 0.33);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bx - width * 0.018, by + height * 0.09);
    ctx.lineTo(bx - width * 0.062, by + height * 0.17);
    ctx.stroke();
    ctx.restore();
  }
  ctx.strokeStyle = 'rgba(215,232,248,0.5)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 150; i++) {
    const x = (i * 137.5 + state.time * 620) % (width + 80) - 40;
    const y = (i * 89.3 + state.time * 980) % height;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 9, y + 26);
    ctx.stroke();
  }
}

// One whole frame, back to front.
export function drawScene(ctx, width, height, state) {
  const camera = makeCamera(state.flight, width, height, state.camera);
  drawSky(ctx, camera, state);
  drawOcean(ctx, camera, state);
  drawTerrain(ctx, camera, state);
  drawStrips(ctx, camera, state);
  drawThermals(ctx, camera, state);
  drawProps(ctx, camera, state);
  drawRings(ctx, camera, state);
  drawParcels(ctx, camera, state);
  drawClouds(ctx, camera, state);
  if (state.camera === 'cockpit') drawCockpitFrame(ctx, camera, state);
  else drawPlaneChase(ctx, camera, state);
  drawWeather(ctx, camera, state);
  return camera;
}
