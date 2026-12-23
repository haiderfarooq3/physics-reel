# physics-reel

Oddly satisfying physics Shorts, made entirely in code. A double pendulum that welds on every block it touches. A triangle that chips its corners on a ramp until it rolls like a wheel. A ball that gets faster with every line it breaks. Two claws that close all the way around the balls in their mouth and squeeze them flat, and every crushed ball comes back as three, until the hexagon bursts. Water that finds its own way down a maze. Drawn little characters that merge up to a final form. Each video asks a question at the top, counts live, hits a climax around the 30 second mark and ends clean.

It's a free Claude Code skill. No paid APIs, no API keys, no stock footage, no samples, no recorded music. The physics is written for this project and runs at a fixed timestep with seeded randomness, so the same preset and seed always give the same video. The sound is synthesized from the simulation's own events, and the main events play the next note of a public-domain tune written out by hand, so the melody comes out at the speed of the physics.

![frames from the six presets: the build-up on top, the payoff below](docs/strip.jpg)

A 20 second clip of all six presets is in [docs/demo.mp4](docs/demo.mp4).

Demo Shorts: [pendulum-weld](https://youtube.com/shorts/zIBuFKERNY8) (public from December 5, 2026), [triangle-wheel](https://youtube.com/shorts/b1vU0fVqcNo) (December 6), [speed-lines](https://youtube.com/shorts/n4cR5WGysfM) (December 7), [maze-flood](https://youtube.com/shorts/ohU-crHSxCY) (December 8), [merge-drop](https://youtube.com/shorts/8i8THGK31JI) (December 9), [hex-jaws](https://youtube.com/shorts/3Erg7aIekmE) (December 10), [quad-press](https://youtube.com/shorts/hNTxS_11Jh8) (December 13), [wreck-split](https://youtube.com/shorts/9NRYyvPyrCc) (December 15), [fill-split](https://youtube.com/shorts/nQqUIJ_5hb0) (December 19), [ring-escape](https://youtube.com/shorts/8L8HpBcAMuA) (December 22), [poly-pi](https://youtube.com/shorts/vMZpWmRqPG4) (December 23), [land-grab](https://youtube.com/shorts/n9UDfQ6uvic) (December 23), [ring-tune](https://youtube.com/shorts/iyC7QSgDxTM) (December 23), [box-race](https://youtube.com/shorts/MSOGI6_CcOE) (December 24) and [escape-double](https://youtube.com/shorts/wUGR8SBly6c) (December 24, 2026).

Write-up: https://haiderfarooq.dev/blog/physics-reel-satisfying-physics-shorts-in-code

## Presets

| preset | what happens | counter | climax | tune |
|-|-|-|-|-|
| `pendulum-weld` | A double pendulum swings through floating blocks. Every block it touches welds on where it hit and makes that arm heavier. | blocks welded | the last of 102 blocks | Jingle Bells, one note per weld |
| `triangle-wheel` | A triangle tumbles down an endless ramp. Every sharp corner that slams into it chips off, until the shape rolls like a wheel. | sides | 360 sides | Deck the Halls, one note per chip |
| `speed-lines` | A ball runs down a long winding track packed with thin lines. Every line it breaks makes it faster, until it smashes the end wall and the camera pulls back over the whole track. | lines broken | 10,000 lines | The Entertainer, tempo follows the speed |
| `hex-jaws` | A claw on each side wall swings in, closes all the way around the balls in its mouth and squeezes them flat. Every crushed ball comes back as three, thrown at the other claw, until the hexagon bursts. | balls | the overflow | In the Hall of the Mountain King, tempo follows the count |
| `quad-press` | Four steel plates in a round chamber slide out to the wall and slam back together. Every ball caught in a seam or pressed against the wall comes back as three of a new colour, until the chamber bursts. Guess the final count. | balls | the burst | Rondo alla Turca, tempo follows the count |
| `piston-cross` | Four pistons on the walls of a round chamber strike in pairs. Every ball caught between two heads is pressed flat and comes back as two of a new colour, until the chamber bursts. Guess the final count. | balls | the burst | The Entertainer, tempo follows the count |
| `flood-climb` | Four climbers race up a staircase while rams punch out of the risers and the water rises behind them. Pick a colour; first to the flag wins. | climbers still in | the win | Ode to Joy |
| `maze-flood` | A funnel pours water into a diamond-shaped maze. It falls, spreads and fills every dead end from the bottom up, then the gate opens and it drains. Calm. | percent full | full to the top | Pachelbel's Canon, slow, with water sounds |
| `merge-drop` | Little characters with drawn faces drop into a round flask. Two of the same size merge into the next, bigger one, up to a crowned final form. | merges | the final form | Rondo alla Turca, one note per merge |
| `flag-merge` | The merge-drop flask with country flags. The levels are a ranking (here men's World Cup titles after the 2026 final): two of the same flag merge into the next country up, a ladder under the flask shows each country's number (a '?' until it first shows up), and the top flag ends alone with a crown. Which country wins? | the ladder | the top country | Ode to Joy, one note per merge |
| `club-merge` | The same flask with football club balls: each club's colours drawn in code as a shirt pattern (stripes, hoops, a band) with its name on the ball, no crests or logos. The levels are a ranking (here European Cup and Champions League titles after the 2026 final), with the ladder under the flask. Which club wins? | the ladder | the top club | Deck the Halls, one note per merge |
| `wreck-split` | A wrecking ball on a chain swings through a steel bowl under a girder. Every ball it hits hard splits in two and takes the next colour, so the pile grows until it spills over the sides and the bowl cracks open. Will the bowl hold? | balls | the bowl cracks | In the Hall of the Mountain King, tempo follows the count |
| `fill-split` | Four balls bounce in four boxes and grow a little on every bounce. When they fill their boxes, every box splits in four and a small new ball starts in each quarter: 4, 16, 64, 256, 1,024. Neighbouring boxes are mirror images, like a kaleidoscope, so all the balls bounce at once; at the end a colour wave rolls out in square rings. | balls | every box full | In the Hall of the Mountain King, one note per bounce |
| `ring-escape` | A ball bounces inside 16 spinning rings, each with one gap, and neighbouring rings turn opposite ways. When the ball slips through the gap of the ring it is in, that ring shatters and the next one out becomes the wall. Gravity pulls it down and every bounce gives back its height, so it never dies down. After the escape the rings build back from the middle out, so the Short loops. How many bounces to get out? | bounces | the last ring breaks | Jingle Bells, one note per bounce |
| `escape-double` | Balls bounce inside a spinning ring with one gap. Every ball that gets out falls away and two new balls pop out of the centre, so each escape adds a ball and the ring fills faster and faster. When it is full the gap seals and the full ring holds for a second, then it shatters, everything rains out and the ring builds back around one ball, so the Short loops. How many balls fill it? | balls in the ring | the ring is full | Pachelbel's Canon, one note per escape |
| `poly-pi` | A ball bounces inside a triangle and every bounce adds a side: 4, 5, 6, all the way to 96. The number under it is the distance around the shape divided by the width of the circle it sits in, measured from the drawing. It jumps at first, then slows to a crawl just under pi. Archimedes stopped at 96 sides too. | around ÷ across | 96 sides, 3.141 | In the Hall of the Mountain King, one note per bounce |
| `land-grab` | Six colours split a hexagon board of 397 tiles, one ball each. A ball takes the tiles it hits, and more land makes it bigger. Every 5 seconds the colour with the fewest tiles is out and its land is free. The rim of the board is the clock. The last colour standing takes the board, then everybody goes home and it starts again. Pick a colour. | tiles per colour | the fifth whistle, 25 s | the Can-Can, tempo follows the balls |
| `ring-tune` | A ball bounces round the inside of a ring. Every hit plays the next note of a tune and makes the ring about 1% smaller, so the tune speeds up on its own, from 4 notes a second until you know it. The path paints a hexagon whirl from the outside in. At 180 hits a second the ring pops, the camera pulls back and the ball was a bumblebee all along. How fast can you name the song? | hits a second | 180 a second, as fast as a bumblebee's wings | Flight of the Bumblebee, one note per hit |
| `box-race` | The same ball starts in four boxes, in the same spot and at the same angle, and every box has its own rule: each bounce makes the ball bigger, adds a ball, moves the wall in, or lays another stripe of paint. The number over a box is the part of it that is covered. Paint leads and gets stuck at 99%, the growing ball is last for 22 seconds and then takes off. Which box fills first? | % full, per box | the first full box, 22.6 s | In the Hall of the Mountain King, tempo follows the race |
| `flag-ring` | 48 country flags bounce inside a turning ring with one gap. Whoever slips through is out, and its flag goes dark on the board under the ring. The fewer are left, the bigger they get. The last flag in the ring wins a crown. Pure chance: every flag has the same ball. | flags left, in the ring | the last but one goes out, 37.3 s | Rondo alla Turca, a note per hit on the ring |
| `flag-race` | 16 country flags race down one long track: pegs, ramps, a long way and a short way, a gate that opens when 8 balls are waiting, seesaws, spinning bars, a squeeze and bumpers. The camera follows the front group and a strip shows the first five. The first one over the line gets a crown. Pure chance: every flag has the same ball. | places 1 to 5 | the first ball crosses the line, 33.4 s | the Can-Can, a note when a ball hits something |
| `butterfly` | 1,000 balls that look like one. They are dropped from the same spot in a circle, all of them inside 1/100 of a pixel, and bounce off the wall without losing speed. After 5 seconds the ball stretches into a rainbow line, the line folds, and soon they are everywhere. Then time stops and runs backwards until they are one ball again, so the Short loops. When did you notice? | balls you can see | one ball again, 21.1 s | no tune: a marimba note per hit, pitched by the place in the row, so one ball plays one note and a thousand sound like rain |
| `planet-drop` | The same ball is dropped from 100 metres on nine worlds and a hidden one at the same moment, in real time and with no air. Each landing shows its time, worked out from that world's gravity (NASA). The ball in the last lane doesn't seem to move: under the "?" is comet 67P, where it needs about 17 minutes. Then everything runs back to 0.0. | a running clock, a time per world | Pluto's ball lands, 18.0 s | Twinkle, Twinkle, Little Star, then one note a second |
| `sort-race` | Four boxes, the same 96 shuffled bars, four ways to sort them: bubble, quick, merge and heap sort. All four do 120 steps a second and every step is counted: comparing two bars is one step, moving one bar is one step. Two of them finish almost together, and one is still going when the others are done, so its clock runs 20 times as fast. Which one sorts first? | steps, per box | the first box is sorted, 10.1 s | no tune: the notes are bars being touched, the taller the higher |
| `world-jars` | Everybody on Earth as 100 balls. They start as a turning Earth, pour into six glass jars, one per UN region, and hop when the shares change: 1950, today, and the UN's projection for 2100. Each ball is 1 in 100 people alive that year, and lines on the glass show where a pile stood before. | a number per jar, the year | the UN's projection reaches 2100, 22.4 s | Canon in D, a note per jar when a ball lands |

Every look is a JSON file in `presets/`: palette, hook text, counter, banner, tune, sounds and the physics settings. Copy one, change it, and you have a new video. More simulations are on the way (see Roadmap).

## What you get

- 1080x1920 at 30 fps, H.264 (yuv420p) + AAC 48 kHz, normalised to -14 LUFS with a two-pass loudnorm. One `check` command on the finished file gives PASS or FAIL: size, frame rate, length, black or frozen frames, loudness, true peak, clicks, text inside the safe zone, sources for rankings, no gambling, betting or crypto words in the preset or the post texts, plus a contact sheet of stills
- A hook line at the top, a live counter with fixed-width digits (no jitter) and a payoff banner at the climax, all inside the Shorts safe zone
- Deterministic runs: fixed timestep, seeded random streams, a `check` that re-runs the whole simulation in a fresh page and compares every event and three frames
- Sound from the run: bells, glockenspiel, marimba, plucks, ticks, pops, thuds, chips, noise beds that follow the motion, a riser into the climax and a final chord, plus reverb, all synthesized in about 300 lines of JavaScript
- Eleven public-domain melodies written out note by note (Jingle Bells, Deck the Halls, In the Hall of the Mountain King, The Entertainer, Ode to Joy, Rondo alla Turca, Twinkle Twinkle, Greensleeves, Pachelbel's Canon, the Can-Can, Flight of the Bumblebee)

## Install

```
git clone https://github.com/haiderfarooq3/physics-reel ~/.claude/skills/physics-reel
cd ~/.claude/skills/physics-reel
npm install
npx playwright install chromium
```

You also need ffmpeg (with ffprobe) on your PATH. Check everything with:

```
node ~/.claude/skills/physics-reel/bin/physics-reel.mjs doctor
```

## Use

In Claude Code, ask for it: "make a physics-reel short where a triangle turns into a wheel". Or by hand:

```
PR="node ~/.claude/skills/physics-reel/bin/physics-reel.mjs"
$PR list                                      # the shipped presets
$PR plan triangle-wheel                       # length, climax time, final count (no drawing, a few ms)
$PR still triangle-wheel auto sheet.png       # 8 frames on one sheet
$PR check triangle-wheel                      # the look: text in the safe zone, same run twice
$PR export triangle-wheel wheel.mp4           # the Short, then the check: ends in CHECK: PASS, saves wheel-sheet.jpg
$PR check triangle-wheel wheel.mp4            # the same check again on a finished file
```

Make your own look:

```
$PR new looks/ruby-wheel.json --from triangle-wheel
# edit hook, palette, audio.melody.tune, sim.slope ... then
$PR plan looks/ruby-wheel.json --seeds 1-20   # pick a seed with the climax at 25-45 s
$PR scan land-grab --seeds 1-1500             # many seeds in one go, the best story first
$PR export looks/ruby-wheel.json ruby-wheel.mp4
```

A preset is short and readable:

```json
{
  "name": "triangle-wheel",
  "kind": "triangle-wheel",
  "seed": 3,
  "hook": { "lines": ["HOW MANY CORNERS BREAK", "BEFORE IT ROLLS?"], "colors": ["#ffffff", "#5ff2b8"] },
  "counter": { "label": "SIDES", "y": 0.265 },
  "end": { "banner": ["{n} SIDES LATER", "IT'S A WHEEL!"] },
  "palette": { "body": "#3fd6a0", "ramp": "#464c7e", "rampTop": "#c3c8f2" },
  "sim": { "slope": 30, "size": 320, "maxSides": 360, "climaxAt": 31, "relax": 0.3 },
  "audio": { "melody": { "tune": "deck-the-halls", "on": "chip", "instrument": "glock", "max": 7 } }
}
```

See [SKILL.md](SKILL.md) for every key, and `engine/sims/` for the simulations.

## How it works

- **pendulum-weld**: two rigid bodies in generalised coordinates (the two arm angles), Lagrange equations solved with RK4 at 240 Hz. When a block welds on, its mass and inertia join that arm and the generalised momentum is conserved, so the swing really does change. An energy keeper then holds the energy per unit mass so it stays lively as it gets heavier. Blocks float in over time and drift inward if they wait too long, so every run ends.
- **speed-lines**: the ball's speed is v0 + a x lines broken, so inside a stack of lines the count grows exponentially; it bounces between the corridor walls at a fixed angle and the camera zooms out as it speeds up. The track is a sampled serpentine path, the stacks grow in size so the last ones go by in a blur.
- **hex-jaws**: verlet circles with a spatial hash (thousands of balls at 27 ms a frame) in a hexagon with flat side walls. A claw sits on each side wall: two L-shaped arms that turn on a gear as moving capsules. A claw swings in from behind its wall, closes into a square around whatever is in its mouth, then keeps turning until the square is flat; the balls caught inside are pressed flat and glow, and each one comes back as three of the next colour, thrown at the other claw. The claws take turns on a timetable that speeds up. At the burst count the walls fly off and every ball pops into three.
- **quad-press**: the same verlet balls in a round chamber with four press plates, each a quarter of a disc (a convex shape: two straight edges and an arc) that slides along its own axis on a timetable. Open, the plates touch the wall and leave an X-shaped gap; shut, they meet in the middle and leave a ring of space around them. When the seams close, the balls still in them are caught, pressed flat and turned into three of the next colour, thrown out of the seam ends; when the plates slam out, the balls pressed against the wall in front of them are crushed the same way and their children are thrown into the opening X. A gentle pull toward the middle gathers the balls between presses. At the burst count the wall breaks into pieces, the plates fly off and every ball pops into two.
- **maze-flood**: a seeded maze (recursive backtracker) inside a shape mask, on a fine grid. Each unit of water falls, runs along whatever holds it up to the nearest drop, and when it lands on a pool it goes to the lowest open cell touching that pool, so dead ends fill from the bottom, U-bends level out and trapped air stays trapped. The whole pour is worked out first so the percentage and the pace are exact.
- **merge-drop**: verlet circles of eight sizes in a round flask with a neck. Two of the same size that touch merge into the next one, which grows into its size over a fifth of a second so it doesn't blast its neighbours away. Every face (eyes, mouths, sunglasses, heart and star eyes, the crown) is drawn on the canvas. With `sim.flags` the balls are flag balls instead: 50 national flags drawn in code in `engine/core/flags.js` (squeezed to a square the way flag balls usually are, civil flags without the coat of arms where a country has one, emblems as simple shapes; national flag designs are public domain and no image files are used), with `sim.values` for the ladder numbers and `sim.spotlight` to fade the rest after the climax. With `sim.clubs` they are football club balls: the club's colours as a simple shirt pattern (plain, stripes, pinstripes, hoops, a band, halves or a sash) and its name as text, never a crest, badge, logo or sponsor.
- **wreck-split**: the same verlet balls in a U-shaped bowl (a half circle around the pivot with straight sides and round lips). The wrecking ball is a real pendulum (RK4 with its energy held, a small kick each swing). A ball it hits faster than `splitSpeed` that has not just split becomes two of the next colour, and a ball pinned between the wrecking ball and the wall is batted along the wall ahead of the swing. The pile spills over both lips, and at `burstAt` balls the bowl cracks and everything pours out. Nothing steers the count: the climax time comes from the physics, so each seed lands somewhere else.
- **fill-split**: no time step at all. One ball in a unit box is solved exactly from wall to wall (each flight is a straight line and the next hit is the nearer wall), and every hit adds `grow` to its radius while it stays against the wall it hit. A round is solved once at unit speed and then timed to last `times[k]` seconds (the path doesn't depend on the speed, only the timing does), so the climax time is the same for every seed and the seed only picks the flight angles. Every box draws that one ball mirrored across each grid line (a kaleidoscope), the full balls of each finished round stay behind as faint rings, and after the last round a colour wave rolls out from the middle in square rings.
- **ring-escape**: one ball under gravity, semi-implicit Euler with at least 6 substeps a frame (at most 3 px of travel each). The ring it is in is a circle wall with a gap. A hit outside the gap reflects the ball, the spinning wall adds a share (`friction`) of its surface speed along the tangent, a seeded jitter of a few degrees keeps the path from settling into a loop, and an energy keeper sets the speed so the ball can climb `lift` times the ring's diameter (plus `boost` for every ring already broken). The ball fits through the gap while its centre is inside the gap angle minus its own size and the rounded line ends; once its centre passes the ring's radius, the ring breaks into arc pieces that fly off (visual only, with their own random stream). Nothing steers the timing, so run `plan --seeds` and keep a seed with the climax at 29-34 s and a quick first ring.
- **escape-double**: verlet circles with a spatial hash (8 substeps a frame, 2 passes), like wreck-split. The ring is a circle wall with a gap that turns at a constant rate; a ball touching the wall outside the gap is pushed back to its side (inside or outside) and reflected, the spinning wall drags it along the tangent, and the two gap ends are round caps. An energy keeper on wall hits from the inside sets the speed to reach `lift` times the ring's diameter, a little less as the ring fills, so one lonely ball never dies down and a crowd still boils. A ball whose centre passes the ring through the gap counts as out: two new balls appear at the centre (the next colour) and grow to full size over 0.3 s, so a crowd at the centre pushes apart smoothly instead of exploding. Escapes feed on themselves, so the count grows slowly at first and very fast at the end. At `full` balls the gap closes, the keeper stops and the balls settle for `hold` seconds; then the ring breaks into arc pieces (visual only) and the balls fall out under lighter gravity. Nothing steers the timing, so scan seeds and keep one with a quick first escape and the climax at 29-34 s.
- **poly-pi**: the timetable comes first. Every hit has a note of the tune, so the tempo curve fixes when each bounce happens, and the path is solved to fit: from the last bounce the ball tries 53 directions near the mirror bounce, measures how far each one flies before it touches a wall of the shape as it will be at that moment, and takes the one whose length suits the note. A path is thrown out if it would end past a corner, and it pays for cutting through a wall that is still moving. The hit point becomes a corner, which eases out to the circle while the others share the angles out again. The counter adds up the drawn sides and divides by the circle's width, so what you read is a real measurement: N x sin(180°/N) once the shape has settled, always under pi.
- **land-grab**: every ball is a circle over a grid of hexagon tiles (10 substeps a frame). Its own tiles are floor; the deepest tile of another colour it touches is a wall, so it gets a mirror bounce, and the tiles within a bite of the hit change colour. The ball's radius follows the land its colour owns (area to the power 0.75, clamped). All balls share one speed that climbs with time, and after each bounce the path gets a small seeded wobble and leans a little toward a tile somebody else owns, so no ball gets stuck in a loop. Nobody is favoured: over 7,500 seeds each colour won 15.9% to 17.2% of the games. A chaotic run like this can end differently after the tiniest rounding difference, which is why `scan` tries seeds in the same browser that draws the video.
- **ring-tune**: solved exactly, no time step. In a round ring a mirror bounce turns the ball by the same angle every time, and the ring shrinks by the same share on every hit, so the gap between two hits is always 0.991 times the one before and the notes stay even while they speed up. The angle is a sixth of a turn and just under one degree, solved so that each corner of the path lands on the side drawn one turn earlier: 425 straight flights make the whirl. Every hit is also the same short tap, and at 180 taps a second you don't hear taps any more, you hear a 180 Hz buzz.
- **flag-ring**: 48 equal circles with elastic hits on 10 substeps a frame, inside a turning ring. The ring is a real wall with two round ends, so a flag can bounce off the edge of the gap and stay in. A wall hit gives a ball back most of the energy it needs to reach the top again, so nobody dies down. The start places are shuffled by the seed: over 4,000 runs all 48 countries won, between 53 and 91 times each. `scan` rates every run by its final duel and the winner's close calls.
- **world-jars**: the preset holds the UN's population table for six regions (World Population Prospects 2024, medium projection). The sim turns it into whole balls by largest remainder, so 1950, 2026 and 2100 add up to exactly 100, and works out in which years a ball has to hop. A throw is aimed so that it clears the glass; from there on the falling and piling is simulated on 16 substeps a frame. Oceania is about half a ball, so its jar shows half a ball until it gets a whole one.
- **sort-race**: each method runs for real on its own copy of the row and writes down every step: one comparison, or one bar put in a place. The race plays those lists back at the same speed, so the numbers over the boxes are counted and the times follow from them. They are the textbook versions: quick takes the last bar as its pivot, merge works from the bottom up with a second row (drawn as one row), heap keeps the tallest bar in front. Who wins depends on the data: over 1,000 shuffles of 96 bars quick came first 709 times and merge 291 times. When the bars were in order but for a few swapped neighbours, bubble sort came first in every one of 300 tries.
- **flag-race**: 16 equal balls with spin on 10 substeps a frame, against each other, the bars, the pegs and the turning bars. The track is a list of sections in the preset, so a new track is a new list. The start places are shuffled. A ball that stays on one spot for 1.8 seconds gets a small push, the same for everyone. Over 4,000 runs of the preset every country won between 215 and 287 times.
- **butterfly**: solved exactly, no time step and nothing random. Between two hits a ball flies along a parabola, so its next hit on the circle is the root of a cubic, solved to the last digit, and the energy can't drift. The balls don't touch each other. Each one starts 0.00001 px further to the right than the one before, and bounce after bounce the gaps grow until the row folds and fills the circle. The rewind plays back the recorded hits: simulated backwards the balls would miss home, because rounding errors grow just like the start gap. The counter adds up the gaps between neighbours in ball widths, each counted as 1 at most, and a ball shines by how much of it you can see, so a stack is one white-hot ball and a line shows the rainbow.
- **box-race**: three of the boxes hold one ball each, solved exactly from wall to wall with no time step. The fourth is a crowd of circles on 12 substeps a frame, where only the white ball's own wall bounces add a ball. The number over a box is measured from what is drawn: ball areas, planks, painted cells of a 120 x 120 grid. A circle covers at most 78.5% of a square, so when the growing ball touches all four walls it squeezes into the corners, and only then is its box full; circles can't tile a box, so the crowd counts as full when it is packed to 84%. A bigger ball has less room, so it bounces more often, so it grows faster: over 1,000 seeds the growing ball won 930 races, paint 45, the crowd 25 and the closing walls none.
- **triangle-wheel**: one convex polygon with exact area, centroid and inertia against a half-plane, solved with sequential impulses (restitution and Coulomb friction) at 300 Hz. A corner that arrives hard enough for how sharp it is breaks: the corner is cut at the average side length, the chip flies off with its own motion, and the shape settles a little toward round. The side count follows an exponential curve to the climax, but every single break happens on a real impact.
- The page runs the simulation once to plan the video (length, climax, every sound event), then again while drawing. Frames are drawn on a 2D canvas in headless Chromium (GPU when available), with a cheap two-level bloom for the neon looks.

## Tested on

- Windows 11, Node 26, GeForce GTX 1650 or Intel Iris Xe: 15-28 ms a frame with two workers. A 35-38 s Short exports in 40-55 seconds, audio, encode and check included. `export ... --audio-only` re-mixes the sound onto an existing render in a few seconds.
- macOS: should work the same (Chromium uses Metal); `doctor` tells you whether the GPU is used.

## Roadmap

- A 3D ball-grid wave (a sheet of balls rippling over a platform), with three.js.
- 16:9 layouts.

## License

MIT. See [NOTICE.md](NOTICE.md) for the fonts and the melodies.
