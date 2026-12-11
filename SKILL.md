---
name: "physics-reel"
description: "Make satisfying physics-simulation Shorts in code: a double pendulum that welds every block it touches, a triangle that chips its corners on a ramp until it rolls like a wheel, a ball that speeds up with every line it breaks, claws that close all the way around the balls in their mouth and squeeze them flat, each crushed ball coming back as three until the hexagon overflows, four press plates that slam shut and open on balls in a round chamber (guess the final count), water filling a maze, drawn characters merging up to a final form, each with a hook line, a live counter, a climax and a clean ending. Sound is synthesized from the simulation's own events (collisions, welds, chips) and public-domain melodies written out note by note. Free and local: the physics runs at a fixed timestep with seeded randomness in headless Chromium, ffmpeg encodes 1080x1920 30 fps H.264 + AAC at -14 LUFS. Every look is a JSON preset. Use when the user asks for an oddly satisfying physics video, a simulation Short, a 'watch it until it ...' loop, or this physics-reel style."
argument-hint: "[preset name or idea] [seed]"
---

# physics-reel

You make 25-45 s vertical Shorts where a small physics simulation builds to a payoff: every block sticks until all are welded, every hard corner breaks until the shape is a wheel. The video is the simulation itself. There is no voice: the words on screen are a hook at the top (the question), a live counter, and a banner at the climax (the answer). The sound comes from the run: each weld, chip or hit triggers a synthesized sound, and the main events play the next note of a public-domain tune, so the tune emerges at the speed of the physics.

Everything runs through `bin/physics-reel.mjs` in this skill folder. Call it `PR="node <this skill dir>/bin/physics-reel.mjs"`. A look is one JSON file: the shipped ones are in `presets/`, your own can live anywhere.

## 0. Setup check
`$PR doctor` checks Node, ffmpeg, Playwright + Chromium, the fonts and whether the GPU is used. It prints the fix for anything missing.

## 1. Pick or make a look
- `$PR list` shows the presets. Each one has a `kind` (the simulation) and everything else is the look: palette, hook, counter, banner, tune, sounds and the sim settings.
- `$PR new pieces/my-look.json --from triangle-wheel` copies a preset. Change the hook text, colours, tune (`audio.melody.tune`) or physics (`sim`), keep the `kind`.
- Hook: two lines, small then big, under about 24 characters each. Ask a question the run answers ("HOW MANY CORNERS BREAK / BEFORE IT ROLLS?"). The banner answers it with `{n}` = the final count ("{n} SIDES LATER / IT'S A WHEEL!").

## 2. Plan the run (fast, no drawing)
- `$PR plan <preset>` prints the length, the climax time and the final count. `$PR plan <preset> --seeds 1-20` tries 20 seeds; pick one whose climax lands at 25-45 s and put it in the preset (`"seed"`).
- Same preset + same seed = the same video, frame for frame and sound for sound.
- `$PR tune <preset> --set sim.key=value` runs the sim in Node for quick tuning (prints the counter every 2 s). The browser run is the reference for the real video; numbers can differ slightly between the two.

## 3. Look, check, export
- `$PR still <preset> auto sheet.png` renders 8 frames (start, build-up, the climax and the end) on one sheet. Look at it. Fix overlaps of the sim with the hook or counter by moving `counter.y`, `hook.y` or the sim's screen position.
- `$PR check <preset>` must say `text: PASS` and `deterministic: true`. It flags text outside the Shorts safe zone (top 7.5%, bottom 20%, the button column on the right of the lower half) and overlaps, and re-runs the whole sim in a fresh page to compare every event and three frames.
- `$PR export <preset> out.mp4` renders 1080x1920 at 30 fps (two workers by default), synthesizes the audio from the run's events, normalises to -14 LUFS (two-pass loudnorm, true peak -1.5 dB) and runs `verify` (H.264, yuv420p, AAC 48 kHz, 30 fps, loudness). On a laptop iGPU it takes 19-25 ms a frame: a 37 s Short exports in about 40 s.
- You can't hear the mix. Say so and ask the user to listen once.

## 4. Deliver
Give the MP4 path, the climax time and final count, the tune used, and a still sheet. Never post anywhere without the user's go-ahead.

## Kinds (simulations)
- **pendulum-weld**: a double pendulum (two rigid bodies, Lagrange equations, RK4 at 240 Hz) swings through floating blocks. A block it touches welds on where it hit: mass and inertia are added to that arm and the generalised momentum is kept, then an energy keeper holds the energy per unit mass so the swing stays lively. Blocks float in over time (`visible`, `spawnEvery`) and drift inward if they wait too long, so the run always ends. Climax: the last block. Counter: blocks welded. Main event `weld` (fields `n`, `v` = contact speed, `x`).
- **triangle-wheel**: a polygon tumbles down an endless ramp (one rigid body with exact polygon mass and inertia against a half-plane, sequential impulses with restitution and friction at 300 Hz). A corner that arrives hard enough for how sharp it is (relative to the average corner) breaks off: the corner is cut, the chip flies, the shape settles a little toward round (`relax`). The run follows an exponential side-count curve that reaches `maxSides` at `climaxAt`, but every break happens on a real impact. Climax: `maxSides`. Counter: sides. Events `hit` (`u` = impact speed), `chip` (`n`, `u`, `size`).

- **speed-lines**: a ball runs a long serpentine track packed with stacks of thin lines. Speed = `v0 + accel x lines`, so the count grows exponentially inside a stack; `stacks` (sizes) and `gap` shape the timeline. It bounces between the walls at `angle`, the camera zooms out with speed (`zoomK`, `zoomMin`), and after the last line it smashes the end wall (climax) and the camera pulls back over the whole track. Events `line` (`n`, `v`), `wall`. Curve `speed`.
- **hex-jaws**: verlet balls in a hexagon with flat side walls (`hexRadius`, `ball`). A claw sits on each side wall: two L-shaped arms (`arm` = bar length as a fraction of the centre-to-wall distance, `armWidth`) on a gear (`hub`). A bite: the claw swings in from behind its wall (`rest` degrees open), closes into a square around whatever is in its mouth, then keeps turning until the square is flat (`crushTo` degrees past closed); the balls caught inside are pressed flat, and each comes back as `spawn` balls of the next colour, thrown at the other claw (the first `homeCore` of them steer for its mouth). The claws take turns: pops start `firstPop` s in, `interval` s apart, shrinking by `speedUp` per bite down to `minInterval`. At `burstAt` balls the walls fly off and each ball pops into `burstSplit` more (climax). The timetable is fixed, so every seed has the same climax time; seeds change the scatter. Events `bite` (the claw closes, `got` = balls caught), `crush` (`n`, `got`, `gen`), `tap` (wall hits). Curve `count`.

- **quad-press**: verlet balls in a round chamber (`ringRadius`, `ball`) with four press plates, each a quarter disc of radius `plate` x ringRadius that slides along its axis. Open = the plates touch the wall and leave an X gap; shut = they meet in the middle with a ring of space around them. Each cycle: shut (slams in over `closeTime`), hold (`holdTime`), open (slams out over `openTime`). Balls still in the seams when they are `capture` radii wide are caught, pressed flat and popped into `spawn` balls of the next colour, thrown out of the seam ends (`throwOut`, `spread`); balls in front of a plate when the gap to the wall is `capture` diameters thick are pressed against the wall and popped into the opening X (`throwIn`, `spreadIn`). `pull` draws free balls toward the middle between presses. Cycles start at `firstClose`, every `interval` s, x `speedUp` per cycle down to `minInterval`. At `burstAt` balls the wall breaks, the plates fly off and each ball pops into `burstSplit` more (climax). Hook idea: 'GUESS THE FINAL COUNT'. Events `bite` (`got`, `side` shut/open), `crush`, `tap`. Curve `count`.
- **piston-cross**: verlet balls in a round chamber with four pistons (a head plus a rod) on the walls at 0, 90, 180 and 270 degrees. They strike in pairs on a timetable that speeds up: left/right slam in and meet, pull back, then up/down. A ball still between the two heads when they start to close (`captureAt` x ringRadius from the centre) is pressed flat and comes back as `spawn` balls of the next colour, squirted out of the ends of the heads. A soft `pull` draws balls back to the middle between strikes. At `burstAt` the wall gives way and the pistons spin off. Tuning: `ball`, `headLength`, `interval`/`speedUp`/`minInterval`, `pull`, `captureAt`, `burstAt`.
- **flood-climb**: a race, not a count. Four round climbers (`names`, palette `climbers`) start on a wide floor and hop up a staircase of `steps` steps; each picks a spot on the next step from its own seeded stream and jumps there with a small aim error (`aimError`), so some jumps fall short. Rams punch out of the risers on their own beats (`ramEvery`, `ramReach`, `ramKick`) and knock climbers back. The water rises the whole time (`waterSpeed` + `waterAccel` x t); a climber it reaches is out (the counter shows how many are still in). The first to touch the flag wins and the banner can use `{winner}`. Pick a seed with `plan --seeds` where the climax lands 20-40 s in.
- **maze-flood**: a seeded maze in a `shape` (`diamond`, `hourglass`, `circle`; `cols` x `rows` cells, `sub` water cells per block). A funnel pours; each unit falls, runs to the nearest drop, and on a pool goes to the lowest open cell touching it. The whole pour is computed first, then shown over `fillTime` seconds (the counter is the percent full, `"format": "percent"`). Climax: full; then the gate opens and it drains over `drainTime`. Event `drip` (a new level is reached). Curve `flow` (for the water sound).
- **merge-drop**: verlet circles in a round flask with a neck. Drops every `dropEvery` s with sizes picked by `dropWeights`; two of the same size merge into the next of `levels` forms (radius `r0` x `grow`^level). Climax: the final form (it wears a crown). It's a game of chance: run `plan --seeds 1-20` and keep a seed whose final form lands at 25-40 s. Events `merge` (`level`), `drop`.

The 3D ball-grid wave is on the roadmap (see README). A new kind is a file in `engine/sims/` that exports `create({ preset, W, H, fps })` returning `{ t, count, countAt, climax, events, curves, step(), draw(ctx, info), checksum() }`; read `pendulum-weld.js` first.

## Preset reference
- Top level: `name`, `kind`, `about`, `seed`, `fps` (30), `maxDuration` (hard stop), `tail` (seconds after the climax, 4-5).
- `background`: `stops` (top to bottom colours), `glow`, `glowAt` [x, y], `glowSize`, `glowAlpha`, `vignette`, `dots`, `dotAlpha`, `grid` { size, alpha }.
- `bloom`: { `strength` 0-1, `radius` }. Neon looks 0.6-0.9, solid looks 0-0.3.
- `hook`: `lines` [small, big], `colors`, `sizes` (px at 1080 wide), `y` (top of the first line, fraction of the height).
- `counter`: `label` (may use `{n}`), `y` (baseline, fraction), `size`, `labelSize`, `color`, `labelColor`, `glow`, `climaxColor`, `format` ("int" or "percent").
- `end`: `banner` [small, big] with `{n}`, `colors`, `sizes`, `delay`, `fadeOut`.
- `palette`: colours used by the kind (see the preset files).
- `audio.melody`: `tune` (below), `on` (event type: one note per event) or `follow` (a curve name: continuous playback whose tempo follows it, with `followRef`, `followPow`, `maxTempo`), `instrument` (`bell`, `glock`, `marimba`, `pluck`, `bass`), `transpose` (semitones), `gain` (dB), `velFrom` + `velRef` (loudness from an event field), `max` (notes per second), `harmony` (second pass adds the lower octave).
- `audio.sfx`: list of { `on`, `sound` (`tick`, `pop`, `thud`, `crunch`, `chip`, `splash`), `pitch` Hz, `vary`, `gain`, `max` per second, `velFrom`, `velRef`, `scale` + `base` (walk a musical scale) }.
- `audio.beds`: { `type`: `pad` (`notes` MIDI) or `whoosh` / `rumble` / `water` (noise that follows `curve` / `ref`) , `gain` }.
- `audio.climax`: a riser into the climax, a low boom and a bright chord in the tune's key ({ `gain`, `rise` }).
- Tunes (`tools/melodies.mjs`, all public domain, written out by hand): `jingle-bells` (Pierpont, 1857), `deck-the-halls` (traditional Welsh), `mountain-king` (Grieg, 1875), `entertainer` (Joplin, 1902), `ode-to-joy` (Beethoven, 1824), `turkish-march` (Mozart, 1783), `twinkle` (traditional French, 1761), `greensleeves` (traditional English), `canon` (Pachelbel). Add only tunes whose composer died more than 100 years ago, or traditional tunes. Never modern songs, film, TV, game or anime themes.

## Gotchas
- Determinism: sims use the seeded `RNG` from `engine/core/rng.js` and a fixed substep. Never `Math.random()`, the clock or anything that depends on frame timing. Effects (sparks, chips) use their own forked stream so they don't change the physics. `check` catches a broken run.
- The physics runs once to plan the video (length, climax, sound events), then again while drawing. A still at 30 s simulates the first 30 s first; that is fast (under 0.2 s for the shipped kinds).
- 9:16 only for now. Layout values are fractions of the frame; keep the sim between the hook (top ~19%) and the counter, and everything above the bottom 20%.
- The counter uses fixed-width digits so it doesn't jitter. Keep labels short (one word).
