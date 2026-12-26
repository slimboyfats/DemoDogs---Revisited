# DemoDogs

An original top-down combat racer for phones, drawn by a voxel engine: everything is a solid block of real pixels. pnpm workspace, TypeScript strict.

## Commands

| Command                                                         | What                                                                                                             |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`                                                      | Vite dev server (LAN-visible for phones)                                                                         |
| `pnpm dev:v3`; `/?ride=tank` (GARAGE), `&auto`, `/?show=all`    | V3, the new game on a new block engine (`packages/v3`), port 5174: an armed race of eight; `auto`: by itself     |
| `/?world=canyon` (`town`, `forest`), `/?show=house0,tree1`      | V3: a race on that track; some of its things (THINGS) on a stand, to look at by themselves                       |
| `/?world=arena`, `/?world=solo`; `&auto`, `&mood=golden`        | V3: the arena, seen from behind the vehicle: two teams and their domes, or everyone for themselves               |
| `/?world=moon`, `/?world=moon-solo`                             | V3: the moon base: the same two ways to play with hardly any gravity, leaps, slams and a rocket to ram           |
| `/?world=fair`, `/?world=fair-solo`                             | V3: the funfair on a beach, with a giant wheel to ram that rolls over people and into the others' planet         |
| `/?world=gulch`, `/?world=gulch-solo`                           | V3: the canyon, with a long line of rock towers: ram one and they fall like dominoes, onto the others' planet    |
| `/?world=lake`, `/?world=lake-solo`                             | V3: the frozen lake: all slides, and a giant catfish under the ice is after whoever has the golden bone          |
| `/?world=milk` (`convoy`, `catnap`), `/?show=cats`              | V3: a mission; all the cats on a stand (`/?show=cat-king` one, `/?show=camp-hq,camp-cage` what they build)       |
| `pnpm dev:v3` in two windows, then ONLINE; `?lag=140,160,.15`   | V3: play together on one computer; `lag` makes the way between them bad (ms, ms more, share lost)                |
| `pnpm signal` as well, then `/?hall`; `?room=CODE`              | V3: phones in one network meet as they do on the web, by a room of the server at home                            |
| `pnpm v3:shots [out-dir] [--only=arena,podium] [--big]`         | V3: takes the pictures on the arenas' cards out of the game, each staged in a fight (`src/ui/shots/`)            |
| `DRY=/tmp/site pnpm deploy:pages`                               | lays out what would be published (today's game, V3 at `v3/`) and publishes nothing                               |
| `pnpm check`                                                    | lint + format check + typecheck + tests with coverage. Run before every push                                     |
| `pnpm verify`                                                   | `check`, then build and `scripts/play-smoke.mjs` (headless Chromium at 844×390, screenshots in `captures/`)      |
| `pnpm dev`, then `/?dev`                                        | the test range: fire weapons at parked cars and props, slow time, read the counters                              |
| `/?dev&venue=knotwood`                                          | the test range on a race venue (a flyover and giant trees to break); BIG TREE plants one where you tap           |
| `/?perf`, or RECORD PERFORMANCE when paused                     | the performance recorder: saves a log of what each second cost on that device                                    |
| `pnpm dev` (also starts the lobby server), menu → ONLINE        | online races; `?room=CODE` joins, `?lag=160&jitter=120` a bad link. `pnpm play:net`: 2 phones                    |
| `pnpm overdraw [venue ...]`, OVERDRAW in `/?dev`                | rays, steps and hits per pixel on every venue at 844×390 dpr 2, heat maps (`captures/overdraw/`)                 |
| `pnpm look [out-dir]`                                           | the same race, blast and smoke shots at 844×390 dpr 2 plus 1:1 crops (`captures/look/`), for before/after        |
| `pnpm speed [out-dir] [--frames] [--only=scene]`                | what slows a car (off road, hill, mud road, damage) and the speedometer naming it (`captures/speed/`)            |
| `pnpm sky [out-dir] [venue] [sky ...]`, SKY in `/?dev`          | one race frame under every sky (`captures/sky/`); `/?sky=night` (dusk, rain, storm, snow), `/?light=flat`        |
| `/?sky=mist` (`dawn`, `fog-night`), `?mods=pea-soup`, `?fog=0`  | ground fog; `pnpm chase out knotwood dawn` films cars ploughing through it, `pnpm sky out venue mist` a frame    |
| `pnpm chase [out-dir] [venue] [sky] [--seconds=8]`              | a night chase to judge the feel by: beams, tracks and spray in one clip (`captures/chase/`)                      |
| `pnpm traced [out-dir] [venue ...]`; `?gi=0`, `?flames=0`       | the traced light on, off and as a field by day, dusk and night, and its cost (`captures/traced/`)                |
| `pnpm ground [out-dir] [venue ...] [--maps]`                    | every venue's painted ground as one picture, a close-up and a race frame (`captures/ground/`)                    |
| `pnpm bridge [out-dir] [--only=scene] [--frames]`               | knocks the legs out from under the overpass and the flyover and shoots the collapse (`captures/bridge/`)         |
| `pnpm res [out-dir] [venue ...]`, RESOLUTION when paused        | frame time at each resolution step (`captures/resolution/`); `?res=auto`, `full`, `low`                          |
| `pnpm blackframes [out-dir] [venue] [--seconds=20]`             | a race on RESOLUTION AUTO, counting frames that reach the screen black (`captures/black-frames/`)                |
| `pnpm perf:start [venue ...]`; `STEPS=1`, `FRAMES=240`          | what a race's load and first frames cost the page: stalling GL calls, slowest frames, heap                       |
| `pnpm slices [out-dir] [--video]`; `?slices=0` turns them off   | things built slice by slice, and tall scenery seen through when it hides your car (`captures/slices/`)           |
| menu → TRACK CREATOR, or `/?edit`; `pnpm play:editor [out-dir]` | the track creator; the script builds, shares and races a track by touch (`PORTRAIT=1` puts the phone upright)    |
| `pnpm play:drag [out-dir] [--frames]`                           | the track creator's handles by touch and mouse: ends, edges, hold and drag to lift (`captures/editor-drag/`)     |
| `pnpm play:levels [out-dir] [--frames]`                         | a raised stretch split into levels, slopes and walls, shaped on its side picture (`captures/editor-levels/`)     |
| `pnpm bones [out-dir] [--only=scene] [--frames]`                | moving parts staged on the range and on tracks: windmill, radar tower, flags, animals (`captures/bones/`)        |
| `pnpm bumps [out-dir] [--only=scene] [--frames]`                | cars on ramps, speed bumps, dips, potholes, a hill and a flyover, to see how they lie (`captures/bumps/`)        |
| `pnpm cars [out-dir] [car ...] [--only=scene] [--frames]`       | the cars in a row by day and night, with every add-on at three sizes, and driven (`captures/cars/`)              |
| `pnpm tracks [out-dir] [venue ...] [--map] [--at=0,0.5]`        | every venue's whole map as the game draws it, and race frames at points round the road (`captures/tracks/`)      |
| `pnpm audio [out-dir] [--video] [--only=scene]`, `?tape=40`     | tapes the game's sound in step with its ticks: a WAV and spectrogram a scene, an mp4 (`captures/audio/`)         |
| `pnpm tricks [out-dir] [--frames] [--only=scene]`               | the ten tricks out of the Bag of Tricks crate, each staged on the range (`captures/tricks/`)                     |
| `pnpm toys [out-dir] [--frames] [--only=scene]`                 | the guns, the Big Shot, the wrecking ball and the joke weapons, each staged on the range (`captures/toys/`)      |
| `pnpm ghost [out-dir] [venue] [--frames]`, `?ghost=1`           | a derby where the player is scrapped and drives on as a ghost car, by touch (`captures/ghost/`)                  |
| `pnpm pack [out-dir] [venue] [--frames]`                        | a race of eight with what keeps it close set off in it: Runt Ray, Bloodhound, Sniffers (`captures/pack/`)        |
| `pnpm ui [out-dir] [--portrait]`                                | the menus, settings sheet, pause menu, race HUD and results at 844×390, or upright (`captures/ui/`)              |
| `pnpm moves [out-dir] [--portrait] [--slow=0.35]`               | the menus' moves (view transitions) filmed at full speed and slowed, on Joel's phone size (`captures/moves/`)    |
| `pnpm lobby [out-dir]`                                          | the online room on Joel's phone sizes (771×306, 394×712): before a room, host and guest (`captures/lobby/`)      |
| `pnpm friends [out-dir]`, `?friend=CODE`                        | two phones: one adds the other's friend code, says yes, invites, and the other joins (`captures/friends/`)       |
| `pnpm stands [out-dir]`                                         | every menu with the car stand (tracks, tournament, pit, career tabs) at 771×306 and 394×712 (`captures/stands/`) |
| `pnpm play:tour`; `node scripts/play-tour.mjs [out-dir] [net]`  | a tournament from RACE by touch (pit, races, results), and online with two phones (`captures/tour/`)             |
| `pnpm feel [out-dir] [--frames] [--only=scene]`                 | a ram and a blast through the game's own loop: shake, hit-stop, buzzes; a made-up gamepad (`captures/feel/`)     |
| `/?lesson`, menu → DRIVING LESSON; `pnpm play:lesson [out-dir]` | the driving lesson a new player is offered; the script takes it by touch (`--portrait`, `--frames`)              |
| `pnpm bots [out-dir] [venue ...] [--seeds=1,2,3]`               | the bot lab: bots race every venue alone; laps, knocks, stuck time and shots counted (`captures/bots/`)          |
| `pnpm bots:clip [out-dir] [--venue=x] [--seconds=30]`           | a clip of a race driven by bots alone, camera wide (`captures/bots/`); slow, a minute a second                   |
| `pnpm hitboxes [dir]`; `?hitboxes=heights`; `hitboxes:bake`     | hit shapes drawn over cars, scenery, guns and roads (`captures/hitboxes/`); bake them from the looks             |
| `pnpm bench:sim`; `SIM_BENCH_OUT=f.json`, then `SIM_BENCH_REF=` | what a sim tick and building a track cost on every venue, and a fingerprint to prove a change changed nothing    |
| `pnpm perf:fight [venue ...]`; `SECONDS=20`, `PROFILE=1`        | what a derby's heaviest ticks cost the page: worst tick, garbage a tick, collections, texels sent                |
| `pnpm water [out-dir] [--clip] [--spots] [--only=venue]`        | a car wading the lagoon and going under in the deep, and a still of every water (`captures/water/`)              |
| `pnpm pools [out-dir] [--seconds=7] [--only=lava]`              | a car driven into Cinder Peak's lava and over Frostbite Quarry's ice: frames and stills (`captures/pools/`)      |
| `pnpm alive [out-dir] [venue] [--at=0.3,@prop.id,lap]`          | what goes on round a race: trains, animal files, fans, fountains, balloons, flybys (`captures/alive/`)           |
| menu → RACE → RANDOM TRACK, `/?random`, `/?random=CODE`         | a track made from a seed as the race starts; `pnpm tracks out random:CODE` shoots one, `bots:clip` films one     |
| `pnpm alive [out-dir] [venue] [--at=0.3,@prop.id] [--seed=7]`   | what goes on round a race, drawn afresh by its seed: trains, files, fans, fireworks (`captures/alive/`)          |
| `pnpm city [out-dir] [venue] [--at=0.3] [--still]`              | a drive down Mirror Mile's street by day, dusk and night, to see the windows' reflections (`captures/city/`)     |
| `pnpm format`                                                   | Prettier, write                                                                                                  |
| `pnpm content:validate`                                         | resolve and validate every manifest                                                                              |
| `UPDATE_GOLDEN=1 pnpm vitest run --project content golden`      | regenerate golden hashes after an intended sim change                                                            |
| `pnpm deploy:pages`                                             | build and push `packages/client/dist` to `gh-pages`                                                              |
| Command                                                         | What                                                                                                             |
| -----------------------------------------------------------     | -----------------------------------------------------------------------------------------------------------      |
| `pnpm dev`                                                      | Vite dev server (LAN-visible for phones)                                                                         |
| `pnpm check`                                                    | lint + format check + typecheck + tests with coverage. Run before every push                                     |
| `pnpm verify`                                                   | `check`, then build and `scripts/play-smoke.mjs` (headless Chromium at 844×390, screenshots in `captures/`)      |
| `pnpm dev`, then `/?dev`                                        | the test range: fire weapons at parked cars and props, slow time, read the counters                              |
| `/?dev&venue=knotwood`                                          | the test range on a race venue (a flyover and giant trees to break); BIG TREE plants one where you tap           |
| `/?perf`, or RECORD PERFORMANCE when paused                     | the performance recorder: saves a log of what each second cost on that device                                    |
| `pnpm dev` (also starts the lobby server), menu → ONLINE        | online races; `?room=CODE` joins, `?lag=160&jitter=120` a bad link. `pnpm play:net`: 2 phones                    |
| `pnpm overdraw [venue ...]`, OVERDRAW in `/?dev`                | rays, steps and hits per pixel on every venue at 844×390 dpr 2, heat maps (`captures/overdraw/`)                 |
| `pnpm look [out-dir]`                                           | the same race, blast and smoke shots at 844×390 dpr 2 plus 1:1 crops (`captures/look/`), for before/after        |
| `pnpm sky [out-dir] [venue] [sky ...]`, SKY in `/?dev`          | one race frame under every sky (`captures/sky/`); `/?sky=night` (dusk, rain, storm, snow), `/?light=flat`        |
| `?mods=downpour,gale` (or `all`, `wild`), WORLD on the menu     | world modifiers (rain, gale, lightning, night ...); `pnpm world` shoots each one (`captures/world/`)             |
| `pnpm format`                                                   | Prettier, write                                                                                                  |
| `pnpm content:validate`                                         | resolve and validate every manifest                                                                              |
| `UPDATE_GOLDEN=1 pnpm vitest run --project content golden`      | regenerate golden hashes after an intended sim change                                                            |
| `pnpm deploy:pages`                                             | build and push `packages/client/dist` to `gh-pages`                                                              |
| Command                                                         | What                                                                                                             |
| -----------------------------------------------------------     | -----------------------------------------------------------------------------------------------------------      |
| `pnpm dev`                                                      | Vite dev server (LAN-visible for phones)                                                                         |
| `pnpm check`                                                    | lint + format check + typecheck + tests with coverage. Run before every push                                     |
| `pnpm verify`                                                   | `check`, then build and `scripts/play-smoke.mjs` (headless Chromium at 844×390, screenshots in `captures/`)      |
| `pnpm dev`, then `/?dev`                                        | the test range: fire weapons at parked cars and props, slow time, read the counters                              |
| `/?dev&venue=knotwood`                                          | the test range on a race venue (a flyover and giant trees to break); BIG TREE plants one where you tap           |
| `/?perf`, or RECORD PERFORMANCE when paused                     | the performance recorder: saves a log of what each second cost on that device                                    |
| `pnpm dev` (also starts the lobby server), menu → ONLINE        | online races; `?room=CODE` joins, `?lag=160&jitter=120` a bad link. `pnpm play:net`: 2 phones                    |
| `pnpm overdraw [venue ...]`, OVERDRAW in `/?dev`                | rays, steps and hits per pixel on every venue at 844×390 dpr 2, heat maps (`captures/overdraw/`)                 |
| `pnpm look [out-dir]`                                           | the same race, blast and smoke shots at 844×390 dpr 2 plus 1:1 crops (`captures/look/`), for before/after        |
| `pnpm sky [out-dir] [venue] [sky ...]`, SKY in `/?dev`          | one race frame under every sky (`captures/sky/`); `/?sky=night` (dusk, rain, storm, snow), `/?light=flat`        |
| `pnpm life [out-dir] [--only=scene] [--venues=a,b]`             | boost tiles, ramps, animals and crops staged on the range and on real tracks (`captures/life/`)                  |
| `pnpm format`                                                   | Prettier, write                                                                                                  |
| `pnpm content:validate`                                         | resolve and validate every manifest                                                                              |
| `UPDATE_GOLDEN=1 pnpm vitest run --project content golden`      | regenerate golden hashes after an intended sim change                                                            |
| `pnpm deploy:pages`                                             | build and push `packages/client/dist` to `gh-pages`                                                              |
| Command                                                         | What                                                                                                             |
| -----------------------------------------------------------     | -----------------------------------------------------------------------------------------------------------      |
| `pnpm dev`                                                      | Vite dev server (LAN-visible for phones)                                                                         |
| `pnpm check`                                                    | lint + format check + typecheck + tests with coverage. Run before every push                                     |
| `pnpm verify`                                                   | `check`, then build and `scripts/play-smoke.mjs` (headless Chromium at 844×390, screenshots in `captures/`)      |
| `pnpm dev`, then `/?dev`                                        | the test range: fire weapons at parked cars and props, slow time, read the counters                              |
| `/?dev&venue=knotwood`                                          | the test range on a race venue (a flyover and giant trees to break); BIG TREE plants one where you tap           |
| `/?perf`, or RECORD PERFORMANCE when paused                     | the performance recorder: saves a log of what each second cost on that device                                    |
| `pnpm dev` (also starts the lobby server), menu → ONLINE        | online races; `?room=CODE` joins, `?lag=160&jitter=120` a bad link. `pnpm play:net`: 2 phones                    |
| `pnpm overdraw [venue ...]`, OVERDRAW in `/?dev`                | rays, steps and hits per pixel on every venue at 844×390 dpr 2, heat maps (`captures/overdraw/`)                 |
| `pnpm look [out-dir]`                                           | the same race, blast and smoke shots at 844×390 dpr 2 plus 1:1 crops (`captures/look/`), for before/after        |
| `pnpm sky [out-dir] [venue] [sky ...]`, SKY in `/?dev`          | one race frame under every sky (`captures/sky/`); `/?sky=night` (dusk, rain, storm, snow), `/?light=flat`        |
| `?mods=downpour,gale` (or `all`, `wild`), WORLD on the menu     | world modifiers (rain, gale, lightning, night ...); `pnpm world` shoots each one (`captures/world/`)             |
| `pnpm format`                                                   | Prettier, write                                                                                                  |
| `pnpm content:validate`                                         | resolve and validate every manifest                                                                              |
| `UPDATE_GOLDEN=1 pnpm vitest run --project content golden`      | regenerate golden hashes after an intended sim change                                                            |
| `pnpm deploy:pages`                                             | build and push `packages/client/dist` to `gh-pages`                                                              |

## Packages

| Package   | Owns                                                                                           | May import  |
| --------- | ---------------------------------------------------------------------------------------------- | ----------- |
| `shared`  | schemas, `Controls`, `SimEvent`, look types, constants                                         | zod         |
| `sim`     | `World`, physics, damage, bots, weapons, race rules, scenery rules, AI kit                     | shared      |
| `content` | the `core` pack (one folder per item), palette, shared parts, test helpers                     | shared, sim |
| `client`  | pixel engine (WebGL2, from mudders) + canvas fallback, effects, HUD, input, audio, menus       | all         |
| `v3`      | the new game (its own engine, models and, later, rules), beside the live one until it is ready | nothing     |

## Hard rules

- **V3 is a game of its own** (`packages/v3`): nothing in it comes from the other packages and nothing in them
  from it, so the live game stays as it is while V3 is built. A thing is `Volume`s of blocks (engine/volume.ts)
  sculpted by shape functions in `src/models/`, meshed into rectangles with a list of what each block's face looks
  like (engine/mesher.ts). A part that moves by itself is a `Part` hung on another by its pivot (models/kit.ts),
  turned by name with a `Pose` (models/place.ts). Loose bits, fire and smoke are cubes (fx/cubes.ts, fx/effects.ts,
  engine/swarm.ts), smoke, dust and fire puffs of them (engine/puffs.ts). `?still` leaves the clock to a
  script (`window.v3.draw(t)`; `&pick`, `&hud`, `&tape=20&from=30` with `heard()` for its sound), `?scale=`, `?zoom=` and
  `?msaa=` set how fine and from how far it is drawn.
- **In V3 what stays as it is is kept, and the picture goes through one lens** (engine/renderer.ts, shaders.ts). A
  frame draws the shadows of what moves, then the picture, and that goes to the screen by the `Lens`. All else is worked out once, a square of the world at a
  time, and kept until something there changes (engine/kept.ts, from what the scene hands over as `Still`): the shadows
  of what stands, how high all is and what colour it throws back (seen from above), the ground painted with its light
  and all that grows on it (painter.ts), and how each face of a thing that stands looks where it stands, its `Coat`
  (coats.ts; `stand` is for those, `draw` for what moves). So those can look as good as they like: a frame only looks
  them up. A script has it all done at once (`thorough`). Every shader ends in `shown`, which makes light into a colour
  of the screen. What can be known for a face or a corner is worked out in the vertex shader. Meshes lie in a few pages
  (engine/store.ts) and a pass is one plain call a page: all it draws is cut up into runs of 32 rectangles at most, each
  out of one thing (`RUN`; engine/batch.ts, `TAKEN` in shaders.ts), as each thing told of by itself costs a phone far
  more than its blocks do. A mesh keeps its rectangles one direction after another, and those that look away from the
  eye (or the sun) are not sent (engine/facing.ts). What a thing is drawn in is its `PASS`: small things go in the picture alone. Leaves are bigger
  blocks (`scale`, `GROWN` in models/nature.ts): fewer faces, and they can fly off. A thing that stands may lean
  (`lx`, `ly`), which costs nothing. Glass is a mesh of its own beside the thing's (`Handle.glass`), drawn last,
  see-through and with the sky in it; a material is glass by `clear`, and bursts by `shatters`. Water is a sheet over
  its bed (engine/water.ts). What hides the driver's own vehicle off the road (a house one drives through, a tree) has
  a hole cut into it (game/veil.ts says how wide, `Renderer.hole` where, `r.cut` for what may get it), with the sun let
  in; only what has the hole goes through the programs that throw pixels away (`HOLED` in shaders.ts), as those cost a
  phone much. Judge a change by the same moments before and after. A phone tells how fast it is by SPEED TEST in the
  settings (speed.ts).
- **V3's lens** (engine/lens.ts) is the one pass after the picture, and there is to be no other: a pass over the whole of
  it is what a phone has least time for. The picture is drawn as
  sharp as the chip keeps up with (`r.scale`, 0.4 to 1, turned by `Pace`): that may change from one picture to the next
  and nothing is made anew for it. The fourth number of what a shader puts out is how much of that is light of its own: 0
  is nothing, and only fire, lamps, the screens and the sun on chrome have any; what has runs over into what is about it
  (at 120 a second that is worked out for every other picture). A white wall in the sun does not. At great speed the edges of the picture stream (`r.rush`), a blast bends the air
  (`r.bend`, four at once), and edges are made crisp, but a point brighter or darker than all about it is held back:
  that is what flickered.
- **V3's light has deep shade, and shade has a colour** (`LIGHTS`, `SHOWN` in shaders.ts; what a world's `Light` says).
  Before, the darkest tenth of a picture was brighter than the middle of the pictures Joel chose, and all looked flat:
  `w/q/tone.py` in the tools tells the middle (theirs 100 to 125 of 255, ours 127 to 162), the darkest tenth (40 to 60) and
  how crisp it is. Clouds draw their shade over the world (`clouded`: near and far, on what stands and what moves), and air
  lies between the eye and what is far off (`hazed`: the blue goes over first, so far hills are blue before they are pale).
  A thing that is laid over others (a mark, a pool, grass) has to ask for the same light, or it shows as a bright strip
  in the shade. Paint, chrome and glass have the world itself in them (`Mirror`, engine/mirror.ts: taken once from the
  middle of a world as it is seen from afar; `mirrored`, run over the paint as from where one drives), each block a little
  `askew` in it, so they glitter and do not look like one sheet. How dark it is where little of the sky is seen is one sum
  (`filled`), and what is under a roof out of the sun's way has no cloud's shade on top (`under`): with both the stands were
  black. A bright colour in the sun keeps its colour on the way to the screen (`shown`), or all goes white at noon. The
  pictures on the cards are taken with no cloud before the sun (`clear` in scripts/v3-shots.mjs).
- **Nothing in V3 flickers.** Where the side of one bit of the ground meets the corners of others there is a hair of a gap:
  each rectangle is drawn a `HAIR` wider for that, and the sky is the ground where one looks down (`UNDERFOOT`). What is
  smaller than a point is mixed, never picked: the ground from afar mixes up to four of its blocks, a crowd far off has calmer
  colours (`MANY`). Four scripts in the tools tell: `w/q/shimmer.mjs` (what flickers as one drives by, by how much),
  `shimtruth.mjs` (the same beside the best picture there can be, so one sees which of it has to and which has not),
  `popin.mjs` (what comes late: the live picture against the finished one), `blink.mjs` (what is there for one picture only).
- **No shadow in V3 ends in a line, and one's own vehicle is never a blob** (Joel: "The shadows gets som strange cut offs"). The map
  of the shadows of what moves begins where the picture does, whichever way one looks (engine/stirs.ts: an evening's shadow is
  longer than a car is far from the lower edge of the picture, and falls towards the eye when the sun is ahead), and towards the
  rim of it they thin out (`thins` in shaders.ts), on the ground, on things and in the grass alike. What looks back at the eye has
  a little light from there (`v_fill` in `blockVS`), or the back of the car is black against the sun; and a roof under a low sun
  has its own colour in its glint, never white (`over` in `blockFS`). Judge a change by a car turned all the way round on open
  lawn, in the evening and at noon: `far/spin.mjs` in the tools.
- **V3's open ground has its shape painted on** (world/leans.ts), as it is flat to drive on. `Leans` says how much light a
  slope throws back that goes up so much away from the sun (`light`; `hills`, `waves` for how much it goes up), and
  `toned([dark, ..., bright], most)` makes a material and its `shade` of that light, one going over into the next without a
  step. A material can be lighter or darker only by its `grain` (`laid` in painter.ts), so give it enough, and keep one sort
  of sand to one material (`most`) or an edge shows where the next begins. What is small (a paw print, a stone's shade) has
  to stay within one material: `EVEN` takes out spots of another one under five blocks. It is looks alone, but the rules go
  by the material (`slick`), and so do the tracks (`LOOSE`): tell them of a new one. Judge it from behind the vehicle, near
  and far, in the sun and under a cloud.
- **Who sits in V3's stands are dogs, never specks.** One list says who sits where on a grandstand (`SEATS` in
  models/crowd.ts; `onTier` in models/stadium.ts for the tiers), and both ways to draw them go by it: near by each is a
  model of its own (`fan`), from afar all of one stand are one mesh beside the stand's (`joined`, engine/joined.ts; the
  thing's `Model.crowd`), dogs of a few boxes made for that, and further off one painted rectangle each (`DOES`, `picture`).
  On that the seats beside a dog are painted too, up to the next dog: inside a rectangle a point has as much of each block in
  it as it takes in (`PRINT_FS` in shaders.ts, up to four each way), while at the edge of a box it is one or the other, and a
  whole stand of those flickers. In such a mesh the fourth number of a rectangle says whose it is, so each still hops by
  itself: `Cheers` (engine/cheers.ts) here and `CROWD` in the shaders are one and the same sum, the wave that goes round an
  arena included. Behind a home they are of its colour, on seats and walls darker than a vehicle of that side (`Place.home`,
  `ENDS`, `HOLDS`, `BENCHES`; from afar the materials `jersey` and `bench`, printed once for each side: `WEARS` in engine/prints.ts),
  and along the sides teal, mint and white, nobody's colour (`SHIRTS`): one sees which way is home, and they never pull at the eye. So are the
  cloths the stadium's fans hold over their heads (models/tifo.ts: calm, bold and cheap, as whoever is under one is not drawn: `Spot.bare`). Other small things best seen from afar are made that way too:
  anew out of a few flat colours, light over dark (the firs of the lake), not cut out of the big ones.
- **A V3 shader says how finely it reads each texture.** One that says nothing is told no more than eleven bits of a number
  by many phones (not by Joel's): roads lay across the lawn there, and trees were black. `HEAD` (engine/shaders.ts) has
  them all `highp`; only what is a colour is `mediump`, said where the texture is declared. What goes from the corners
  of a face to its points is at most 15 rows, as no phone promises more. engine/shaders.test.ts holds them to both.
  Nothing is drawn by what iPhones do not have (`WEBGL_multi_draw`).
- **What stands round a V3 arena's driver costs the page next to nothing.** Grass that stands (engine/blades.ts) is told
  only which quarters of the squares of the ground may have any (`quarters` in engine/soil.ts): the chip works out where each
  blade is, in the colour of the ground at its foot, so a line, a path or a burnt hole has none. It does so once for each blade, before
  the picture is begun: a quarter is one point of a table, as broad as it has blades (engine/sown.ts), and what draws them only
  looks up what is in there. So whatever is new about a blade goes into that table (`SOWN_FS`): a chip goes over each of its corners
  twice. A world has it if its `Light.breeze` blows; `World.tufts` says on
  what sand dry ones grow instead (that is decided here, by the same dice: `tuftsOf`). Wheels press it flat (`Trodden`,
  from game/tracks.ts) and the waves of `Gusts` run through it. It leaves no depth behind and is drawn before marks and
  pools, so those lie over it. The four big screens of an arena are one sheet of lamps (`Lamps`, engine/lamps.ts),
  painted 15 times a second and only while one is in sight, and drawn so far before their place that the frame does not
  cover them where its blocks are drawn bigger (they were black on a less sharp picture: look at `?scale=0.25` too):
  `Paper` (fx/paper.ts) has the words and the dogs' faces, `Showing` (fx/screens.ts) says what there is to see; a new
  arena says where they stand (`Pitch.screens`) and has a frame of its own (models/screens.ts). What the crowd's cameras
  do is worked out from the clock and `game.cheer` (world/flashes.ts). The painted ground is kept as the screen shows
  it, so whatever asks what colour it has compares colours as shown.
- **What comes into V3's picture is there by then** (engine/kept.ts, world/land.ts). What is done by and by goes by time and
  not by picture (`Kept.much`: so much a sixtieth of a second, half of it at 120), but in an arena no late picture does more
  than one that is on time (`LONGEST`), or each late one makes the next one late too. What is missing comes before what only looks another way by now, and where one is all of a sudden (`ELSEWHERE`:
  from the first screen to the grid, a new round) all in the picture is painted in that one. Whoever knows where one
  will be says so (`Land.expects`). A thing whose ground is not known yet is drawn as from afar, so what is to be read
  on it is written two blocks wide, high and deep at an even place, and its `Kind` `reads`. The tables of the meshes
  (`PAGE` in engine/store.ts) are filled by faces, not by rectangles, and `readies` makes them before the round. Ask the
  chip nothing in a picture (`getParameter` and the like). Judge a change with builders two and a half times as slow and
  at thirty pictures a second.
- **What is not in V3's picture is left out before it costs anything**: by whole squares of the world (`Grid.seen` in
  world/scene.ts, `Land.draw`), then by the thing (`r.sees`, `r.close`), and a mesh none of whose things is seen is
  passed over in every pass (`Handle.seen`). What looks all squares over does so only once the eye has gone some blocks
  (`STEP`). And nothing is drawn for the first time in a fight: `Renderer.rehearse` draws one of everything behind the
  curtain, with a hole in it, so a new program or a new way to draw goes in there.
- **V3's loose cubes fly on the chip by themselves** (fx/bits.ts, engine/flights.ts): one is told only where, when and
  how fast it set off, and `flies` in the shader works out where it is; `Bits.where` is the same sum, so change both.
  The page touches one again only when something happens to it (it strikes the ground, a blast pushes it, it ends), so
  12,000 cost what 4,000 did. Fire and smoke (engine/puffs.ts) are still moved by the page, and cost the chip far more.
- **A V3 world seen from behind the vehicle is seen whole** (`World.arena`; `Still.whole`): the ground near the eye is
  painted as anywhere (`reach`), the rest of it is one picture, a point as broad as four blocks (engine/plain.ts), and
  one goes over into the other. A thing far off is drawn with bigger blocks (`Distant`, `Renderer.size`), but on each of
  their faces is what the four of its own small ones there have (`meshFiner`), and glass is glass there too: without that
  signs and windows were smears until one was close, and a greenhouse a blue box ("things dont look good unless im close").
  So a new thing is looked at from the start line as well, and just before and after it comes near.
  What is only ever seen from afar is printed by whoever builds it (engine/prints.ts): each face is a point of a picture, in its own
  colour and with the light that gets to it, and a chip has two of them at one look. So whatever changes what such a face looks like
  goes in there, once, and never into its shader: a point takes in four blocks of a stand and ten of a crowd, and looking each of them
  up by itself was the dearest thing in a picture. Such a mesh lies on a page of its own (`Page.far`), and what of the near ones is
  far off just now (a tree, a vehicle) is drawn by `FAR_FS` as before: both have to look the same. Beyond the
  world lies land in blocks (engine/afar.ts: none that no eye gets to see, `seenFrom`; mountains are world/ranges.ts) under
  a sky with clouds of blocks (engine/skies.ts), and all of it fades into the haze. Far
  things are lit as near ones are (`thrown` in shaders.ts: what the ground throws back at them), or all changes colour
  on the way there; a coat is lit as looked at from right before it (`u_about` in painter.ts), not from the south as in a
  race; and how much light the ground gives back is the world's own (`Light.back`: more of it on the moon). `LIVING` (shaders.ts) has wind and light run through the grass and ice glitter,
  as much as the world's `Light.breeze` and `glitter` say; the ground near by and far off both call it. What
  is painted at a slant is read out of copies, each half as fine: `Halves` makes them and tries out once what the chip
  at hand lets it do. **Never copy or draw from one level or page of a texture into another of the same one**: Joel's
  phone leaves that black and says nothing. The eye is `Chase` (game/chase.ts): far off, high up, level, turning softly.
- **A V3 arena has no loading screen: one is there first, and it is built round one** (main.ts `founds` and `enters`,
  opening.ts), as nobody may look at a bar for as long as all of it takes. The first picture is one's vehicle, whole, on the lawn
  within `NEAR` of it, drawn once behind the curtain while the page waits for the builders anyway (`dawns`); all the rest comes up out
  of blocks when it is made, what one looks at first (`Scene.grows`, `inView`, world/rising.ts), while one picks a vehicle. PLAY fills up until it is all
  there, and what was tapped before there was anybody to hear it is done then (ui/early.ts). What the phone has kept is there at
  once, with nothing coming up (`opens` in main.ts). So whatever is new in an arena has to `grow` too, and to cost the page nothing before that picture.
  Before that the arena itself is there, soft, from the first paint on and long before any script (ui/land.css: a picture of 52 points by 20 for each
  arena at each hour, in the sheet itself; `keep` writes down which one is next, ui/land.ts), and the whole first screen lies over it (`land` in main.ts) before the
  page makes anything else: what has no `picks` yet waits in `Early`. A new hour, sky or floor needs its picture made anew (`lands.sh` in `tools/w/opens` of
  the shared folder; land.test.ts tells if one is missing, not if it is old), and a new button on that screen is to be tried with nothing behind it (`soontap.mjs` there).
- **What opens a V3 page fast is an order.** The builders are sent for long before the page has read the rest of the
  game (work/crew.ts; builders.ts, for the web and for a page in one file), and each says `HERE` before it has either; the page
  waits for that before anything long, as one just sent for hears of no job while the page is busy.
  Whatever a script works out as it is read, every page and every builder waits for, in whatever arena: have it done
  once somebody asks. A world is laid out first, as plain data (`Layout` in world/layout.ts), and only what stands in it
  is sculpted (`needs` in work/shelf.ts), the longest first: a world's `things` lists what its rules put up later and
  nothing else (`lay` says the rest), and game/opening.test.ts holds every arena to it. What one holds, wears or lets go has
  no look from afar, as nobody sees any (`NEAR` in work/shelf.ts). Each thing goes to the chip as
  it comes (`soon`). What lies far off is there roughly, then quickly, then finely (`Vista` in world/vista.ts), and goes to the
  chip in one picture of twelve (`EVERY` in engine/plain.ts), as each time makes all its smaller copies anew. What a
  vehicle looks like is made once for the whole visit (`Stocks` in game/stocks.ts). What a chip has to answer keeps the
  page waiting: ask once (`ASKED` in engine/renderer.ts, `Kept.tries`), and have its programs made a few at a time (`primes`,
  `readies`). In a round half of the builders are kept free for what breaks (`LEISURE` in work/pool.ts). Judge a change by how long it is until the
  curtain goes up and until PLAY is there, in turns with the one before, on a very first visit, after an update and later (`vs2.mjs`, `later.mjs`),
  and how long what broke waits (`waits.mjs`, all in `tools/w/opens` of the shared folder).
- **In V3 everything has blocks to lose.** Whatever stands or drives is a `Solid` (world/solid.ts): it shares its
  model until it is hurt, then `bite` takes a ball of blocks out of its own `vol` at once and the `Mender` has a
  builder make the new picture and tell what fell off (`settle`, engine/breaking.ts). Heavy work is a `Job`
  (work/jobs.ts) done by a `Pool` of workers, or on the spot where there are none (tests, `?still`); never build a
  mesh in the game's own step. The builders also sculpt every model while the page loads (work/shelf.ts: `thing`,
  `assembled`), so a new model is an entry in `THINGS` (models/things.ts) or in the garage. The `Pool` takes jobs by
  rank, the lowest first: under 0 is what is missing in the picture already, and what gets `Infinity` nobody wants
  any more. What comes off is a `Piece` (game/pieces.ts), a rigid body that falls asleep. A thing's `Kind` (world/scene.ts) says how it stands:
  `none` (not in the way), `soft` (a bush), `loose` (flies off), `fixed`; `bursts` for what goes up, `sways` for what
  a gust bends. A mesh made for one thing is given back with `release`.
- **V3's worlds** are entries in `WORLDS` (world/worlds.ts: forest, canyon, town), each worked out from nothing but
  its own numbers, so the page and the builders have the same one; the game names none of them. One is a closed
  `Course` (world/course.ts: `near` for how far along and to the side a place is, `stand` for the way back), what its
  ground is made of (`trackGround` in world/track.ts paints the road, a `Country` what lies beside it), what stands
  where (`lay`, plain data; `Yard` in world/yard.ts has what every track has: kerbs, walls, grandstands), which things
  the builders must sculpt for it, the light of its day, and maybe a short cut (`cut` for the map, `hard` for the
  blocks beside the road that are as good to drive on). The ground is squares of 64 with the digs taken out for good
  (world/ground.ts, land.ts: `want` builds ahead of the picture; a world that is `flat` tells how high it is without
  working out what it is made of), and the `Scene` stands it all up, finds it and draws
  it (world/scene.ts). The town is laid out by one `Plan` (world/streets.ts: streets, the square, a lot a house), so
  the ground and what stands on it are of one mind. `Game.visit` goes to another world. Judge a new one with races on
  it (who gets stuck where, how often one leaves the road) and by what a frame of it costs beside the forest's.
- **What stands in V3 comes down by its own weight** (engine/breaking.ts `snaps`, world/kinds.ts, game/ruins.ts): a
  thing's `Kind` says how much each block of it can carry (`bears`) or what part of it may go (`frail`), and once
  what is left is too weak, or the load leans out over it, what is above comes down as a `Piece`; `brittle` ones go
  to pieces on the ground, and those to smaller ones, until nothing bars the road. A `hollow` one (`house`, `hall`)
  can be driven through: `Ruins.bore` takes the hull's shape out of the wall, the speed that costs is by the blocks
  taken, and it stands for as long as somebody is in there (`Solid.prop`) and then falls behind them. Windows burst
  before a blast gets to the wall (`Ruins.shatter`), and one that is all `glass` loses its frame with its panes.
  A tree is snapped off by whoever comes fast or heavy enough (`Kind.snaps`: what each block of its trunk costs;
  `Game.snap`): a car keeps about a third of its speed, a tank nearly all; the crown is `light`, goes right over to the
  side it was hit on (`TOPPLES`), and is brushed through, never a wall. Slower than that, a tree stops one.
- **A V3 blast is felt by all about it.** `Game.blast` digs, bites and throws; `gust` sends a wave (world/gusts.ts)
  worked out from the clock when a thing is drawn, so nothing is stepped: trees and flags sway away and come back,
  what is loose hops, the crowd leaps, leaves come off (`shed`), vehicles rock on their springs, the picture is
  knocked (`View.knock`). It is looks only: a tree that leans is hit where it stands. What one sees of the blast is
  `Effects.blast`: a white star for a few pictures (`star`), a fat ball of fire, burning bits that leave a trail
  (`Loose.trail`), black smoke that comes a moment later (`Loose.wait`) and is gone within a second or so, a ring of pressed
  air (`Pools.wave`, `r.bend`); where a lot goes up at once each has its ball and less of the rest (`calms`). In an arena it is
  another one (fx/bright.ts): white and gold, hardly any smoke and that pale, and gone in half a second. Fire and smoke
  are puffs (`Loose.puff`, engine/puffs.ts): one thing to the page, a heap of up to 18 big solid cubes the chip makes of it,
  square with the world, lit as one heap and light on top, that comes apart as it goes. Wheels throw up single cubes.
  Nothing of it is see-through, so nothing has to be sorted. What burns cools from its middle outwards (`cools`: white, gold,
  orange, red, soot, then the smoke it is made of); dust has the colour of the ground there (`fx.dusts`). What wheels, tracks and feet
  leave stays all race (game/tracks.ts, engine/marks.ts: laid block by block after the ground, a new hole rubs them
  out); on the arena's lawn it is grass pressed flat, fewer of them, and the oldest fade (`Tracks.lawn`, `Marks.lasts`), and where one slides
  it is torn open (`MARK.torn`: whole blocks are gone).
  A loose cube never looks bigger, or longer, than a small part of the picture, however near to the eye it flies (nor a raid's
  plane and bombs: `LOOMS` in game/raids.ts), and from behind none of them, nor any smoke, hides the driver's own vehicle: what flies between that and the eye gets small (`CUBE` in
  shaders.ts, `Renderer.hole.clear`). `tempo` slows time for a moment when the driver blows somebody up or is; the page and a script step by it.
- **V3's rules** are game/game.ts, in steps of 1/120 s (`STEP`; the game's own time goes 1.15 times as fast, `DT`),
  no `Math.random` and no clock in them: shots, blasts,
  crashes and what they do. What a make of vehicle is like is data (`Spec` in game/specs.ts, one entry each in
  `GARAGE`, game/garage.ts, with its dog, colour and model); how it drives and rides its springs is game/vehicle.ts. A
  part under 60 per cent comes off and what it did goes with it; `strain`, the engine or the fuel shot out, or too few
  blocks left ends it, and a repair (game/healing.ts) flies the blocks back. Rivals (game/rival.ts) use the same
  `Controls` as the driver's hands (input/hands.ts). `lineUp` puts everyone on the grid (who drives last) and gives
  the forest back what it lost, `begin` starts the lights; who is where is game/race.ts, `race.entries` in the order
  of `vehicles`. A race goes the same way however often it is drawn and on whatever screen (a test holds it to that):
  the rules throw `roll`, what is only there to be looked at throws `chance`; the rules never ask what is on the
  screen (`fx.seen`) but `about`, nor where a part of a vehicle is without `settle` first, and a place of the ground
  is the same whichever piece of country it was worked out with (`Course.over`).
  `onTheRoad` and `blankGame` (game/testing.ts) run it all without a picture.
- **A V3 weapon out of a crate** is an `Arm` (models/pickups.ts `ARMS`; game/arms.ts): black and violet crates hold one,
  it is bolted over the nose for all to see (`Spec.nose`), and the button for rockets works it until it is spent
  (`HOLDS`). Each is a file of its own: `fires.ts` (what grows or is of wood catches and burns on), `blades.ts` (fly
  flat over the ground at whoever is ahead, cut trees off, glance off stone), `raids.ts` (a plane that drops nine bombs up the road).
  Rivals say when to use one in `Rival`. A new one is a name in `ARMS`, its sign, its model and its file.
- **Ten makes, and not all of them at once** (`GRID` in game/game.ts): eight in a race or a mission (`FIELD`), six as a rule in
  an arena (game/field.ts); who sits out is others each time. A make may have wheels as high as a car (`climbs`, how high a
  hull it goes up on; game/rolling.ts makes the roof of the one below ground for its wheels, holds that one down and grinds
  blocks out of it) or none (`kind: 'hover'`: it rests on a cushion over the two highest corners of what is under it, so holes,
  mines and going off the road do not matter, and it slides). A new make needs its `Spec`, an entry in `GARAGE`, a place in
  `GRID`, its `NOTES`, and a race by a stand-in for a thumb on every track.
- **V3 keeps the race about the driver.** Each rival has a `berth` near them that drifts (game/pack.ts) and a `pace`
  that eases off or hurries to be in it, less so where it can be seen; one that is blown up far behind comes back at
  the tail of the pack. Rivals' shots do a third of the harm (`GENTLE`), a hurt driver finds a repair in the next rows
  and one on three wheels is sent one of their own just out of sight (`Crates.mind`). Whoever gets nowhere, driver or
  rival, is put back on the road (`wedged`). Boost is earned: BRAKE with the thumb down in a bend is a slide (`SLIDE`
  in vehicle.ts) that fills the tank and shoots off when it is let go, a wake (`behind`) fills it too, and blowing
  somebody up pays a rocket and half a tank. Judge a change to any of it over whole races driven by a stand-in for a
  thumb, good and new, in all ten vehicles: how long one is alone on the screen, limping, blown up, and where one
  comes in.
- **V3's arena** (`arena`, two teams; `solo`, each for themselves: world/arena.ts, `Rules`) is a round of two minutes
  (game/bout.ts): whatever loses blocks loses them as cubes (`Scrap`, part of the rules and the same on every phone),
  every vehicle is a magnet for them, and they pile up on its roof like hay on a wagon (`Load`: seats filled one after
  another, seats.ts; beyond `FULL` they count and are not seen) without ever making it bigger. Joel's own
  words are the brief: driven from behind like Rocket League, no gun that fires all the time, few and simple buttons (a
  stick, BOOST, JUMP, and one for what is out of a crate, or else one's own trick: ui/arena.css), few things on a massive lawn,
  and one sees far. So cars come without their guns (`Rig.bare`), things are smashed by driving into them, and anybody
  is blown up by whoever hits them flat out on a boost (`Smash`: `HOT`). Whatever was destroyed comes down from the sky again
  (`Drops`, behind everybody's back), and one that is left alone is whole again by itself. Rivals are
  `Fetcher`s: they drive on through what is hollow and out at the other side (`RUNS`) and leave alone for a while what
  they got nothing out of (`TIRES`), as some went round and round in a house or a planet for up to a minute; a new thing
  of an arena is judged by that too (`tools/lab/stuck.ts` in the shared folder: 5 to 8 per cent of their time). The
  boost hangs in rows of `Cans` and lies on six `Pads` out at the edge, and what comes out of a crate is `ARENA_ARMS`. Things stand in few places with open lawn between
  them; `FIRST` has something to smash before everybody's nose at the start. What a round comes to is settled as its
  time is up (`Bout.counts`). It is kept close by `Evens` (game/evens.ts): those nobody drives ease off while they are
  ahead, hurry, raid more and have their next trick sooner while behind (`GIVES`: how far a side with people may be
  ahead first), blows cost whoever drives the less the further their side is behind (`SPARES`; turn `FINDS` when rivals got better
  or worse, the rest does next to nothing), and the golden bone comes down nearer to whoever is behind; all of it the sharper the more
  friends are on that side (`FRIENDS`), and never where people are on both sides. Both sides weigh about the same (`evened` in game/field.ts).
  Judge a change to it over whole rounds by a stand-in for a thumb, a new one and a good one, with other makes and
  fields each time, thirty or more of them (of two rounds one may well end 2,000 apart, so sixteen tell little): how
  much they gather and bring home, how long they stand still, and who wins (a new one a little more than half of them in
  teams, and one in three on one's own, 2nd as a rule).
- **In the arena blocks are easy to get, and lost only by a hard smash or a shot** (Joel: "the pick up of debree is to
  hard, it build to little to the car", then "you should only be able to steal when someone smashes hard or shoot you ,
  add missiles and other fitting weapons"). What somebody breaks, blows up or knocks off another is theirs (`owed` in
  game/scrap.ts): it flies after them wherever they go, and nobody else gets it on the way. Whoever is only followed,
  bumped into, or runs into something themselves loses nothing. A ram counts from `RAMS.from` on (about half of a car's
  own speed: below that most of them happened to somebody rather than were done), and for whoever has their nose in the
  other (`Bout.rammed`); what is let go at somebody says in a `Hit` what part of a pile comes off and how much of that
  flies over (`Bout.hits`). Whatever takes something off somebody goes by `Bout.mild`: the glove and the whirlwind did
  not, and cost whoever drives three times what all else did. What a side brings home is its `Planet` (game/planet.ts,
  Joel: "like a floating ball of debree like a planet"): a ball of cubes over the middle of its dome, filled from the
  inside, that others raid by driving or jumping into it flat out (`Scrap.raids`, `Bout.raids`) and shoot pieces out of
  (`Scrap.grabs`); what they knock out is owed to them, and trails them until they are out of that dome. Each phone
  counts for whoever drives it what comes, goes and gets home (`Sums`, game/sums.ts, ui/sums.ts: "+209 STOLEN" beside
  the vehicle and under the words at the top, and nowhere else: those lines, two at most, are for what others do).
  Rivals do all of it too: at most one a side raids at a time (`RAIDS` in fetcher.ts), whoever has been in a planet has
  something else to do for 9 seconds (one that likes it did nothing else: 11 raids a round, up to 22), all that one of them
  has out of it is said once in 12 seconds (`RAIDS.told` in bout.ts), and whoever drives and is behind is robbed less
  (`Evens.robs`). What keeps it from being unfair: nothing comes off anybody under their own dome, no
  smash takes more than 70 per cent of a pile (`RAMS.most`), and one that nobody drives takes less off somebody who does
  (`KIND`). In `solo` there are no homes and so no planets: all one has is what one has on, so less comes off (`KEEPS`),
  and less and less the longer one has had it (`Load.sets`: with every second 4.5 per cent of what is loose yet holds), one
  waits longer for one's trick (`FILLS`), and whoever has the most has everybody after them, driven or not
  (`Evens.hunts`), while the others go all out only once they are a good deal behind whoever drives (`ALONE`). Without
  that a block stayed on for 18 s, the lead changed 23 times a minute and who won was luck. Judge it by a hundred rounds of
  a stand-in for a thumb that throws its pile and uses its trick (`seen.py` in `tools/lab/size` of the shared folder): of six
  both a new one and a good one come in 2nd as a rule, a new one wins one in three, a good one a little under one in two
  (`SPARES.leads` turns that: how much more a hit costs whoever drives and leads), and whoever has the lead with 30 s left
  wins two in three (one in ten before blocks held; smaller blows alone, `KEEPS` down to 0.24, did not help). Whoever drives and
  is blown up there still has what held when they are back (`Bout.spills`, `returns`): before that it was the end of the
  round for them (none of 36 was won, 7th of eight). One that nobody drives loses all of it, or there were no jackpots. In teams judge it by: how much of a broken thing is on whoever broke it after 3 s
  (nearly all), what a raid brings (300 to 500 of 3,000), and how often the lead changes.
- **A round of an arena has an end one plays for, and no stretch with nothing to do.** In teams whatever gets home in
  the last 20 seconds counts double (`FINALE` in game/bout.ts, `Bout.times`): said once at the top, and "x2" stands
  beside the clock from then on (`Bout.late`). Whatever a wonder brings home goes by `Bout.times` too. Everyone for
  themselves nothing counts double: over 48 rounds that had whoever drives win 2 of 24 and not 6, and the lead change no
  more. What was destroyed comes down again first where somebody who drives has got nothing for a while, before where
  they are heading (`DULL` in game/drops.ts; all else comes back behind their backs, `QUIET`). What is unloaded at one go is a feast there the bigger it was
  (`Bout.feasts`, `Planet.feast`). Judge a change by whole rounds (`ten/reports/5/rnd.ts` in the shared folder): how long
  one gets nothing at all, how often who is ahead with 30 seconds to go still loses, and that nobody runs away with it. With
  all in it, over 56 rounds in teams, whoever leads with 30 seconds to go wins 5 to 7 in ten, the lead changes four times
  a minute and for the last time 3 to 8 seconds before the end (in one round of twenty more than a minute before it).
  Taking away the double count, or only 7 to 70 per cent of what `Evens` does near the end, has a lead hold in 65 to 88
  per cent and change for the last time 16 to 48 seconds before the end (`ten/reports/5.md`).
- **Whatever makes a rival want something more makes it want to be home less.** With each round of work foes, houses and
  planets were worth more to them, and what they had on them was not: a side drove about with a thousand on each, brought
  nothing home for up to 88 seconds, and all of it in the last ten. So the more one has on the keener it is on getting that
  home (`LOSES` in game/fetcher.ts): nothing comes in for 20 s at the most as a rule, the lead changes half as often again
  and rounds end nearer to one another. Look at that after any change to what they want: `gap.py` in `tools/w/ten` of the
  shared folder.
- **How one smashes in the arena matters** (game/bout.ts `rammed`, `AIMED`; chains.ts, debts.ts). Into the side of
  somebody or from behind it takes the most, along them next to nothing, and nose to nose only the slower one loses, both
  are thrown back; who struck goes on through and the other one is sent off (`sends`). `rammed` gets how fast each of them
  came (`came`), as a `knock` before it changes that. One smash after another is a chain (`CHAINS`: x2, x3, three seconds
  for the next one): what breaks then is worth more (`Scrap.enriches`), and somebody smashed has gold on top (`Bout.pays`).
  Whoever was robbed has some seconds to get more than that back from who has it (`DEBTS`, `Bout.robber`: GOT BACK; who
  it is is shown only if it was a good deal and they are near: `CHASES`).
  What a big thing costs whoever drives into it, and for how long time stops, goes by its cubes (`HEFT` in smash.ts).
- **Whoever plays an arena for the first time can follow what happens** (what a whole evening of playing it as somebody
  new came to). A blow has one for a moment (`Vehicle.reels`): the picture stands still meanwhile, whichever way that
  spins the vehicle, and only then goes round after it (`HELD` in game/chase.ts); blows that come one upon another throw
  nobody higher than one good one (`Air.most`: 670 blocks up in the canyon before that), nor whoever drives further than
  a bit (`Air.along`), and the picture goes up with them (`ROOM`). Whoever drives comes down from one sooner than others and
  is off again at once (`REELS.falls`, `again` in vehicle.ts). Whoever was struck, and lost enough by it, is left
  alone for two seconds (`MERCY` in game/bout.ts; they light up, `glows` in heap.ts, and never blink), and whoever was hit or run into at all is hardly worth
  going for to the others for six, or nine each for themselves (`RESTS` in game/thieves.ts). Judge a change to any of that by how much of a round
  whoever drives flies about or slides and cannot do what they want (`tools/lab/thrown.py`): 10 per cent in teams, about
  17 each for themselves; before that it was 15 and 29. What is said is said once and where one looks: what comes and
  goes beside the vehicle with the name of whoever had it (`Sums`, `Sums.taker`), what one holds by its button, and in
  the lines at the top only what others do. There is one thing to read at a time (`Lines`,
  ui/lines.ts): what is big before what is bad before the rest, and tips once nothing else is to be read. What to do is said by the `Coach`
  (game/coach.ts), one thing at a time and short enough for one line of a phone, when there is a use for it, and never
  again once they have done it (`kept().knows`). Names and signs over the pitch keep
  off what is on the screen already (`Clear` in ui/clear.ts), and off the words that are told, by where those are on that very
  page (`Clear.read`), as upright and in a big window they are elsewhere. Wreckage right before the eye is drawn smaller (`LOOMS` in
  game/pieces.ts). `tools/w/feel` in the shared folder plays rounds as somebody new would and takes a picture every two
  seconds: look at those after a change.
- **A round is short, gets hotter and is not cut off** (Joel: "when there is 1-2 minutes left you wonder will it ever end").
  One of three minutes was the same from its first quarter on: as many blows, as much on everybody, as open who wins; and in
  its last twelve seconds nobody did anything but drive home. So it is `LASTS` (bout.ts: 120 s, 105 alone), with something
  of its own in each stretch, told by seconds LEFT, and `Finish` (game/finish.ts) ends it: from 50 s on tanks fill and
  tricks are back sooner and rivals dare more (`heat`), in the last 14 those of them with little on stay out and stop whoever
  is on the way home (`LATE` in fetcher.ts), all of them are home with their last load 4 s sooner than they have to be (`EARLY`
  in finish.ts: whoever drives lost one round in five in its last five seconds from ahead, and hardly ever won one there; now it
  is the other way round), a drum beats faster, nothing is taught any more (coach.ts), and at 0:00 it goes on
  for a LAST RUN of 8 s at the most, as long as a side on which somebody drives is behind and has enough on the way home to
  turn it (rivals had one too, and took two of three rounds with it that whoever drives had won at 0:00). An early win for a
  side far ahead was looked into and left out: of those half as much again ahead with 45 s left three in seven lost it yet.
  Alone less comes off per blow (`KEEPS`), or who leads means nothing until the last second. Judge a change by the blows in
  each three seconds of the last thirty, how often the one ahead at 60, 30 and 15 s left wins (it is to go up), and when the
  lead last changed: `arc.ts`, `arcq.py`, `arcread.py`, `lateh.py`, `runs.py` in `tools/lab` of the shared folder.
- **What is let go at one another in an arena** is one button and always to be had: crates hang one by itself in each place
  (`crates` of a `Pitch`), bigger than those of a race and back after `LATER` s, and under what is out
  of them lies one's own trick (tricks/). Each is a file of its own with its numbers at the top (missiles.ts, hooks.ts: a
  magnet on a chain, waves.ts: a ring that runs over the ground, lasers.ts, balls.ts: a wrecking ball; gloves.ts,
  twisters.ts, the rockets and raids.ts are older), and what one sees of them is fx/arsenal.ts, in the colour of whoever
  let it go. All of them are seen and heard to come, and there is something to be done about it: one jumps over a
  missile or a wave as it gets there (`Arms.comes`; JUMP turns red then: `Ears.jump`; `Ducks` is how rivals do
  it), any blast, wave or ball sets a missile off in the air (`Missiles.shaken`), a laser is a thin red line before it
  burns (it stays on whoever it was set off at, goes through everybody in its line, and those of rivals come round
  slowly enough to drive out of), and one is safe at home. A missile keeps low and gets over what stands in its way
  (`CLEARS`), else half of them ended in a tree; it goes up after somebody only if they were up there before they had to
  be (`goes`), so whoever jumps when told has it go by under them, in every make: try that with a low one too. `FINDS`
  says how far off each finds somebody: it is a wide pitch, so missiles go far, those nobody drives are drawn to where
  somebody does (`Evens.draws`). The ball flies at the end of its
  time (`Balls.flings`), the six rockets are `SMALL` missiles, a wave `sweeps` what is nobody's. A new one is a name in
  `ARMS`, `ARENA_ARMS` and `TRICK_ARMS`, its sign, model and file, `SHOOTS` for the rivals and its line in `HOLDS`, `NEXT`, `FINDS`.
  Judge a change by whole rounds: how often there is somebody to shoot at while one has something (about a third of the
  time), how many shots are let go at whoever drives and how many strike.
- **Every arena round has a twist, and another one than the round before** (game/twists.ts, `bout.twists`; Joel: "a game
  seems alot of the same"): for sixteen seconds one simple rule changes what is best done: it rains blocks in one place, boost
  without end, one weapon for all over and over, jumps as on the moon, the domes are down. Each is told in two words, with one line
  on what to do (`urges`, said by the `Coach`) and a sign beside the clock that runs out. It comes once about half of the round is over
  (`ONCE`), waits until nothing else great goes on (`Stage.free`) and leaves the last 36 seconds alone; with `?calm=none` there are two
  (`AT`). With friends they come from the party's dice alone. While the domes
  are down nobody is `housed` (safe); whoever wants to know where somebody is asks `domed`. What pulls things down is the world's
  `air`, which a twist may change: read it, never keep it. A new one is a name in `TWISTS`, its `WORDS`, what it does, and why a
  rival cares (`TWISTED` in fetcher.ts). `?twist=rain,moon` has those two come up, `arms,ball` that weapon, `none` nothing. Judge
  one by ten seconds of it beside the same ten without: if how all of them drive does not change, it is only a look (meteors were).
- **There is more than one arena, and each has one big idea of its own** (`PLACES` in world/worlds.ts: the stadium,
  the moon base, the funfair, the canyon and the frozen lake, each a world in teams and one for `solo`; `RULES` for what
  the ways to play are called). What they all
  have is `Pitch` (world/pitch.ts): the edge, `inside` it or not, the homes, crates, pads and rows of cans, and whatever stands in one
  half stands in the other turned half round, so that neither is the better one. What is its own is what stands there,
  the land about it (`Beyond`), how it is looked at (`looks`), its `air` and its `poses`: where one's own vehicle stands
  on the first screen, with the best of the arena behind it and friends beside it. A new one is its file, its models, a
  row in `PLACES`, a scene in `scripts/v3-shots.mjs` and that picture in ui/where.ts. The rules never ask which arena it
  is, only what it has: `world.air`, `bout.wonder`: the one great thing that is there nowhere else, a cannon in the
  stadium (`Wonder` in game/wonder.ts: set off by whoever rams it, what it is worth to rivals, whom it comes at, its marks on the map, its
  tips). What stands behind the edge is only there to be looked at (`Bout.rim`): nobody is led there or goes for it.
- **The moon base** (world/moon.ts, models/moon.ts; Joel picked "Hardly any gravity. You jump over half the pitch, and
  blocks fly high and come down slowly") is its `Air` (world/air.ts: how hard it pulls, how a jump goes up, how cubes
  fly). Where that `slams`, JUMP is SLAM once one is up there: straight down (`SLAM` in game/vehicle.ts), led to whoever
  is under one (`Smash.below`), who sees a red ring close on them, as the driver sees where they come down (`Below`,
  game/below.ts). In the middle stands a `Rocket` (game/rocket.ts, fx/moon.ts): it flies off the way it is rammed, so low
  that the picture has all of it in it (the eye looks down: what is higher than that is never seen from near), takes
  along what stands in its way, bursts and rains cubes where one pushed it, and half a minute later the next one lands. Rivals do it all too: how they
  leap over what is in the way and when they let themselves fall is `Leaps` (game/leaps.ts), what the rocket is worth to
  them `Rocket.offers`, and they leave it alone at first, so that whoever drives has a go at it. The ground is in
  heights (`Lies` in world/ground.ts), cream white with blue-violet seas and bright rays out of the craters, the sky has no air
  in it (engine/space.ts: stars, a band of lit clouds, and the earth, laid out of squares). Judge a change by whole rounds: every vehicle leaps about twenty times in one, one or two are up there at a
  time, and a slam from up there is seen coming. A stand-in for a thumb has to slam too (`tools/w/things`, `SLAM=1`): each for
  themselves one that never does wins no round at all, and one that comes down on three others every second.
- **The funfair** (world/fair.ts, models/wheel.ts, fair.ts, beach.ts; on the card for Joel "a giant wheel in the middle
  that rolls loose when it is rammed and flattens whoever is in its way") has a `Wheel` for its wonder (game/wheel.ts; what
  one sees of it is wheel-look.ts and fx/wheel.ts). It is a bowling ball: it rolls the way it is pushed, led to a dome if
  that is about where it goes (`LEADS`; where there are none to somebody), and belongs to whoever pushed it last: over all
  who are not on their side, through the skittles at the end of the lane, into the others' planet (`SMASHES`: once in some
  seconds, no more than a third of it) or home, where it is worth what it is made of. Driving right into one that comes
  sends it back. When it is slow it falls over and is cubes, and the next one comes down on balloons. It is seen coming:
  arrows on the ground, a red arrow at the edge of the picture (`beware` in ui/goals.ts), a round mark on the map; rivals
  see it late or not at all (`Shuns`). As it goes by the eye one's own vehicle is seen through it (`bars` in veil.ts).
  What turns by the clock alone is a `Kind` that `turns` (the carousel; its waltz is sound/organ.ts), what goes round
  the pitch is the world's `runs` (the coaster's train), `sparks` is a box of fireworks. Judge a change by whole rounds:
  the wheel rolls about four times in one and for a quarter of it, and flattens about two.
- **The canyon** (world/gulch.ts, models/hoodoo.ts, gulch.ts, steam.ts; on the card for Joel "rock towers stand all over
  the pitch, and one you ram topples onto whoever is behind it") has `Towers` for its wonder (game/towers.ts; one of them
  is a `Tower`, tower.ts, what one sees of them is towers-look.ts and fx/rocks.ts): dominoes. One line of them winds
  through the whole canyon from dome to dome, through the giant one in the middle, and there are two rings. A tower that
  is rammed falls the way it is pushed: onto a foe who is right there, else against the next one, and that one against
  the next (`LEADS`), as fast as a car on a boost, until there is a gap or the last of them comes down on a dome: the
  longer the row, the more it knocks out of that planet (`BREAKS`). So one saves one's own by knocking a tower out of a
  row that comes. It is whoever's began it: foes under one are squashed, the own side is only thrown up, half of the
  cubes are theirs, and what comes down on their own dome is brought home. The whole way of a row is worked out as it
  begins (`follow`) and again each time one strikes: arrows on the ground show it, the map does, and the red arrow at the
  edge of the picture says when it comes at one. Half a minute later a tower is pushed up out of the ground again. For
  whom nobody drives a tower is a rock like any other unless they mean it (`means`): first they brought down twenty-five
  rows a round by running into them; now a side goes for one of those that hit a planet or somebody, and then rests
  (`RESTS`). What stands there and lies far off is red rock in layers; the ground is not: golden sand, with a broad band of clay or
  lilac here and there (`STRATA`), as whoever drives was lost on red, orange and violet. Gold and gems are in the hearts of the
  towers (`ORES`), a lake of white salt lies about each dome (`SALT`). A steam train goes round it all, and the gold
  trains cross it on two lines (`GOLD`) no tower stands on. Judge a change
  by whole rounds: about 11 rows in one (22 before others left them alone out of their turn: `Stage.yields`), half of them by
  whoever drives, 60 towers down, one or two rows that hit a planet.
- **The frozen lake** (world/lake.ts, models/lake.ts, huskies.ts, catfish.ts; on the card for Joel "everything slides, the
  ice breaks where somebody slams down or blows up, and something huge swims under it") has a `Catfish` for its wonder
  (game/catfish.ts; what one sees of it is catfish-look.ts and fx/cod.ts, its body follows its `Trail`). It is after whoever
  has the golden bone (`follows`): it swims beside them, where they see it through the ice; a red ring lies where they are
  about to be, and whoever is still in that at its end is swallowed, and the bone lies there; whoever is not gets gold
  (`LUNGES`). Led into the others' dome it comes up under their planet and takes a bite of it (`BITES`), once a bone. A drum
  beats the faster the sooner it strikes, for whoever drives and has it. Without the golden bone (`?bone=none`) it has a bait
  of its own, a golden fish that hangs between two poles over the hole in the middle. The two
  icebreakers lie across the middle, as far from one dome as from the other. What
  the driver had better do while they have to do with a wonder is `Wonder.urges`, in the place of the tips.
- **Ice** is a floor one slides on, and one that is looked into. How a vehicle holds there is the world's `slick`
  (`SLICK` in world/scene.ts, `ICE` in game/vehicle.ts): it turns as anywhere, goes on the old way for a while, and a
  slide fills the tank; a thumb has to be answered sooner there (`BEHIND.round` in input/hands.ts), or one swings to and
  fro past what one points at. The world's `ice` has the renderer draw all that stands on it once more upside down, near
  the eye, before the ground (`Still.ice`, `MIRROR`), and the ground lets through what is green or turquoise in it (`ICE` in
  shaders.ts; blue is a side's); what is drawn as `sunk` (`Renderer.sunk`) is under it. Under the ice there is water (`Under` in
  world/water.ts), so a hole fills up; a dig there is `cold` (white cracks and no soot: `CRACKS` in world/ground.ts), and
  a world that `freezes` has its holes shut again after so many seconds (game/freezes.ts, `Land.swap`), never over
  somebody. What things are worth is by how big they are, so what is big and of nothing much says how much less
  (`Kind.pays`): with snowmen worth as much as houses nobody robbed or raided any more.
- **What a rival in V3's arenas is like is a row of numbers a make** (`CHARACTERS`, game/characters.ts: what it likes, whether it
  robs, guards or hops, how well it aims), never a branch in the rules, and a new make needs one. Whoever is before
  the nose of one who drives is worth more to those on the other side (`DRAWS` in evens.ts), and nothing there is worth much to two that nobody
  drives (`CALM`); mates come for whoever is after them (`HELPS` in fetcher.ts: that is what they are seen for) and leave them the big thing they
  are nearer to (`LEAVES`), and `SHARED` things have one of them at a time. Judge a
  change by thirty rounds or more with `watch.ts` in `tools/lab`: who wins, `live` (how often something goes on in sight),
  `same` (how often two are after one thing).
- **What was at stake at every moment of a V3 round is there with `?calm=none` only** (game/stakes.ts, `Stakes`; ui/stakes.ts says it):
  more for much brought home at one go (`HAULS`), a price on whoever had the most off others (`WANTED`), who took the lead. Each was good by itself, and
  all of them together were what nobody could follow. What is left says what whoever drives can do something about, alone: how many are missing to
  the next place. The board says what each was the best at (`titles`) and how it stands with the rival or among friends (`Strip`; `grudge` where there
  is neither).
- **The cup is a round in every arena, and the arenas know nothing of it** (game/cup.ts: pure, what is worth what).
  A `Cup` is only where it began and how its rounds came out (`Result`); the table, who leads and who has won are worked
  out from that, so it is kept on the phone (`kept().cup`) and told to friends in a few letters (`Plan.cup`). Everyone for
  themselves it is points for places, in teams the rounds a side has won and then its blocks; the last round counts
  double and a round is as long as one by itself (`LASTS`). The game gets a `Heat` with `lineUp(who, heat)`: the same
  ones again, whoever leads first (`heat.field[0]`: the crown over them, seen from anywhere, says whom to rob), and
  `crowns(best, side)` puts up the podium (game/podium.ts, models/podium.ts), which stands on any world's ground and is
  looked at by a camera of its own. What one sees of it is ui/cups.ts (the first screen, the table), ui/standings.ts
  (between two rounds) and ui/podium.ts. Online whoever has the say tells the next round as the last one is over
  (`Online.counts`), and `seated` keeps everyone on their side. Judge a change by whole cups, all five rounds, a dozen
  of each way and vehicle: before the last round first and third are 1 to 10 points apart, more than half of those who
  lead then do not win, and a new driver comes in 3rd or 4th.
- **What there is to win in V3 is worn and does nothing** (game/prizes.ts: `LIST`, four sorts of seven things, each with the
  place and the deed it is had by). Hats are models/hats.ts, coats of paint models/paints.ts (what is painted is the same
  vehicle, block for block, with a `Stock` of its own), trails fx/trails.ts, horns sound/horns.ts, which one also sees
  (`blares` in fx/cheers.ts). No rule asks for any of it: a round goes the same way with and without (finery.test.ts). What
  whoever drives here does is counted in `game.deeds`, by a `game.did(v, 'strike')` where it happens; the `Locker`
  (game/locker.ts, kept as `kept().stash`) makes prizes of that; `Dressing` (ui/dressing.ts) tells it beside the count, has
  it on them there and then, and owns the wardrobe on the first screen (ui/wardrobe.ts), where all of it can be tried on.
  `Finery` (game/finery.ts) knows what everybody has on: the one here, friends by what they say (`Seat.wears`, four
  letters), and some of the rivals. The small pictures are made out of the models by the builders (engine/portrait.ts).
  A new thing is its name, its `Row` in `LIST`, its model or recipe, for a trail or a horn what stands for it (`CHARMS`), and
  a `Deed` if nothing counts that yet. `?still&wears=1234` puts one of each on, `/?show=bruiser&paint=all` shows the coats.
  Judge what it takes by whole rounds of a stand-in for a thumb: a horn in the first round in its arena or the second, a
  coat of paint in two or three, a hat with some luck or practice.
- **In the arena a thumb points where to go, and a thumb is late.** `Pointer` (input/hands.ts) makes a way in the world
  of it, on the picture as it was when the thumb was told (`Chase.seen`, a third of a second ago), led on if that way
  goes round (`LATE`). Flicked back (`FLICKS`) it keeps to one way, as the picture comes round after it; one that got
  back there after something it points at does not, or the vehicle goes round and round that for good, which is what one
  in fourteen drives came to. The vehicle then does what it takes: it slows down and turns sharper for what is far off
  its nose (`CUTS`), whips round on the spot when it stands (`WHIPS`, in vehicle.ts), points its nose past the way it is
  to go where it slides or hovers (`ICE`), is led to the thing that is meant (`MEANS` in smash.ts, `AIMS` for whom one
  goes for on a boost), and the boards lead it round (`BOARDS`). Without all that it drove round and round what it was
  pointed at, which is what "hard to drive" was. Judge a change by how long thumbs of several sorts (0.15 to 0.3 s late,
  a little wrong, moving only when that is worth it) take to get to a place at every angle, distance and speed, to
  things, and right round, before and after it: `turns.ts`, `gets.ts` and `back.ts` in `tools/lab` of the shared folder.
  It is 1.5 s to a place and 0.9 s to a thing, and one in five hundred takes more than 5 s.
- **Keys, a wheel and a gamepad say only which way round** (`want` is null), so they get the same help another way (`HARD`
  in vehicle.ts): held hard over for longer than a short bend takes the vehicle slows down, and turns as evenly as before,
  as whoever is late lets go in time only of what turns evenly; and let go, they mean the thing before the nose (`goal` in
  smash.ts). Judge a change by people of several sorts, on the lawn, on ice, on the moon and online: `keysto.ts` (`DEAD` and
  `LEAD`: how exact they are, how soon they let go) and `keys.ts` in `tools/lab`: one in a hundred never gets there; before
  that it was one in eight, nearly all on ice and more than half online.
- **In the arena JUMP pressed again in the air is a flip** (`FLIP` in game/vehicle.ts; where the world's air `slams` it
  stays a slam): over once the way the thumb points, or the keys that are down, with a burst of speed that wants no tank;
  with no hands on it, it is a hop. With a load on, that load flies off as well (`Throws`). While it goes over (`Vehicle.flips`) and is fast enough (`FLIPS` in smash.ts) it is
  `hot`: whoever it hits is blown up, and it is led to somebody near that way. One that follows too soon on another has
  little in it (`fresh`, `rests`), or everyone would flip all the way instead of driving. It ends a blow (`reels`), is
  over before the wheels touch, and only the vehicle turns, never the camera: whatever is piled up on one goes by
  `Vehicle.frames`. Down again with the nose the way one goes pays a little boost, sideways costs speed (`LANDS`). A
  thumb held to the side is a drift (`SWINGS`): the tank fills, and it flies along once it is straight. The picture comes round
  after the vehicle, which goes straight on for a moment meanwhile, so what goes on to the same side `again` is one drift, not two. How a make jumps,
  falls, bounces, flips and leans is `Spec.air` and `sways`: turn those to tell makes apart, never `turn`, `grip` or
  `nimble`, which are what a thumb gets there by. Judge a change by the steering labs (nothing may change there) and by
  whole rounds with stand-ins who flip and who never do.
- **V3's missions are worlds with `Orders`** (`MISSIONS` in world/worlds.ts: milk, convoy, catnap; world/orders.ts):
  tasks one after another, each about whatever bears its `tag`, crates along the road, the big one it ends with. Each
  lies in the country of a track, laid out anew: what only a race needs is split off in `Forest`, `Canyon` and `Town`
  (`planOf` gives the town without houses where a camp's `grounds` are), and `lay` also says where the cats are
  (`laid.cats`: `later` for one that is not there yet, `lurks` for one behind a front door). What they build is
  models/camp.ts, floors poured in world/camps.ts; `Kind.tough` is how many hits it takes, `opens` lets out the
  `held` crowd. game/mission.ts runs it (`game.mission`, null in a race): who wakes when a dog comes near (one that
  sleeps costs nothing), what counts, three lives, three bones, and who hurts whom (`bears`: dogs never each other,
  cats a third). Judge one by whole missions driven by a stand-in for a thumb, good and new, in all ten vehicles: all
  of them win, a good one within `quick` or near it, about one vehicle lost, and never long with nothing to fight.
- **The cats are vehicles** (`CATS` in game/cats.ts: `Spec`s; `kind: 'post'` for what stands still) with a `Mind`
  (game/minds.ts; the driver's mates in mates.ts): what it does with its hands, step by step, as a rival does. All that
  hurts is seen coming: a gun lights up before it shoots (`Paw`), what is thrown high has a ring where it comes down
  (game/lobs.ts). The big one is a `Big` (game/boss.ts) and what it does is a generator, act after act (`lives`: `yield`
  its hands for a step, `yield*` another act; `waits`, `roars`, `charges`, `sees` stars, which is when to shoot): king.ts,
  train.ts, boots.ts. A new one is such a file, its `Spec`, its model, a line in `BIGS` and its `NOTES`; `stands` has the
  picture be of both it and the driver, and as it comes apart (`Mission.falls`) `View` looks at it most of all.
- **People play V3 together by each phone working out the same race** (`src/net/`): all that goes between them is
  what their hands did, turn by turn (`TURN` in match.ts, 30 a second; log.ts). So whatever the rules do has to come
  out the same on every phone, to the last bit: no `**` and no `Math` browsers differ in (engine/exact.ts puts our own
  in its place; `sq`, `cube`, `pow`; ESLint watches), heavy work a rule waits for is an errand, which counts so many
  steps after it was asked for (work/errands.ts), nothing is left over from the race before (`Game.sweep`), and no
  rule asks who of `game.people` is `game.me`, nor for a setting. A `Party` in `lineUp` says who drives what, who of
  them is the one here, and the seed; `seat` has the dog drive for one who is gone. `game.print` is one number for all
  there is: party.test.ts holds phones of other sizes and speeds to the same one, and a phone that comes to another
  works the race out anew. A picture between two steps is nothing to the rules: a step begins with no part of a vehicle in
  its place (`Game.step`). After a change to what hits, breaks or flies play whole rounds on phones that have little in
  common (`n7/ten/all.py` in the tools, its kinds `lost` and `friend` first): one round in a hundred may tell.
- **One of those who play together has the say** (net/gathering.ts: whoever has been there longest): what is driven
  first, and in which turn everyone's hands count; after a round all of them pick what is next (net/picks.ts), and that
  phone does it. The others follow, each at its own pace, and nobody waits for a bad connection but the one who has it. If that one goes, the rest tell each other the last turns they know and the next
  takes over. A `Wire` (net/wire.ts) is all this needs: tell everyone the latest (any word may get lost), and say
  something to one of them. There are three, and `wayOut` (net/ways.ts) picks: between windows of one browser (tabs.ts),
  between pages on claude.ai (page-room.ts, 4 KB at most in all that one tells of oneself), and on the web (hall.ts):
  straight from phone to phone where they find a way (line.ts), else by the lobby server (`/hall` in packages/signal,
  halls.ts, which hands on what it is given and knows nothing of the game). A room there is a name in the address
  (`?room=`) and belongs to nobody: it is there for whoever has its link, a phone keeps the name (`kept().room`), and a
  server that is asleep or gone ends no race. Only pages of one build work out the same race, so each says which it has
  (the name of its script, net/build.ts); those of another are not counted in but told of, and one that is behind what is on
  the web loads itself anew before it goes to a room, and then goes right there. Judge a change with `Air` (net/testing.ts):
  phones that lose words, are put away, come back and leave, by dice; then with real windows, as a page nobody looks at
  stands still.
- **What hands do online counts a moment later, but is seen at once** (game/ahead.ts): the own vehicle is shown turned
  and moved as it will be by then (`game.shown()`: the picture, its smoke and its sound go by that; who is hit, and
  where, goes by `game.me`), and a thumb means a lane of the road, not a way to point (`means`), or one would run wide
  of every bend; in the arena it means the thing it points at, or a place out on the lawn if there is none (`LAWN`), gone
  for from where the vehicle will be (`goes`), or one goes round and round it. The picture does not have it where it will
  be, as things break only when it gets there, so its nose points at what it will get to, seen from where it is shown
  (`nose`): whoever steers by the picture, with keys above all, missed everything otherwise. Judge it by laps of a stand-in for a thumb
  at 0, 100 and 250 ms, and in the arena by how long it takes to things and to bare places (`LATER=30` for `gets.ts` and
  `turns.ts` in `tools/lab` of the shared folder).
- **V3's picture stands between two steps of the rules** (game/between.ts, beat.ts), so all glides alike on a screen of
  60, 90, 120 or 144 pictures a second. `Beat` says how many steps a picture is due and how far the rules are ahead of
  the moment it shows; `Between.shows` has everything stand there, draws, and puts it all back to the last digit, so no
  rule ever knows (between.test.ts holds a round's `print` to that). Much goes on only every other step (loose cubes,
  scrap, missiles): something new that flies is a line in `flying` or `drifts` there, or it trembles at 120. A headless
  browser shows 60, where nothing is in between: call `shows` with half a step to see it. `Pace` gives up sharpness
  before evenness and leaves alone for a while what was too sharp; it `rests` at 60 while there is only something to
  pick or to read (30 once nobody has touched that for half a minute), and no more than four million points are ever drawn
  (`POINTS` in main.ts).
- **A V3 picture that is late is made up for at once, not a second later** (src/pace.ts; Joel: "not so smooth", 18 to 44 pictures
  a second for three seconds after GO). Where a fast screen gets a picture each time and four or five of twelve are late, it is every
  other one from the next on (`TOO`), also for who asked for 120; all of them are tried again once there was room for some seconds
  (`AGAIN`), ever less often if that comes to nothing. While even those are late, less of what is done by and by comes into each (`spare`,
  which `Kept` goes by; the ground right before the eye always comes, and with a quarter of it what is missing is 450 blocks off).
  Judge a change by made-up phones first, as this container cannot be late the way a phone is: `tools/w/pace` in the shared folder
  (`sim3.ts` one like Joel's, `sixty.ts` nine slow ones, with a chip that works on while the last picture is shown and one that waits for
  the screen: a rule that only gave up sharpness where that helped left half of those at thirty a second).
- **V3's page only shows and asks**: the game says what happened in `news` (words) and `noises` (sounds), emptied once
  a frame. The screens are plain DOM over the picture (`src/ui/`: picker, lobby, sheet, hud, map, names, board, logo; page.css;
  `keep.ts` for what is remembered; not what one reads in a round of an arena: engine/signs.ts) and the picking screen is the grid itself seen from near (`View.near`; in the arena
  `Chase.shows`, which goes round until nobody stands between). **The arena is the game** (Joel, 2026-12-23): races and
  missions are on no screen, nothing new goes into them, but all of them still work by their address (`/?world=canyon`,
  then PLAY) and are tested, as he may want them back; the screens they had are in git before commit "V3: the arena is
  the game". An arena's card is a picture out of the game (`pnpm v3:shots`, take it again when the arena, the light or what cars look like changes: one of ours, one of theirs and the one great thing; ui/where.ts says where a strip and a column of it have the most to see) and its map. `View.spot` tells
  where on the screen a place of the world is (the arrow over the driver's own vehicle in a crowd, `Game.pointed`).
  Big words lie over the picture only while nobody races; in a race they go in the line at the top (`Hud.say`). It
  has to fit 986x443, 771x306, 750x290 (the Claude app on Joel's phone) and upright 394x712. In a big window with a mouse all of
  it is bigger by `--big` (ui/big.css), and what is painted on a canvas asks `fine()` how finely. FULL SCREEN is `Full` (ui/phone.ts):
  whatever bears `data-full` turns it on and off, an app that refuses it is told of in `#refused`. A phone may take the picture away
  from a page that was left for a while: nothing draws from then on, or it would pile up, and the page loads itself anew as one is back (`minds`). `Pace` (src/pace.ts) draws every picture of the screen or every other one,
  nothing in between, and gives up sharpness when it cannot keep up. Sound (`src/sound/`) is made of oscillators and
  noise, no recordings: an `Engine` for the driver and the two nearest others, tuned by `NOTES`, the `Crowd`, and a
  recipe a `Noise` in sound.ts; what is far off comes later and duller, and all of it is shut in while time is slow. What is
  dear and sounds alike each time is taken down beforehand (takes.ts: a new one without a voice goes into `ALSO`), the
  echo is worked out for one ear alone, and the speaker is off while there is nothing to hear (speaker.ts).
- **Every make has a trick of its own in V3's arenas** (`src/tricks/`: a row in table.ts, a file each), on the button for what
  is out of crates: while that has nothing on it, and as soon as it would strike somebody (`first`; the weapon waits). It is one
  sentence, seen coming, with something to be done about it, and led to whoever is about there where one points (`seeks`,
  `veers`). Rivals go by `use` in its row, never by a rule of their own, and one that is ready sends nobody hunting (`HUNTS` in
  fetcher.ts): with that a side brought less home and lost. What evens makes out is `fills` and what comes off (`part`), people and
  rivals `FILLS` (tricks.ts), never how one drives. A new make needs its row, its file and its gear. `?tricks=none` is without.
  Judge it by 50 rounds: uses, hits, cubes, wins a make (`tools/lab/tricks/`, shared folder).
- **In V3's arenas whoever flips with a load on throws it** (game/throws.ts, fx/throws.ts; `?throws=none`: never). The magnet turns
  over with the car: all of the pile flies off that way as one great cube on a line of light, and comes back. Out it strikes, is home
  from the white line about a dome, or knocks a piece out of a planet; on its way back a foe can have a part of it (`GRABS`). It still
  is its thrower's (`Load.out`; `n` is all of it, `on` what is on the car). Rivals throw, and go for what comes back, in flings.ts; their
  flip is not `hot` as long as the pile is out, or whoever drives is struck and blown up in one. Judge a change by whole rounds with and
  without it (`whole9.py`, tools/w/ten2 of the shared folder): is less taken off those on their way home, make `FLIES` shorter first.
- **Rounds of a V3 arena are tied together by a match, first to three** (game/feud.ts, tally.ts; what one reads of it is
  ui/feud.ts). Alone a dog has it in for whoever plays: it is in every round, against them, with horns on, and whoever's side has
  won has a point, each for themselves whoever of the two has more. It tries the harder the more they have and the nearer it is to
  losing (`HARD`, by way of `Evens`); a cone is on whoever lost (`Finery.signs`: looks only). Friends play the same among themselves,
  by who has the most (`Plan.tally`).
  Judge by evenings of rounds by a stand-in for a thumb (`tools/w/again` in the shared folder): it has less than whoever drives in
  five to six rounds of ten, one match in three goes to 2:2, and nobody wins, or is struck, otherwise than with `?feud=none`.
- **What V3's effects are to look like: few big cubes, there at once and soon gone.** From where one sits small ones are grit,
  and each costs the chip as much as a big one; smoke that stays hides who one is after. What belongs to somebody says so in
  their colour: a missile's line (`burns`), what a magnet pulls (fx/pulls.ts). Whoever is struck is white for a moment. A ring that
  bends the air costs as much as it is big in the picture (`boxOf` in lens.ts), so what happens all the time has none (`still`). Judge
  a change by both builds filmed side by side, picture by picture, and by the chip's time at the moment itself and half a second later.
- **What a V3 vehicle carries goes with it as one** (Joel: "the car is almost not turnable when you have blocks on it, wobbly as hell").
  The wheels turned it as fast with 1,500 blocks as with none, but from 300 on a pile is nearly all one sees of it: it swung out of
  each bend by as much as a car is wide, pointed 14 to 25 degrees another way, rocked for two to four seconds, and was a ball that hid
  nose, wheels and tail. So it hardly leans, never turns after the vehicle, and is held so well that nothing goes over to the other side
  (`GIVES` in game/heap.ts: `slows` near twice the root of `pulls`); it stands on the roof, no longer than the vehicle is, and nose,
  flanks, wheels and tail stay free (`SHOWS`, `TAIL` in game/seats.ts); and the springs of a laden one neither bob nor roll (`LADEN` in
  vehicle.ts), but it jumps as high. Whoever changes any of that judges it from where one sits, by `tools/w/drive/load` in the shared
  folder: `pile.ts` (how far off the car's way the pile is, and how long it moves on), `shape.mjs` (stills all round it), `slalom.sh`
  (films of a thumb that goes left and right), `turns.ts` and `gets.ts` with `LOAD=1500` (late thumbs).
- **Every round of a V3 arena is played at another hour** (world/moods.ts: what each arena has, and in what order; `Days`): the
  sun is lower, the sky and the haze are others. All that is kept is painted anew before a round as it is, so another light costs
  a picture nothing, and the land beyond knows all its suns at once (`SUNS`). The first is the sunny day on the arena's card,
  among friends too, who have it from the round's seed (`nth`); no rule asks for it. One has to see as well as by day: hold the
  darkest corner of each against tone.py, and what belongs to a home, the red rings and loose blocks against the ground; nothing
  but small snow floats in the air (engine/motes.ts): paper and big flakes were taken for blocks. `?mood=NAME`, `none`: its day.
- **What changes in the middle of a V3 round is set off by whoever gets to it**, and is a way to go or something to get, never
  only a hazard: the stadium's `Cannon` fires one where one points, the canyon's gold train (`Heist`, rails.ts) is robbed as it
  crosses, the lake's `Breakers` (ship.ts) are steered, one leaps into the saucer of the moon's `Burglar` for the blocks it beamed
  up, and out of a rammed carousel at the fair run `Horses` full of them; `?change=none` leaves it out. What has hold of somebody
  is a `Taker` and moves them (`v.taken`). A second great thing goes through `Pair` (`bout.great`): both are told of a blow, so
  each asks if it was the one (`s`), and nobody is sent to the one while the other is under way. `Turns` has dice say who of those
  nobody drives is next, `keeps` is the room it needs. Judge one with and without it over whole rounds: two to four uses, as many
  for each side, no make with most of them, and who wins stays about as it was.
- **Each point of V3's picture is drawn once and tells of its edge** (engine/edges.ts; `?msaa=4` draws each four times over, to hold
  it against). What ends inside a point says so by the fourth number of its colour, beside the light it gives off, and the lens puts as
  much of the next point in as lies beyond. So whatever puts something solid into the picture ends in
  `says(shines, edge, gl_FragCoord.xy)`, the edge out of `edged(ends, at, dx, dy)` if `u_tells`; what one looks through fades out over
  its last point (domes.ts) and leaves that number alone. Colours are worked out in half the digits (`ROUGHLY`, engine/digits.ts): a
  phone does two of those in the time of one. Places, ways, distances, the clock and dice say `highp`. No computer shows a mistake
  there: `HALF=1` in the tools (`w/lib.mjs`) draws with a chip that goes by it.
- **What is small in V3's picture is calm** (Joel: "things don't look good unless I'm close"). A line a point wide between blocks two points
  wide is grain, so (`SMALL` in engine/shaders.ts) a point has as much of a line in it as lies there, of the lines every second goes as
  blocks get small, then every second of what is left, and two colours of one side go over into each other; where bigger blocks take over
  (`LEAST`) nothing of that is left, so nothing jumps. For it a rectangle says where it begins in its thing (over its two sizes in
  `face.y`, near by only: `many()` leaves that alone). Far off a side narrower than a point (`wide` in `FAR_VS`) is lit as all is that one
  sees about it, or it comes and goes. And what a low sun does to the sides that look back at it is bring out their own colour (`over` in
  `blockFS`): with white over it a blue car was pale in the evening and a black hat grey. Judge such things where one sits, point for
  point, in every light and as one drives by: `w/edges/phone.mjs`, `trio.sh` (the car at the start, by evening and by day) and
  `w/q/shimmer.mjs` in the tools.
- **A V3 program is told of a picture in one go**, as each call costs a phone about as much as the next, however little it says. Where
  the eye is, the light, the haze, the clock and all else that more than one of them asks for lie in two lists (`FACTS`, `TINTS` in
  engine/facts.ts); every shader begins with those (`KNOWN`, in `HEAD`), has a name for each and declares none of them. Something new of
  that sort is a line in `FACTS` and a `put` in `Renderer.writes`. The rest goes by `one` to `four`, `shows` and `corners` (engine/gl.ts),
  which say nothing that is known already; nobody unbinds corners, so whoever says something of any calls `corners` first. Judge a change
  by `w/cpu/same.mjs` in the tools (calls a picture, by whom, which of them for nothing) and `told.mjs` (whether each program knows what
  it did in another build). Whatever is turned on or off goes by `sets`, never by `gl.enable`, or it does not know how things stand;
  each page of meshes has two places of its own for its textures, from `FREE` on (engine/kept.ts), so a new texture that is
  looked up in every picture takes one below that.
- **All that is new goes to V3's chip before the first stroke of a picture** (`Renderer.frame`). A phone puts a picture together tile by
  tile, and one that writes into a texture in the middle of that has to wait for all that reads it, or to make a copy. So what the
  painter is told of all the new squares of a picture goes into one table, and five of those take turns (engine/soils.ts), what else
  changes with each picture into one of three lists that stay on the chip (`Turns`), none is written to that was read a moment ago, and
  whatever else has something to send does it there too. `w/gpu/speed/mids.mjs` in the tools names whoever writes later than that: only the
  painted ground's own copies may.
- **All new squares of V3's ground are painted together, step by step** (`Kept.stands`, `lot`). At full speed over a new lawn some five
  of them come into each picture, and each takes about ten steps: the shade of what stands, how high all is, what stands about, its
  light, what each block is like, its colours, and copies of those, each half as fine. A phone fetches and puts back what is drawn into
  each time that changes, so one square after another was up to 70 changes a picture, just as a round begins; now each step is done
  for all of them, side by side on one sheet (`LOT`, `Halves.lays`), and it is 23 however many there are, 13 of them the picture's own.
  A sheet is told first that nothing on it is wanted any more (`onto` in gl.ts), and whoever draws on a small part of a big one or of a
  table says which by a scissor. Right before the eye a square has a second picture, twice as fine, only where a block is broad enough on
  the screen to tell (`finely`), and none comes while one goes fast (`FLIES`): those were two thirds of all points painted at full speed,
  and one point in two thousand of the picture shows it. `gpu/start/count.mjs` in the tools counts all that, quarter second by quarter
  second from GO on.
- **What stands far off in a V3 arena is worked out only now and then** (engine/sites.ts): where each thing stands is told to the chip once,
  what there is to draw of it holds until the eye has gone a sixteenth of the way to it, and a picture puts the lists of those it sees
  one after another, no more. They are rows of numbers in one long list and not objects, as going to see some hundreds of small objects
  took longer than all that was done with them. For the same reason all kinds of things have the same fields (`ALL` in
  world/kinds.ts): what is asked of things of many shapes is looked for each time. Judge a change to what a picture costs the page by
  `w/cpu/beside.mjs` (both builds play the same round at the same time, eight times: three parts in 100 are chance), and look at
  `seq.mjs` (each call of one picture, in order). What a chip like that of Joel's phone makes of a shader is told by `w/ir3`.
- **What is dear on Joel's phone only Joel's phone tells**, and what is cheap here is dear there: there drawing each point four times was
  2 ms of 7, a picture put together out of the last few took longer than one drawn whole, WebGPU than WebGL, and four fifths of a
  picture go by corners, calls and passes and not by its points. Its chip changes its clock with load and heat, so two builds are held
  against each other by turns in one run (`w/gpu/turns` in the tools; `turns.js` shows any two), never one after the other.
- **Big moments in V3 are made of everybody's own blocks, and the eye stands still for them.** After TIME! what each has goes up
  under them as a stack (game/stacks.ts; rises.ts: how, and who wins is open to the last; words: ui/stacks.ts; a tap skips it),
  and the losers' blows up. When another is picked it comes down whole, with its dog, hat and gear on, on to the one that stands
  there, and that is pressed flat and bursts (game/swaps.ts), while the picture goes over from the one to the other softly
  (`Chase.glides`) and takes in all they have on (`TAKES`; `Juts` in tricks/gear.ts: a new gear says there how far it sticks out).
  A round begins with every vehicle whole, and the eye near one's own, from where it glides straight back while the lights count
  (`OPENING` in chase.ts). They flew together out of blocks in both places before, which Joel called "blocky and bad and not so
  smooth": where one looks at what one drives nothing is in pieces, nothing comes later than the rest and nothing turns. A wall
  of blocks goes by between screens (ui/wipe.ts), BOOST right at GO is a rocket start (game/starts.ts, ui/ready.ts), buttons click
  (sound/taps.ts). Judge it by films of both builds at all four sizes: 5 s from TIME! to the buttons, nothing cut off, all ten
  vehicles, two to six friends (`STRIP`, `CREW` in chase.ts).
- **Whatever is on a vehicle in V3 is bolted to a part of it** (Joel: "The addons are not following the car"): `Vehicle.bolts` for its
  body, `Rig.bolts` for any part, a wheel's spike to the wheel itself. `Vehicle.frames` is where the whole of it lies, and its
  parts move against that (a body springs, wheels turn and steer): what hangs on that floats beside them. A hat sits on the head
  for good and comes down only once, as it is put on: at once, and as fast on the moon as anywhere. tricks/gear.test.ts holds all ten makes
  to it, however they lie; judge it by films of one with a hat and its gear on, in bends, over bumps and through a flip. Held upright the
  wardrobe shows the head for hats and all of the vehicle for all else (`FITS` in chase.ts).
- **What V3 made is kept, and what it is done with goes at once.** What comes out the same each time lies in the phone's own
  database (work/cellar.ts; any change of the builders' own script, `MADE`, begins it anew): what was made for whoever waited for it as
  soon as a builder has nothing else to do (pile.ts; what is big is not held until then, as a first visit is when a phone has the most
  to hold: `BIG`), and while a menu is open the arena one goes to next, then all others by and by
  (stock.ts), as a phone gets warm of that. The ground of a place is one in both ways to play there (`groundOf`).
  A new thing needs nothing for it, a new kind of job its name in `KEPT`. Long lists go by `spent` (engine/spent.ts) once they
  are on the chip or sent, as no browser clears up a builder; so what was sent is gone, and the page has no meshes. A page in
  one file is `vite build --mode one`. Judge a change by `phone.mjs` (a slow phone opens it, first and later), `grows.mjs` (what
  page, builders and chip hold, round by round, arena by arena) and `peak.mjs` in `tools/w/res` of the shared folder.
- **In a round of a V3 arena nothing on the page changes all the while**, or the browser lays all of it out and puts it together anew
  for every picture: names, arrows, counts, the board, the map and the ring round BOOST are painted on one sheet before the round (`Ink`,
  ui/ink.ts) and drawn by the engine in one call (`Signs`, engine/signs.ts); the page only says where (ui/clear.ts). What a browser has
  never run is slow, so while one picks a vehicle a `Rehearsal` fights a round nobody sees, on a mute chip (`?cold`: none). A picture leaves
  no lists behind and tells the chip nothing twice (`shows` in engine/gl.ts). Whoever comes back is a new `Vehicle`: ask `game.vehicles`.
  Judge by `n6/cpu.mjs`, `n7/glcalls.mjs`, and `n7/ten` in the tools, whole rounds on five kinds of phone, one with Safari's engine.
- **In a V3 arena three play against three, and six where everyone is for themselves** (game/field.ts: `SIDES`, `ALONE`; races and
  missions keep their eight). With eight, three or more others were in the picture for 19 to 31 per cent of a round, with six it is
  7 to 14; a pitch half as big again does less than that, and with four it is empty. How many there are goes by how many play together
  (`fieldOf`), who is with whom by what they weigh (`evened`). `?field=8` is as it was. What is meant for whoever drives comes from where
  they look (`COMES` in evens.ts, `Stage.may`): before that they never saw one blow in four coming. Judge a change by whole rounds
  (`tools/lab/size` in the shared folder): how often three or more others are in sight, how often one strikes and is struck, how long there is nobody.
- **In a round of a V3 arena there is one thing at a time to follow** (`Game.calms`; `?calm=none`: all at once, as it was): two thirds of what went on before one's eyes had
  nothing to do with whoever drives. `Stage` (game/stage.ts) says what may begin: what calls everybody (the golden bone, a twist, `Wonder.calls`) once it is `free`, six seconds after
  the last one, and each in its turn: a golden bone, what the arena has of its own (`opens`: once for each bone), the twist, what stands in the middle, and only then the bone again (`again`,
  `WAITS`), or it was four bones one after another and no gold train in most rounds. Those nobody drives are keener on it as long as it was not there yet (`offers`). Whoever drives sets any of it
  off whenever they like; to the others a rocket, a wheel, a carousel is as good as a rock out of its turn (`yields`), as they bump into all that stands there: most rockets went up that way, and took
  the turn of the rest. What `launches` and stands in the middle goes into `MIDDLE`. Those nobody drives let go what they have one after another where one sees it, at whoever drives only from where
  they look (`may`), and whoever has the bone is told who comes at them (`Bone.comes`: the red arrow, JUMP is red). News go through `Lines` (ui/lines.ts), one at a time and few: `extra` is what only tells of others, and what a colour or a number
  can say (the red one beside one's count, ui/score.ts) has no words. Looks and noises ask `matters` (game/matters.ts) how much they
  have to do with whoever plays here. Judge a change by `tools/w/follow` in the shared folder: what is none of one's own business, and two calls at once, get less, and what whoever
  drives does themselves (25 things a minute) does not: that is the charm of it.
- **In a V3 arena its colour says what a thing is to whoever drives**: blue and orange are the sides', gold is worth a lot, black and violet
  is a weapon, white and gold a blast, and what lies free to be had wears colours its ground has none of (`SWEETS`, fx/loot.ts; loot.test.ts).
  All that burns there is white and gold until it is gone (`Cubes.gilt`), but for what is let go to do harm: a wall of flames is blue if it is
  ours, as it does nothing to us, and orange if it is theirs.
  Whatever only stands about there is of neither side's colour (world/colours.test.ts; first parked cars, rovers and huts were), and the one great
  thing of an arena is red and white. How hard a block is lies in its material (`tough`), so what is painted anew has one as hard, or a round is
  another one than on a phone that has not got it yet.
  All else is calm (ground, stands, what lies beyond), and calm is little noise and neither side's colour, never pale: the first go at it
  washed all out and had the haze begin twice as near, and Joel said "things dont look good unless im close to it". So whoever changes a
  floor, a stand or a `haze` holds it against the game that is on the web, at his phone's size, in all five arenas, far things first
  (`moods.mjs` there, and `afar.py` in `tools/w/far` for how much colour and contrast is left of them).
  What is there for show alone is few, soon gone, and the less the less it
  matters there (`matters`): throw it by `fx.air` and `fx.bit` (`LESS`, `CRUMBS` in fx/effects.ts). `?clear=none`: none of what is decided as it
  is drawn. Judge a change by where the eye goes in whole rounds, busy moments above all, and by how loud a bare floor is: a tenth of it as in
  the stadium, never over a seventh (`see.mjs`, `pull.py`, `floors.mjs` in `tools/w/six/picture` of the shared folder).
- **What V3 does hundreds of times a picture hands nothing over one by one.** A number with a fraction given to a function, a list to
  swap two, a closure a cube: a browser has to clear each up, and runs such code twice as slow at first. So numbers go from list to list
  (`List`, `Swarm.takes`); the build takes out swaps by lists (unlisted.ts) and puts the tables' numbers where they are used (numbers.ts);
  `varies` changes in the practice fight all that will change. After each ten megabytes more a browser clears up everything and is late:
  what breaks gives its blocks back (`Solid.free`). A big blow is shared out over steps (`NEXT` in game.ts, `BIG` in work/errands.ts).
  Judge by `moments.mjs`, `detv.sh`, `gcs.py` and, that nothing goes another way, `prints.sh` (`tools/w/smooth` of the shared folder).
- **In a V3 arena whoever wears my colour is with me** (models/liveries.ts, game/sides.ts; `?sides=none`: every car in its own). In teams all
  that is a side's is blue with white or orange with black: cars (which make it is one sees by its shape and its pattern: `SCHEMES` in models/schemes.ts,
  one bold one each, laid by where a block is in the vehicle, most of all on its tail, as that is what one sees; no stripe under four blocks. A new make needs
  a row there and one in `LIVERIES`, a new coat of paint one in `COATS`: its pattern in two tones), piles, planets, shots, fire, what is thrown or flies to somebody (`Sides.livery`, `look`, `tinted`). What whoever
  plays here drives keeps the paint they picked, on their own screen alone (`Sides.coat`; Joel on one flat blue car on a white floor: "the visuals of the car in the start"), unless that
  looks like a side's by itself (`LIKE`: MULE, HAULER, the tiger coat); `?mine=side`: it has its side's too. Where the sun does
  not get to the light is blue, in which orange is brown: cubes of that give off a little of their own (`OWN` in engine/swarm.ts; `Swarm.lit` for more). Colour never says
  it alone: piles have white stripes or black bands (`patterned`), and the one mark over each other car (ui/round.ts, tag.ts), there and on the map, is a disc for a mate
  and a point with a number for a rival. There is one arrow (`Goals.aim`): in my colour it says home, golden the bone or a lot; far
  off it stands under that and points up, or it would hide it (`UP` in ui/goals.ts). Each for themselves a pile is of its make's colour, and a crown
  is over whoever has the most (`leader`). Judge by crowds a program looks at (`tells.mjs`, `tells.py`, `tools/w/sides` in the shared folder): 98 of 100 sides told by the car alone, 58 before.
- **In a round of a V3 arena there is one thing everybody is after: the golden bone** (game/bone.ts, its numbers at the top; game/bone-look.ts; `?bone=none`:
  never). There is one at a time, as at any moment one is to see at one look what the round is about. It comes down about the middle, whoever drives into it has
  it on the roof, and it comes off only as blocks do, by a hard smash or a shot (`struck`). It leaps at people who go by it, as loose blocks do (`GRIP`): a thumb misses
  things by about that much, and on the moon one leaps past them. Home it is 2,000 blocks at one go, about a seventh of what a side has in the end (`WORTH`): enough
  to turn a round, too little to leave the rest of it alone (`worth.py`: the side of somebody who goes for it wins 52 of 100 rounds, of somebody who never does 40);
  where nobody has a home it pays for as long as one holds it, about as much in a round. There it is somewhere to go (the lead changes 3.1 times a minute and not
  2.5), but nobody wins by it, whatever it pays, most likely as whoever has more loses more. Rivals cut its bearer off on the way home and do not run after them
  (`cuts`), and carry it slower themselves (`HEAVY`); mates leave it to whoever drives, unless a rival is nearer (`left`). Who gets away with it for certain is one
  rule (`calls`): then the arrow lets go of them, and so does everybody. All come flying at whoever gets it, so people who just did are left alone for two seconds,
  too (`HOLDS`).
  For it half of what stood in the arenas went (about 120 things in each, not 220), and what is left stands two by two on the way between dome and middle, not in the
  corners and not in a heap (whoever comes first has all of that), and is worth more (`WORTH` in game/scrap.ts): who adds a thing takes another away. It is that which
  makes rounds calmer, not the bone: with it there is as much to watch as without. Judge a change by whole rounds with and without it, a new driver and a good one
  (`tools/w/bone` in the shared folder): each side gets as many, whoever drives has had one in four rounds of five, one that gets home turns who is ahead in three rounds of
  four, who gets more of them wins three in five and not all, no more than one in four gets home with nobody near, and nobody goes without a block for longer than 7 s as a
  rule (8 on the moon and the lake).
- **In teams whoever drives and a mate are on one leash, and each of three rivals is there for something else.** A mate keeps level with whoever
  drives (game/wings.ts; on the moon it leaps and slams as they do: `ALOFT`), so the line (game/leash.ts, fx/leash.ts) sweeps up what stands between them, has rivals go
  head over heels, saws into their planet, and all the mate gets runs along it. It fetches the golden bone from a rival near by (`FETCHES`) and then pulls; it never holds back or steers
  whoever drives. One rival is the hunter (horns), one the thief (a cap), one the guard (a shield), as the other mate is (game/jobs.ts). One on its way home with what
  it took out of our planet has a pink mark, and whoever drives and strikes it has all of that back (`Jobs.caught`; the guard leaves it to them); it sets out only while nothing great is on (`STEALS`).
  `?leash=none`, `?jobs=none`. Judge a change by whole rounds (`tools/w/team` in the shared folder): how much of the time there is a line (.8), thieves caught (1 a round), who wins: `FINDS` in evens.ts turns that, and for one arena its `rivals` (world/worlds.ts).
- **V3 unpacks itself for whoever is new** (game/unpacks.ts; alone only: with friends and in a cup all of it is there, and only what one is told comes bit by bit: `Coach.far`). Round one has one thing to do, one easy to smash (`EASY`;
  `knocks`: a gentle bump is enough, hard ones come later) and nothing that counts double, and in each of the next seven a giant present before one's nose (present.ts) has one thing more in it (`NEWS`; the jobs of the others come with
  the leash). So what somebody has to learn asks `game.box.lacks`, and what a round tells first is that present alone. The page: how far one is (ui/firsts.ts), PLAY AS SOMEBODY NEW in the settings and one's own game back after it
  (guest.ts), the first screen (poster.ts, game/lures.ts; who comes by a friend's link waits there: `joins`), its board (gifts.ts), what hands do (ghost.ts). A gamepad finds each button by itself (pads.ts). `?new=N`: after N rounds (a
  script that does not say so has all of it); `?presents=none`. Judge it as a stranger, by a picture every two seconds, and by rounds of a stand-in who is new (`tools/w/first` in the shared folder): they win nine of ten, nine of ten,
  then about seven of ten, are home with blocks within 15 s, have robbed somebody by 20 s and have no more than six lines to read. Before a round there is one thing to read: a dare, a tip, or what to win.
- **Whoever drives in a V3 arena hears what comes before they see it** (game/ears.ts, all its numbers at the top; `?ears=none`): looks and sound for this phone alone, no rule may ask it.
  The dog at the wheel turns to what was let go at one, to something great that rolls and to whoever drives right at one (`heed`), growls (sound/growl.ts), and barks ONCE .8 s before it is there: JUMP
  is red, and a jump from then on gets one over it (1 missile of 30 strikes, 28 without). Its head gets bigger, but it never leaves its seat, and what it wears stays as it is on top of that (pups.ts; `grows`, `wears` and `lays` are for the small dogs):
  when it hopped, dog and hat hung in the air over the pile, and whatever is on a car goes with it. Whoever drives looks at the road, so nothing may be told by the dog alone. One bark never means anything else, and a jump after it pays (game/dodges.ts says so: no sound of the dog's own; two glad barks are a mate's who has fetched the bone); what cannot be jumped over is only growled at (`Arms.catches`,
  `Coming.stays`). The picture slides back meanwhile (`LEANS` in chase.ts: no turn, no tilt, held, not again within 5 s: a fifth of a round at most, or it is no warning), and the red arrow is only there
  for what the picture does not show. Up on a road of one's own there is no bark and no sliding back: only what goes up after one gets there, and no jump gets one away from that (24 of 30 strike, 26 without).
  What is meant for people is let go only by whom their picture shows, which comes round after the nose (`ROUND`, `EYES.close` in stage.ts). A warning goes by `calls` in sound.ts, past all else, and the
  `rest` dips (`DIPS`): nothing is made louder. The tune at home (sound/home.ts) is as long as what one brings is much, and all else makes room for it, the more the longer it is (13 dB at most): that is
  the best moment of a round. It is silent as soon as something comes, and the alarm for one's planet is never over it (once in 12 s, never at home). What gets home, driven or thrown, is told by the tune alone (`Bout.stores`), never by a click
  a block, and a mate, who is at one's side all round long, is hardly heard as it drives along (`drones` in matters.ts); a rival's steps and boosts are as loud as ever, as they tell who comes. Judge by `tools/w/senses` in the shared folder: struck by what was
  not in the picture .10 a minute in teams and .16 alone (.36 and .30 before), upright too; how far a warning stands over the rest (`stands.py`); a jump on the bark gets one over it (`jumps.py`); how much there is to hear, and who makes it (`kinds.py`: 7.2 noises a second, 9.2 with mates and clicks).
- **In a V3 arena JUMP, then BOOST held, is a road out of one's own blocks** (game/roads.ts, its numbers at the top; fx/roads.ts; `?drive=none`: never).
  It takes 30 of them and goes up to 100 over the ground (moon: 150), over all that is in the way, wherever one steers, level and calm (Joel gets car
  sick); let go of BOOST and it leads softly down, before one's own dome by itself. To the rules it is a plane right under the wheels (`Vehicle.road`);
  what one sees of it is worked out as it is drawn, and those cubes are off the pile meanwhile (`Load.lent`). Up there one is `aloof` as one is who
  flies: ask that for "nothing of the ground is under its wheels". A blow breaks it, there is none with the golden bone, and only who drives has one, so
  nobody has more to look at. Judge a change by whole rounds with and without it (two a minute, 1,000 blocks each, three in ten broken) and by films.
- **The dogs in V3's arenas are big and alive, and looks alone** (game/pups.ts, its numbers at the top; models/pups.ts; `?dogs=none`: the small
  ones). To the rules the small one sits there (the part `dog`), so a round goes the same way with and without. Near by each is a few pieces
  (`PIECES`), far off one thing (`whole0` to `2`), its scarf in its side's colour. It never leaves its seat, or the top of its pile, and looks
  at what counts: what comes at one (`ears.heed`), whoever it had to do with (`glares`), the golden bone; with that in its mouth it looks home.
  What anybody wears sits on its `crown` and never grows with it. A new make needs a row in `BREEDS` and in `BERTHS`; judge it from behind,
  with 0, 300 and 1,000 blocks on and with every hat, and where the first screen has it (`TAKES` in chase.ts: a tall hat makes the car small).
- **On the way between a dome and the middle of a V3 arena there is always something to do by oneself that pays** (`?drive=none`: nothing of it). A slide that is held tears
  blocks out of the ground (game/tears.ts; its furrow is a mark of its own, `MARK.torn`) and strikes gold after three quarters of a second and with each one more (a hand holds its thumb to the side for one second for that, in any make, laden or not). Cans for the tank hang
  in rows, one after another worth more blocks (game/cans.ts, world/rows.ts): in each half of every arena a `bend` out along the ground and an `arch` home through the air, just as high as
  a road there is (`RISES`: measure rides again after a change to `ROADS`). A `bend` begins straight before the door, right behind what stands there to be smashed, and bows no tighter than a circle of 1,000 blocks:
  beside that nine of ten drove past it, and on tighter ones a car on a boost has a third of the cans (`leaves.ts` in `tools/w/drive` of the shared folder has all ten makes drive out along it with a late thumb: 90 of 100 or more, STOMPER too). Whoever jumps over what was let go at them (`Arms.comes`: a new weapon needs nothing for it) or over somebody who
  drives right at them (game/rams.ts: the dog barks by the same rule) has a ring of golden blocks and a third of a tank (game/dodges.ts), also if BOOST is down as they jump, so that they are on a road at once. A can right before the eye is drawn small (`LOOMS`), or it hides the car. It is told by the count beside the car and by one bell that goes higher, never by words, and it is for people only, so there is no more to
  follow. Judge a change by whole rounds: the longest one sees nothing (4.3 s, 6.4 before) and gets nothing (5.1, 6.5), blocks a minute (as many as before) and what there is to watch.
- **Light bends over a V3 vehicle, and from right before it its blocks are half as big** (game/fines.ts; `?fine=none`: neither). In a round
  it has its own blocks, as those are what it has to lose (`drives`); who stands before one's eyes on the first screen, in the wardrobe and
  on the podium is finer, with all they wear and their dog (`lookOf`). Nothing is modelled twice: the same shapes are asked about places in between
  (`finely`, engine/volume.ts), so write a slope by where it is (`z < 4 + x / 2`), never with `Math.floor`. Each side of a block says which
  way the whole goes there (engine/smooth.ts) and is lit by that (engine/polish.ts). It goes by names: what somebody wears has its own as it
  is handed to the chip (`r.upload(mesh, passes, 'arms-spike')`), or that alone stays coarse; whoever has another one stand there for a
  moment hands its `Look` to `Fines.stands` (`Swaps.looks`). Nobody sees one turn into the other, so ask in time (`readies`, `soon`, `may`,
  `sits`); one builder makes it all (`sculptor` in work/pool.ts), but for what somebody waits for with nothing else to look at
  (`AT_ONCE`): with that left to the one, the car on the first screen was coarse on a slow phone. A guess about a block by some of its cells saves nothing: each is asked about.
  `sits`); one builder makes it all (`sculptor` in work/pool.ts).
- **Whoever is home in a V3 arena sees their own car there, and what they brought** (game/planet.ts, its numbers at the top). A planet is whole and never thinned to dots: it
  opens where it stands between the eye and one's own vehicle (`OPENS`, `GATE`), and is whole again a moment later. Of a load no more than 70 blocks go round it at a time (`COMES.most`), all others
  go up in one stream that drives along with whoever brings them (`RISES`): all of it going round was a cloud that hid car and planet for up to three seconds, eight to ten times a round. Only the
  golden bone winds round it whole, in gold, and has the planet golden for four seconds (`GILDS`): it is the greatest thing one does in a round, and one saw next to nothing of it. From then on it is one of the planet's moons, small, and gone where it would be right before the eye
  (`MOONS` in bone-look.ts): big ones round the dome hid the car at home and looked like the one everybody is after. Looks alone: which block
  is where is as it was. Judge a change by `homes.mjs`, `bonehome.mjs`, `throwhome.mjs` and `raidfilm.mjs` (`tools/w/far` of the shared folder), with the car before, under and behind its planet.
- **What one smashes in a V3 arena goes to big blocks of itself, and what one drives through falls open** (`?burst=none`: neither). Small things go to 4 to 12
  blocks that tumble on with whoever hit them (game/bursts.ts; the builders cut up one of each kind as a round begins, so a new thing needs nothing for it). A house
  splits in two along the way one goes in, as a log does under an axe, and both halves fall out to the sides with their rooms in them (game/splits.ts, engine/cleave.ts), if
  that hole is enough to bring it down: the rules let it stand for .4 s yet, and by then one is long past. It is looks alone (`chance`, never `roll`): what there is to get, and
  when, goes by the rules, and a round is the same with and without. Crumbs, panes and ice are few and big (`CRUMBS`, `PANES`): small ones are grit. Judge it by films from
  where one sits, each .05 s: one's own vehicle in sight all the way, nothing big before the eye, and all of it gone within two seconds.
- **The domes of V3's arenas are clear glass, and what is in them stands out before their far side** (engine/domes.ts, its numbers at the top). Of the side before the eye there is next to nothing; the far
  side is darker, in its own colour; only edges past which one sees are drawn, and they are white. From far off its colour is stronger and its edges are weaker (`AFAR`), as it is what one finds one's way by. Each
  block has one colour all over, worked out for its corners: a dome that fills the picture is paid for by the point. No light lies about a planet: from inside that was a mist over one's own car for as long as one
  was home. Judge a change in all five arenas, by day and by evening, from 420, 800 and 2,600 blocks and coming home: `globes.mjs`, `homing.mjs`, `domecost.mjs`, `globeshim.mjs` (`tools/w/domes` of the shared folder).
- **No GitHub Actions.** Checks run locally (`pnpm verify`); deploys run by hand.
- **Determinism:** sim and content never use `Math.random`, `Date`, `performance`, timers or the DOM. Randomness
  comes from `world.rng`; scenery uses the venue's own seed. ESLint enforces this.
- **The kernel never imports content** and never names a content id. Rules take ids from manifests.
- **Every item is a folder** `packages/content/core/<type>/<name>/` with `manifest.json`, a `<name>.test.ts`, and a
  `look.ts` if it is drawn (cars, props, weapons, bots) or `behaviour.ts` for AI. New ids go in `ids.lock.json`.
- **Moving parts are bones in the look** (`rig` in shared/looks.ts; `rigLook` in content/src/rigs.ts builds the whole
  look from the bare part and its bones). They are for show only: the client moves them (render/bones.ts) from the
  clock, the wind and where the cars are, and the sim never knows. A hurt thing is drawn whole and stops.
- **A piece of a stack can have a finish of its own** (`Finish` in shared/looks.ts: matte, paint, metal, chrome,
  glass, glow). A shape function returns `finished('paintr', 'metal')`, or a part is wrapped in `withFinish` /
  `finishBox`; the name is the colour's with `@finish` after it. Without one a material shines as the palette's
  `GLOSS` and `GLOWS` lists say. A material named for fire or light (fire, flame, ember, lava, lamp, light, glow,
  neon, torch in its name) gives light off without being listed, so do not name a dull colour that way. Looks only: the client reads it when it builds the strip (`shineOf`).
- **Tricks are pickups that go off when picked up** (`TRICK_KINDS` in shared/manifests.ts, sim/tricks.ts,
  `Car.tricks`): they come out of one crate, `pickup.bag-of-tricks`, which rolls its `kits` by their own odds, so a
  new trick is a pickup folder and a line in that list, not a line in every venue. The client's side is
  render/tricks-fx.ts (one `trick` SimEvent: on, off, use).
- **Guns by the road fire by themselves** (sim/cannons.ts): a prop with a `cannon` lobs a shot at a place on the
  road every `period` seconds, where and when worked out from the clock and the prop's own number (`gunAim`),
  so a driver who watches one learns its beat. A shot is a `Shot` in `w.shots` for its
  `flight`, drawn by the client as a ring on the ground and a ball over it (render/gags-fx.ts, the `cannon`
  event), so it can be seen coming; where it lands it throws and hurts cars (`prop.cannon`) or lays a pool of its
  `spill` (`prop.muck-chucker`). A prop that `shoots` (`prop.big-shot`, a solid tube on the road) takes a car
  driven in at its tail and fires it out of the mouth. A gun's `spill` can be any material: ice
  (`prop.snow-mortar`, Frostbite Quarry), lava (`prop.lava-lobber`, the hot venues). A prop with a `swing`
  (`prop.swing-gantry`, sim/swings.ts) is a beam over the road between two `prop.gantry-leg`s with a ball swinging
  across under it, where it is from the clock alone (`ballAt`); the client draws the ball and its chain. They come
  from a venue's `life`: `hazards` are stood at the roadside like sights but clear of the start, `road` puts a piece
  on a clear straight whose flight stays on the road. The joke weapons (kinds `scatter`, `saw`, `punch`, `spring`,
  `bubble`, `hammer`) are sim/gags.ts, which the arsenal hands to.
- **What keeps a race a pack is in one place** (sim/catchup.ts, sim/hunt.ts): a race's field is the mode's `field`
  (8), a crate's odds lean by the car's place or by how far off the front it is (`place`), rivals are banded to the
  humans by degrees (`band` in the racer AI), and the items do the rest: the Runt Ray on every other car, the
  Bloodhound (`w.hunters`, a rocket up the road to the car in front), Sniffers that follow the road (`lock.road`).
  A car towed or put back finds its feet (`Car.fresh`, `freshen`): safe from harm and slow for a few seconds.
- **A tow and a refill keep a race moving** (sim/addons.ts `draft`, `slipstream` and `boostRefill` in `TUNABLES`):
  in a race every car close behind another on a straight is a little faster (none with lock on, or a field runs
  wide of every bend; the scoop add-on pulls harder, from further, anywhere), and the boost tank fills by itself,
  quicker in a held drift or a wake. The client says so (`Car.draft`: the SLIPSTREAM chip, streaks in addons-fx.ts).
- **A derby's ring closes in** (sim/ring.ts, the mode manifest's `ring`): from `from` seconds a ring the shape of
  the arena draws in to `least` of it by `until`, worked out from the clock alone, and a running car outside it is
  hurt every half second. Brawlers keep inside it (`ringScale`); the client draws it from the same two functions
  (render/overlay.ts `drawRing`, the minimap). A test that parks a car in a derby for long parks it in the middle.
- **Rival drivers are built from the AI kit** (sim/ai-kit.ts): `thingsAhead` gathers what is in the way and what is
  worth having as plain `Thing`s (a place, a size, a weight), `pickPath` / `pickHeading` weigh a fan of ways past
  them, `cornerSpeed` reads the racing line (sim/line.ts, `world.line`), `recover` backs out of trouble, and
  `wantsFire` / `wantsBoost` decide about what a car carries. They read kinds and numbers off manifests and never a
  content id, so a new car, weapon, prop or venue needs nothing there; a new kind of thing left lying on the ground
  is one more loop in `thingsAhead`, and a new kind of weapon says when to fire in its own `...Wants`. What kind of
  driver a rival is (`styles` in the AI manifest: ACE, BULLY, HOARDER, BLOCKER, WILD) goes by its name, and how
  hard the field is (`DIFFICULTY` in shared/constants.ts, the RIVALS button) is a `World` option, normal online.
  Judge a change to the drivers with `pnpm bots` before and after.
- **What is hit is what is drawn.** Every rule that asks whether two things touch asks `sim/shapes.ts` (`carGap`,
  `propGap`, `thingGap`, `propTouch`, `carsGap`), never a distance between middles. A car's hull comes from its own
  body and `size`. A prop's `hit` is a circle, a box, or `parts`: pieces with a foot and a top (`z`), baked from the
  look's slices by `pnpm hitboxes:bake`, a hitbox a slice stacked as the slices are, so run it after a standing
  prop's or a car's look changes (`hitboxes.test.ts` fails when a shape no longer fits). A rule says how high the thing
  it asks about is (a car `c.z` to its roof, a rocket `ROCKET_HIGH`). `radius` stays for layout, blasts and drivers.
  A car bumps with its one hull, and a shot meets its body slice by slice (`carPoint`, the car manifest's `hit`).
  The HITBOXES view (`render/hitbox-view.ts`) draws these same shapes: a new thing that can be hit is drawn there too.
- **A scrapped driver can come back as a ghost car** (sim/haunt.ts, `Car.haunt`): the wreck gets up when its
  driver touches the gas, and goes away when left alone. It stays `wrecked`, so every rule that leaves wrecks alone
  leaves it alone (no score, no pickups, no target, no win); all it does is shove running cars, never hurting them
  (`collideCars`), and it goes through wrecks, loose props and breaks nothing. It is asked for with the seat's own
  controls, so an online race needs nothing more on the wire; the client sends none while its driver watches
  (`Session.ghost`, the GHOST CAR button on the spectator's bar). A rule that asks whether a wreck is there to be
  hit or seen asks `away(c)` too.
- **Upgrades between races are a tournament's** (client `game/tour.ts`, the shared `Tour` in protocol.ts): RACE →
  TOURNAMENT and an online room's TOURNAMENT switch run a few races with points and pay for every place, and the pit
  (`ui/pit.ts`, the same screen offline and online) sells levels and add-ons that last until it ends. It is client
  rules over the sim's `Setup` (`kitSetup`), so no sim change; online the host checks each guest's kit (`withKit`)
  and sends the whole table with the start, and every screen builds the field from it (`tourEntrants`). Between online races every driver says OK in the pit (`setReady`, the `ready` message) and the host starts the next race when all are, or when the pit's clock (`PIT_MS`, a minute) runs out; a pit draws again only for what it shows, never for another driver's buy. The career
  is a path of the tournaments in game/cups.ts, a top three opening the next, then the Top Dog.
- **Cash is the career's.** A world built `cashless` (every race but a career one: quick, online, the range) rolls
  no cash out of a crate and pays none; the client asks for a `purse` only where money is spent.
- **Friends are a key on the phone, not an account** (client net/friends.ts, signal/src/friends.ts): a random key
  in localStorage, and the friend code is a hash of it (`friendCodeOf`), so the lobby server, which keeps nothing
  on disk, checks who is who. Each phone keeps its own list and its friends' push subscriptions and says them
  again on every connect (`me`); presence is only between two who list each other; a request or an invite to
  someone offline waits in memory and the asker asks again. An invite to a closed game is a Web Push the server
  signs (`VAPID_SEED`, push.ts, to known push hosts only), shown by `public/sw.js`. Notices over the menus are
  `Toasts` (ui/friends.ts), held while racing.
- **Rules never read `world.player`**: in online play it is each screen's own car. Use `world.humans` / `isPlayer`.
- **The sim reports, the client shows.** Anything visual or audible is driven by a `SimEvent` or by reading world
  state; the sim holds no client state.
- **Original content only.** No names, characters, tracks or art from existing games.
- **Custom tracks are data, not content.** A track from the track creator is a `TrackFile` (shared/track-file.ts);
  `installTrack` (sim/custom.ts) turns it into a venue in a copy of the content. It names props by id and must keep
  loading when ids go: unknown ones are left out, never an error. Every prop is placeable; nothing is added per prop.
- **The ground is painted in the shader**, as fine as the screen is (client `render/pixel/ground-paint-glsl.ts`,
  from what `render/ground-paint.ts` gathers: the noise, the road's line, what is nearest). The ground canvas holds
  only marks laid over it (decals in `render/ground.ts`, skids, scorches), clear where there are none. The same
  painter for a map, one texel to the art pixel, is `render/terrain.ts`: the canvas fallback and `?ground=map` use
  it, so a change to how the ground looks is made in both. A venue's `colors.terrain` (grass, dirt, sand, snow,
  gravel, paved) and `colors.road` (tarmac, dirt) pick the look; both are optional and looks only, so the sim never
  reads them. Light is smooth and shadows soft-edged; `?light=bands` is the older dithered look.
- **Water is a material with `water`** (lagoon, river, brine, water): the sim's pools of it are the water, and
  nothing else is. A car in it wades (`wading` in sim/rescue.ts: slow by the material's own `drag`, no tyre tracks);
  `water.deep` px in from the shore it is too deep, dark water, and a racing car that goes in sinks and is put back
  on the road it left (`drown`, the `sink` event; where nobody is put back it is waded). The client draws it from
  one map of those same pools (`render/water.ts`: how far in from the shore, what colour, what stands in it), read
  by the ground's painter (`waterOver`): the moving surface, the foam along the shore and round what stands in it
  are all worked out there from the race's clock, so water costs nothing where there is none. Wakes and splashes
  are effects (`wade`, `splash` in effects.ts, the `foam` particle). The canvas fallback still blots it on.
- **Lava and ice are pools with a look** (a material's `look`: `molten`, `ice`). Where the ground is painted in the
  shader they are kept in a second map like the water's (`Ground.pools`, the same `WaterMap` with `poolTint`: which
  look, how far in from the edge) and drawn moving by `poolOver` in the painter; a stretch of road surfaced in such
  a material is poured into the same map (`surfacePools` in render/ground.ts), and any other surfaced stretch is one
  clean band on the canvas. What glows of itself (`g_glow`) is not dimmed by night. A material that `scalds` burns
  the armour off a car standing in it (sim/heat.ts, the `scald` event, `HELD.hot`); the client sets the car alight
  (`poolFx` in effects.ts). A dirt road is painted darker than its ground with a chalk line down each edge, and a
  paved town's road is dark asphalt with yellow lines, so a road is always told from the ground by tone.
- **The look is bright and plain** (`groundMode.bright`, `#define BRIGHT` in the painter): sunny colours, a mown
  lawn, one flat pale tarmac with whole white lines, bold kerbs, no grit or specks, lighter shadows. The worn, gritty
  look it replaced is `?look=classic`; a change to the ground is made for both.
- **Every venue has a daylight of its own** (`colors.light` in its manifest: noon, morning, golden, tropic, desert,
  ember, frost, forest, harbour, crystal; else its country's; render/mood.ts): what the plain day's light and shade are
  multiplied by, where the sun stands and how long shadows are. It is looks only, gone by dusk (every night is the same
  night), and `mood.test.ts` holds each one to open ground as bright as noon's.
- **The ground has height** where a venue has `relief` (hills under the road, sheer terraces beyond it): `Relief`
  (sim/relief.ts) is the one height map. The sim uses it for slopes, faces a car cannot climb and edges it drives off;
  every other height in the sim stays relative to the ground under it. The client keeps the ground canvas a flat map
  and draws it raised through a picture-to-ground map baked once (`render/relief-map.ts`); stacks, particles and
  shadows lift themselves by the same heights in their shaders. The canvas fallback draws the ground flat.
  A venue's `track.raised` (`from`, `to`, `height`; the track creator's RAISE tool writes it as `raised` in the
  `TrackFile`) lifts a stretch of road into a platform in that same height map, with a ramp at each end and steep
  sides, so nothing else needs to know about it. The platform is wider than the road (`SHOULDER`), its edges are
  railed with the venue's `track.rail` (open where an on-ramp joins), and the ways back up are on-ramps beside it
  that climb in the road's own direction and merge (`lanesOf`), never ramps across it.
  A stretch says the rest of itself: `levels` (more heights further along it, a slope between each and the next;
  `stepped` in sim/relief.ts), `rampIn` / `rampOut` (how long the slope at each end is), `edge` (`rail`, `wall`:
  the venue's `track.wall`, a prop nothing breaks, with `w.walled` keeping cars inside it and no on-ramps; or
  `open`) and `lanes` (which sides have on-ramps; `edgesOf` hands both to `lanesOf` and the rails).
- **A course is a venue with one big idea**, and its pieces are plain props, so the track creator places them all.
  A shortcut is a run of path pieces (a pad of kind `road`: `prop.dirt-track`, `prop.boardwalk`, `prop.cobbles`,
  `prop.rickety-boards`, its `skin` saying what it is laid in; kept in `w.paths`): the ground under one is road to
  the sim (grip, speed, no off-course countdown) and scenery rules keep off it. A pad's `wobble` makes it loose
  underfoot: as fast as road, but a car on it wags and rocks (`wobbleAt`, `Car.sway`). The client draws a run of
  them as a road, not as pieces (render/ways.ts joins the pieces that follow one another into one smoothed line,
  and the ground's painter lays a road surface along it, `wayOver`, forking out from under the main road); a piece
  is drawn as its own stack only where the ground is not painted in the shader, or it was put down after the
  ground was made. On the big courses it is a secret way. Its jump is two props
  with a `leap` (`prop.jump-takeoff`, `prop.jump-landing`): each is raised ground in the one height map, square and
  sheer-sided, laid before anything else from the venue's `place` rules (sim/leaps.ts); the takeoff throws a car off
  its lip, and a takeoff with a landing ahead is a gap scenery keeps out of (`leapGaps`). A gap of 150 px is cleared
  with boost and not without (`secret-ways.test.ts`). The client draws no stack for them: their tops are part of
  the way the painter lays (a hazard band at the drop, arrows up the takeoff) and their faces are painted by the
  ground's shader, in the look of the way each joins (a path's skin, the road's tarmac or dirt, else rock;
  render/leaps.ts paints the top on the ground canvas only for a piece on no way). A way can be shut by a `gate` (`prop.pop-bollard` keeps a
  beat; `prop.switch-bollard` sinks for a few seconds when a `switch` pad near it, `prop.floor-switch`, is driven
  over; `prop.piston-block` has a `wave`, so a row rises one after another and its gap moves; sim/gates.ts, `down` while sunk) or by `prop.blast-wall` (`material.cracked-rock`: only a blast breaks it).
  `prop.secret-crate` (`gives`) is a yellow crate that hands over all it lists (a boost refill and rockets). A
  secret way is medium hard: its gate stands across the takeoff, up where the ramp's sides are too high to climb,
  so there is no way round it, and a pool is laid under the gap (`pools`, the smallest one the gap's middle lies
  in: `w.pits`). A car that comes down in it has fallen short (`plunge`, sim/rescue.ts) and is put back where it
  left the road: a path is part of the course, but `Car.onIdx` is the last of the road itself. The timed pieces:
  a takeoff with a `pump` (`prop.pump-takeoff`: the flap at its lip is up or flat on a beat, `pumpUp`, and flat it
  throws short); a vent put down by hand before a landing (`prop.launch-geyser`) is the near side of a gap as a
  takeoff is (`jumpGaps`); a press (`prop.crusher`) over a way; and a prop with a `signal` (`prop.signal-lamp`,
  looks only) shows red, amber or green for the nearest of these beats, so a timed piece gets lamps at the fork. A
  pad of kind `vent` (`prop.geyser`) throws a car up on a beat; a prop with `bounce` (`prop.bumper`) throws a car
  back harder than it came. A venue's own `laps` beats the mode's (the big courses run 2). Relief `outfield: false`
  raises the banks only inside the road's loop (a mountain to drive round), as `infield: false` does outside it.
  Sights stand close beside the road (about 50 px off its edge), since that is all a phone shows. Every built-in
  track opens in the track creator as a copy (`trackFromVenue` in sim/custom.ts, COPY THIS TRACK on the tracks screen).
- **What goes on round a race is worked out from the clock.** A `trek` scenery rule (shared/pieces.ts,
  sim/treks.ts) is a way (`cross` the road, `beside` it, or `points`) and a timetable; where each traveller is comes
  from the race's time alone (`slotAt`), so nothing is stepped while nobody is near, every screen of an online race
  agrees, and a `signal` lamp shows what is coming. The travellers are animals like any other (`Critter.trek`): light
  ones (ducks, sheep) are bowled over and run back to their place, heavy ones (`prop.steam-engine`, `prop.tram`,
  `prop.tractor`) do not give way, take little off a car (`TREK_HURT`) and are waited for by rival drivers
  (`crossingAhead` in sim/ai-kit.ts). Scenery keeps off a way, `rails` paints a railway and its crossing, `ends`
  stands a shed at each end. The rest is for show and the sim never knows (client `render/ambient.ts`, `Ambient`):
  a prop's `spout` (smoke, steam, water, a sprinkler's jets), its `float` (a balloon drawn lifted), a `cheer` bone
  (`prop.fans` jump when a car is near), a venue's `flyby` (planes, an airship, flocks across the sky) and paper over
  the line when the driver ends a lap. Life stands at the roadside (lanes 1.2 to 1.5: a phone shows about 45 px past
  the kerb) or crosses on a straight away from pads and raised road; judge a change with `pnpm alive` and `pnpm bots`.
- **Life is drawn afresh for each race** (a venue's `life`, `LifeSchema` in shared/pieces.ts, sim/life.ts): pools of
  kits (`cross`, `beside`, `sights`, `sky`), each with how many a race gets, and the dice are thrown from the race's
  seed (`lifeRng`), which every screen of an online race has, so nothing more goes over the wire. A built-in venue
  has no fixed trek, fans or flyby of its own: a new happening is a prop folder and a line in the pools of the venues
  it suits (kits name props, the kernel names none). The ways are chosen before the scenery is laid (`planLife`: on a
  straight, off raised road, clear of the start, of tiles and of what is put down by hand, at most two heavy
  crossings), a way the scenery still stood something on is given up (`fit`), and the sights are stood where room is
  left (`dress`); what flies over is `world.flyby`. Scenery a drawn way keeps off still has its dice thrown, so the
  rest of a venue stands where it always does. A copied track keeps its venue's life (`TrackFile.life`); a new one
  has none. `content/src/alive.test.ts` holds every venue to it over several seeds; `pnpm alive out venue --seed=N`.
- **Ground fog is sheets and a small fluid** (client `render/pixel/fog.ts`; `Atmosphere.fog`, the skies `mist`,
  `dawn`, `fog-night`, a modifier's `sky.fog`). `FogPass` draws a few flat sheets a little over the ground after the
  stacks, each tested against their depth, so things stand in it; `FogFluid` is stable fluids on a coarse grid over
  the whole map, stepped to the race's clock, stirred by cars, rockets and blasts. Looks only: the sim never knows,
  and a new thing that should push the fog is one more `put` in `PixelScene.stir`. What the fog looks like is worked out
  once a frame at a third of the screen's size (`gather`); at full size each sheet is only cut to shape and depth.
- **Rule numbers tuned by hand are in one list** (`TUNABLES` in shared/tuning.ts): the DEV SETTINGS pane (menu and
  pause menu) draws a slider for each, a `World` takes them as `tuning`, and a rule reads `world.tuning`. A new one is
  an entry in that list and a read in its rule. They are saved on the device and never used in an online race, so
  every screen runs the same one. Defaults are the game's own values: tests and golden hashes run on those.
- **Cars lie with the ground.** The sim works out how each car lies (`pitch`, `bank` in sim/mounds.ts) from the
  ground under its nose, tail and sides: the relief, the shapes in the road (props with a `mound`: speed bump, dip,
  pothole, the ramps' wedges) and the climb of a deck. The client tips the whole car as one thing (`lying` in
  render/stacks.ts, `tilt` on the stack sink): whatever is queued for a car between `tilt(lie)` and `tilt(null)` goes
  with it at the car's size, so new gear on a car needs nothing of its own.
- **Plain steering is easy, and a drift is the fast way round.** With the wheels hard over a car at its own top
  speed turns as sharply as its steering asks (a quarter turn in about 0.65 s); the tyres' pull (`cornerGrip` in
  `TUNABLES`; `drive` in sim/physics.ts) runs out only above that, so a boosted car runs wide, and a hard turn
  scrubs speed off. Do not lower it to make bends hard: Joel found that "really hard" to steer. Brake with the
  power on in a turn and the car drifts (`DRIFT` in shared/constants.ts, `Car.drift`, `Car.charge`): it turns as
  tight, keeps far more of its speed, and after 0.6 s and 1.3 s of holding pays a burst when the brake is let go
  (one `drift` SimEvent; render/drift-fx.ts shows it). A slide turns only as far as the wheel asks (`into`): the
  phone's stick is point-to-steer (input/controls.ts), so a slide that turned by itself came round past where the
  driver pointed and left the car to be caught afterwards, which Joel felt as going "back and forth". Rivals of normal wits and up drift too (`driftBend`,
  `cornerSpeed` in sim/ai-kit.ts). Every race venue has one to three hard bends and at least two more worth a
  drift (`bends.test.ts` reads them off the racing line), and a boost tile or ramp never sits just before one.
- **Tests stand on venues of their own.** `makeWorld`, `bench` and `flatBench` (content/src/testing.ts) default to
  `venue.bench` and `venue.bench-pit` (content/src/fixtures/), which are not in the game and never change, so a
  built-in track can be rebuilt without touching tests. A test about a real venue names it.
- **The engine is voxels (V2).** A look is still sampled into a strip of slices, but nothing draws slices: a thing is
  one instance a run of slices that lie alike (`VoxelBatch`, render/pixel/voxel-batch.ts), its box is drawn, and
  each pixel walks a ray through the strip to the first solid cell (`WALK_GLSL`). `see` finds what each pixel sees,
  `shade` lights it once; the sun's map, the lamps' map and wet reflections use the same walk, so a new thing gets
  shadows and reflections by being queued. A cell's place is packed in ten bits a side: no strip over 1023 cells
  across. Surfaces stop at white (`held`, `topped` in `SKY_GLSL`); only light itself goes past it and blooms, so
  anything that should glow is a lamp or fire, never a brighter colour. Thrown bits are little blocks (`blocky` in
  particles.ts). Small things that stand off the ground (kerbs, grass, flowers) are walked in the ground's painter
  and lie flat on a phone that falls behind (`u_rich`). How it fits together: docs/ARCHITECTURE.md, Renderers.
- **Nothing is done for the first time in a race.** Shaders start building when the page opens (`prelink` in
  pixel/gl.ts: a new pass adds its sources to its file's `*_PROGRAMS` list; `compile` keeps every program, so never
  delete one). A race's art is built on workers behind the loader (render/art-pool.ts; the same `Art` runs there),
  and `PixelScene.prepare` lays the ground, packs every strip of the world into the atlas and draws one frame with
  every pass in it before the race is shown. A strip is built with its lighting bytes (`Strip.aux`) and the part of
  each slice that has anything in it (`Strip.trim`, all that is drawn); what changes a strip's shape goes through
  `edit` in render/strips.ts, which clears the one and notes what changed (`Strip.touched`) for the atlas.
- **Only what is on screen is walked.** Standing scenery is kept in a grid (render/static-grid.ts, `staticGrid`),
  and stacks and shadows are queued from the cells in view, never from all of `w.statics`. A swaying stack goes to
  the sink in one call (`StackSink.swayed`), and what a frame hands about is written into scratch tuples, not new
  arrays: a few thousand small arrays a frame was most of a race's garbage. The quality watch guards a 120 Hz
  screen too (`SlowWatch.brisk` in game/perf-log.ts).
- **A fight's heavy work is spread over ticks.** What a hit, a wreck or a scar does to a strip (dents, blowing a
  body apart, dropping what hangs loose, charring) is looks only, so effects queue it on `heavy` (a `Spread`,
  render/spread.ts: about 2 ms a tick, more when a crowd waits, never two big jobs in one tick) and `settle` a strip
  before anything reads it whole (a respawn, a weld). Effects throw their dice with `roll` (render/dice.ts), never
  `Math.random`, which makes garbage on every call; a loop that lets go many cells fills `Cells.q` and calls `one`,
  or calls `spray`, and spent particles go back to a pool. Judge a change there with `pnpm perf:fight`.
- **The menus wear one look** (client `theme.css`, loaded after `styles.css`; V2, "grand prix blue"): a deep blue
  hall with bands of light sliding across it, white slabs with a thick foot, yellow for the way forward, navy words
  on white, white on blue. The hall is one element behind every menu (`#hall` in `index.html`: beams, bands, a
  wheel, dots, a chequered flag, streaks, each one sheet moved by `transform`), so a menu screen has no background
  of its own; a new menu screen's id goes in the `body:has(...) #hall` list. Home must fit a phone on its side
  down to about 771×306 with nothing cut off or overlapped (the `max-height: 400px` blocks). A new screen is built from the pieces it lists (`.panel`, `.events button`,
  `.row button`, `.go`, `.quiet`, `.slide`, `.tog`, `.bar` with a `.back`) and wears it without rules of its own.
  Home (`#menu`, `.home`) is the car on its stage and four ways in (`.mode`): RACE opens the tracks to pick from
  (`#quick`, a row of cards to flick through), HOW TO PLAY is a screen of its own (`#help`). The HUD drawn on the
  canvas (`render/hud.ts`) uses the same navy, white and yellow. Every setting lives on the one SETTINGS sheet
  (`#settings`, `ui/settings.ts`: RACE, VIEW, SOUND, HUD, FEEL, DEV), wired by class, and it sits beside a paused
  race so a slider's doing is seen. The race is laid out for a phone on its side and upright (`zoomSides`, the
  portrait blocks in `theme.css`); nothing forces landscape.
  Words are set in one face kept in `src/fonts/` (Rubik, upright and italic; headings, buttons and numbers are
  italic 900; a canvas takes it from `render/type.ts`). A button's colour is its `--c`, its words `--ct`, its foot
  `--cd`, so a new kind of button sets those and never a flat `background`; a rule that must beat an older one in
  `styles.css` carries `:is(*, #_)`. Signs are drawn once in the sheet at the top of `index.html` and used by name
  (`<use href="#i-...">`, class `ic`). What moves in a menu or over a race moves by `transform` or `opacity` only,
  and stops under `prefers-reduced-motion`. Every menu about a car wears home's one stand (`.stage`: the car on the
  yellow slab, arrows, name, blurb, gauges) on the left and its own half on the right: `placeStage` in main.ts moves it
  into the screen's `[data-stand]` spot (`STANDS`, class `standScreen`), and the screen says what it shows
  (`StandView` in ui/stand.ts: which car, its upgrades on the gauges, whether the arrows turn it, lines under it in
  `#carMore`). A new such screen is a `standScreen` section with a `data-stand` spot and an entry in `STANDS`.
  A change from one menu screen to another is a move (`show()` in main.ts hands
  it to `morph` in ui/transitions.ts, the View Transitions API): the old screen is pushed off, a yellow band sweeps
  across (`#swoosh`), the new one slides in, the car stand glides between home and every screen that wears it; into, out of and over a
  race it is at once. A move changes the page a frame later, so code after `show()` never measures the new screen;
  a stand draws once `painted` says its screen is up. Where the API is missing it is the old instant change.
- **A random track is a seed and a look** (`randomTrack` in sim/random-track.ts): a seed draws a closed road (a
  rounded loop with dents and a hairpin or two, tried again more plainly until it fits) and takes one of the game's
  own race venues as its look, laying that venue's rules out again along the new road: what it put at places along
  its road (tiles, ramps, roadside sets, gates over it) moves as groups to straights and roadsides of the new one,
  with a raised stretch, the look's surfaces, a pond and its big sights; what goes on round a race is the look's own
  `life` (`life: true` in the file), drawn afresh each race on the new road. It names no content, so a new venue is one
  more look and a new piece in a venue turns up by itself. What comes out is a `TrackFile`, raced through
  `installTrack` like any custom track; a seed is shown as a five letter code (`seedCode`). Online the host makes
  the track and sends it whole with the start, so nothing depends on two devices drawing the same road.
  `random-track.test.ts` holds every seed to a track that is whole, clear of what travels, and lapped by rivals.
- **The track creator is the level builder** (client `ui/builder/`, `builder.css`; V2, in the menus' look): one
  controller (`LevelBuilder` in builder.ts: the track, the tool in hand, what is picked, every pointer and key), the
  DOM round the map (chrome.ts: a rail of eight tools, a top bar, one panel for the tool in hand or the thing picked,
  the setup sheet), the catalogue of what can be put down (catalogue.ts) and the marks on the map (overlay.ts). It
  is laid out for a thumb first (a phone on its side: panel down the right; upright: a sheet along the bottom) and
  every action has a button, a key and a mouse way. The map stays quiet: a picked thing shows only the handles it
  cannot do without, and a raised stretch is shaped on its side-on picture in the panel (profile.ts: drag a level
  for its height, a knob for a step or a slope), never by small handles on the road. What changes a track is a pure
  helper in `game/track-edit.ts` (tested); scripts find controls by `data-act`, `data-rail`, `data-choice`.
- **A blow is felt through one number.** An effect asks for shake (`fx.shake`, 3 a nudge, 10 a wreck) and nothing
  else: the session (`blow` in game/session.ts) turns a rise in it into a kick of the picture on a spring (`Shaker`
  in game/feel.ts), a buzz of the phone or gamepad (`Feel`) and, for a big one, a few frames of hit-stop (never
  online). All three are sliders on the FEEL tab. A gamepad (input/gamepad.ts, `Pads`) drives through `Input` and
  works every menu through `ui/pad-menu.ts`, which finds buttons by itself: a new screen needs nothing for it.
- **The driving lesson is a test range, not a mode.** It runs on a lawn of its own (`withSchool` in content, like
  `withRange`) as a sandbox world; the steps and what each waits for are `game/lesson.ts` (pure, tested), and
  `ui/tutor.ts` shows them and puts the crate and the targets down with the range's own tools. The sim knows nothing
  of it. It is offered once to a device that has never played (`offerLesson`), never to a driven browser, and SKIP
  is always on screen. A new control is taught by adding a step there.
- **A building's window reflects.** Glass (`glass`, `glasshi`: `SHINE_PANE`) on anything that stands still is
  drawn by its own branch in stack-shaders.ts: it looks out flat from its face (up, for a roof-light), swung by where
  it is on the screen so what it shows slides as the picture moves, walks the light map for a car or a block in
  front of it, else shows the sky with drifting clouds and a sliding glare; at night some rooms are lit. Since the
  camera looks down, a building shows its roof most: give it glass up there too (Mirror Mile's houses do).
- **The view can turn** (TURNING VIEW slider on the VIEW tab: OFF, SNAP, ROAD, FULL, CHASE, CHASE 3D; `?turn=1..5`;
  render/turn.ts). A moving view made Joel car sick, so every level waits (`Pace.wait`, `slack`) until the road has
  truly gone a new way and then eases in and out (`kick`). ROAD lets the track own the turns: game/cam-plan.ts
  works out from the racing line, by rules, a lap as a few sections with one way up the screen each (`planCamera`):
  a way is held while the road ahead lies within `TURN` of it (so no kink, chicane or gentle curve moves the
  picture), and a bend that truly goes off ends a section. When the picture goes over is the car's doing
  (`RoadCam`): inside the bend it waits until the car has come round more than half way (or the bend is over) and
  then makes the whole turn in one short eased move on the clock, about a second, so the picture is dead still for
  three quarters of a race or more (measure it before changing a number there). A big turn in a short bend is a
  drift: a faster swing a little past the new way and back, with the screen's edges blurred round (`Camera.blur`,
  `u_blur` in the post pass; the car's own drift blurs them too). Going into a bend the picture pulls back a tenth
  and comes in again once it is still (`RoadCam.out`, `Camera.zoom`: the scene draws a larger picture and the post
  pass fits it to the screen, `px`/`py` going by it too). How it goes over is the driver's pick (TURN PACE on the
  VIEW tab, `TURN_PACES`, `?pace=0..3`, SLOW unless picked): QUICK is that turn, MEDIUM and SLOW take longer (SLOW
  with no swing past and no blur, and so less of the race still), and CUT never turns the picture: the post pass
  keeps a frame (`Camera.hold`), the view goes to the new way at once and the kept frame dissolves into it
  (`Camera.mix`). The chase views keep to it in a race. CHASE holds the car low in the
  picture at the least tilt; CHASE 3D (a test) is the view over a table-top racer: the eye high up behind the car
  looking well down, so a lot of road shows ahead and to the sides and the cars are small. It turns as CHASE does,
  by the road's plan and the TURN PACE, never with the car itself: a view locked behind the car (tried, with a
  horizon and a sky) showed Joel too little and made the point-to-steer stick hard to drive by. The car is held
  still on the screen. It draws the flat picture larger than the screen and the post pass lays it out in depth
  (render/deep.ts: `DEEP`, `deepUnder`, and `deepPoint` for what is put over the picture; `vh` under 0 puts the
  horizon off the top, and `deepSky` is drawn only where it is on screen). What stands up is pushed out from the
  spot the picture's rows close in on by how high it is (`stood` in `TURN_GLSL`, `UPRIGHT`; `py` on the CPU), so
  it comes out upright and as tall as it is at any distance. In every turning view the camera swings round
  about its point so the road ahead runs up the screen (`Camera.yaw`, eased by `swingTo` in game/session.ts).
  Everything that puts the world on the screen turns a world point into view space first (`toView`, GLSL
  `TURN_GLSL` with `u_turn` bound by `bindTurn`; `px`/`py` on the CPU, never `sx(x)` of a world x), and a pass that
  finds the world under a screen point turns it back (`toWorld`). Raised ground in a turned view is found by walking
  the picture row's ray down the heights (`MARCH_GLSL`), as the picture-to-ground map is baked for the view from the
  south. That walk is some forty reads of the heights, so it is done once a frame for each cell of the picture into
  a small map (render/pixel/march-map.ts) and the ground, its shadows and the sun's read it with one fetch
  (`MARCHED_GLSL`, `marchedOn`): done for every pixel in each of them it was three quarters of a turned frame. The
  3D view draws its picture at a smaller scale (`DEEP.fine`, the post pass fitting it to the screen) and traces its light half as fine (`coarse` in `TracedLight.trace`), as it shows three times the ground; a stencil over the parts never seen was tried and made the stacks slower. The stick steers by the screen, so the heading it is read against is turned too. At no turn every pass runs
  as it always did. The canvas fallback never turns (`allowTurn(false)`). A new pass gets `u_turn` too.
- Golden hashes change only on purpose: say why in the commit when you regenerate them.
