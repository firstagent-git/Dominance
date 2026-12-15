# Dominance

A modern, pixel-art, turn-based artillery game inspired by the DOS classic *Tank Wars*.
Up to **4 players** battle on a procedurally generated, destructible hilly landscape.
Every player has **3 lives** — the last tank force standing wins.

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
   the surface. A destroyed tank respawns until its 3 lives run out.

### Flight speed

A projectile may travel only the listed fraction of the 960px screen width per turn.
Once its budget is spent it remains parked (without moving during other players' turns).
It resumes with a fresh budget when its owner next acts—including a skip or timeout—and
continues across turns until it hits terrain or leaves the world. Shotgun pellets are
instant. Mines, teleport, shield, and skip are instant effects rather than traveling shots.

| Weapon | Flight per turn |
|---|---:|
| Shell | 35% of screen width |
| Grenade | 25% |
| Shotgun | Instant |
| Missile | 60% |
| Bunker Buster | 25% |
| Mine | Instant |
| Napalm | 25% |
| Teleport | Instant |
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
| M | Mute |
| Esc or ☰ MENU button | Back to main menu |

### Weapons

Shell (unlimited) · Grenade (5) · Shotgun (4) · Missile (3) · Bunker Buster (2) · Mine (3) · Napalm (2) · Teleport (2) · Shield (3) · Skip (5)

## Development

- Pure game logic (`js/terrain.js`, `physics.js`, `weapons.js`, `game.js`, `ai.js`) is
  DOM-free and unit-tested with Node's built-in runner:
  ```bash
  npm test
  ```
- All graphics and sounds are generated procedurally at runtime — there are no binary assets.
- See [implementation.md](implementation.md) for the full design and workpackages.
