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

/** GLSL for the rest of a car's shine, shared by the race and the stand (p: art px on the screen from the car's middle). */
export const SHINE_GLSL = `
// Is this texel of a pane at its top, with no glass in the slice over it? (The next
// slice up is beside this one in the strip; glass that leans back is looked for a texel round.)
bool paneAt(highp sampler2D aux, ivec2 p) {
  return (int(texelFetch(aux, p, 0).g * 255.0 + 0.5) & 32) != 0;
}
bool paneTop(highp sampler2D aux, ivec2 t, vec4 uv) {
  int w = int(uv.z + 0.5);
  for (int k = 1; k <= 1; k++) {
    ivec2 c = t + ivec2(w * k, 0);
    if (!(paneAt(aux, c) || paneAt(aux, c + ivec2(1, 0)) || paneAt(aux, c - ivec2(1, 0)) ||
          paneAt(aux, c + ivec2(0, 1)) || paneAt(aux, c - ivec2(0, 1)))) return true;
  }
  return false;
}
// a light's way across the picture, made a unit (with the sun overhead: a slant of its own)
vec2 shineWay(vec2 l) {
  return dot(l, l) > 0.0025 ? normalize(l) : vec2(0.5, -0.86);
}
// The cel-shaded highlight on metallic paint: one hard-edged band on the side of the car the
// light comes from, on what faces up (bonnet, roof, boot), so it slides over them as the car
// turns. Placed by where the texel is on the picture, never by its coarse facing: no flicker.
float celBand(vec2 p, vec2 l, float nz) {
  float along = dot(p, shineWay(l));
  return step(0.55, nz) * step(1.2, along) * step(along, 4.2);
}
// The sun's sparkle: a hard four-point star, pixel-art style, on a few spots of a car, each
// popping as the car turns through its own heading (cs: the car's cos and sin) and twinkling
// while it holds there (q: in the streaks' steps, like glassBands).
float sparkle(vec2 q, vec2 cs, float time) {
  vec2 cell = floor(q / 28.0);
  float h = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
  if (h < 0.35) return 0.0;
  vec2 at = floor((cell + 0.5) * 28.0 + (vec2(fract(h * 13.7), fract(h * 71.3)) - 0.5) * 12.0) + 0.5;
  vec2 d = abs(floor(q) + 0.5 - at);
  float far = max(d.x, d.y);
  float star = max(step(d.x, 0.6) * step(d.y, 6.5), step(d.y, 0.6) * step(d.x, 6.5));
  star = max(star, step(far, 1.6));
  float head = atan(cs.y, cs.x);
  float pop = pow(max(0.0, cos(head * 2.0 + h * 40.0)), 30.0);
  return star * (1.0 - 0.45 * far / 6.5) * pop * (0.75 + 0.25 * sin(time * 11.0 + h * 30.0));
}
// The glint sweep when a car boosts, lands or finishes: a bold pair of streaks running once
// across it (u: how far it has got, 0 to 1).
float sweepBand(vec2 p, float u) {
  float f = dot(p, vec2(0.86, 0.5)) - mix(-12.0, 12.0, u);
  return step(abs(f), 1.4) + step(abs(f - 2.9), 0.5);
}`;
