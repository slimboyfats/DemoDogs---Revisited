/** A stretch of sound as a WAV file, in letters a script can carry away. */
export function wav(b: AudioBuffer): string {
  const [l, r] = [b.getChannelData(0), b.getChannelData(1)];
  const out = new DataView(new ArrayBuffer(44 + b.length * 4));
  const word = (at: number, s: string): void => {
    for (let i = 0; i < 4; i++) out.setUint8(at + i, s.charCodeAt(i));
  };
  word(0, 'RIFF');
  out.setUint32(4, 36 + b.length * 4, true);
  word(8, 'WAVE');
  word(12, 'fmt ');
  out.setUint32(16, 16, true);
  out.setUint16(20, 1, true);
  out.setUint16(22, 2, true);
  out.setUint32(24, b.sampleRate, true);
  out.setUint32(28, b.sampleRate * 4, true);
  out.setUint16(32, 4, true);
  out.setUint16(34, 16, true);
  word(36, 'data');
  out.setUint32(40, b.length * 4, true);
  const put = (at: number, v: number): void =>
    out.setInt16(at, Math.max(-1, Math.min(1, v)) * 32767, true);
  for (let i = 0; i < b.length; i++) {
    put(44 + i * 4, l[i]!);
    put(46 + i * 4, r[i]!);
  }
  const bytes = new Uint8Array(out.buffer);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
