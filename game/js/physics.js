// Flight model for a small, thirsty mail plane. Altitude and speed are one
// purse: the engine and the thermals put coins in, drag and climbing take
// them out, and the pilot decides when to spend.
import { terrainHeight, thermalLiftAt, stripAlignment, STRIPS } from './world.js';

export const PLANE = {
  stallSpeed: 17.5,        // m/s, about 63 km/h
  cruiseSpeed: 42,
  maxSpeed: 78,
  maxPitch: 0.42,          // radians
  maxBank: 1.05,
  tankLitres: 120,
};

const DEFAULT_AIRCRAFT = {
  name: 'Kestrel K-3', thrust: 1, thirst: 1, stall: PLANE.stallSpeed,
  glide: 1, centre: 1.5, turn: 1, paint: '#c8432b', trim: '#26355c',
};

export function newFlight(route, start, aircraft = DEFAULT_AIRCRAFT) {
  return {
    x: start.x, y: start.y, z: start.z,
    heading: start.heading, pitch: 0, bank: 0,
    speed: 44, throttle: 0.62, vertical: 0,
    fuel: route.fuel, damage: 0,
    aircraft, cargoKg: 0, centredSeconds: 0,
    thermalClimb: 0, inThermal: false, lift: 0,
    stalled: false, landed: false, crashed: false, splash: false,
    groundSpeed: 0, lastTouchSink: 0, scrapeTimer: 0,
  };
}

const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));

// One fixed step of the model. `input` carries the pilot's hands:
// pitch and roll in -1..1, throttleDelta, and flare for the landing hold-off.
export function stepFlight(flight, input, thermals, wind, dt, time) {
  if (flight.crashed) return flight;

  flight.throttle = clamp(flight.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  const authority = clamp(flight.speed / PLANE.cruiseSpeed, 0.35, 1.15);

  if (flight.landed) {
    // Rolling on a strip: throttle taxis, brakes and drag stop her,
    // and enough speed with a nose-up pull lifts her off again.
    flight.speed = Math.max(0, flight.speed + (flight.throttle * 9 - 4.5 - flight.speed * 0.05) * dt);
    flight.heading += input.roll * dt * 0.35 * clamp(flight.speed / 18, 0, 1);
    flight.bank *= Math.max(0, 1 - dt * 5);
    flight.pitch = input.pitch * 0.16;
    const rad = flight.heading;
    flight.x += Math.sin(rad) * flight.speed * dt;
    flight.z += Math.cos(rad) * flight.speed * dt;
    flight.y = terrainHeight(flight.x, flight.z) + 2.2;
    flight.vertical = 0;
    if (flight.speed > 31 && input.pitch > 0.25) {
      flight.landed = false;
      flight.pitch = 0.18;
      flight.y += 3;
    }
    burnFuel(flight, dt);
    return flight;
  }

  // Attitude: the nose and wings chase the pilot's hands, slower when slow.
  const targetPitch = input.pitch * PLANE.maxPitch;
  const targetBank = input.roll * PLANE.maxBank;
  flight.pitch += (targetPitch - flight.pitch) * Math.min(1, dt * 2.6 * authority);
  flight.bank += (targetBank - flight.bank) * Math.min(1, dt * 3.1 * authority);

  const craft = flight.aircraft || DEFAULT_AIRCRAFT;
  // A heavy load raises the stall and deepens every sink: 100 kg of seed
  // sacks and engine spares is a different aeroplane from a sack of letters.
  const loadShare = Math.min(1.6, (flight.cargoKg || 0) / 120);
  flight.stalled = flight.speed < craft.stall * (1 + loadShare * 0.16);
  if (flight.stalled) flight.pitch -= dt * 0.55;          // the nose drops itself
  flight.heading += Math.tan(flight.bank) * (9.81 / Math.max(16, flight.speed)) * craft.turn * dt;

  // Energy bookkeeping: thrust, gravity along the flight path, drag that
  // grows with speed and with every degree of bank.
  const thrust = flight.fuel > 0 ? flight.throttle * 5.4 * craft.thrust / (1 + loadShare * 0.22) : 0;
  // The flight path sags below the nose by the sink angle, and gravity
  // along that sagging path is what keeps a gliding plane flying.
  const pathAngle = flight.pitch - 1.5 / Math.max(14, flight.speed);
  const gravityAlongPath = -Math.sin(pathAngle) * 9.81;
  const drag = 0.00042 * flight.speed * flight.speed
    + Math.pow(Math.max(0, flight.speed - 48), 2) * 0.004
    + Math.abs(flight.bank) * 0.55
    + (input.flare ? 2.6 : 0);
  flight.speed = clamp(flight.speed + (thrust + gravityAlongPath - drag) * dt, 6, PLANE.maxSpeed + 26);

  // Rising air: thermals give, sink takes. A banked circle inside a core
  // climbs; straight and level at idle she settles like a tired gull.
  // Centring is a skill with a payoff: hold a steady 20-45 degree bank
  // turning inside the core and the column carries her up to 45% harder,
  // while wings-level transit only brushes the lift. The vario sings it.
  const { lift: rawLift, thermal } = thermalLiftAt(thermals, flight.x, flight.y, flight.z);
  const bankAbs = Math.abs(flight.bank);
  const centred = rawLift > 0.65 && bankAbs > 0.34 && bankAbs < 0.85
    && flight.speed > 24 && flight.speed < 52;
  flight.centred = centred;
  if (centred) flight.centredSeconds = (flight.centredSeconds || 0) + dt;
  const lift = rawLift * (centred ? craft.centre : 1) / (1 + loadShare * 0.18);
  flight.lift = lift;
  flight.inThermal = lift > 0.65;
  if (flight.inThermal) flight.thermalClimb += lift * dt;
  else flight.thermalClimb = Math.max(0, flight.thermalClimb - dt * 14);
  void thermal;

  const sink = (1.25 + Math.abs(flight.bank) * 0.55) * craft.glide * (1 + loadShare * 0.3)
    + (flight.stalled ? 5.5 : 0);
  const climbFromPitch = Math.sin(flight.pitch) * flight.speed * 0.82;
  // Ground effect: in the last wingspan over a strip the cushion of air
  // halves the sink when she flares, so a patient hold-off greases on
  // instead of dropping the last metre like a sack of letters.
  const clearance = flight.y - terrainHeight(flight.x, flight.z);
  const cushion = input.flare && clearance < 16 && flight.speed > 22
    ? clamp((16 - clearance) / 16, 0, 1) * 1.5 : 0;
  flight.vertical = climbFromPitch + lift - sink + (input.flare ? 0.8 : 0) + cushion;

  // Wind pushes the whole air mass; gusts arrive as slow swells.
  const gust = Math.sin(time * 0.7 + flight.x * 0.0004) * wind.gust;
  const windRad = (wind.fromDeg || 240) * Math.PI / 180;
  const windX = -Math.sin(windRad) * (wind.speed + gust);
  const windZ = -Math.cos(windRad) * (wind.speed + gust);

  flight.x += (Math.sin(flight.heading) * flight.speed + windX) * dt;
  flight.z += (Math.cos(flight.heading) * flight.speed + windZ) * dt;
  flight.y += flight.vertical * dt;
  flight.y = Math.min(flight.y, 2400);
  burnFuel(flight, dt);
  touchGround(flight, dt);
  return flight;
}

function burnFuel(flight, dt) {
  // The thirst: full throttle drinks roughly four times idle, the thirsty
  // airframes drink faster still, and a heavy load is paid for at the pump.
  const craft = flight.aircraft || DEFAULT_AIRCRAFT;
  const loadShare = Math.min(1.6, (flight.cargoKg || 0) / 120);
  const burn = (0.14 + flight.throttle * flight.throttle * 1.15)
    * craft.thirst * (1 + loadShare * 0.25) * dt;
  flight.fuel = Math.max(0, flight.fuel - burn);
  if (flight.fuel <= 0) flight.throttle = Math.min(flight.throttle, 0.02);
}

// Meeting the ground: a greased arrival on a strip, a bent arrival beside
// one, a scrape through the pines, or a swim. Returns what happened.
export function touchGround(flight, dt) {
  const ground = terrainHeight(flight.x, flight.z);
  const clearance = flight.y - ground;
  flight.scrapeTimer = Math.max(0, flight.scrapeTimer - dt);
  if (clearance > 2.2) return 'air';

  const headingDeg = ((flight.heading * 180 / Math.PI) % 360 + 360) % 360;
  let onStrip = null;
  for (const strip of STRIPS) {
    const alignment = stripAlignment(strip, flight.x, flight.z, headingDeg);
    if (alignment.onStrip && alignment.headingError < 32) onStrip = strip;
  }

  flight.lastTouchSink = flight.vertical;
  if (ground < 2.5 && !onStrip) {
    flight.crashed = true;
    flight.splash = true;
    flight.damage = Math.min(100, flight.damage + 55);
    flight.y = 1.2;
    return 'splash';
  }
  const gentle = flight.vertical > -5.0 && flight.speed < 43 && Math.abs(flight.bank) < 0.42;
  if (onStrip && gentle) {
    flight.landed = true;
    flight.y = ground + 2.2;
    flight.vertical = 0;
    flight.pitch = 0;
    return 'landed';
  }
  if (flight.vertical > -2.4 && flight.speed < 34 && clearance > -3) {
    // A rough field arrival: she rolls, bent but whole, and can taxi or stop.
    flight.landed = true;
    flight.y = ground + 2.2;
    flight.damage = Math.min(100, flight.damage + 14);
    flight.vertical = 0;
    return 'rough';
  }
  flight.damage = Math.min(100, flight.damage + 17);
  if (flight.damage >= 100 || flight.vertical < -9) {
    flight.crashed = true;
    flight.y = ground + 1.4;
    return 'crashed';
  }
  // Bounced off the hillside: shoved back into the air, slower and sorer.
  flight.y = ground + 9;
  flight.speed = Math.max(19, flight.speed * 0.72);
  flight.pitch = Math.max(flight.pitch, 0.12);
  flight.scrapeTimer = 0.8;
  return 'scrape';
}

export function landingGrade(sink, speedKmh, alignmentError) {
  const score = 100 - Math.abs(sink) * 13 - Math.max(0, speedKmh - 105) * 0.7 - alignmentError * 1.4;
  if (score >= 88) return 'S — greased, the postmaster applauds';
  if (score >= 74) return 'A — a stamp-worthy arrival';
  if (score >= 58) return 'B — firm, honest, whole';
  if (score >= 40) return 'C — the letters felt that one';
  return 'D — she will need the village blacksmith';
}

export function routeGrade({ letters, totalLetters, seconds, parSeconds, fuelLeft, damage }) {
  const letterShare = totalLetters ? letters / totalLetters : 0;
  const pace = clamp(parSeconds / Math.max(30, seconds), 0.4, 1.25);
  const score = letterShare * 58 + pace * 22 + clamp(fuelLeft, 0, 60) * 0.22 - damage * 0.35;
  if (score >= 86) return 'S';
  if (score >= 72) return 'A';
  if (score >= 56) return 'B';
  if (score >= 40) return 'C';
  return 'D';
}
