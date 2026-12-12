/** Gör om renderat ljud till en 16-bitars stereo-WAV-fil. */
export function encodeWav(left: Float32Array, right: Float32Array, sampleRate: number): Uint8Array {
  const frames = left.length;
  const dataSize = frames * 4;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const text = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  text(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true); // storlek på fmt-blocket
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 2, true); // två kanaler
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 4, true); // byte per sekund
  view.setUint16(32, 4, true); // byte per sampel (alla kanaler)
  view.setUint16(34, 16, true); // bitar per sampel
  text(36, 'data');
  view.setUint32(40, dataSize, true);

  let o = 44;
  for (let i = 0; i < frames; i++) {
    const l = Math.max(-1, Math.min(1, left[i]));
    const r = Math.max(-1, Math.min(1, right[i]));
    view.setInt16(o, l < 0 ? l * 0x8000 : l * 0x7fff, true);
    view.setInt16(o + 2, r < 0 ? r * 0x8000 : r * 0x7fff, true);
    o += 4;
  }
  return new Uint8Array(buffer);
}

/** Högsta nivån i varje del av ljudet, 0–1. Används för att rita vågformen. */
export function peaks(left: Float32Array, right: Float32Array, count = 120): number[] {
  const size = Math.max(1, Math.floor(left.length / count));
  const out: number[] = [];
  for (let c = 0; c < count; c++) {
    let max = 0;
    const end = Math.min(left.length, (c + 1) * size);
    for (let i = c * size; i < end; i++) {
      const v = Math.max(Math.abs(left[i]), Math.abs(right[i]));
      if (v > max) max = v;
    }
    out.push(Math.round(Math.min(1, max) * 1000) / 1000);
  }
  return out;
}
