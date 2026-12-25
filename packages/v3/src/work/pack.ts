import { Volume } from '../engine/volume';

/** What a builder made, ready to be put away: all its lists of numbers in one heap, squeezed, and
 * `tree`, the rest of it with a note in the place of each of those, of where in the heap it is. */
export interface Crate {
  readonly tree: unknown;
  readonly heap: Bytes;
}

type Bytes = Uint8Array<ArrayBuffer>;

const LISTS = {
  ArrayBuffer,
  Uint8Array,
  Uint8ClampedArray,
  Uint16Array,
  Uint32Array,
  Int16Array,
  Int32Array,
  Float32Array,
  Float64Array,
} as const;
type List = keyof typeof LISTS;

/** By this one tells such a note from everything else: nothing that is built has a name like it. */
const NOTE = '#';
interface Note {
  readonly [NOTE]: List;
  /** Where in the heap it begins, and how many bytes it has. */
  readonly at: number;
  readonly long: number;
}

const bytesOf = (v: ArrayBuffer | ArrayBufferView<ArrayBuffer>): Uint8Array =>
  v instanceof ArrayBuffer
    ? new Uint8Array(v)
    : new Uint8Array(v.buffer, v.byteOffset, v.byteLength);

/** What a stream makes of some bytes. */
async function through(
  bytes: BufferSource,
  by: CompressionStream | DecompressionStream,
): Promise<Bytes> {
  const to = by.writable.getWriter();
  // (what goes wrong is told to whoever reads)
  for (const done of [to.write(bytes), to.close()]) done.catch(() => undefined);
  const all: Uint8Array[] = [];
  const from = by.readable.getReader();
  for (;;) {
    const { done, value } = await from.read();
    if (done) return joined(all);
    all.push(value);
  }
}

/** Some lists of bytes as one. */
function joined(all: readonly Uint8Array[]): Bytes {
  const out = new Uint8Array(all.reduce((n, l) => n + l.length, 0));
  let at = 0;
  for (const l of all) {
    out.set(l, at);
    at += l.length;
  }
  return out;
}

/** Take something apart into a tree and a heap. What is in it twice stays one thing. It has to be of
 * plain things, lists of numbers and volumes alone; for whatever else there might be this throws. */
export async function packed(done: object): Promise<Crate> {
  const seen = new Map<unknown, unknown>();
  const bits: Uint8Array[] = [];
  let at = 0;
  const lays = (v: object): object => {
    const name = v.constructor.name as List;
    if (v.constructor !== LISTS[name]) return grows(v);
    const bytes = bytesOf(v as ArrayBuffer | ArrayBufferView<ArrayBuffer>);
    const note: Note = { [NOTE]: name, at, long: bytes.length };
    seen.set(v, note);
    bits.push(bytes);
    at += bytes.length;
    return note;
  };
  const grows = (v: object): object => {
    if (v instanceof Map) {
      const m = new Map<unknown, unknown>();
      seen.set(v, m);
      for (const [k, own] of v) m.set(takes(k), takes(own));
      return m;
    }
    if (!Array.isArray(v) && v.constructor !== Object && v.constructor !== Volume)
      throw new Error(`What is a ${v.constructor.name}?`);
    const own: Record<string, unknown> | unknown[] = Array.isArray(v) ? [] : {};
    seen.set(v, own);
    for (const [k, w] of Object.entries(v)) (own as Record<string, unknown>)[k] = takes(w);
    return own;
  };
  const takes = (v: unknown): unknown => {
    if (typeof v !== 'object' || v === null) return v;
    return seen.get(v) ?? lays(v);
  };
  const tree = takes(done);
  return { tree, heap: await through(joined(bits), new CompressionStream('gzip')) };
}

/** Put it together again. A heap that was spoilt on the way does not come out, and this throws. */
export async function unpacked({ tree, heap }: Crate): Promise<object> {
  const { buffer: all } = await through(heap, new DecompressionStream('gzip'));
  const seen = new Map<unknown, unknown>();
  const puts = (v: unknown): unknown => {
    if (typeof v !== 'object' || v === null) return v;
    const was = seen.get(v);
    if (was) return was;
    if (NOTE in v) {
      const { [NOTE]: name, at, long } = v as Note;
      // each has a place of its own, so that it can go when it is no longer needed
      const own = all.slice(at, at + long);
      const list = name === 'ArrayBuffer' ? own : new LISTS[name](own);
      seen.set(v, list);
      return list;
    }
    seen.set(v, v);
    if (v instanceof Map)
      for (const [k, own] of v) {
        puts(k);
        v.set(k, puts(own));
      }
    else for (const [k, own] of Object.entries(v)) (v as Record<string, unknown>)[k] = puts(own);
    return v;
  };
  return puts(tree) as object;
}
