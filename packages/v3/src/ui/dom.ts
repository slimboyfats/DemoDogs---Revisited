export const $ = <T extends HTMLElement = HTMLElement>(q: string): T =>
  document.querySelector<T>(q)!;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text = '',
  is = '',
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (text) e.textContent = text;
  if (is) e.className = is;
  return e;
}

/** Do something to the page only when what it shows is not what it showed. */
export function shows<T>(put: (now: T, before: T | undefined) => void): (now: T) => void {
  let was: T | undefined;
  return (now) => {
    if (now === was) return;
    put(now, was);
    was = now;
  };
}
