// THERMAL POST main loop: route setup, pilot input, deliveries by ring and
// by parachute parcel, strip services, dusk, medals, and the staged scenes
// the screenshots are taken from. The renderer and HUD only ever read state.
import { ROUTES, MEDALS, AIRCRAFT, cargoFor, islandById, routeSummary } from './routes.js';
import { buildThermals, buildProps, buildClouds, terrainHeight, nearestStrip, STRIPS } from './world.js';
import { newFlight, stepFlight, landingGrade, routeGrade } from './physics.js';
import { drawScene, project } from './render.js';
import { drawHud } from './hud.js';
import { FlightAudio } from './audio.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const WIDTH = canvas.width;
const HEIGHT = canvas.height;
const audio = new FlightAudio();

const state = {
  mode: 'title',               // title | flying | paused | finished
  camera: 'chase',
  weather: 'clear',
  time: 0,
  sun: 0.52,
  route: ROUTES[0],
  flight: null,
  thermals: buildThermals(7),
  props: buildProps(7),
  clouds: buildClouds(7),
  targets: [],
  activeTarget: 0,
  lettersDelivered: 0,
  parcels: [],
  daylightLeft: ROUTES[0].daylightMinutes * 60,
  elapsed: 0,
  finished: false,
  ringsThreaded: 0,
  parcelsDropped: 0,
  aircraftIndex: 0,            // hangar pick, keys 1-6
  cargoKindsDelivered: new Set(),
  fragileBroken: 0,
  startCargoKg: 0,
  maxAltitude: 0,
  maxSpeedKmh: 0,
  lowDelivery: false,
  nightDelivery: false,
  stripsVisited: new Set(),
  islandsVisited: new Set(),
  sunScreenX: -9999,
  shot: null,
};

const keys = new Set();
const mouse = { roll: 0, pitch: 0, active: false, lastMove: -10 };
let toastTimer = null;

function toast(message, seconds = 3.4) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), seconds * 1000);
}

function showPanel(id) {
  for (const panelId of ['title-card', 'route-card', 'help-card', 'result-card']) {
    document.getElementById(panelId).classList.toggle('hidden', panelId !== id);
  }
}

// Delivery rings for a route: its letters spread over its stops, each ring
// hung over the island at a height that asks for a climb or a dive, facing
// the next leg so threading one points the nose at the next.
export function buildTargets(route) {
  const targets = [];
  const perStop = route.stops.map((_, i) =>
    Math.floor(route.letters / route.stops.length) + (i < route.letters % route.stops.length ? 1 : 0));
  route.stops.forEach((islandId, stopIndex) => {
    const island = islandById(islandId);
    const next = islandById(route.stops[stopIndex + 1] || route.stops[stopIndex]);
    for (let i = 0; i < perStop[stopIndex]; i++) {
      const angle = (stopIndex * 2.1 + i * 2.4) % (Math.PI * 2);
      const dist = island.radius * (0.30 + 0.16 * ((i * 7 + stopIndex) % 3));
      const x = island.x + Math.sin(angle) * dist;
      const z = island.z + Math.cos(angle) * dist;
      targets.push({
        x, z,
        y: Math.max(240, terrainHeight(x, z) + 210 + ((i * 137 + stopIndex * 71) % 260)),
        radius: 58,
        heading: Math.atan2(next.x - x, next.z - z),
        name: island.name,
        island: islandId,
        cargo: cargoFor(route, targets.length),
        done: false,
      });
    }
  });
  return targets;
}

export function startRoute(route, { airborne = true } = {}) {
  const home = islandById(route.from);
  const strip = STRIPS.find((s) => s.island === route.from) || STRIPS[0];
  state.route = route;
  state.targets = buildTargets(route);
  state.activeTarget = 0;
  state.lettersDelivered = 0;
  state.parcels = [];
  state.elapsed = 0;
  state.finished = false;
  state.ringsThreaded = 0;
  state.parcelsDropped = 0;
  state.cargoKindsDelivered = new Set();
  state.fragileBroken = 0;
  state.maxAltitude = 0;
  state.maxSpeedKmh = 0;
  state.lowDelivery = false;
  state.nightDelivery = false;
  state.bestThermalClimb = 0;
  state.bestLandingSink = -99;
  state.stripsVisited = new Set();
  state.islandsVisited = new Set([route.from]);
  state.daylightLeft = route.daylightMinutes * 60;
  state.weather = route.wind.gust >= 6 ? 'storm' : 'clear';
  state.sun = 0.38;
  const first = state.targets[0];
  const heading = first ? Math.atan2(first.x - home.x, first.z - home.z) : strip.heading * Math.PI / 180;
  const craft = AIRCRAFT[state.aircraftIndex];
  state.flight = newFlight(route, airborne
    ? { x: home.x - Math.sin(heading) * 1700, y: 640, z: home.z - Math.cos(heading) * 1700, heading }
    : { x: strip.x, y: strip.alt + 2.2, z: strip.z, heading: strip.heading * Math.PI / 180 }, craft);
  // The whole load rides from the first minute: she climbs out heavy and
  // gets livelier with every parcel that leaves the sacks.
  state.startCargoKg = state.targets.reduce((sum, t) => sum + t.cargo.kg, 0);
  state.flight.cargoKg = state.startCargoKg;
  if (!airborne) {
    state.flight.landed = true;
    state.flight.speed = 0;
    state.flight.throttle = 0;
  }
  state.mode = 'flying';
  showPanel(null);
  toast(`${route.name} in the ${craft.name}: ${route.letters} parcels, ${state.startCargoKg} kg aboard, dusk in ${route.daylightMinutes} minutes`, 4.2);
}

function deliverLetter(how) {
  const target = state.targets[state.activeTarget];
  if (!target || target.done) return;
  target.done = true;
  state.lettersDelivered += 1;
  state.activeTarget += 1;
  state.islandsVisited.add(target.island);
  if (target.cargo) {
    state.cargoKindsDelivered.add(target.cargo.id);
    state.flight.cargoKg = Math.max(0, state.flight.cargoKg - target.cargo.kg);
    if (target.cargo.fragile && state.flight.damage > 0) state.fragileBroken += 1;
  }
  if (state.flight.y < 120) state.lowDelivery = true;
  if (state.daylightLeft <= 0) state.nightDelivery = true;
  if (how === 'ring') state.ringsThreaded += 1;
  if (how === 'parcel') state.parcelsDropped += 1;
  audio.deliveryChime();
  const left = state.route.letters - state.lettersDelivered;
  toast(left > 0
    ? `${target.cargo ? target.cargo.name : 'Parcel'} delivered to ${target.name} — ${Math.round(state.flight.cargoKg)} kg still aboard, she flies lighter already`
    : 'Last parcel away! Land on any lit strip to stamp the route', 3.8);
}

function dropParcel() {
  if (state.mode !== 'flying' || state.flight.landed) return;
  if (state.lettersDelivered + state.parcels.length >= state.route.letters) {
    toast('No letters left aboard to drop');
    return;
  }
  const flight = state.flight;
  state.parcels.push({
    x: flight.x, y: flight.y - 4, z: flight.z,
    vx: Math.sin(flight.heading) * flight.speed * 0.82,
    vy: flight.vertical - 2,
    vz: Math.cos(flight.heading) * flight.speed * 0.82,
    spin: 0, chute: false, age: 0,
  });
  toast('Letter away — watch the little parachute', 2.2);
}

function stepParcels(dt) {
  const target = state.targets[state.activeTarget];
  state.parcels = state.parcels.filter((parcel) => {
    parcel.age += dt;
    parcel.chute = parcel.age > 0.9;
    parcel.vy = Math.max(parcel.chute ? -6.5 : -34, parcel.vy - 9.81 * dt * (parcel.chute ? 0.22 : 1));
    parcel.vx *= Math.max(0, 1 - dt * (parcel.chute ? 0.9 : 0.05));
    parcel.vz *= Math.max(0, 1 - dt * (parcel.chute ? 0.9 : 0.05));
    parcel.x += parcel.vx * dt;
    parcel.y += parcel.vy * dt;
    parcel.z += parcel.vz * dt;
    parcel.spin += dt * (parcel.chute ? 0.7 : 5);
    const ground = terrainHeight(parcel.x, parcel.z);
    if (parcel.y > ground + 2) return true;
    if (target && Math.hypot(parcel.x - target.x, parcel.z - target.z) < 330) {
      deliverLetter('parcel');
    } else {
      toast('That letter landed in the heather — the ring still waits', 3);
    }
    return false;
  });
}

function loadMedals() {
  try { return new Set(JSON.parse(localStorage.getItem('thermal-post-medals') || '[]')); }
  catch { return new Set(); }
}

function awardMedals(grade) {
  const owned = loadMedals();
  const fresh = [];
  const earn = (id, condition) => {
    if (condition && !owned.has(id)) { owned.add(id); fresh.push(MEDALS.find((m) => m.id === id)); }
  };
  earn('first-stamp', true);
  earn('thermal-rider', state.flight.thermalClimb > 300 || state.bestThermalClimb > 300);
  earn('fuel-miser', state.flight.fuel > 60);
  earn('ring-thread', state.ringsThreaded >= 5);
  earn('parcel-drop', state.parcelsDropped >= 3);
  earn('greased', state.bestLandingSink > -0.8);
  earn('dusk-runner', state.daylightLeft <= 0);
  earn('untouched', state.flight.damage === 0);
  earn('nine-strips', state.stripsVisited.size >= 9);
  earn('storm-post', state.route.wind.gust >= 6);
  earn('whole-map', state.islandsVisited.size >= 6);
  earn('postmaster', grade === 'S');
  earn('ring-ten', state.ringsThreaded >= 10);
  earn('parcel-six', state.parcelsDropped >= 6);
  earn('thermal-600', (state.bestThermalClimb || 0) > 600);
  earn('centred', (state.flight.centredSeconds || 0) >= 20);
  earn('high-post', state.maxAltitude >= 1500);
  earn('low-post', state.lowDelivery);
  earn('swift-200', state.maxSpeedKmh >= 200);
  earn('slow-hand', state.flight.speed * 3.6 < 95);
  earn('three-strips', state.stripsVisited.size >= 3);
  earn('six-strips', state.stripsVisited.size >= 6);
  earn('dry-tank', state.flight.fuel < 5);
  earn('full-tank', state.flight.fuel >= 90);
  earn('heavy-lift', state.startCargoKg > 90);
  earn('fragile-whole', state.fragileBroken === 0 && state.cargoKindsDelivered.size >= 3);
  earn('bees', state.cargoKindsDelivered.has('bees') && state.flight.damage === 0);
  earn('cake', state.cargoKindsDelivered.has('cake') && state.fragileBroken === 0);
  earn('night-owl', state.nightDelivery);
  earn('dawn-patrol', state.daylightLeft > state.route.daylightMinutes * 30);
  earn('crosswind', state.route.wind.name === 'ashfall crosswind');
  earn('moth', state.flight.aircraft && state.flight.aircraft.id === 'moth');
  earn('hauler', state.flight.aircraft && state.flight.aircraft.id === 'hauler');
  earn('dart', state.flight.aircraft && state.flight.aircraft.id === 'ember');
  earn('all-cargo', state.cargoKindsDelivered.size >= 6);
  earn('grand-tour', state.route.name === 'The Whole Archipelago');
  try { localStorage.setItem('thermal-post-medals', JSON.stringify([...owned])); } catch { /* private mode */ }
  return fresh.filter(Boolean);
}

function finishRoute(reason) {
  if (state.finished) return;
  state.finished = true;
  state.mode = 'finished';
  const grade = routeGrade({
    letters: state.lettersDelivered,
    totalLetters: state.route.letters,
    seconds: state.elapsed,
    parSeconds: state.route.parSeconds,
    fuelLeft: state.flight.fuel,
    damage: state.flight.damage,
  });
  const fresh = reason === 'landed' ? awardMedals(grade) : [];
  audio.stampThump();
  document.getElementById('result-kicker').textContent =
    reason === 'landed' ? `ROUTE STAMPED · GRADE ${grade}` : 'THE POST GOES DOWN';
  document.getElementById('result-title').textContent =
    reason === 'landed' ? `${state.route.name} — delivered` : 'Down, but the letters are dry';
  document.getElementById('result-body').textContent =
    `${state.lettersDelivered}/${state.route.letters} letters · ` +
    `${Math.floor(state.elapsed / 60)}:${String(Math.floor(state.elapsed % 60)).padStart(2, '0')} flown · ` +
    `${Math.round(state.flight.fuel)} L left · ${Math.round(state.flight.damage)}% damage. ` +
    (fresh.length ? `New medal${fresh.length > 1 ? 's' : ''}: ${fresh.map((m) => m.name).join(', ')}. ` : '') +
    (reason === 'landed'
      ? 'The postmaster stamps the card and puts the kettle on.'
      : 'The village rows out, rescues the mail, and lends you a drier plane.');
  showPanel('result-card');
}

// Strip services and route completion, checked on the landing roll.
let wasLanded = false;
function checkGroundEvents() {
  const flight = state.flight;
  if (flight.crashed) {
    audio.scrape();
    finishRoute(flight.splash ? 'splash' : 'crashed');
    return;
  }
  if (flight.landed && !wasLanded) {
    const { strip, dist } = nearestStrip(flight.x, flight.z);
    const headingDeg = ((flight.heading * 180 / Math.PI) % 360 + 360) % 360;
    let alignmentError = Math.abs(((headingDeg - strip.heading) % 360 + 540) % 360 - 180);
    alignmentError = Math.min(alignmentError, Math.abs(alignmentError - 180));
    state.bestLandingSink = Math.max(state.bestLandingSink ?? -99, flight.lastTouchSink);
    if (dist < strip.length * 0.75) {
      state.stripsVisited.add(strip.id);
      state.islandsVisited.add(strip.island);
      toast(`${strip.name}: ${landingGrade(flight.lastTouchSink, flight.speed * 3.6, alignmentError)}`, 4.4);
      if (state.lettersDelivered >= state.route.letters && flight.speed < 24) {
        finishRoute('landed');
      } else if (flight.speed < 10) {
        flight.fuel = Math.min(120, flight.fuel + 46);
        flight.damage = Math.max(0, flight.damage - 26);
        toast(`${strip.name} ground crew: fuel and patches aboard. Throttle up to leave.`, 4);
      }
    } else {
      toast('A field, not a strip. Taxi gently or throttle up and climb away.', 3.6);
    }
  }
  if (flight.scrapeTimer > 0.7) audio.scrape();
  wasLanded = flight.landed;
}

function pilotInput() {
  let roll = 0;
  let pitch = 0;
  if (keys.has('arrowleft') || keys.has('a')) roll -= 1;
  if (keys.has('arrowright') || keys.has('d')) roll += 1;
  if (keys.has('arrowup') || keys.has('w')) pitch += 1;
  if (keys.has('arrowdown') || keys.has('s')) pitch -= 1;
  if (roll === 0 && pitch === 0 && mouse.active && state.time - mouse.lastMove < 4) {
    roll = mouse.roll;
    pitch = mouse.pitch;
  }
  let throttleDelta = 0;
  if (keys.has('shift')) throttleDelta += 1;
  if (keys.has('control')) throttleDelta -= 1;
  return { roll, pitch, throttleDelta, flare: keys.has(' ') };
}

function stepGame(dt) {
  state.time += dt;
  if (state.shot) return;                    // staged scenes hold their pose
  if (state.mode === 'title') {
    // A lazy demo circuit over Kestrel Cove behind the title card.
    const flight = state.flight;
    flight.heading += dt * 0.055;
    flight.bank = 0.34;
    flight.pitch = 0.02;
    flight.x += Math.sin(flight.heading) * flight.speed * dt;
    flight.z += Math.cos(flight.heading) * flight.speed * dt;
    flight.y = 560 + Math.sin(state.time * 0.24) * 60;
    flight.vertical = Math.cos(state.time * 0.24) * 4;
    flight.lift = 2.4;
    flight.inThermal = true;
    return;
  }
  if (state.mode !== 'flying') return;

  state.elapsed += dt;
  state.daylightLeft -= dt;
  const daylightShare = state.daylightLeft / (state.route.daylightMinutes * 60);
  state.sun = Math.min(1, 0.38 + (1 - Math.max(-0.25, daylightShare)) * 0.58);
  state.bestThermalClimb = Math.max(state.bestThermalClimb || 0, state.flight.thermalClimb);
  state.maxAltitude = Math.max(state.maxAltitude, state.flight.y);
  state.maxSpeedKmh = Math.max(state.maxSpeedKmh, state.flight.speed * 3.6);

  const wind = { ...state.route.wind, fromDeg: 240 };
  stepFlight(state.flight, pilotInput(), state.thermals, wind, dt, state.time);
  stepParcels(dt);

  const target = state.targets[state.activeTarget];
  if (target && !state.flight.landed) {
    const dist3d = Math.hypot(
      target.x - state.flight.x, target.y - state.flight.y, target.z - state.flight.z);
    if (dist3d < target.radius * 0.98) deliverLetter('ring');
  }
  checkGroundEvents();
  audio.update(state.flight, dt);
}

function drawFrame() {
  const camera = drawScene(ctx, WIDTH, HEIGHT, state);
  if (state.mode !== 'title' || state.shot) drawHud(ctx, WIDTH, HEIGHT, state, camera, project);
  if (state.mode === 'paused') {
    ctx.fillStyle = 'rgba(14,20,38,0.55)';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.font = "700 44px Georgia, serif";
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9bb';
    ctx.fillText('Paused — the kettle is on', WIDTH / 2, HEIGHT / 2);
    ctx.font = "16px 'Trebuchet MS', sans-serif";
    ctx.fillText('P to fly on · R to restart the route · C for the cockpit', WIDTH / 2, HEIGHT / 2 + 38);
  }
}

let lastTimestamp = performance.now();
let accumulator = 0;
function frame(now) {
  const elapsed = Math.min(0.12, (now - lastTimestamp) / 1000);
  lastTimestamp = now;
  accumulator += elapsed;
  const step = 1 / 60;
  while (accumulator >= step) {
    stepGame(step);
    accumulator -= step;
  }
  drawFrame();
  requestAnimationFrame(frame);
}

// ---- staged scenes for screenshots: real game state, held in a pose ----
function stageShot(name) {
  state.shot = name;
  state.mode = 'flying';
  showPanel(null);
  const route = ROUTES[0];
  state.route = route;
  state.targets = buildTargets(route);
  state.parcels = [];
  state.elapsed = 214;
  if (name === 'cover') {
    state.lettersDelivered = 2;
    state.activeTarget = 2;
    state.daylightLeft = 9 * 60 + 24;
    state.sun = 0.55;
    state.camera = 'chase';
    state.targets[2] = { x: 180, y: 500, z: 210, radius: 86, heading: -2.10, name: 'Kestrel Cove', island: 'kestrel', done: false,
      cargo: { id: 'medicine', name: 'fever medicine', kg: 9, fragile: true } };
    state.flight = newFlight(route, { x: 950, y: 545, z: 800, heading: -2.10 });
    Object.assign(state.flight, { bank: 0.52, pitch: 0.05, speed: 42, throttle: 0.58, fuel: 68, vertical: 4.1, lift: 4.9, inThermal: true, centred: true });
    state.thermals[0] = { ...state.thermals[0], x: 240, z: 300, radius: 340, strength: 4.6, top: 1150 };
    state.parcels = [{ x: 760, y: 470, z: 640, vx: 0, vy: -6, vz: 0, spin: 0.3, chute: true, age: 2 }];
  } else if (name === 'cockpit') {
    state.lettersDelivered = 5;
    state.activeTarget = 5;
    state.daylightLeft = 7 * 60 + 41;
    state.sun = 0.62;
    state.camera = 'cockpit';
    const strip = STRIPS[1];                       // Pinewatch Field
    const rad = strip.heading * Math.PI / 180;
    state.flight = newFlight(route, {
      x: strip.x - Math.sin(rad) * 1080, y: strip.alt + 152,
      z: strip.z - Math.cos(rad) * 1080, heading: rad,
    });
    Object.assign(state.flight, { bank: 0.06, pitch: -0.04, speed: 33, throttle: 0.34, fuel: 44, vertical: -1.8, lift: 0, inThermal: false });
    state.targets[5] = { x: strip.x + Math.sin(rad) * 900, y: strip.alt + 300, z: strip.z + Math.cos(rad) * 900, radius: 58, heading: rad, name: 'Pinewatch', island: 'pinewatch', done: false,
      cargo: { id: 'rings', name: 'wedding rings', kg: 2, fragile: false } };
  } else if (name === 'night') {
    state.lettersDelivered = 8;
    state.activeTarget = 8;
    state.daylightLeft = 38;
    state.sun = 0.94;
    state.camera = 'chase';
    const town = islandById('lantern');
    state.flight = newFlight(route, { x: town.x - 980, y: 445, z: town.z - 1080, heading: 0.74 });
    Object.assign(state.flight, { bank: -0.22, pitch: 0.03, speed: 41, throttle: 0.5, fuel: 31, vertical: 1.4, lift: 0, inThermal: false });
    state.targets[8] = { x: town.x + 260, y: 400, z: town.z + 330, radius: 62, heading: 0.74, name: 'Lantern Town', island: 'lantern', done: false,
      cargo: { id: 'cake', name: 'birthday cake', kg: 7, fragile: true } };
  } else {                                          // storm over the fjord
    state.route = ROUTES[15];
    state.targets = buildTargets(state.route);
    state.lettersDelivered = 4;
    state.activeTarget = 4;
    state.daylightLeft = 5 * 60 + 12;
    state.sun = 0.42;
    state.weather = 'storm';
    state.camera = 'chase';
    const fjord = islandById('fjord');
    state.flight = newFlight(state.route, { x: fjord.x - 1050, y: 845, z: fjord.z - 1450, heading: 0.62 });
    Object.assign(state.flight, { bank: 0.46, pitch: 0.10, speed: 52, throttle: 0.82, fuel: 16, vertical: 4.6, lift: 5.1, inThermal: true });
    state.targets[4] = { x: fjord.x + 180, y: 905, z: fjord.z + 280, radius: 62, heading: 0.62, name: 'Fjord of Bells', island: 'fjord', done: false,
      cargo: { id: 'serum', name: 'snake serum', kg: 8, fragile: true } };
    state.thermals[1] = { ...state.thermals[1], x: fjord.x + 1100, z: fjord.z - 200, radius: 420, strength: 5.4, top: 1500 };
  }
  state.startCargoKg = state.targets.reduce((sum, t) => sum + (t.cargo ? t.cargo.kg : 0), 0);
  state.flight.cargoKg = state.targets
    .slice(state.activeTarget)
    .reduce((sum, t) => sum + (t.cargo ? t.cargo.kg : 0), 0);
  state.time = 12.35;
}

// ---- wiring: buttons, route board, keys, mouse ----
function buildRouteBoard() {
  const grid = document.getElementById('route-grid');
  grid.innerHTML = '';
  ROUTES.forEach((route) => {
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'route-tile';
    tile.innerHTML =
      `<b>${route.id}. ${route.name}</b>` +
      `<span>${routeSummary(route)}</span>` +
      `<span>${route.letters} letters · ${route.fuel} L · ${route.daylightMinutes} min of light · ${route.wind.name}</span>`;
    tile.addEventListener('click', () => { audio.start(); startRoute(route); });
    grid.appendChild(tile);
  });
  const owned = loadMedals();
  document.getElementById('medal-line').textContent =
    `Medals ${owned.size}/${MEDALS.length}: ` +
    MEDALS.map((m) => `${owned.has(m.id) ? '★' : '☆'} ${m.name}`).join(' · ');
}

// The hangar: keys 1-6 (or Z to cycle) pick the airframe before a route.
// The demo plane behind the title card repaints at once, so the choice is
// visible before it is flown.
function selectAircraft(index, quiet = false) {
  state.aircraftIndex = ((index % AIRCRAFT.length) + AIRCRAFT.length) % AIRCRAFT.length;
  const craft = AIRCRAFT[state.aircraftIndex];
  if (state.flight) state.flight.aircraft = craft;
  const line = document.getElementById('hangar-line');
  if (line) {
    line.textContent = `Hangar ${state.aircraftIndex + 1}/6 · ${craft.name} — ${craft.role}: ${craft.blurb} (keys 1-6)`;
  }
  if (!quiet) toast(`${craft.name} — ${craft.role}. ${craft.blurb}.`, 2.6);
}

document.getElementById('fly-button').addEventListener('click', () => { audio.start(); startRoute(ROUTES[0]); });
document.getElementById('routes-button').addEventListener('click', () => { buildRouteBoard(); showPanel('route-card'); });
document.getElementById('routes-close').addEventListener('click', () => showPanel('title-card'));
document.getElementById('help-button').addEventListener('click', () => showPanel('help-card'));
document.getElementById('help-close').addEventListener('click', () => { audio.start(); startRoute(ROUTES[0]); });
document.getElementById('again-button').addEventListener('click', () => startRoute(state.route));
document.getElementById('result-routes').addEventListener('click', () => { buildRouteBoard(); showPanel('route-card'); });

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(key)) event.preventDefault();
  keys.add(key);
  if (event.repeat) return;
  if (key === 'c') {
    state.camera = state.camera === 'chase' ? 'cockpit' : 'chase';
    toast(state.camera === 'cockpit' ? 'Cockpit — instruments lit, nose ahead' : 'Chase view', 1.8);
  }
  if (key === 'e') dropParcel();
  if (['1', '2', '3', '4', '5', '6'].includes(key)) {
    if (state.mode === 'title' || state.mode === 'finished') selectAircraft(Number(key) - 1);
    else toast('Pick your airframe on the title board — keys 1-6, six in the hangar', 2.4);
  }
  if (key === 'z' && state.mode === 'title') selectAircraft(state.aircraftIndex + 1);
  if (key === 'p' && (state.mode === 'flying' || state.mode === 'paused')) {
    state.mode = state.mode === 'flying' ? 'paused' : 'flying';
  }
  if (key === 'r' && state.mode !== 'title') startRoute(state.route);
  if (key === 'm') toast(audio.toggleMute() ? 'Sound off' : 'Sound on', 1.6);
  if (key === 'enter' && state.mode === 'title') { audio.start(); startRoute(ROUTES[0]); }
});
window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
canvas.addEventListener('mousemove', (event) => {
  const rect = canvas.getBoundingClientRect();
  mouse.roll = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width - 0.5) * 2.6));
  mouse.pitch = Math.max(-1, Math.min(1, (0.5 - (event.clientY - rect.top) / rect.height) * 2.6));
  mouse.active = true;
  mouse.lastMove = state.time;
});
canvas.addEventListener('wheel', (event) => {
  event.preventDefault();
  if (state.flight) {
    state.flight.throttle = Math.max(0, Math.min(1, state.flight.throttle - Math.sign(event.deltaY) * 0.06));
  }
}, { passive: false });

// Boot: a scenic demo flight behind the title, or a staged screenshot scene.
const shotParam = new URLSearchParams(location.search).get('shot');
state.flight = newFlight(ROUTES[0], { x: -1900, y: 560, z: -2100, heading: 0.72 });
Object.assign(state.flight, { bank: 0.34, speed: 44, throttle: 0.55, fuel: 76, vertical: 2.6, lift: 2.4, inThermal: true });
state.targets = buildTargets(ROUTES[0]);
selectAircraft(0, true);
if (shotParam) stageShot(shotParam);
requestAnimationFrame(frame);
