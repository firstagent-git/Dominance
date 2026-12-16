# Dominance — Implementation Plan

## Vision
A modern, pixel-art, turn-based artillery game inspired by the DOS classic *Tank Wars*.
Up to **4 players** (local hot-seat, plus optional simple CPU opponents) battle on a
**procedurally generated hilly landscape** with **destructible terrain**. The last tank
force standing wins. Runs in any modern browser (deployed on **GitHub Pages**) and on
**Linux** via any static file server.

## Key design decisions (made autonomously)
- **Stack:** dependency-free static site — HTML5 Canvas + vanilla ES modules + Web Audio.
  No build step, no npm packages → trivially deployable to GitHub Pages and trivially
  testable with `node --test`.
- **Rendering:** fixed internal resolution (960×540) upscaled with
  `image-rendering: pixelated` for a crisp modern pixel look. All sprites are generated
  **procedurally at runtime** on offscreen canvases (no binary assets).
- **Sound:** fully procedural Web Audio SFX (shots, explosions, hits, UI) + a small
  chiptune music loop. No audio files.
- **Game logic is DOM-free pure ES modules** (`terrain.js`, `physics.js`, `weapons.js`,
  `game.js`) so the rules engine is unit-testable in Node.
- **Multiplayer:** local hot-seat for 2–4 humans on one keyboard; each human slot can
  optionally be a CPU player (simple ballistic-solver AI) so the game is playable solo.
- **Turn structure:** aim (angle + power + weapon) → fire → resolve until each active projectile spends its per-turn distance budget or impacts → next player; parked projectiles resume on their owner's next action. Optional wind shown in HUD.
- **Win condition:** a destroyed tank is eliminated for good. Last tank force standing
  wins (draw on mutual kill).
- **GitHub Pages:** enabled via a `deploy-pages.yml` GitHub Actions workflow
  (`actions/deploy-pages`), which needs no repository settings API — it publishes the
  static site from the `main` branch on every push.

## Workpackages
| WP | Name | Scope |
|----|------|-------|
| WP1 | Base game engine | Page shell, menus (player count/names/CPU), game state machine, turn rotation, HUD (weapon, angle/power, wind, timer), keyboard/mouse input, main loop |
| WP2 | Landscape generation | Seeded procedural heightmap (value-noise hills), terrain rendering with pixel-art grass/dirt texture, sky/parallax background, circle carving for explosions, tank spawn placement |
| WP3 | Physics & damage | Ballistic projectiles with gravity+wind, collision vs. heightmap, tank gravity/settling after terrain changes, explosion damage falloff, drowning/fall-out rules |
| WP4 | Weapons & mechanics | Weapon roster & selection UI: Standard Shell, Grenade (bouncy), Shotgun (spread), Missile (accelerating), Bunker Buster (drills), Napalm (burn over time), Shield, Skip turn. Balance pass |
| WP5 | Graphics | Procedural pixel-art sprites: 4 tank color schemes, muzzle flash, explosion/fire/particles, crosshair, UI panels/buttons, screen shake, day palette |
| WP6 | Sound | Web Audio engine: procedural explosion/shot/hit/UI sounds, hitmarker blips, looping chiptune music, mute toggle |
| WP7 | Tests, CI & deployment | `node --test` unit tests for terrain carving, ballistics, damage falloff, turn rotation, win logic; GitHub Actions workflow running tests + deploying to GitHub Pages; README |
| WP8 | Multi-turn projectile flight | Per-weapon distance budgets; parked projectiles resume on owner action; owner-colored parked indicator; multi-turn flight tests/docs |
| WP9 | Weapon upgrades | Buildable weapon upgrades (Grenade, Shotgun, Missile, Bunker Buster, Napalm, Shield) placed on the map; build countdown per turn; destruction by projectiles/explosions/fire; weapon loss when last upgrade destroyed; config in `js/config/weapons.config.js` |

## File layout
```
index.html            entry point
css/style.css         pixel-styled UI
js/main.js            bootstrap + menu wiring
js/game.js            game state machine / turn logic (pure)
js/terrain.js         heightmap gen + carving (pure)
js/physics.js         projectiles, settling, damage (pure)
js/weapons.js         weapon definitions + behaviors (pure)
js/upgrades.js        upgrade placement, countdown, destruction (pure)
js/config/weapons.config.js  weapon & upgrade settings (pure)
js/ai.js              simple CPU aiming AI (pure)
js/render.js          canvas rendering of world + entities
js/sprites.js         procedural pixel-art generation
js/audio.js           procedural Web Audio SFX/music
js/input.js           keyboard/mouse state
tests/*.test.js       node:test unit tests for the pure modules
.github/workflows/deploy-pages.yml   test + GitHub Pages deployment
implementation.md     this plan
README.md             how to run locally (Linux) and on GitHub Pages
```

## Definition of Done
- [ ] Game runs in the browser with 1–4 players (human or CPU), turn-based artillery combat on generated hilly destructible terrain
- [ ] Unit tests pass (`node --test tests/`)
- [ ] CI workflow green and site live on GitHub Pages
- [ ] README documents local Linux run instructions and projectile flight speeds
- [ ] Flight-speed tests cover parking, persistence on other turns, owner resumption, instant weapons, and the speed table
