# Sprites

PNG sprites for moveable objects. Generate them with `node tools/gen-sprites.mjs` (Node 18+), or drop in your own files with the exact sizes below. All PNGs are 32-bit RGBA with a transparent background.

| File | Size (W x H px) | Description |
|---|---|---|
| `tank_body.png` | 26 x 18 | Turret + hull, grey template facing right (recoloured per player; use only #464646, #808080, #adadad) |
| `tank_steel.png` | 26 x 18 | Barrel + tracks, fixed colours |
| `proj_shell.png` | 4 x 4 | Normal shell |
| `proj_napalm.png` | 4 x 4 | Napalm shell |
| `proj_missile.png` | 7 x 4 | Missile with exhaust flame |
| `fire_0.png` | 10 x 12 | Napalm fire, frame 1 (bottom-anchored) |
| `fire_1.png` | 10 x 12 | Napalm fire, frame 2 |
| `fire_2.png` | 10 x 12 | Napalm fire, frame 3 |
| `mine.png` | 8 x 9 | Mine, unarmed (bottom-anchored) |
| `mine_armed.png` | 8 x 9 | Mine, armed |
| `mine_armed_blink.png` | 8 x 9 | Armed mine, warning light on |
