/** GLSL shared by the race's stacks and the menu's stand: see `glassBands`. */
export const BANDS_GLSL = `
// Banded highlights on glass: a wide stripe and a thin one, again and again, laid across the
// picture on a slant, hard-edged. Where they fall goes by where the texel is on the picture
// (p: art px from the thing's middle and its height, seen down at the camera's pitch, sin and
// cos in pc), never by its coarse facing, so a stripe never flickers: it stays put while the
// thing drives straight and slides across the glass as it turns.
float glassBands(vec2 p, float z, vec2 pc) {
  vec2 s = vec2(p.x, p.y * pc.x - z * pc.y);
  float f = fract(dot(s, vec2(0.6, 0.8)) / 11.0);
  return step(f, 0.26) + step(0.4, f) * step(f, 0.48) * 0.8;
}`;
