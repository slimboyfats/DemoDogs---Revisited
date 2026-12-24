# DemoDogs

A top-down combat racer for phones, built entirely out of **real pixels**: solid blocks of them, that move and break. Ram rivals until they fall to
bits, flatten wandering scrap bots for boost, grab crates for rockets and mines, and either win the race or be the
last car running in the derby bowl.

```sh
pnpm install
pnpm dev          # http://localhost:5173, also on your LAN for a phone
pnpm verify       # lint, format, typecheck, tests, then a phone-size browser smoke test
```

Needs Node 22 and pnpm. On a phone, play in landscape; "Add to Home Screen" runs it full screen.
`pnpm deploy:pages` builds and publishes to the `gh-pages` branch. There are no GitHub Actions.

## Modes

| Venue         | Mode         | What happens                                                                               |
| ------------- | ------------ | ------------------------------------------------------------------------------------------ |
| Kennel Loop   | Race, 3 laps | Grass verges, tyre walls on the bends, cones and crates by the road                        |
| Scrapyard Run | Race, 3 laps | Tighter, twistier track lined with rusted car husks                                        |
| The Pit       | Derby        | Six cars in a walled bowl. Last car running wins, or highest score when the clock runs out |

Four cars, each with its own handling: **Mutt** (pickup, all-rounder), **Whippet** (muscle car, fastest and
fragile), **Bruiser** (van, heavy and tough) and **Pug** (buggy, quick and nimble).

**World modifiers** change the whole race, and any number can be on at once. Pick them on the menu's WORLD row
(WILD draws two or three for you), or as the host of an online room:

| Modifier     | What it does                                                                                        |
| ------------ | --------------------------------------------------------------------------------------------------- |
| Downpour     | Less grip everywhere, puddles gather on the road, fires go out                                      |
| Gale         | A steady wind with gusts that shove cars, rockets and loose scenery, and strip the trees            |
| Thunderheads | Lightning: a warning on the road, then a strike that stalls engines and blasts what it hits         |
| Lights Out   | Night. Each car lights the road ahead while it still has its nose; rivals who lose theirs slow down |
| Moon Bounce  | Low gravity: jumps and wreckage hang in the air, kerbs launch you                                   |
| Tremors      | Quakes that crack the ground open, topple scenery and throw the cars about                          |
| High Water   | Pools of flood water that keep widening for the whole race                                          |
| Scrapfall    | Burning scrap falls out of the sky and leaves craters, and sometimes a wreck in the road            |
| Greased      | Oil slicks turn up on the racing line                                                               |
| Tinderbox    | Bone dry: fire throws sparks and spreads across the ground                                          |

## Controls

- **Touch:** drag anywhere on the left half. Push the way you want to go: the car turns to face it, and the further
  you push the harder it accelerates. On the right: **BRAKE** (reverse when stopped, handbrake slide at speed),
  **BOOST** (nitro) and **FIRE** (uses your pickup).
- **Keyboard:** arrows or WASD, Space to boost, X to fire, P or Esc to pause.
- **Names:** the other drivers' names float over their cars. Tab, or **NAMES** on the pause menu, turns them off
  and on.
- **Scrapped?** When your car is out for good and the others carry on (any derby, or you are home first in an
  online race), the camera moves on: tap anywhere or press Tab for the next car, **ZOOM** or Z to pull back, as far
  as the whole arena in a derby. Offline, **SKIP** or Enter goes straight to the results.

## How things are built and move

Every car, bot, tree and prop is a solid block of pixels, kept as slices, and the voxel engine
(`packages/client/src/render/pixel/voxel-batch.ts`) looks through it a ray a pixel. They are made to move in
several ways:

- **Cars** are several stacks: a body, four wheels, two bumpers and a roof piece. Front wheels turn with the
  steering and the tyre tread cycles as the car rolls. Each body slice is offset a little more than the one below,
  so the car leans into corners, squats under power and dives on the brakes.
- **Damage is real:** every car owns its own copy of its body strip, and hits punch dents into it, crushing the top
  layers where they land. Bumpers and roof parts break off and tumble away as loose stacks. A wrecked car is charred.
- **Scrap bots** walk on the reference kit's gait and two-bone leg IK (`render/rig.ts`), with planted feet.
- **Trees sway** slice by slice; pickups spin and bob; mines blink.
- Static scenery is drawn once per angle into a canvas and reused, so a long tyre wall costs one draw per object.

All art is generated at load time from shape functions in each item's `look.ts`, and all sound is synthesised with
Web Audio, so there are no image or sound files.

## The new game (V3)

`packages/v3` is a game of its own on an engine of its own, beside the one above until it takes its place. It is
published at `v3/` next to it: <https://slimboyfats.github.io/DemoDogs---Revisited/v3/>.

You drive from behind through a big arena where nearly everything can be smashed to blocks, and your car is a magnet:
the blocks cling to it until you bring them home, where they grow into a planet in your team's dome. Ram somebody flat
out, or shoot what a crate gave you at them, and part of what they carry is yours; race into the others' dome and you
knock blocks out of their planet. Three minutes, two teams, or everyone for themselves, or THE CUP through all five
arenas.

| Arena           | What it has that no other has                                                             |
| --------------- | ----------------------------------------------------------------------------------------- |
| The stadium     | A big lawn, houses, goals, four screens over the stands                                   |
| The moon base   | Hardly any gravity: leap over half of it, slam down on somebody, ram the rocket           |
| The funfair     | A giant wheel that rolls loose when it is rammed, over people and into the others' planet |
| The canyon      | A long line of rock towers that fall like dominoes                                        |
| The frozen lake | Everything slides, and a giant catfish is after whoever has the golden fish               |

- **Touch:** point the stick where to go; **BOOST**, **JUMP**, and one button more while you hold something out of a
  crate. **Keyboard:** arrows or WASD to drive, Shift to boost, Space to jump, E for what you hold.
- **With friends:** ONLINE, then INVITE: whoever opens that link is in the same room. Up to eight together, rivals fill
  the other seats.

```sh
pnpm dev:v3       # http://localhost:5174
```

What there is to know about its code is in `CLAUDE.md`, in the rules that begin with V3.

## How the code is laid out

A pnpm workspace; today's game is four packages, structured like mudders, `packages/signal` is the lobby server of both
games, and `packages/v3` the new one:

| Package            | What                                                                                                                                      |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/shared`  | Types every package uses: zod manifest schemas, controls, sim events, look types, constants                                               |
| `packages/sim`     | The deterministic simulation: driving, collisions, damage, bots, weapons, race and derby rules. No DOM, no `Math.random`                  |
| `packages/content` | The `core` pack: one folder per car, venue, mode, weapon, pickup, prop, bot and AI, each with a manifest, a look or behaviour, and a test |
| `packages/client`  | Vite app: the voxel renderer, effects , HUD, menus, touch input and synth audio                                                           |

The sim never draws or plays anything; it emits events (`hit`, `wreck`, `explode`, `smash` ...) that the client
turns into dents, debris, sparks and sound. See `docs/ARCHITECTURE.md` and, to add a car, track or prop,
`docs/CONTENT.md`.

Testing hooks: `?start=kennel-loop|scrapyard-run|the-pit&car=mutt|whippet|bruiser|pug&seed=7` skips the menu, and
adding `&autoplay` lets the computer drive your car. `window.__dd` exposes the running session.

## Credits

The sprite-stack technique, the walk rig (`render/rig.ts`) and the basis of `render/stack.ts` come from
[loktar00/sprite-stack-animation](https://github.com/loktar00/sprite-stack-animation) (MIT). See
`THIRD_PARTY_NOTICES.md`.
