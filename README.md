# Tank Battle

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
2. On your turn: set **angle** and **power**, pick a **weapon**, then fire.
3. Explosions carve the terrain; tanks fall and can fall out of the world. A destroyed
   tank respawns until its 3 lives run out.

### Controls

| Input | Action |
|-------|--------|
| Mouse move | Aim at cursor |
| ← / → or mouse | Adjust angle |
| ↑ / ↓ | Adjust power |
| Q / E or 1–0 | Cycle / select weapon |
| Space or click | Fire |
| M | Mute |

### Weapons

Shell · Grenade (bouncy) · Shotgun · Missile · Bunker Buster · Mine · Napalm · Teleport · Shield · Skip

## Development

- Pure game logic (`js/terrain.js`, `physics.js`, `weapons.js`, `game.js`, `ai.js`) is
  DOM-free and unit-tested with Node's built-in runner:
  ```bash
  npm test
  ```
- All graphics and sounds are generated procedurally at runtime — there are no binary assets.
- See [implementation.md](implementation.md) for the full design and workpackages.
