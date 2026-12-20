// Route book for THERMAL POST: six islands, twenty-four postal rounds,
// nine named winds, six airframes, twelve cargo kinds and thirty-six medals.
// Everything here is data the other modules fly, draw and grade against, so
// a route is a promise the game keeps.

export const ISLANDS = [
  { id: 'kestrel', name: 'Kestrel Cove', x: 0, z: 0, radius: 1500, peak: 210,
    biome: 'atoll', strip: 'Kestrel Strip', heading: 18,
    palette: { low: '#e8d49a', mid: '#7fae56', high: '#4d7a45', rock: '#8a7a63' } },
  { id: 'pinewatch', name: 'Pinewatch', x: 4300, z: 2600, radius: 1750, peak: 430,
    biome: 'pine', strip: 'Pinewatch Field', heading: 64,
    palette: { low: '#cdbb8a', mid: '#4f7d4a', high: '#2f5a3c', rock: '#6f6a5e' } },
  { id: 'mesa', name: 'Ember Mesa', x: -4600, z: 3400, radius: 1900, peak: 520,
    biome: 'mesa', strip: 'Mesa Top Strip', heading: 112,
    palette: { low: '#e0aa6e', mid: '#c47a45', high: '#9c5636', rock: '#7c4630' } },
  { id: 'lantern', name: 'Lantern Town', x: 1800, z: 7200, radius: 1600, peak: 260,
    biome: 'lantern', strip: 'Lantern Quay', heading: 338,
    palette: { low: '#d9c48f', mid: '#6d9455', high: '#42603f', rock: '#77685a' } },
  { id: 'fjord', name: 'Fjord of Bells', x: -3200, z: 8600, radius: 2100, peak: 760,
    biome: 'fjord', strip: 'Bellwater Strip', heading: 24,
    palette: { low: '#b9c4a4', mid: '#5b8266', high: '#e8eef2', rock: '#5d6670' } },
  { id: 'ashfall', name: 'Ashfall Isle', x: 6200, z: 9800, radius: 1850, peak: 640,
    biome: 'volcano', strip: 'Ashfall Apron', heading: 148,
    palette: { low: '#a89a86', mid: '#6e6257', high: '#3d3833', rock: '#2e2a27' } },
];

export const WINDS = [
  { name: 'glass calm', speed: 0, gust: 0 },
  { name: 'harbour breeze', speed: 3, gust: 1 },
  { name: 'trade wind', speed: 6, gust: 2 },
  { name: 'catabatic sigh', speed: 5, gust: 4 },
  { name: 'bellows gust', speed: 9, gust: 6 },
  { name: 'sea fret push', speed: 7, gust: 3 },
  { name: 'mesa rotor', speed: 11, gust: 8 },
  { name: 'dusk drain', speed: 8, gust: 5 },
  { name: 'ashfall crosswind', speed: 13, gust: 9 },
];

const ROUND_NAMES = [
  'Kestrel Round', 'Harbour Letters', 'Pinewatch Parcels', 'Mesa Medicine Run',
  'Lantern Birthday Post', 'Fjord Bell Round', 'Ashfall Ashes', 'Two-Island Hop',
  'The Long Glide', 'Postmistress\'s Shortcut', 'Thermal Ladder', 'Dusk Deadline',
  'Crosswind Exam', 'The Patient Circle', 'Fuel-Sipper\'s Trial', 'Storm Post',
  'Nine Strips Tour', 'The Quiet Engine', 'Ring Threader', 'Night Lantern Run',
  'Volcano Valuables', 'The Whole Archipelago', 'Postmaster\'s Own Round', 'Last Light',
];

// A route is a chain of delivery stops (island ids) plus the terms it is flown
// under: letters aboard, fuel in the tank, minutes of daylight and its wind.
function makeRoute(index) {
  const legs = 2 + (index % 4);                       // 2..5 stops after departure
  const stops = [];
  let cursor = index % ISLANDS.length;
  for (let leg = 0; leg < legs; leg++) {
    cursor = (cursor + 1 + ((index + leg * 2) % 3)) % ISLANDS.length;
    stops.push(ISLANDS[cursor].id);
  }
  return {
    id: index + 1,
    name: ROUND_NAMES[index],
    from: ISLANDS[index % ISLANDS.length].id,
    stops,
    letters: Math.min(18, 3 + legs * 3 + (index % 3)),
    fuel: Math.max(38, 92 - index * 2),
    daylightMinutes: Math.max(6, 14 - Math.floor(index / 3)),
    wind: WINDS[Math.min(WINDS.length - 1, Math.floor(index / 3))],
    parSeconds: 150 + legs * 75 + index * 4,
  };
}

export const ROUTES = ROUND_NAMES.map((_, index) => makeRoute(index));

export const MEDALS = [
  { id: 'first-stamp', name: 'First Stamp', hint: 'finish any route' },
  { id: 'thermal-rider', name: 'Thermal Rider', hint: 'climb 300 m in one thermal' },
  { id: 'fuel-miser', name: 'Fuel Miser', hint: 'land with half a tank' },
  { id: 'ring-thread', name: 'Ring Threader', hint: 'thread 5 rings in a route' },
  { id: 'parcel-drop', name: 'Parcel Dropper', hint: 'drop 3 letters on postboxes' },
  { id: 'greased', name: 'Greased Landing', hint: 'touch down under 0.8 m/s sink' },
  { id: 'dusk-runner', name: 'Dusk Runner', hint: 'finish after the sun touches' },
  { id: 'untouched', name: 'Untouched', hint: 'finish with no damage' },
  { id: 'nine-strips', name: 'Nine Strips', hint: 'land on 9 different strips' },
  { id: 'storm-post', name: 'Storm Post', hint: 'finish a bellows-gust route' },
  { id: 'whole-map', name: 'Whole Archipelago', hint: 'visit all 6 islands in a route' },
  { id: 'postmaster', name: 'Postmaster', hint: 'earn an S grade' },
  { id: 'ring-ten', name: 'Ten Gold Rings', hint: 'thread 10 rings in a route' },
  { id: 'parcel-six', name: 'Parachute Post', hint: 'drop 6 parcels on postboxes' },
  { id: 'thermal-600', name: 'Sky Ladder', hint: 'climb 600 m in one thermal' },
  { id: 'centred', name: 'Centred', hint: 'hold a centred core for 20 s' },
  { id: 'high-post', name: 'High Post', hint: 'reach 1,500 m' },
  { id: 'low-post', name: 'Hedge Hopper', hint: 'deliver under 120 m' },
  { id: 'swift-200', name: 'Two Hundred', hint: 'touch 200 km/h in a dive' },
  { id: 'slow-hand', name: 'Slow Hand', hint: 'land under 95 km/h' },
  { id: 'three-strips', name: 'Three Strips', hint: 'land on 3 strips in a route' },
  { id: 'six-strips', name: 'Six Strips', hint: 'land on 6 strips in a route' },
  { id: 'dry-tank', name: 'On Fumes', hint: 'finish with under 5 L left' },
  { id: 'full-tank', name: 'Barely Sipped', hint: 'finish with 90 L still aboard' },
  { id: 'heavy-lift', name: 'Heavy Lift', hint: 'deliver a load over 90 kg' },
  { id: 'fragile-whole', name: 'Not A Crack', hint: 'deliver every fragile parcel whole' },
  { id: 'bees', name: 'Bee Keeper', hint: 'deliver the hive unshaken' },
  { id: 'cake', name: 'Cake Intact', hint: 'deliver the birthday cake whole' },
  { id: 'night-owl', name: 'Night Owl', hint: 'deliver after full dark' },
  { id: 'dawn-patrol', name: 'Dawn Patrol', hint: 'finish before half the light is gone' },
  { id: 'crosswind', name: 'Crosswind Exam', hint: 'finish an ashfall-crosswind route' },
  { id: 'moth', name: 'Moth To A Thermal', hint: 'finish a route in the Lantern Moth' },
  { id: 'hauler', name: 'Hauler\u2019s Pride', hint: 'finish a route in the Ashfall Hauler' },
  { id: 'dart', name: 'Ember Dart', hint: 'finish a route in the Ember Dart' },
  { id: 'all-cargo', name: 'Everything Aboard', hint: 'deliver 6 different cargo kinds' },
  { id: 'grand-tour', name: 'Grand Tour', hint: 'finish the Whole Archipelago route' },
];

// Six airframes in the hangar, picked with keys 1-6 before a route. Each one
// trades thrust, thirst, stall speed, glide and thermal manners differently,
// so the same 24 routes fly as 144 different problems: the Kestrel sips and
// soars, the Ashfall Hauler drags a heavy load through a crosswind, the
// Lantern Moth turns inside a thermal core like it was born there.
export const AIRCRAFT = [
  { id: 'kestrel', name: 'Kestrel K-3', role: 'balanced mail plane',
    thrust: 1.0, thirst: 1.0, stall: 17.5, glide: 1.0, centre: 1.5, turn: 1.0,
    paint: '#c8432b', trim: '#26355c', blurb: 'honest at everything' },
  { id: 'moth', name: 'Lantern Moth', role: 'thermal dancer',
    thrust: 0.82, thirst: 0.72, stall: 14.5, glide: 0.78, centre: 1.85, turn: 1.3,
    paint: '#d98a2b', trim: '#5c3a1e', blurb: 'climbs on a candle, cruises like one too' },
  { id: 'hauler', name: 'Ashfall Hauler', role: 'heavy cargo lifter',
    thrust: 1.35, thirst: 1.45, stall: 21.0, glide: 1.3, centre: 1.25, turn: 0.78,
    paint: '#4a5568', trim: '#c8432b', blurb: 'carries the piano, drinks like it too' },
  { id: 'swift', name: 'Fjord Swift', role: 'fast courier',
    thrust: 1.22, thirst: 1.25, stall: 20.0, glide: 1.12, centre: 1.35, turn: 1.12,
    paint: '#2b6cb0', trim: '#e8eef2', blurb: 'beats the dusk, bullies the thermals' },
  { id: 'gull', name: 'Harbour Gull', role: 'sea-glide floater',
    thrust: 0.92, thirst: 0.85, stall: 15.5, glide: 0.85, centre: 1.65, turn: 1.08,
    paint: '#2f855a', trim: '#fdf3d8', blurb: 'forgives a splashy arrival' },
  { id: 'ember', name: 'Ember Dart', role: 'mesa hot-rod',
    thrust: 1.5, thirst: 1.7, stall: 22.5, glide: 1.4, centre: 1.15, turn: 0.92,
    paint: '#9c2b2b', trim: '#f6c453', blurb: 'all engine, no patience' },
];

// Twelve cargo kinds ride in the sacks. Weight is real: every kilo aboard
// deepens the sink and feeds the thirst until that parcel is delivered, so
// the order you drop the load changes how the plane flies. Fragile kinds
// crack if you scrape the pines with them still aboard.
export const CARGO = [
  { id: 'letters', name: 'love letters', kg: 4, fragile: false, note: 'light as gossip' },
  { id: 'medicine', name: 'fever medicine', kg: 9, fragile: true, note: 'the village is waiting' },
  { id: 'cake', name: 'birthday cake', kg: 7, fragile: true, note: 'three tiers, no banking hard' },
  { id: 'rings', name: 'wedding rings', kg: 2, fragile: false, note: 'small box, big day' },
  { id: 'seeds', name: 'seed sacks', kg: 22, fragile: false, note: 'next spring, in canvas' },
  { id: 'coffee', name: 'coffee beans', kg: 16, fragile: false, note: 'the whole cockpit smells rich' },
  { id: 'film', name: 'newsreel film', kg: 6, fragile: true, note: 'last week, still warm' },
  { id: 'parts', name: 'engine spares', kg: 26, fragile: false, note: 'ironmongery for a grounded cousin' },
  { id: 'maps', name: 'survey maps', kg: 5, fragile: false, note: 'the coast, redrawn honestly' },
  { id: 'serum', name: 'snake serum', kg: 8, fragile: true, note: 'keep cold, keep level' },
  { id: 'bees', name: 'a hive of bees', kg: 14, fragile: true, note: 'they can hear the engine. So can you.' },
  { id: 'ashes', name: 'grandfather\u2019s ashes', kg: 11, fragile: true, note: 'he asked for the long way home' },
];

export function cargoFor(route, index) {
  return CARGO[(route.id * 5 + index * 7) % CARGO.length];
}

export function islandById(id) {
  return ISLANDS.find((island) => island.id === id) || ISLANDS[0];
}

export function routeSummary(route) {
  const stops = route.stops.map((id) => islandById(id).name).join(' → ');
  return `${islandById(route.from).name} → ${stops}`;
}
