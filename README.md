# Dominance

A modern, pixel-art, turn-based artillery game. Up to **4 players** battle on a procedurally generated, destructible hilly landscape.
The last tank force standing wins.
There are two distinct mechanics, that make this game a lot more tactical:
1. Every weapon has a **different flight speeds.** So not all of them arrive still in the same turn
2. You only start with one weapon. You have to **build upgrades** to get the other weapons. But be aware, the upgrades can also be destroyed

Runs in any modern browser (deployed on **GitHub Pages**) and on **Linux**.

## Play

- **GitHub Pages:** open the Pages URL of this repository (repo → Settings → Pages,
  or the Environments section). The site is plain static files at the repo root, so
  "Deploy from a branch: `main` / `(root)`" works. `ci/deploy-pages.yml` contains a
  ready-made Actions workflow that runs the tests and deploys automatically — move it
  to `.github/workflows/deploy-pages.yml` to enable that.
- **Linux / locally:** serve the folder with any static server, e.g.
  ```bash
  python3 -m http.server 8080
  # then open http://localhost:8080
  ```
  or simply `npm run serve`.

## How to play

1. Choose 2–4 players; each slot can be a **human** (hot-seat) or a **CPU**.
   Tanks spawn at least a screen-fraction apart (½ screen for 2 players, ⅓ for 3, ¼ for 4).
2. On your turn: set the **angle** (0–180°), then **hold Space to charge** the shot —
   power swings up and down while held — and **release Space to fire** at the current
   power. (Mouse click fires immediately at the aimed power.)
3. Shots may take more than one turn to arrive. When a projectile spends its flight
   distance budget it parks in the air; turns pass normally, and it resumes when its
   owner fires, skips, or times out. A parked projectile is marked by a pulsing owner-color ring.
4. Explosions carve craters — bigger weapons dig bigger holes. Tanks always stay on
   the surface. A destroyed tank is eliminated for good — no respawns.

### Flight speed

A projectile may travel only the listed fraction of the 960px screen width per turn.
Once its budget is spent it remains parked (without moving during other players' turns).
It resumes with a fresh budget when its owner next acts—including a skip or timeout—and
continues across turns until it hits terrain or leaves the world. Shotgun pellets are
instant. Shield and skip are instant effects rather than traveling shots.

| Weapon | Flight per turn |
|---|---:|
| Shell | 35% of screen width |
| Grenade | 25% |
| Shotgun | Instant |
| Missile | 60% |
| Bunker Buster | 25% |
| Napalm | 25% |
| Shield | Instant |
| Skip Turn | Instant |

### Controls

| Input | Action |
|-------|--------|
| Mouse move | Aim at cursor (only the barrel direction is shown) |
| ← / → or mouse | Adjust angle 0–180° (0° = right, 90° = up, 180° = left — the tank turns around automatically past 90°) |
| Tab | Quick-flip to the mirrored angle (45° ↔ 135°) |
| ↑ / ↓ | Adjust power |
| Hold Space, release to fire (or click) | Charge shot — power depends on hold time |
| Q / E or 1–0 | Cycle / select weapon |
| B | Build mode — cycle buildable upgrade, click to place |
| M | Mute |
| Esc or ☰ MENU button | Back to main menu |

### Weapons

Shell (unlimited) · Skip (5) are available from the start.

### Weapon upgrades (build)

Grenade, Shotgun, Missile, Bunker Buster, Napalm and Shield must be **built** on the map before use.
Press **B** to enter build mode, then click a spot within 3× tank width of your tank (along the surface) to place the upgrade. Building uses your whole turn. The upgrade completes after its configured number of your turns; the weapon and its full ammo are then unlocked. Upgrades can be destroyed by any projectile, explosion or napalm flame that touches them — including your own shots. When the **last** complete upgrade of a weapon is destroyed, the weapon and all remaining ammo are lost. You can rebuild any number of times.

Edit build times, ammo and placement range in `js/config/weapons.config.js`. Upgrade sprites live in `assets/sprites/upgrade_<id>.png` (a drawn fallback is used if a PNG is missing).

## Development

- Pure game logic (`js/terrain.js`, `physics.js`, `weapons.js`, `game.js`, `ai.js`) is
  DOM-free and unit-tested with Node's built-in runner:
  ```bash
  npm test
  ```
- All graphics and sounds are generated procedurally at runtime — there are no binary assets.
- See [implementation.md](implementation.md) for the full design and workpackages.
