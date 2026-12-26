import { parseAst, type Plugin } from 'vite';

/** What of a script's tree is looked at here. */
interface Node {
  readonly type: string;
  readonly start: number;
  readonly end: number;
  readonly [key: string]: unknown;
}

/** A stretch of a script that says something else from now on. */
type Edit = readonly [from: number, to: number, says: string];

/** What a name stands for: a number, or a table of such. */
type Value = number | Table;
interface Table {
  readonly rows: ReadonlyMap<string, Value | null>;
  /** Whether it is ever handed to somebody as a whole, who might change it. */
  open: boolean;
}

const nodes = (list: unknown): (Node | null)[] => list as (Node | null)[];

/** What is written down there, if it is a number or worked out of nothing but numbers. */
function numberOf(n: Node): number | null {
  if (n.type === 'Literal') return typeof n.value === 'number' ? n.value : null;
  if (n.type === 'ParenthesizedExpression') return numberOf(n.expression as Node);
  if (n.type === 'UnaryExpression' && n.operator === '-') {
    const a = numberOf(n.argument as Node);
    return a === null ? null : -a;
  }
  if (n.type !== 'BinaryExpression') return null;
  const [a, b] = [numberOf(n.left as Node), numberOf(n.right as Node)];
  if (a === null || b === null) return null;
  if (n.operator === '+') return a + b;
  if (n.operator === '-') return a - b;
  if (n.operator === '*') return a * b;
  return n.operator === '/' ? a / b : null;
}

/** The name a row of a table goes by, or a part of a thing that is asked for by its name. */
const keyOf = (n: Node, computed: unknown): string | null =>
  computed ? null : n.type === 'Identifier' ? (n.name as string) : String(n.value);

function valueOf(n: Node): Value | null {
  if (n.type !== 'ObjectExpression') return numberOf(n);
  const rows = new Map<string, Value | null>();
  for (const p of nodes(n.properties)) {
    const key = p!.type === 'Property' && !p!.method ? keyOf(p!.key as Node, p!.computed) : null;
    if (key === null || p!.kind !== 'init') return null;
    rows.set(key, valueOf(p!.value as Node));
  }
  return { rows, open: false };
}

/** Everything in a tree that has a name of its own there, from what is declared or taken in. */
function* named(n: Node | null): Generator<string> {
  if (!n) return;
  if (n.type === 'Identifier') yield n.name as string;
  else if (n.type === 'ObjectPattern')
    for (const p of nodes(n.properties)) yield* named((p!.value ?? p!.argument) as Node);
  else if (n.type === 'ArrayPattern') for (const e of nodes(n.elements)) yield* named(e);
  else if (n.type === 'AssignmentPattern') yield* named(n.left as Node);
  else if (n.type === 'RestElement') yield* named(n.argument as Node);
}

function* within(n: Node): Generator<readonly [key: string, c: Node]> {
  for (const [key, is] of Object.entries(n)) {
    if (key === 'parent' || !is || typeof is !== 'object') continue;
    for (const c of Array.isArray(is) ? nodes(is) : [is as Node])
      if (c && typeof c.type === 'string') yield [key, c];
  }
}

const says = (x: number): string => (x < 0 || Object.is(x, -0) ? `(${x || '-0'})` : String(x));

/**
 * The same script with the numbers that have a name where they are used: `v.left < FINALE.left` is
 * `v.left < 20`, for any table that is only ever read. All the game's numbers stand in such tables.
 * A browser looks each of them up; and as things whose parts go by the same names are one sort of
 * thing to it, a table of whole numbers became another sort as soon as somewhere else the part of
 * that name had a fraction. The quick code that knew the table was thrown away then, some of it once a
 * second for as long as one played, as nothing ever puts right a table that nobody writes to.
 */
export function numbered(code: string): string {
  const tree = parseAst(code) as unknown as Node;
  const values = new Map<string, Value>();
  for (const s of nodes(tree.body)) {
    if (s!.type !== 'VariableDeclaration') continue;
    for (const d of nodes(s!.declarations)) {
      const id = d!.id as Node;
      const value = d!.init && id.type === 'Identifier' ? valueOf(d!.init as Node) : null;
      if (value !== null) values.set(id.name as string, value);
    }
  }
  // a name that is somebody else's as well somewhere, or that is given another value, is left alone
  const seen = new Set<string>();
  const drops = (name: string): void => void values.delete(name);
  const reads = (n: Node): void => {
    const own: (Node | null)[] = [];
    if (n.type === 'VariableDeclarator') own.push(n.id as Node);
    if (/Function/.test(n.type)) own.push(n.id as Node, ...nodes(n.params));
    if (/^Class/.test(n.type)) own.push(n.id as Node);
    if (/^Import.*Specifier$/.test(n.type)) own.push(n.local as Node);
    if (n.type === 'CatchClause') own.push(n.param as Node);
    for (const o of own)
      for (const name of named(o))
        if (seen.has(name)) drops(name);
        else seen.add(name);
    if (n.type === 'AssignmentExpression') for (const name of named(n.left as Node)) drops(name);
    if (n.type === 'UpdateExpression') for (const name of named(n.argument as Node)) drops(name);
    if (/^For(In|Of)Statement$/.test(n.type)) for (const name of named(n.left as Node)) drops(name);
    for (const [, c] of within(n)) reads(c);
  };
  reads(tree);
  /** The way to a place in a table: its name and the parts that are asked for one after another. */
  const wayTo = (n: Node): { name: string; keys: string[]; at: Node[] } | null => {
    if (n.type === 'Identifier') return { name: n.name as string, keys: [], at: [n] };
    if (n.type !== 'MemberExpression' || n.optional) return null;
    const way = wayTo(n.object as Node);
    const key = keyOf(n.property as Node, n.computed);
    if (!way || key === null) return null;
    way.keys.push(key);
    way.at.push(n);
    return way;
  };
  const uses: (readonly [n: Node, value: number, more: boolean])[] = [];
  const opens = (v: Value | null | undefined): void => {
    if (typeof v !== 'object' || !v || v.open) return;
    v.open = true;
    v.rows.forEach(opens);
  };
  /** What stands in the tree there, and whether it is only read. */
  const looks = (n: Node, read: boolean): boolean => {
    const way = wayTo(n);
    let v: Value | null | undefined = way && values.get(way.name);
    if (!way || v === undefined || v === null) return false;
    for (let i = 0; ; i++) {
      if (typeof v === 'number') {
        if (read || i < way.keys.length) uses.push([way.at[i]!, v, i < way.keys.length]);
        return true;
      }
      if (i === way.keys.length || !v.rows.has(way.keys[i]!)) break;
      const next: Value | null = v.rows.get(way.keys[i]!)!;
      if (next === null) return true;
      if (!read && i === way.keys.length - 1) break;
      v = next;
    }
    opens(v);
    return true;
  };
  const taken: (readonly [n: Node, table: Table])[] = [];
  const visit = (n: Node): void => {
    if (n.type === 'ImportDeclaration') return;
    if (n.type === 'ExportSpecifier') {
      opens(values.get((n.local as Node).name as string));
      return;
    }
    const target = n.type === 'AssignmentExpression' ? (n.left as Node) : null;
    const changes =
      target ?? (n.type === 'UpdateExpression' || n.operator === 'delete' ? n.argument : null);
    if (n.type === 'VariableDeclarator' && (n.init as Node | null)?.type === 'Identifier') {
      // const { a, b } = TABLE
      const table = values.get((n.init as Node).name as string);
      const id = n.id as Node;
      if (typeof table === 'object' && id.type === 'ObjectPattern') {
        taken.push([n, table]);
        return;
      }
    }
    for (const [key, c] of within(n)) {
      if (key === 'id' || key === 'params' || key === 'label' || key === 'param') {
        if (c.type !== 'Identifier') visit(c);
        continue;
      }
      const isName = (key === 'property' || key === 'key') && !n.computed;
      if (isName) continue;
      if (n.type === 'Property' && n.shorthand) {
        const v = values.get((c as { name?: string }).name ?? '');
        if (typeof v === 'number' && key === 'value') shorts.push([n, v]);
        else opens(v);
        continue;
      }
      if (/^(MemberExpression|Identifier)$/.test(c.type) && looks(c, c !== changes)) continue;
      visit(c);
    }
  };
  const shorts: (readonly [n: Node, value: number])[] = [];
  visit(tree);
  const edits: Edit[] = [];
  const text = (n: Node): string => code.slice(n.start, n.end);
  const isOpen = (n: Node): boolean => {
    const way = wayTo(n)!;
    let v: Value | null | undefined = values.get(way.name);
    for (const k of way.keys) {
      if (typeof v !== 'object' || !v) break;
      if (v.open) return true;
      v = v.rows.get(k);
    }
    return false;
  };
  for (const [n, table] of taken) {
    const parts = nodes((n.id as Node).properties).map((p) => {
      const key = p!.type === 'Property' ? keyOf(p!.key as Node, p!.computed) : null;
      const to = p!.value as Node | undefined;
      const v = key === null || to?.type !== 'Identifier' ? null : table.rows.get(key);
      return typeof v === 'number' ? `${text(to!)} = ${says(v)}` : null;
    });
    if (parts.every((p) => p !== null) && parts.length && !table.open)
      edits.push([n.start, n.end, parts.join(', ')]);
  }
  for (const [n, v, more] of uses)
    if (!isOpen(n)) edits.push([n.start, n.end, more && v >= 0 ? `(${v})` : says(v)]);
  for (const [n, v] of shorts) edits.push([n.start, n.end, `${text(n)}: ${says(v)}`]);
  let out = '';
  let at = 0;
  for (const [from, to, is] of edits.sort((a, b) => a[0] - b[0])) {
    out += code.slice(at, from) + is;
    at = to;
  }
  return out + code.slice(at);
}

/** All of the game goes to the web like that. */
export const numbers = (): Plugin => ({
  name: 'numbers',
  apply: 'build',
  renderChunk: (code) => ({ code: numbered(code), map: null }),
});
