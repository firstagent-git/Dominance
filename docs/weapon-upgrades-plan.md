# Implementation Plan: Weapon Upgrades (WP9)

Status: **plan only, nothing is implemented yet.**

Parts of this plan that touch `game.js`, `render.js`, `ai.js`, `physics.js`, `main.js`, `input.js` and `sprites.js` are based on the file layout and on `weapons.js`. Details are confirmed when implementation starts.

## 1. Target behaviour

| Topic | Rule |
|---|---|
| Start loadout | Each player has only the **Shell** (unlimited ammo). **Skip Turn** stays free. |
| Buildable upgrades | Grenade, Shotgun, Missile, Bunker Buster, Napalm and **Shield**. |
| Building | Choosing "Build X" uses the player's whole turn (no shooting). Each upgrade has a fixed `buildTurns` value (1-4) in the config. |
| One build per turn | A player can start only one build per turn. The number of upgrades a player can build over the game is unlimited. Several builds can be running at the same time (one started per turn). |
| Placement time | At the **start** of the building. An "under construction" marker appears at once. |
| Placement range | Within **3 x tank width** of the tank, measured **along the planet surface**, left or right. The spot must be on solid ground and must not overlap a tank or another upgrade. |
| Completion | The countdown goes down by 1 at the start of each of the owner's turns. At 0 the upgrade is complete and the weapon is unlocked. |
| Ammo on completion | The full config ammo is **added on top** of the remaining ammo. The Shell stays unlimited. |
| Using the weapon | Same as now: weapon selection, ammo, firing. The upgrade stays on the field. |
| Destruction | Any projectile hit or explosion touching the upgrade destroys it, including the owner's own shots. It has no hit points. Napalm destroys it only when the flames **touch** it. |
| Weapon loss | If one of several complete upgrades of the same weapon is destroyed, the player **keeps** the weapon and ammo while at least one complete upgrade of it still stands. When the **last** complete upgrade of a weapon is destroyed, the weapon and all remaining ammo are lost. |
| Upgrade under construction destroyed | The build is cancelled. Ammo and unlocked weapons are not affected. |
| Rebuilding | Allowed any number of times. After the weapon was lost, a new build unlocks it again with the config ammo. |
| Tank moves / ground changes | The upgrade stays where it is. It is **not** destroyed by a fall or by terrain changes. |
| Tank destroyed | The player loses (as now). The player's upgrades are removed. |
| Size on the map | About 30% of the tank width. |

## 2. File layout (new and changed)

| File | Change |
|---|---|
| `js/config/weapons.config.js` | **New.** All weapon and upgrade settings, editable by humans. |
| `js/weapons.js` | Reads the roster from the config. Firing logic stays here. |
| `js/upgrades.js` | **New.** Pure module (no DOM): placement rules, build countdown, hit tests, destruction. |
| `js/game.js` | Player state, `build` action, turn handling, destruction hooks. |
| `js/physics.js` | Hit detection of projectiles, explosions and fire against upgrades. |
| `js/render.js` | Draws upgrades, construction markers and the placement preview. |
| `js/sprites.js` | Loads the upgrade PNGs, with a drawn fallback. |
| `js/input.js`, `js/main.js`, `index.html`, `css/` | Build menu, placement by mouse/keys, HUD. |
| `js/ai.js` | CPU rule for building and placing. |
| `js/audio.js` | Sounds for build start, completion and destruction. |
| `assets/sprites/upgrade_<id>.png` | One PNG per buildable weapon (see section 5). |
| `tests/` | New and updated tests (section 6). |
| `implementation.md`, `README.md` | Documentation (section 7). |

## 3. Changes per file

### 3.1 Config: `js/config/weapons.config.js`

Plain JS module (works without a build step and allows comments). Example structure:

```js
// Weapon and upgrade settings. Edit the numbers here to rebalance the game.
export const WEAPON_CONFIG = [
  { id: 'shell', name: 'Shell', ammo: Infinity, power: 1.0, flightSpeed: 0.35,
    desc: 'Standard explosive shell (unlimited)',
    startsUnlocked: true, buildable: false },
  { id: 'grenade', name: 'Grenade', ammo: 5, power: 0.85, flightSpeed: 0.25,
    desc: 'Bounces before exploding',
    startsUnlocked: false, buildable: true, buildTurns: 2, sprite: 'upgrade_grenade.png' },
  // shotgun, missile, bunker, napalm, shield ...
  { id: 'skip', name: 'Skip Turn', ammo: 5, power: 0, flightSpeed: null,
    desc: 'Pass', startsUnlocked: true, buildable: false },
];

// Global upgrade settings
export const UPGRADE_CONFIG = {
  placementRangeTanks: 3,   // placement range in tank widths
  spriteScaleOfTank: 0.30,  // upgrade size relative to the tank width
  hitRadiusPx: null,        // null = derive from the sprite size
};
```

- All values currently in `WEAPONS` move here unchanged (ammo, power, flightSpeed, desc).
- `buildTurns` is fixed per weapon (1-4). A start proposal: grenade 1, shotgun 2, missile 3, napalm 3, bunker 4, shield 2. It is a balancing value and can be changed by the owner.
- Validation at startup: `buildTurns` is an integer from 1 to 4, ids are unique, and every buildable weapon has a sprite name. A wrong value gives a clear error message.
- The firing parameters (radius, maxDamage, bounces and so on) are currently hard-coded in `fireWeapon`. They can optionally move to the config in a later step. This is not required for WP9.

### 3.2 `js/weapons.js`

- `WEAPONS` is built from `WEAPON_CONFIG`. The exported names (`WEAPONS`, `getWeapon`, `fireWeapon`, ...) stay the same, so other modules keep working.
- The firing logic is unchanged.

### 3.3 `js/upgrades.js` (new, pure module)

- Upgrade object: `{ id, weapon, owner, x, y, remainingTurns, complete }`.
- `canPlace(...)`: checks the surface distance (at most `placementRangeTanks` x tank width from the tank), solid ground, and no overlap with tanks or other upgrades.
- `startBuild(player, weaponId, x, y)`: creates an upgrade with `remainingTurns = buildTurns`. Not allowed if the weapon is not buildable or the player already built this turn.
- `tickBuilds(player)`: called at the start of the owner's turn. It reduces `remainingTurns`. At 0 it sets `complete = true`, unlocks the weapon and **adds** the config ammo to the current ammo.
- `hitTest(upgrades, point/segment/circle)`: hit test for projectiles, blast circles and fire particles. Napalm uses the fire particle position with a small touch radius and no extra blast radius.
- `destroyUpgrade(upgrade)`: removes the upgrade. If it was complete and no other complete upgrade of the same weapon remains, the weapon is locked and its ammo set to 0. If it was under construction, only the build is removed.
- The number of complete upgrades per weapon is derived from the upgrade list and not stored separately, so the two cannot get out of sync.

### 3.4 `js/game.js`

- Player state: `unlocked` (set of weapon ids), `ammo` (as now) and `upgrades` (list). Start: only the Shell and Skip Turn are unlocked.
- New action `build`: choose the weapon, choose the placement, call `startBuild`, then end the turn. It cannot be combined with a shot in the same turn.
- Turn start: call `tickBuilds` for the current player and show a message when an upgrade is completed.
- Weapon choice only offers unlocked weapons with ammo left.
- When a tank is destroyed: the player loses, and its upgrades are removed.
- Tank movement and terrain changes do not move or destroy upgrades.

### 3.5 `js/physics.js`

- Projectiles are tested against upgrades during flight. A hit destroys the upgrade, and the projectile explodes as it does on a normal hit.
- Explosions: every upgrade inside the blast radius is destroyed.
- Napalm: only fire that touches the upgrade destroys it.
- Ownership does not matter. The owner's own shots also destroy upgrades.
- Terrain changes must not trigger a fall check for upgrades.

### 3.6 `js/render.js` and `js/sprites.js`

- Upgrades are drawn with a sprite of about 30% of the tank width.
- Under construction: the sprite is shown semi-transparent with the number of remaining turns.
- Placement preview: the allowed range is highlighted, and a ghost sprite follows the mouse, red when the spot is not valid.
- `sprites.js` loads `assets/sprites/upgrade_<id>.png`. If the file is missing or fails to load, a drawn fallback (a small box with a letter) is used.
- All sprite sizes are derived from the tank width, so a change of the tank size scales the upgrades too.

### 3.7 UI (`input.js`, `main.js`, `index.html`, `css/`)

- The weapon menu shows two groups: **Fire** (unlocked weapons) and **Build** (buildable weapons, with `buildTurns` and the ammo they give).
- After "Build X", the player clicks the placement spot within the highlighted range. Escape cancels without using the turn.
- The HUD shows running builds with their remaining turns.
- When the last upgrade of a weapon is destroyed, a message such as "Grenade upgrade lost" is shown with a sound.

### 3.8 `js/ai.js`

- Simple rule for the CPU: build when no enemy is in good range, otherwise shoot.
- Choice of the weapon to build: the one not yet unlocked with the lowest build time, or a missing one when ammo is 0.
- Placement: on the side away from the enemies, inside the allowed range, on valid ground.

## 4. Decided rules

All questions were answered by the owner:

| # | Topic | Decision |
|---|---|---|
| 1 | Shield / Skip Turn | Shield must be built, Skip Turn is free |
| 2 | Ammo on completion | Full config ammo, added on top of the remaining ammo |
| 3 | Same upgrade several times | Allowed, unlimited number, one build per turn |
| 4 | Build time | Fixed per weapon, set in `weapons.config.js` |
| 5 | Building | Uses the whole turn |
| 6 | Tank or upgrade destroyed | Tank destroyed means the player loses. A hit upgrade is destroyed. |
| 7 | Placement time | At the start of the building |
| 8 | Range | 3 x tank width along the surface |
| 9 | Hit rules | No hit points, own shots also destroy, napalm only on touch |
| 10 | Weapon loss | The weapon is lost only when the last complete upgrade of it is destroyed |
| 11 | Tank moves or falls | The upgrade stays and takes no fall damage |
| 12 | CPU | Simple rule: build when no enemy is in good range |
| 13 | Config | `js/config/weapons.config.js` |
| 14 | Sprites | `assets/sprites/upgrade_<id>.png`, copied from `upgrade_dummy.png` |

## 5. Sprites (to be created at implementation time, not now)

- The owner provides `upgrade_dummy.png`.
- At implementation time, this file is copied once per buildable weapon, so the owner can replace each copy with the real PNG without any code change:
  - `assets/sprites/upgrade_grenade.png`
  - `assets/sprites/upgrade_shotgun.png`
  - `assets/sprites/upgrade_missile.png`
  - `assets/sprites/upgrade_bunker.png`
  - `assets/sprites/upgrade_napalm.png`
  - `assets/sprites/upgrade_shield.png`
- The size on the map is set by code (`spriteScaleOfTank`, about 30% of the tank width), not by the PNG size. Real PNGs can therefore have any resolution, ideally square with a transparent background.
- The file names come from the `sprite` field in the config.
- If a PNG is missing, the drawn fallback is used, so the game never breaks.

## 6. Tests

- Config: validation of `buildTurns`, unique ids, and that the exported roster matches today's values.
- Start state: only the Shell and Skip Turn are unlocked.
- Build: the build uses the turn, only one build per turn, and the countdown runs at the start of the owner's turn.
- Completion: the weapon is unlocked and the ammo is **added** (for example grenade 3 left + 5 = 8).
- Placement: the range along the surface, solid ground only, no overlap with tanks or upgrades.
- Hits: projectile hit, blast and own shot destroy an upgrade. Napalm next to the upgrade does not, napalm touching it does.
- Two complete upgrades of one weapon: destroying one keeps the weapon and ammo, destroying the second removes the weapon and sets the ammo to 0.
- Destroying an upgrade under construction does not change the ammo.
- Rebuild after losing the weapon: the weapon is unlocked with the config ammo.
- The tank moves or the ground is blown away: the upgrade stays.
- Tank destroyed: the player loses and the upgrades are removed.
- CPU: builds when no enemy is in range and places inside the range.
- Existing tests that assume all weapons are available at the start are updated.

## 7. Documentation

- `implementation.md`: add the WP9 row, `js/upgrades.js` and `js/config/weapons.config.js` in the file layout, and Definition of Done items for the new rules.
- `README.md`: a section "Weapon upgrades" with the rules, the config file, how to change build times and how to swap the sprites.

## 8. Order of work

1. Create the config file and refactor `weapons.js` to read from it. All existing tests must still pass.
2. Add `upgrades.js` with its tests (placement, countdown, destruction).
3. Add player state and the `build` action in `game.js`. Restrict weapons to the unlocked ones and update the existing tests.
4. Add hit detection in `physics.js`.
5. Add the sprite copies and the rendering, including the placement preview.
6. Add the UI (menu, build key, HUD) and the sounds.
7. Add the CPU rule.
8. Update the docs, then do a balancing pass on `buildTurns` and run the full tests.

Each step can be its own commit in one feature branch and one pull request.
