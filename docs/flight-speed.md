# Projectile flight speed

Traveling weapons have a per-turn flight budget measured as a fraction of the 960px
screen width (`state.width` in game logic). When a projectile spends that budget before
impact, it parks at its current position and the turn ends once all active projectiles
are parked or resolved. Parked projectiles do not move on other players' turns. They
resume with a fresh budget when their owner fires, skips, or times out; projectiles whose
owners are eliminated resume at the start of the next turn. Flights may therefore span
multiple turns. A pulsing ring in the owner's color identifies a parked projectile.

| Weapon | Flight per turn | Budget at 960px |
|---|---:|---:|
| Shell | 35% | 336px |
| Grenade | 25% | 240px |
| Shotgun pellets | Instant | Unlimited |
| Missile | 60% | 576px |
| Bunker Buster | 25% | 240px |
| Mine | Instant | Unlimited (placed instantly) |
| Napalm | 25% | 240px |
| Teleport | Instant | Unlimited (effect is instant) |
| Shield | Instant | Unlimited (effect is instant) |
| Skip Turn | Instant | Unlimited (effect is immediate) |

"Instant" denotes no travel-distance cap; each shotgun pellet still follows its normal
physics until impact.
