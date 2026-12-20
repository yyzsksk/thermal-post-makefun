// Instruments for THERMAL POST: a heading tape across the top, altitude and
// speed tapes either side of the nose, brass-rimmed gauges for vario,
// throttle and fuel, a chart of the archipelago, and the mission banner.
// Everything a screenshot must prove is labelled in plain words: ALT, SPD, HDG.
import { ISLANDS } from './routes.js';
import { STRIPS } from './world.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function panel(ctx, x, y, w, h, alpha = 0.78) {
  ctx.fillStyle = `rgba(18,26,46,${alpha})`;
  ctx.strokeStyle = 'rgba(216,164,65,0.75)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 9);
  ctx.fill();
  ctx.stroke();
}

function label(ctx, text, x, y, size = 12, color = '#d8b96a', align = 'center') {
  ctx.font = `700 ${size}px 'Trebuchet MS', sans-serif`;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function value(ctx, text, x, y, size = 30, color = '#fff3d6', align = 'center') {
  ctx.font = `700 ${size}px 'Trebuchet MS', sans-serif`;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

export function headingDegrees(flight) {
  return ((flight.heading * 180 / Math.PI) % 360 + 360) % 360;
}

function compassPoint(deg) {
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return points[Math.round(deg / 45) % 8];
}

// Heading tape: ticks and cardinal letters sliding under a fixed lubber line.
export function drawHeadingTape(ctx, width, state) {
  const hdg = headingDegrees(state.flight);
  const tapeW = Math.min(560, width * 0.46);
  const x0 = width / 2 - tapeW / 2;
  panel(ctx, x0, 14, tapeW, 54);
  label(ctx, 'HDG', x0 + 42, 34, 11);
  value(ctx, `${String(Math.round(hdg)).padStart(3, '0')}° ${compassPoint(hdg)}`, x0 + 42, 60, 17);
  const centre = width / 2 + 42;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0 + 78, 16, tapeW - 88, 50);
  ctx.clip();
  for (let deg = Math.floor((hdg - 70) / 5) * 5; deg <= hdg + 70; deg += 5) {
    const wrapped = ((deg % 360) + 360) % 360;
    const x = centre + (deg - hdg) * 3.4;
    const major = wrapped % 45 === 0;
    ctx.strokeStyle = major ? '#ffe2a0' : 'rgba(230,220,195,0.55)';
    ctx.lineWidth = major ? 2.4 : 1.3;
    ctx.beginPath();
    ctx.moveTo(x, 52);
    ctx.lineTo(x, major ? 34 : 43);
    ctx.stroke();
    if (major) label(ctx, compassPoint(wrapped), x, 30, 14, '#fff3d6');
    else if (wrapped % 30 === 0) label(ctx, String(wrapped / 10), x, 30, 11, '#cdbb8a');
  }
  ctx.restore();
  ctx.fillStyle = '#ffcf5e';
  ctx.beginPath();
  ctx.moveTo(centre - 7, 16);
  ctx.lineTo(centre + 7, 16);
  ctx.lineTo(centre, 27);
  ctx.closePath();
  ctx.fill();
}

// Altitude and airspeed tapes flanking the view, with the stall band painted
// red where a careless pilot will meet it.
export function drawTapes(ctx, width, height, state) {
  const flight = state.flight;
  const altM = Math.max(0, Math.round(flight.y));
  const speedKmh = Math.round(flight.speed * 3.6);
  const tapeH = Math.min(300, height * 0.44);
  const y0 = height / 2 - tapeH / 2;

  panel(ctx, 18, y0, 104, tapeH);
  label(ctx, 'ALT · m', 70, y0 + 26, 12);
  value(ctx, String(altM), 70, y0 + 60, 31);
  label(ctx, flight.vertical >= 0 ? `▲ ${flight.vertical.toFixed(1)} m/s` : `▼ ${Math.abs(flight.vertical).toFixed(1)} m/s`,
    70, y0 + 84, 13, flight.inThermal ? '#8fe388' : '#e8d9b0');
  for (let mark = Math.floor((altM - 240) / 50) * 50; mark <= altM + 240; mark += 50) {
    if (mark < 0) continue;
    const y = y0 + tapeH / 2 + 34 - (mark - altM) * 0.52;
    if (y < y0 + 96 || y > y0 + tapeH - 8) continue;
    ctx.strokeStyle = 'rgba(230,220,195,0.6)';
    ctx.beginPath(); ctx.moveTo(88, y); ctx.lineTo(112, y); ctx.stroke();
    label(ctx, String(mark), 62, y + 4, 11, '#cdbb8a');
  }

  const sx = width - 122;
  panel(ctx, sx, y0, 104, tapeH);
  label(ctx, 'SPD · km/h', sx + 52, y0 + 26, 12);
  value(ctx, String(speedKmh), sx + 52, y0 + 60, 31, flight.stalled ? '#ff7a5e' : '#fff3d6');
  label(ctx, flight.stalled ? 'STALL' : `THR ${Math.round(flight.throttle * 100)}%`,
    sx + 52, y0 + 84, 13, flight.stalled ? '#ff7a5e' : '#e8d9b0');
  for (let mark = 40; mark <= 280; mark += 20) {
    const y = y0 + tapeH / 2 + 34 - (mark - speedKmh) * 0.95;
    if (y < y0 + 96 || y > y0 + tapeH - 8) continue;
    ctx.strokeStyle = mark < 70 ? '#ff6a4a' : 'rgba(230,220,195,0.6)';
    ctx.lineWidth = mark < 70 ? 2.4 : 1.3;
    ctx.beginPath(); ctx.moveTo(sx + 8, y); ctx.lineTo(sx + 34, y); ctx.stroke();
    label(ctx, String(mark), sx + 62, y + 4, 11, mark < 70 ? '#ff9a7a' : '#cdbb8a');
  }
}

// One brass-rimmed round gauge with a needle, a red arc and a lit face.
export function drawGauge(ctx, x, y, radius, fraction, title, readout, dangerBelow = -1) {
  const face = ctx.createRadialGradient(x, y - radius * 0.3, radius * 0.1, x, y, radius);
  face.addColorStop(0, '#fdf6e0');
  face.addColorStop(0.8, '#efe0ba');
  face.addColorStop(1, '#d9c48f');
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = face;
  ctx.fill();
  ctx.lineWidth = radius * 0.11;
  ctx.strokeStyle = '#8a6a34';
  ctx.stroke();
  ctx.lineWidth = radius * 0.045;
  ctx.strokeStyle = '#3a2c1c';
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.92, 0, Math.PI * 2);
  ctx.stroke();

  const start = Math.PI * 0.75;
  const sweep = Math.PI * 1.5;
  if (dangerBelow >= 0) {
    ctx.beginPath();
    ctx.arc(x, y, radius * 0.80, start, start + sweep * dangerBelow);
    ctx.strokeStyle = '#c8432b';
    ctx.lineWidth = radius * 0.13;
    ctx.stroke();
  }
  for (let i = 0; i <= 10; i++) {
    const a = start + sweep * i / 10;
    ctx.strokeStyle = '#4a3a26';
    ctx.lineWidth = i % 5 === 0 ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * radius * 0.72, y + Math.sin(a) * radius * 0.72);
    ctx.lineTo(x + Math.cos(a) * radius * 0.84, y + Math.sin(a) * radius * 0.84);
    ctx.stroke();
  }
  const needle = start + sweep * clamp(fraction, 0, 1);
  ctx.strokeStyle = '#b03a1e';
  ctx.lineWidth = radius * 0.07;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(needle) * radius * 0.16, y - Math.sin(needle) * radius * 0.16);
  ctx.lineTo(x + Math.cos(needle) * radius * 0.74, y + Math.sin(needle) * radius * 0.74);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.11, 0, Math.PI * 2);
  ctx.fillStyle = '#26355c';
  ctx.fill();
  label(ctx, title, x, y + radius * 0.52, Math.max(10, radius * 0.24), '#5a4630');
  label(ctx, readout, x, y + radius * 0.82, Math.max(11, radius * 0.27), '#26355c');
}

// The gauge cluster: vario (the thermal pilot's ear), throttle, fuel, and
// the airframe's remaining dignity.
export function drawGauges(ctx, width, height, state) {
  const flight = state.flight;
  const cockpit = state.camera === 'cockpit';
  const radius = cockpit ? 62 : 50;
  const baseY = height - radius - (cockpit ? 34 : 22);
  const centreX = cockpit ? width / 2 : width - 330;
  const gap = radius * 2.24;
  const varioFraction = clamp((flight.vertical + 8) / 16, 0, 1);
  drawGauge(ctx, centreX - gap * 1.5, baseY, radius, varioFraction, 'VARIO',
    `${flight.vertical >= 0 ? '+' : ''}${flight.vertical.toFixed(1)}`);
  drawGauge(ctx, centreX - gap * 0.5, baseY, radius, flight.throttle, 'THROTTLE',
    `${Math.round(flight.throttle * 100)}%`);
  drawGauge(ctx, centreX + gap * 0.5, baseY, radius, flight.fuel / 120, 'FUEL',
    `${Math.round(flight.fuel)} L`, 0.22);
  drawGauge(ctx, centreX + gap * 1.5, baseY, radius, 1 - flight.damage / 100, 'AIRFRAME',
    `${Math.round(100 - flight.damage)}%`, 0.3);
  if (flight.inThermal) {
    label(ctx, flight.centred
      ? `CENTRED +${flight.lift.toFixed(1)} m/s — THE COLUMN CARRIES HER`
      : `THERMAL +${flight.lift.toFixed(1)} m/s — BANK TO CENTRE THE CORE`,
      centreX, baseY - radius - 20, 15, '#8fe388');
  }
}

// Chart of the archipelago: islands, strips, thermals, the route and the
// little plane, north up, the way the postmaster pinned it.
export function drawChart(ctx, width, height, state) {
  const size = 196;
  const x0 = 18;
  const y0 = height - size - 18;
  panel(ctx, x0, y0, size, size, 0.82);
  const mapX = (wx) => x0 + ((wx + 7600) / 16200) * size;
  const mapY = (wz) => y0 + size - ((wz + 3000) / 15200) * size;
  label(ctx, 'ARCHIPELAGO', x0 + size / 2 - 14, y0 + 18, 11);
  for (const island of ISLANDS) {
    ctx.beginPath();
    ctx.ellipse(mapX(island.x), mapY(island.z),
      island.radius / 16200 * size, island.radius / 15200 * size, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(127,174,86,0.85)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(232,212,154,0.9)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    const short = { kestrel: 'KESTREL', pinewatch: 'PINE', mesa: 'EMBER', lantern: 'LANTERN', fjord: 'FJORD', ashfall: 'ASH' }[island.id];
    label(ctx, short, mapX(island.x), mapY(island.z) + 3, 8, '#20304f');
  }
  ctx.fillStyle = '#ffc23e';
  for (const strip of STRIPS) ctx.fillRect(mapX(strip.x) - 2.4, mapY(strip.z) - 2.4, 4.8, 4.8);
  ctx.strokeStyle = 'rgba(255,240,205,0.5)';
  ctx.lineWidth = 1.2;
  for (const thermal of state.thermals) {
    ctx.beginPath();
    ctx.arc(mapX(thermal.x), mapY(thermal.z), 4.6, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Route line through the remaining deliveries.
  ctx.strokeStyle = 'rgba(255,194,62,0.95)';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(mapX(state.flight.x), mapY(state.flight.z));
  state.targets.forEach((target, index) => {
    if (!target.done && index >= state.activeTarget) ctx.lineTo(mapX(target.x), mapY(target.z));
  });
  ctx.stroke();
  ctx.setLineDash([]);
  // The plane, a red dart pointing where the nose points.
  ctx.save();
  ctx.translate(mapX(state.flight.x), mapY(state.flight.z));
  ctx.rotate(state.flight.heading);
  ctx.beginPath();
  ctx.moveTo(0, -9);
  ctx.lineTo(5.5, 7);
  ctx.lineTo(0, 3.6);
  ctx.lineTo(-5.5, 7);
  ctx.closePath();
  ctx.fillStyle = '#ff5a3a';
  ctx.strokeStyle = '#fff3d6';
  ctx.lineWidth = 1.2;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  label(ctx, 'N ↑', x0 + size - 24, y0 + 18, 11, '#ffe2a0');
}

// Mission banner and the dusk clock: what is left to deliver, where, and how
// much daylight remains to do it in.
export function drawMission(ctx, width, height, state) {
  const route = state.route;
  if (!route) return;
  const target = state.targets[state.activeTarget];
  const bannerW = Math.min(620, width * 0.52);
  const x0 = width / 2 - bannerW / 2;
  const y0 = 80;
  panel(ctx, x0, y0, bannerW, 58, 0.72);
  const lettersLeft = route.letters - state.lettersDelivered;
  const headline = state.finished
    ? 'ROUTE COMPLETE — THE POST IS HOME'
    : target
      ? `DELIVER ${state.lettersDelivered + 1}/${route.letters} · ${(target.cargo ? target.cargo.name : 'parcel').toUpperCase()} → ${target.name.toUpperCase()}`
      : 'ALL PARCELS AWAY — LAND ON A LIT STRIP';
  label(ctx, headline, width / 2, y0 + 25, 16, '#ffe9bb');
  const distKm = target
    ? (Math.hypot(target.x - state.flight.x, target.z - state.flight.z) / 1000).toFixed(1)
    : '—';
  const duskMin = Math.max(0, state.daylightLeft / 60);
  const craftName = state.flight.aircraft ? state.flight.aircraft.name : 'Kestrel K-3';
  label(ctx,
    `${craftName} · ${lettersLeft} parcels · ${Math.round(state.flight.cargoKg || 0)} kg aboard · ${distKm} km · ` +
    `dusk ${Math.floor(duskMin)}:${String(Math.floor(state.daylightLeft % 60)).padStart(2, '0')} · ` +
    `wind ${route.wind.name} ${route.wind.speed} m/s`,
    width / 2, y0 + 46, 12.5, '#d8c9a0');

  // Daylight bar, draining from gold to ember.
  const barW = bannerW;
  ctx.fillStyle = 'rgba(18,26,46,0.7)';
  ctx.fillRect(x0, y0 + 62, barW, 7);
  const share = clamp(state.daylightLeft / (route.daylightMinutes * 60), 0, 1);
  const grad = ctx.createLinearGradient(x0, 0, x0 + barW, 0);
  grad.addColorStop(0, '#c65b3a');
  grad.addColorStop(1, '#ffcf5e');
  ctx.fillStyle = grad;
  ctx.fillRect(x0, y0 + 62, barW * share, 7);
}

// Target director: an arrow at the screen edge when the ring is off-view,
// a bracket and range when it is in front of the nose.
export function drawTargetDirector(ctx, width, height, state, camera, project) {
  const target = state.targets[state.activeTarget];
  if (!target || target.done) return;
  const p = project(camera, target.x, target.y, target.z);
  const dist = Math.hypot(target.x - state.flight.x, target.z - state.flight.z);
  if (p && p.x > 60 && p.x < width - 60 && p.y > 60 && p.y < height - 60) {
    const r = clamp(p.scale * target.radius, 16, 190);
    ctx.strokeStyle = 'rgba(255,207,94,0.85)';
    ctx.lineWidth = 2.2;
    for (const [cx, cy, dx, dy] of [[-1, -1, 1, 1], [1, -1, -1, 1], [1, 1, -1, -1], [-1, 1, 1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(p.x + cx * r, p.y + cy * r - dy * r * 0.34);
      ctx.lineTo(p.x + cx * r, p.y + cy * r);
      ctx.lineTo(p.x + cx * r - dx * r * 0.34, p.y + cy * r);
      ctx.stroke();
    }
    label(ctx, `${(dist / 1000).toFixed(1)} km`, p.x, p.y + r + 24, 15, '#ffe9bb');
    return;
  }
  const bearing = Math.atan2(target.x - state.flight.x, target.z - state.flight.z);
  let rel = bearing - state.flight.heading;
  rel = Math.atan2(Math.sin(rel), Math.cos(rel));
  const edgeX = width / 2 + Math.sin(rel) * width * 0.40;
  const edgeY = height * 0.42 - Math.cos(rel) * height * 0.10 + (target.y - state.flight.y) * -0.06;
  ctx.save();
  ctx.translate(clamp(edgeX, 70, width - 70), clamp(edgeY, 170, height - 190));
  ctx.rotate(rel);
  ctx.beginPath();
  ctx.moveTo(0, -22);
  ctx.lineTo(15, 14);
  ctx.lineTo(0, 6);
  ctx.lineTo(-15, 14);
  ctx.closePath();
  ctx.fillStyle = '#ffcf5e';
  ctx.strokeStyle = '#7a4a12';
  ctx.lineWidth = 2;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  label(ctx, `${target.name} ${(dist / 1000).toFixed(1)} km`,
    clamp(edgeX, 90, width - 90), clamp(edgeY, 170, height - 190) + 38, 13, '#ffe9bb');
}

// Warnings a pilot ignores at the post's peril.
export function drawWarnings(ctx, width, height, state) {
  const flight = state.flight;
  const warnings = [];
  if (flight.stalled && !flight.landed) warnings.push('STALL — NOSE DOWN, DIVE FOR SPEED');
  if (flight.fuel < 18 && flight.fuel > 0) warnings.push('FUEL LOW — FIND A THERMAL OR A STRIP');
  if (flight.fuel <= 0 && !flight.landed) warnings.push('ENGINE SILENT — GLIDE HER HOME');
  if (flight.damage > 62) warnings.push('AIRFRAME HURTING — LAND GENTLY, SOON');
  if (state.daylightLeft < 75 && !state.finished) warnings.push('DUSK IS HERE — STRIP LIGHTS ONLY NOW');
  warnings.slice(0, 2).forEach((text, index) => {
    const y = height * 0.235 + index * 40;
    const w = text.length * 10.4 + 36;
    panel(ctx, width / 2 - w / 2, y - 24, w, 34, 0.82);
    label(ctx, text, width / 2, y, 15, Math.sin(state.time * 6) > -0.3 ? '#ffb59a' : '#ff7a5e');
  });
}

export function drawHud(ctx, width, height, state, camera, project) {
  drawHeadingTape(ctx, width, state);
  drawTapes(ctx, width, height, state);
  drawMission(ctx, width, height, state);
  drawChart(ctx, width, height, state);
  drawGauges(ctx, width, height, state);
  drawTargetDirector(ctx, width, height, state, camera, project);
  drawWarnings(ctx, width, height, state);
}
