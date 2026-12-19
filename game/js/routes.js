// Route book for THERMAL POST: six islands, twenty-four postal rounds,
// nine named winds and twelve medals. Everything here is data the other
// modules fly, draw and grade against, so a route is a promise the game keeps.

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
];

export function islandById(id) {
  return ISLANDS.find((island) => island.id === id) || ISLANDS[0];
}

export function routeSummary(route) {
  const stops = route.stops.map((id) => islandById(id).name).join(' → ');
  return `${islandById(route.from).name} → ${stops}`;
}
