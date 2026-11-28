import {
  RAISE_LEVELS,
  RAISE_MAX,
  RAISE_MIN,
  RAISE_STEP,
  RAMP_MAX,
  RAMP_MIN,
  SceneryRuleSchema,
  TRACK_FORMAT,
  TRACK_MARGIN,
  TRACK_VERSION,
  VenueSchema,
  sizeStep,
  sizedId,
  type PropManifest,
  type SceneryRule,
  type TrackFile,
  type VenueManifest,
} from '@demodogs/shared';
import { sceneryRefs, type Content } from './content';
import { sampleTrack, type Track } from './track';
import { leapPieces } from './leaps';
import { FLAT_RELIEF, buildRelief } from './relief';
import type { World } from './world';
import { EDGE } from './shapes';

/**
 * Tracks built in the track creator. A saved track (TrackFile) is turned into an ordinary venue,
 * `venue.custom-<its id>`, in a copy of the content, so the world, the bots and the client race it
 * like any venue that ships with the game, and the game's own list of venues never changes.
 */

/** Rules that dress any road, wherever it runs: the ones a custom track can borrow from a venue. */
export const DRESSING = new Set<SceneryRule['rule']>([
  'bend-wall',
  'canopy',
  'build',
  'arch',
  'patches',
  'barricade',
  'scatter',
  'roadside',
  'border',
  'towers',
  'kerb',
  'field',
  'trackside',
  'gantry',
]);

/** A bridge's ramps, height and how many deck pieces a pair of pillars carries (art px). */
const BRIDGE = { ramp: 150, height: 24, span: 5 };
/** Samples either side of the start line that a bridge keeps off: the grid stands there. */
const GRID_BEHIND = 70;
const GRID_AHEAD = 30;

/**
 * Where a track's bridges fall on its road: the sample at each one's middle and how many samples
 * it reaches either way, ramps and all. `off`: it is nowhere near the road.
 */
export function bridgeSpans(
  t: TrackFile,
  T: Track = sampleTrack(t.road.points, 4),
): { mid: number; reach: number; off: boolean }[] {
  return t.bridges.map((b) => {
    let mid = 0;
    let bd = Infinity;
    for (let i = 0; i < T.n; i++) {
      const d = (T.x[i]! - b.x) ** 2 + (T.y[i]! - b.y) ** 2;
      if (d < bd) {
        bd = d;
        mid = i;
      }
    }
    return {
      mid,
      reach: Math.ceil((b.length / 2 + BRIDGE.ramp) / T.step),
      off: Math.sqrt(bd) > t.road.width,
    };
  });
}

/** The id a track races under. */
export function customVenueId(trackId: string): string {
  return `venue.custom-${trackId}`;
}

/** A venue's look for a custom track: its rules that fit any road, all switched on. */
export function dressingOf(v: VenueManifest): TrackFile['dressing'] {
  return v.scenery
    .filter((r) => DRESSING.has(r.rule))
    .map((r) => ({ on: true, rule: structuredCloneRule(r) }));
}

function structuredCloneRule(r: SceneryRule): SceneryRule {
  return JSON.parse(JSON.stringify(r)) as SceneryRule;
}

/** A fresh track that looks like venue `look`: an easy loop to start pulling about. */
export function newTrack(look: VenueManifest, id: string, name: string): TrackFile {
  const w = 1400;
  const h = 960;
  const points: [number, number][] = [];
  const n = 10;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2 + Math.PI;
    // a rounded loop with a waist, so it is not a plain oval
    const q = 1 - 0.16 * Math.cos(t * 2) ** 2;
    points.push([
      Math.round(w / 2 + Math.cos(t) * (w / 2 - 190) * q),
      Math.round(h / 2 + Math.sin(t) * (h / 2 - 190) * q),
    ]);
  }
  return {
    format: TRACK_FORMAT,
    version: TRACK_VERSION,
    id,
    name,
    laps: 3,
    seed: look.seed,
    size: { w, h },
    road: { width: look.track?.road ?? 72, points },
    colors: { ...look.colors },
    look: look.id,
    dressing: dressingOf(look),
    items: [],
    pools: [],
    bridges: [],
    surfaces: [],
    raised: [],
    areas: [],
    bots: Math.min(10, look.bots.count),
    pickups: [...look.pickups],
  };
}

/**
 * A venue that ships with the game as a track of the track creator's, to be changed and raced as
 * one's own: its road, its raised stretches, surfaces and bridges, what was put down by hand as
 * things that can be picked up and moved, and every other rule as dressing that can be switched
 * off. Null for a venue with no road (a derby arena).
 */
export function trackFromVenue(
  content: Content,
  v: VenueManifest,
  id: string,
  name: string,
): TrackFile | null {
  if (!v.track) return null;
  const T = sampleTrack(v.track.points, 4);
  const at = (f: number): [number, number] => {
    const i = Math.min(T.n - 1, Math.floor(f * T.n));
    return [Math.round(T.x[i]!), Math.round(T.y[i]!)];
  };
  const stretch = (from: number, to: number) => {
    const [x0, y0] = at(from);
    const [x1, y1] = at(to);
    return { x0, y0, x1, y1 };
  };
  const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
  const items: TrackFile['items'] = [];
  const pools: TrackFile['pools'] = [];
  const bridges: TrackFile['bridges'] = [];
  const dressing: TrackFile['dressing'] = [];
  for (const r of v.scenery) {
    if (r.rule === 'place')
      for (const i of r.items)
        items.push({ prop: i.prop, x: i.x + v.size.w / 2, y: i.y + v.size.h / 2, rot: i.rot });
    else if (r.rule === 'pools' && r.items.every((p) => p.r >= 4 && p.r <= 80))
      pools.push(...r.items.map((p) => ({ ...p })));
    else if (r.rule === 'flyover' && bridges.length < 6) {
      const [x, y] = at(r.at);
      bridges.push({
        x,
        y,
        length: clamp(r.length, 80, 600),
        ...(r.rails === false ? { rails: false } : {}),
      });
    } else dressing.push({ on: true, rule: structuredCloneRule(r) });
  }
  const mode = content.mode.get(v.mode);
  return {
    format: TRACK_FORMAT,
    version: TRACK_VERSION,
    id,
    name: name.slice(0, 32),
    laps: v.laps ?? mode?.laps ?? 3,
    seed: v.seed,
    ...(v.life ? { life: true } : {}),
    size: { ...v.size },
    road: { width: v.track.road, points: v.track.points.slice(0, 80).map(([x, y]) => [x, y]) },
    colors: { ...v.colors },
    look: v.id,
    dressing: dressing.slice(0, 40),
    items: items.slice(0, 1200),
    pools: pools.slice(0, 200),
    bridges,
    surfaces: (v.track.surfaces ?? [])
      .slice(0, 24)
      .map((s) => ({ material: s.material, ...stretch(s.from, s.to) })),
    raised: (v.track.raised ?? []).slice(0, 12).map((r) => {
      const high = (h: number): number =>
        clamp(Math.round(h / RAISE_STEP) * RAISE_STEP, RAISE_MIN, RAISE_MAX);
      const long = (l: number | undefined): number | undefined =>
        l === undefined ? undefined : clamp(Math.round(l), RAMP_MIN, RAMP_MAX);
      const rampIn = long(r.rampIn ?? r.ramp);
      const rampOut = long(r.rampOut ?? r.ramp);
      return {
        ...stretch(r.from, r.to),
        height: high(r.height),
        ...(r.levels?.length
          ? {
              levels: r.levels.slice(0, RAISE_LEVELS).map((l) => {
                const at = stretch(l.at, l.at);
                return { x: at.x0, y: at.y0, height: high(l.height) };
              }),
            }
          : {}),
        ...(r.edge ? { edge: r.edge } : {}),
        ...(r.lanes ? { lanes: r.lanes } : {}),
        ...(rampIn !== undefined ? { rampIn } : {}),
        ...(rampOut !== undefined ? { rampOut } : {}),
      };
    }),
    areas: [],
    ...(v.relief ? { relief: { ...v.relief } } : {}),
    ...(v.weather ? { weather: v.weather.map((a) => ({ ...a })) } : {}),
    bots: v.bots.count,
    pickups: [...v.pickups],
  };
}

/** What stops a track being raced, in words for the person building it. Empty: it is fine. */
export function trackProblems(t: TrackFile): string[] {
  const out: string[] = [];
  const { w, h } = t.size;
  const T = sampleTrack(t.road.points, 4);
  if (T.n < 160) out.push('The road is too short for a race: pull the points further apart.');
  let outside = false;
  const m = TRACK_MARGIN + t.road.width / 2 - 30;
  for (let i = 0; i < T.n; i++)
    if (T.x[i]! < m || T.y[i]! < m || T.x[i]! > w - m || T.y[i]! > h - m) outside = true;
  if (outside)
    out.push('The road runs off the map: move it in from the edge or make the map bigger.');
  const spans = bridgeSpans(t, T).filter((s) => !s.off);
  if (spans.some((s) => s.mid - s.reach < GRID_AHEAD || s.mid + s.reach > T.n - GRID_BEHIND))
    out.push('A bridge is too close to the start line: move it along the road, or shorten it.');
  spans.sort((a, b) => a.mid - b.mid);
  if (spans.some((s, i) => i > 0 && s.mid - s.reach < spans[i - 1]!.mid + spans[i - 1]!.reach + 8))
    out.push('Two bridges run into each other: move them apart, or shorten one.');
  return out;
}

/** Keep a road point on the map, clear of the fence. */
export function clampPoint(t: TrackFile, x: number, y: number): [number, number] {
  const m = TRACK_MARGIN + t.road.width / 2;
  return [
    Math.round(Math.min(t.size.w - m, Math.max(m, x))),
    Math.round(Math.min(t.size.h - m, Math.max(m, y))),
  ];
}

type Hit = NonNullable<PropManifest['hit']>;

/** A hit shape at `k` times its size: every piece as far out, as big and as tall as that makes it. */
function sizedHit(H: Hit, k: number): Hit {
  if ('parts' in H) {
    const parts = H.parts.map((P) => ({
      ...P,
      x: P.x * k,
      y: P.y * k,
      ...('radius' in P
        ? { radius: P.radius * k }
        : {
            halfLength: P.halfLength * k,
            halfWidth: P.halfWidth * k,
            round: (P.round ?? EDGE) * k,
          }),
      ...(P.z ? { z: [P.z[0] * k, P.z[1] * k] as [number, number] } : {}),
    }));
    return { parts };
  }
  const top = H.top !== undefined ? { top: H.top * k } : {};
  if ('radius' in H) return { ...H, radius: H.radius * k, ...top };
  return {
    ...H,
    halfLength: H.halfLength * k,
    halfWidth: H.halfWidth * k,
    round: (H.round ?? EDGE) * k,
    ...top,
  };
}

/**
 * A prop at `k` times its size: as wide, as heavy and as hard to break as that makes it. The
 * client draws it from the same look with pixels `k` times as big.
 */
export function sizedProp(def: PropManifest, id: string, k: number): PropManifest {
  return {
    ...def,
    id,
    radius: def.radius * k,
    ...(def.hit ? { hit: sizedHit(def.hit, k) } : {}),
    ...(def.mass !== undefined ? { mass: def.mass * k * k } : {}),
    ...(def.integrity !== undefined ? { integrity: def.integrity * k } : {}),
    ...(def.low !== undefined ? { low: def.low * k } : {}),
    ...(def.crown
      ? { crown: { ...def.crown, trunk: def.crown.trunk * k, top: def.crown.top * k } }
      : {}),
    ...(def.pad ? { pad: { ...def.pad, long: def.pad.long * k, wide: def.pad.wide * k } } : {}),
  };
}

export interface Installed {
  /** The content with the track in it as a venue: what to build the world from. */
  content: Content;
  /** The venue id to race. */
  venue: string;
  laps: number;
  /** What the track names that this build does not have, left out. */
  dropped: string[];
}

/**
 * Turn a saved track into a venue, in a copy of the content (the content given is not touched).
 * Whatever it names that this build does not know is left out and reported, so an old track still
 * loads after the game's content has changed.
 */
export function installTrack(content: Content, t: TrackFile): Installed {
  const dropped = new Set<string>();
  const first = <T extends { id: string }>(items: Iterable<T>): T | undefined =>
    [...items].sort((a, b) => (a.id < b.id ? -1 : 1))[0];
  const mode = first([...content.mode.values()].filter((m) => m.kind === 'race'));
  const bot = first(content.bot.values());
  if (!mode || !bot) throw new Error('the content has no race mode or no bot');

  const scenery: SceneryRule[] = [];
  // bridges first: what comes after builds round them. Their parts are whatever the pack's own
  // flyover is made of.
  const kit = [...content.venue.values()]
    .sort((a, b) => (a.id < b.id ? -1 : 1))
    .flatMap((v) => v.scenery)
    .find((r) => r.rule === 'flyover');
  const T = sampleTrack(t.road.points, 4);
  const spans = bridgeSpans(t, T);
  t.bridges.forEach((b, i) => {
    const s = spans[i]!;
    if (s.off) return;
    if (!kit || kit.rule !== 'flyover') {
      dropped.add('bridge');
      return;
    }
    scenery.push({
      rule: 'flyover',
      at: Math.min(1, s.mid / T.n),
      length: b.length,
      ramp: BRIDGE.ramp,
      height: BRIDGE.height,
      deck: kit.deck,
      pillar: kit.pillar,
      span: BRIDGE.span,
      ...(b.rails === false ? { rails: false } : {}),
    });
  });
  const head = scenery.length;
  for (const d of t.dressing) {
    if (!d.on) continue;
    const r = SceneryRuleSchema.safeParse(d.rule);
    const name = String((d.rule as { rule?: unknown } | null)?.rule ?? 'rule');
    if (!r.success) {
      dropped.add(name);
      continue;
    }
    const refs = sceneryRefs(r.data);
    const missing = [
      ...refs.prop.filter((p) => !content.prop.has(p)),
      ...refs.material.filter((m) => !content.material.has(m)),
    ];
    if (missing.length) {
      for (const m of missing) dropped.add(m);
      continue;
    }
    scenery.push(r.data);
  }
  // an area's ground is one great pool, laid first so that the pools put down by hand lie on it
  const grounds = t.areas
    .filter((a) => a.material && (content.material.has(a.material) || !dropped.add(a.material)))
    .map(({ material, x, y, r }) => ({ material, x, y, r }));
  const pools = t.pools.filter((p) => content.material.has(p.material) || !dropped.add(p.material));
  if (grounds.length + pools.length)
    scenery.push({ rule: 'pools', items: [...grounds, ...pools.map((p) => ({ ...p }))] });
  const weather = [
    ...(t.weather ?? []),
    ...t.areas.filter((a) => a.sky).map(({ x, y, r, sky }) => ({ x, y, r, sky })),
  ];
  // the place rule counts from the middle of the map
  const items = t.items.filter((i) => content.prop.has(i.prop) || !dropped.add(i.prop));
  // a thing at another size is a prop of the track's own, made here from the one it names
  const props = new Map(content.prop);
  for (const i of items) {
    const id = sizedId(i.prop, i.size);
    if (!props.has(id))
      props.set(id, sizedProp(content.prop.get(i.prop)!, id, sizeStep(i.size ?? 1)));
  }
  const placed = (list: typeof items): SceneryRule => ({
    rule: 'place',
    items: list.map((i) => ({
      prop: sizedId(i.prop, i.size),
      x: i.x - t.size.w / 2,
      y: i.y - t.size.h / 2,
      rot: i.rot,
    })),
  });
  // (lengths of path go down before the dressing, which keeps off them: they are road)
  const isPath = (i: (typeof items)[number]): boolean =>
    content.prop.get(i.prop)!.pad?.kind === 'road';
  const paths = items.filter(isPath);
  const rest = items.filter((i) => !isPath(i));
  if (paths.length) scenery.splice(head, 0, placed(paths));
  if (rest.length) scenery.push(placed(rest));
  const near = (x: number, y: number): number => {
    let best = 0;
    let bd = Infinity;
    for (let i = 0; i < T.n; i++) {
      const d = (T.x[i]! - x) ** 2 + (T.y[i]! - y) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return best;
  };
  const surfaces = t.surfaces
    .filter((s) => content.material.has(s.material) || !dropped.add(s.material))
    .map((s) => ({
      from: near(s.x0, s.y0) / T.n,
      to: near(s.x1, s.y1) / T.n,
      material: s.material,
    }));
  // raised stretches of road: platforms, by where along the road they begin and end
  const raised = raisedOf(t, (x, y) => near(x, y) / T.n);
  // (their edges are railed, and walled, with whatever the pack's own raised roads are)
  const venues = [...content.venue.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
  const rail = venues.find((v) => v.track?.rail)?.track?.rail;
  const wall = venues.find((v) => v.track?.wall)?.track?.wall;
  let pickups = (t.pickups ?? []).filter((p) => content.pickup.has(p) || !dropped.add(p));
  if (pickups.length === 0) pickups = [...content.pickup.keys()].sort();

  const id = customVenueId(t.id);
  const venue = VenueSchema.parse({
    id,
    schemaVersion: 1,
    meta: {
      name: t.name,
      description: 'Race. Built in the track creator.',
      since: 'core@0.0.0',
    },
    mode: mode.id,
    seed: t.seed,
    size: t.size,
    track: {
      road: t.road.width,
      points: t.road.points,
      ...(surfaces.length ? { surfaces } : {}),
      ...(raised.length ? { raised } : {}),
      ...(raised.length && rail ? { rail } : {}),
      ...(raised.some((r) => r.edge === 'wall') && wall ? { wall } : {}),
    },
    colors: t.colors,
    ...(t.relief ? { relief: t.relief } : {}),
    ...(weather.length ? { weather } : {}),
    scenery,
    ...(t.life && content.venue.get(t.look ?? '')?.life
      ? { life: content.venue.get(t.look ?? '')!.life }
      : {}),
    bots: { bot: bot.id, count: t.bots },
    pickups,
  });
  return {
    content: { ...content, prop: props, venue: new Map(content.venue).set(id, venue) },
    venue: id,
    laps: t.laps,
    dropped: [...dropped].sort(),
  };
}

/**
 * A track's raised stretches as a venue has them: by how far round the road each begins, ends
 * and changes level (`near`: that fraction for the point of the road nearest to a place).
 */
function raisedOf(
  t: TrackFile,
  near: (x: number, y: number) => number,
): NonNullable<NonNullable<VenueManifest['track']>['raised']> {
  return t.raised
    .map((r) => ({
      from: near(r.x0, r.y0),
      to: near(r.x1, r.y1),
      height: r.height,
      ...(r.levels?.length
        ? { levels: r.levels.map((l) => ({ at: near(l.x, l.y), height: l.height })) }
        : {}),
      ...(r.edge && r.edge !== 'rail' ? { edge: r.edge } : {}),
      ...(r.lanes && r.lanes !== 'both' ? { lanes: r.lanes } : {}),
      ...(r.rampIn !== undefined ? { rampIn: r.rampIn } : {}),
      ...(r.rampOut !== undefined ? { rampOut: r.rampOut } : {}),
    }))
    .filter((r) => r.from !== r.to);
}

/**
 * The track creator, while a stretch of raised road is being dragged: the ground of a world built
 * from this track, worked out again with the track's raised stretches as they are now, and put in
 * the world's place of its own. The road must be the one the world was built on. Nothing else
 * of the world changes (its rails and scenery stand where they stood), so the world is built
 * again from the track when the drag is over. False when the world's ground cannot be raised
 * this way: one with no road, or with flat ground and no height map at all.
 */
export function liftGround(w: World, t: TrackFile): boolean {
  const T = w.track;
  if (!T || !w.relief) return false;
  const near = (x: number, y: number): number => {
    let best = 0;
    let bd = Infinity;
    for (let i = 0; i < T.n; i++) {
      const d = (T.x[i]! - x) ** 2 + (T.y[i]! - y) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return best / T.n;
  };
  const raised = raisedOf(t, near);
  const v = w.venue;
  (w as { relief: World['relief'] }).relief = buildRelief(
    v.relief ?? FLAT_RELIEF,
    v.seed,
    w.w,
    w.h,
    T,
    w.road,
    w.oval,
    raised,
    w.tuning,
    leapPieces(v, w.content),
  );
  return true;
}
