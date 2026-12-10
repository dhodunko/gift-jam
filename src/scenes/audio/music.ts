import type { MusicId } from "./ids";
import { BEAT_MS, bells, musicBox, pizzicato, render, type Note, type Voice } from "./synth";

export const FADE_SECONDS = 0.1;

const CHORDS = [
  [48, 60, 64, 67], [43, 59, 62, 67], [45, 60, 64, 69], [41, 60, 65, 69],
  [48, 60, 64, 67], [41, 60, 65, 69], [43, 59, 62, 67], [48, 60, 64, 67],
] as const;
const MENU_MELODY = [76, 74, 72, 72, 76, 77, 74, 72];
const GAME_MELODY = [72, 71, 76, 77, 72, 69, 71, 72];

export function renderLoop(context: AudioContext, mode: MusicId): AudioBuffer {
  const notes: Note[] = [];
  const backing: Voice[] = [];
  const menu = mode === "menu_loop";
  CHORDS.forEach(([root, low, mid, top], bar) => {
    const beat = bar * 4;
    notes.push([beat, low, 360], [beat + 1, mid, 330], [beat + 2, top, 395],
      [beat + (menu ? 2.75 : 3), (menu ? MENU_MELODY : GAME_MELODY)[bar], 440]);
    if (bar % 2 === 0) backing.push(pizzicato(beat, root, 0.029));
    if (bar === 3 || bar === 7) backing.push(bells(beat + 2, 0.016));
  });
  return render(context, 32 * BEAT_MS, [...musicBox(notes, 0.062), ...backing]);
}

interface Playing {
  source: AudioBufferSourceNode;
  fade: GainNode;
  started: number;
  offset: number;
}

export class Music {
  private readonly fallback: Partial<Record<MusicId, AudioBuffer>> = {};
  private external?: AudioBuffer;
  private checked = false;
  private mode?: MusicId;
  private playing?: Playing;
  private offset = 0;
  private active = false;

  constructor(
    private readonly context: AudioContext,
    private readonly output: GainNode,
    private readonly url?: string,
  ) {}

  sync(mode: MusicId | undefined, active: boolean): void {
    if (mode !== this.mode) {
      if (!this.external) {
        this.stop();
        this.offset = 0;
      }
      this.mode = mode;
    }
    this.active = active;
    if (!active || !mode) {
      this.stop();
      return;
    }
    if (!this.playing) {
      this.start(this.external ?? (this.fallback[mode] ??= renderLoop(this.context, mode)));
    }
    if (!this.checked && this.url) {
      this.checked = true;
      void this.load(this.url);
    }
  }

  private start(buffer: AudioBuffer): void {
    const now = this.context.currentTime;
    const source = this.context.createBufferSource();
    const fade = this.context.createGain();
    source.buffer = buffer;
    source.loop = true;
    source.connect(fade).connect(this.output);
    source.onended = () => { source.disconnect(); fade.disconnect(); };
    fade.gain.setValueAtTime(0, now);
    fade.gain.linearRampToValueAtTime(1, now + FADE_SECONDS);
    const offset = this.offset % buffer.duration;
    source.start(now, offset);
    this.playing = { source, fade, started: now, offset };
  }

  private stop(): void {
    if (!this.playing) return;
    const { source, fade, started, offset } = this.playing;
    const now = this.context.currentTime;
    const elapsed = now - started;
    fade.gain.cancelScheduledValues(now);
    fade.gain.setValueAtTime(Math.min(1, elapsed / FADE_SECONDS), now);
    fade.gain.linearRampToValueAtTime(0, now + FADE_SECONDS);
    source.stop(now + FADE_SECONDS);
    this.offset = offset + elapsed + FADE_SECONDS;
    this.playing = undefined;
  }

  private async load(url: string): Promise<void> {
    try {
      const head = await fetch(url, { method: "HEAD", mode: "same-origin" });
      // Static hosts may return their HTML app shell for a missing file.
      if (!head.ok || head.headers.get("content-type")?.includes("text/html")) return;
      const response = await fetch(url, { mode: "same-origin" });
      if (!response.ok) return;
      this.external = await this.context.decodeAudioData(await response.arrayBuffer());
      this.stop();
      if (this.mode && this.active) this.start(this.external);
    } catch {
      // Keep the procedural bed if the optional asset is missing or cannot decode.
    }
  }
}
