/** GLSL shared by the race's stacks and the menu's stand: see `glassBands` and `paintBands`. */
export const BANDS_GLSL = `
// Banded highlights, the pixel-art way of drawing a shine: pale streaks of a few widths laid
// across the picture on a steep slant, hard-edged, their edges stepped texel by texel. Where
// they fall goes by where the texel is on the picture (q: texels across and down the screen
// from the thing's middle), never by its coarse facing, so a streak never
// flickers: it stays put while the thing drives straight and slides across the glass and the
// paint as it turns. They run the way the light falls across the picture, as the shadows do
// (l: towards the light, across and down the screen), so they turn when the sun does; with
// the sun right overhead they keep a slant of their own.
float bandAt(vec2 q, vec2 l, float shift) {
  vec2 s = floor(q + 0.5);
  vec2 g = dot(l, l) > 0.0025 ? normalize(vec2(-l.y, l.x)) : vec2(0.86, 0.5);
  return dot(s, g) + shift;
}
// glass: one bold pair, a wide streak and a thin one beside it, then clear glass, every 36
// texels, so a window mostly shows one pair, or none, and the pair sweeps across as it turns
// (none narrower than two: a step across is 0.86 of one, and a thinner streak breaks up)
float glassBands(vec2 q, vec2 l) {
  float f = mod(bandAt(q, l, 0.0), 36.0);
  return step(f, 7.0) + step(9.5, f) * step(f, 12.0);
}
// metallic paint: the same pair, narrower, half way between the glass's
float paintBands(vec2 q, vec2 l) {
  float f = mod(bandAt(q, l, 18.0), 36.0);
  return step(f, 4.0) + step(6.0, f) * step(f, 8.0) * 0.8;
}`;
