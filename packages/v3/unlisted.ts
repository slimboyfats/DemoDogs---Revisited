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

const nodes = (list: unknown): (Node | null)[] => list as (Node | null)[];

/** The things in a list as it is written down, if each of them is there and stands for itself. */
function listed(list: Node | null | undefined, kind: string): Node[] | null {
  if (list?.type !== kind) return null;
  const all = nodes(list.elements);
  const plain = all.every((e) => e && !/Spread|Rest|Pattern/.test(e.type));
  return all.length && plain ? (all as Node[]) : null;
}

/** `[a, b]` and `[x, y]` where one is taken apart as the other is put together; null for any other. */
function pairs(to: unknown, from: unknown): readonly [to: Node[], from: Node[]] | null {
  const names = listed(to as Node, 'ArrayPattern');
  const values = listed(from as Node, 'ArrayExpression');
  return names && values && names.length === values.length ? [names, values] : null;
}

/**
 * The same script without the lists that are only there to name several things at once:
 * `const [a, b] = [x, y]` is `const a = x, b = y`, and `[a, b] = [x, y]` puts x and y aside first. A
 * browser makes that list, asks it for one after another by way of an object each, and throws all of it
 * away; only in what has run many thousand times it sees that none of it was needed. So a loop over all
 * a car had on it, that runs once in a minute, took more than twice as long as it does like this.
 */
export function unlisted(code: string): string {
  if (!code.includes('] = [')) return code;
  const edits: Edit[] = [];
  const text = (n: Node): string => code.slice(n.start, n.end);
  /** The values stay as they are; what is between them, before and after says that. */
  const around = (n: Node, values: Node[], says: (i: number) => string, end: string): void => {
    let at = n.start;
    values.forEach((v, i) => {
      edits.push([at, v.start, says(i)]);
      at = v.end;
    });
    edits.push([at, n.end, end]);
    values.forEach(visit);
  };
  function visit(n: Node): void {
    if (n.type === 'VariableDeclarator') {
      const p = pairs(n.id, n.init);
      if (p?.[0].every((e) => e.type === 'Identifier')) {
        const [names, values] = p;
        around(n, values, (i) => `${i ? ', ' : ''}${text(names[i]!)} = `, '');
        return;
      }
    }
    if (n.type === 'ExpressionStatement') {
      const e = n.expression as Node;
      const p = e.type === 'AssignmentExpression' && e.operator === '=' && pairs(e.left, e.right);
      if (p) {
        const [names, values] = p;
        const puts = names.map((to, i) => `${text(to)} = $${i};`).join(' ');
        around(n, values, (i) => (i ? `, $${i} = ` : '{ const $0 = '), `; ${puts} }`);
        return;
      }
    }
    for (const [key, is] of Object.entries(n)) {
      if (key === 'parent' || !is || typeof is !== 'object') continue;
      for (const c of Array.isArray(is) ? nodes(is) : [is as Node])
        if (c && typeof c.type === 'string') visit(c);
    }
  }
  visit(parseAst(code) as unknown as Node);
  let out = '';
  let at = 0;
  for (const [from, to, says] of edits.sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
    out += code.slice(at, from) + says;
    at = to;
  }
  return out + code.slice(at);
}

/** All of the game goes to the web like that. */
export const unlists = (): Plugin => ({
  name: 'unlisted',
  apply: 'build',
  enforce: 'post',
  transform: (code, id) => (/\.ts$/.test(id) ? { code: unlisted(code), map: null } : null),
});
