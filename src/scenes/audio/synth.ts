export const BEAT_MS = 60_000 / 112;
export const SAMPLE_RATE = 22_050;

type Wave = "sine" | "triangle" | "bells";
export type Voice = readonly [wave: Wave, hz: number, endHz: number, ms: number, gain: number, offset?: number];
// Beat position, MIDI pitch, tail length in ms.
export type Note = readonly [beat: number, midi: number, ms: number];

export function render(context: AudioContext, duration: number, voices: readonly Voice[]): AudioBuffer {
  const buffer = context.createBuffer(1, Math.round(duration * SAMPLE_RATE / 1000), SAMPLE_RATE);
  const samples = buffer.getChannelData(0);
  for (const [wave, hz, endHz, ms, gain, offset = 0] of voices) {
    const first = Math.round(offset * SAMPLE_RATE / 1000);
    const length = Math.min(samples.length - first, Math.round(ms * SAMPLE_RATE / 1000));
    const attack = Math.round(0.003 * SAMPLE_RATE);
    const decay = Math.pow(0.001 / gain, 1 / Math.max(1, length - attack - 1));
    const sweep = Math.pow(endHz / hz, 1 / Math.max(1, length - 1));
    let step = hz / SAMPLE_RATE;
    let phase = 0;
    let envelope = gain;
    let seed = 0x2545f491;
    let low = 0;
    let high = 0;
    for (let index = 0; index < length; index++) {
      let sample: number;
      if (wave === "bells") {
        seed ^= seed << 13;
        seed ^= seed >>> 17;
        seed ^= seed << 5;
        const noise = seed / 0x80000000;
        low += 0.25 * (noise - low);
        high += 0.8 * (noise - high);
        sample = high - low;
      } else {
        phase += step;
        phase -= Math.floor(phase);
        step *= sweep;
        sample = wave === "sine" ? Math.sin(phase * 2 * Math.PI) : 1 - 4 * Math.abs(phase - 0.5);
      }
      const fade = Math.min(1, index / 16, (length - index - 1) / 16);
      samples[first + index] += sample * fade * (index < attack
        ? 0.001 + (gain - 0.001) * index / attack : envelope);
      if (index >= attack) envelope *= decay;
    }
  }
  return buffer;
}

export function musicBox(notes: readonly Note[], gain: number): Voice[] {
  const voices: Voice[] = [];
  for (const [beat, midi, length] of notes) {
    const hz = 440 * 2 ** ((midi - 69) / 12);
    const start = beat * BEAT_MS;
    voices.push(
      ["sine", hz, hz, length, gain, start],
      ["triangle", hz * 2.006, hz * 2.006, length * 0.54, gain * 0.3, start],
    );
  }
  return voices;
}

export function pizzicato(beat: number, midi: number, gain: number): Voice {
  const hz = 440 * 2 ** ((midi - 69) / 12);
  return ["triangle", hz, hz, 155, gain, beat * BEAT_MS];
}

export function bells(beat: number, gain: number): Voice {
  return ["bells", 1, 1, 130, gain, beat * BEAT_MS];
}
