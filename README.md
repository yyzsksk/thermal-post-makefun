# THERMAL POST

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/yyzsksk/thermal-post-makefun/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/yyzsksk/thermal-post-makefun/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

A thirsty mail plane, 36 thermals to steal altitude from, 18 letters to
deliver across 6 islands before dusk, and 9 lit strips to land on:
24 routes, 9 winds, 12 medals, 18 sailboats on the sea roads, 12 windmills
reading the wind, PAPI glidepath lights and approach gates on every strip.

Your engine drinks fuel. Rising air is free — follow the golden helix up a
thermal column, bank 20–45° to centre the core with the birds under its
cumulus cap, and the column carries you 50% harder while the vario sings.
Thread the gold rings in their pillars of light, or drop letter parcels by
parachute onto the red postboxes. Stall under 65 km/h, scrape the pines,
splash in the sea, or ride two-white-two-red down the approach gates, flare
into the ground-effect cushion, and grease her onto a strip at last light
while the postmaster stamps the card.

## Fly

Serve `game/` with any static server and open `index.html` in desktop Chrome.
No network, no build step, no dependencies.

- Mouse or ← → bank · ↑ ↓ pitch
- Shift / Ctrl (or mouse wheel) throttle
- E drop a letter parcel · Space flare
- C cockpit / chase camera · P pause · R restart · M mute

## Source layout

- `game/js/routes.js` — 6 islands, 24 postal rounds, 9 winds, 12 medals
- `game/js/world.js` — heightfields, 9 strips, 36 thermals, villages, clouds
- `game/js/physics.js` — energy flight model, stall, thermals, landings, grades
- `game/js/render.js` — perspective painter: terrain, ocean, rings, the plane
- `game/js/hud.js` — heading tape, ALT/SPD tapes, brass gauges, chart, banner
- `game/js/audio.js` — procedural engine, wind, vario and delivery chimes
- `game/js/main.js` — route loop, deliveries, dusk, medals, screenshot scenes
- `main.ts` — hand-in program: copies `game/` + `screenshots/`, writes the dossier

Screenshots are real renders of the game (`?shot=cover|cockpit|night|storm`).
