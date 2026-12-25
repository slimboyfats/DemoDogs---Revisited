/** How many points of the screen there are to one of the page, for what is painted on a canvas: more
 * where the page is drawn bigger (big.css). */
export function fine(): number {
  const big = Number(getComputedStyle(document.documentElement).getPropertyValue('--big')) || 1;
  return Math.min((devicePixelRatio || 1) * big, 3);
}
