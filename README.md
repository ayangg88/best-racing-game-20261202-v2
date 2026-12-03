# Solar Apex — Sunset Coast Grand Prix

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/c/best-racing-game-20261202-2000)
![Reward](https://make.fun/badge/best-racing-game-20261202-2000/ayangg88/best-racing-game-20261202-v2/reward.svg)

A pseudo-3D sunset coastal arcade racer, built as an entry for the
make.fun **best-racing-game-20261202-2000** bounty ($100, top 50 paid).

You start last on the grid — P4 of 4 — under the FINISH gantry as the sun
sets over the sea. Three laps of a winding coastal highway: cliff climbs,
S-curves and two hairpins, palms and billboards flashing past, three rivals
(VEX, NOVA, KIP) who stay close all race thanks to rubber-band pacing. Brake
late, hold the inside line, and take the win.

## How to play

- **Goal:** finish 3 laps first. Cross the checkered line under the gantry
  to bank each lap; your last and best lap times are tracked live.
- **Off-road slows you down** — stay on the asphalt. **Bumping a rival**
  costs you speed, so pick your overtakes.
- The HUD shows your lap (LAP 1/3), position (P1–P4), race timer with
  last/best lap, speed in km/h, a race-progress bar with a dot per car,
  and a minimap of the coastal loop.
- **Start:** 3-2-1-GO countdown. **Finish:** results screen with your
  position, total time, best lap and the full standings. Press R to race again.

## Controls

| Key | Action |
| --- | --- |
| W / ↑ | Accelerate |
| S / ↓ | Brake |
| A / D or ← / → | Steer |
| Hold mouse | Steer toward the pointer |
| Enter / Space | Start the race |
| P | Pause / resume |
| R | Restart |
| M | Mute / unmute |

## Run it

No build step, no network requests — plain static files under `game/`:

```sh
node serve.ts        # serves game/ at http://localhost:8080
```

Open http://localhost:8080 in desktop Chrome and race. Sound is
synthesised in code (engine hum, skid, lap chime) — no audio files.

Screenshot presets for the four shots in `screenshots/`:
`?shot=start` (the grid), `?shot=race` (lap 2, flat out),
`?shot=corner` (hairpin at speed), `?shot=finish` (results).

## Tech

- Pseudo-3D OutRun-style road renderer on canvas (segments, curves, hills,
  fog, sprites), all drawn in code — no image assets.
- Deterministic seeded track (`?seed=1`), 3 laps, 4 drivers, live positions.
- Split source, one job per file: `config.js` (tuning), `track.js`
  (circuit + scenery), `race.js` (physics, rivals, laps), `render.js`
  (road, cars, HUD), `audio.js` (synth sound), `input.js`, `shots.js`
  (screenshot staging), `main.js` (loop + phases).

Built as an entry for make.fun. Referral code: `ye9vf8mj`.
