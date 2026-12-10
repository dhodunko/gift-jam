import { SFX_DURATION, type MusicId, type SfxId } from "./ids";
import { FADE_SECONDS, Music } from "./music";
import { renderSfx } from "./sfx";

export const MUSIC_GAIN = 10 ** (-14 / 20);
export const DUCK_GAIN = 10 ** (-8 / 20);
export const MAX_VOICES = 8;
const ATTACK = 0.07;
const RELEASE = 0.3;

type Variant = Parameters<typeof renderSfx>[2];

function priority(id: SfxId): number {
  switch (id) {
    case "win_jingle":
    case "lose_jingle": return 3;
    case "timer_timeout":
    case "gift_delivery": return 2;
    case "cell_tick":
    case "ui_tap":
    case "modal_open":
    case "modal_close": return 0;
    default: return 1;
  }
}

interface VoiceSlot {
  source?: AudioBufferSourceNode;
  end: number;
  priority: number;
}

export class AudioBus {
  private context?: AudioContext;
  private master?: GainNode;
  private musicGain?: GainNode;
  private sfxGain?: GainNode;
  private music?: Music;
  private mode?: MusicId;
  private musicEnabled = true;
  private sfxEnabled = true;
  private musicPaused = false;
  private hidden = false;
  private resumeRequest?: Promise<void>;
  private suspendTimer?: ReturnType<typeof setTimeout>;
  private duckUntil = 0;
  private readonly clips: Partial<Record<SfxId | NonNullable<Variant>, AudioBuffer>> = {};
  private readonly slots: VoiceSlot[] = Array.from({ length: MAX_VOICES }, () => ({ end: 0, priority: 0 }));
  private readonly pending: [SfxId, Variant][] = [];

  constructor(
    private readonly createContext: () => AudioContext = () => new AudioContext(),
    private readonly musicUrl?: string,
  ) {}

  unlock(): void {
    if (this.hidden) return;
    if (!this.context) {
      try {
        const audio = this.createContext();
        const master = this.master = audio.createGain();
        this.musicGain = audio.createGain();
        this.sfxGain = audio.createGain();
        this.musicGain.gain.value = MUSIC_GAIN;
        this.sfxGain.gain.value = Number(this.sfxEnabled);
        this.musicGain.connect(master);
        this.sfxGain.connect(master);
        master.connect(audio.destination);
        this.music = new Music(audio, this.musicGain, this.musicUrl);
        this.context = audio;
      } catch {
        // Audio support is optional.
        return;
      }
    }
    this.resume(true);
  }

  setSettings(music: boolean, sfx: boolean): void {
    this.musicEnabled = music;
    if (this.sfxEnabled !== sfx) {
      this.sfxEnabled = sfx;
      const audio = this.context;
      if (audio && this.sfxGain) {
        const now = audio.currentTime;
        this.sfxGain.gain.setTargetAtTime(Number(sfx), now, 0.005);
        if (!sfx) {
          this.pending.length = 0;
          for (const slot of this.slots) {
            if (slot.end > now) slot.source?.stop(now + 0.02);
            slot.end = Math.min(slot.end, now + 0.02);
          }
          this.duckUntil = now;
          this.rampMusic(now, MUSIC_GAIN, RELEASE);
        }
      }
    }
    this.syncMusic();
  }

  setMusic(mode: MusicId): void {
    this.mode = mode;
    this.musicPaused = false;
    this.syncMusic();
  }

  pauseMusic(paused: boolean): void {
    this.musicPaused = paused;
    this.syncMusic();
  }

  setSuspended(hidden: boolean): void {
    if (this.hidden === hidden) return;
    this.hidden = hidden;
    const audio = this.context;
    if (!audio) return;
    clearTimeout(this.suspendTimer);
    this.suspendTimer = undefined;
    const master = this.master!.gain;
    master.setTargetAtTime(Number(!hidden), audio.currentTime, 0.02);
    if (!hidden) {
      this.resume();
      return;
    }
    this.pending.length = 0;
    this.syncMusic();
    this.suspendTimer = setTimeout(() => {
      this.suspendTimer = undefined;
      if (this.hidden && audio.state === "running") this.suspend(audio);
    }, FADE_SECONDS * 1000 + 20);
  }

  play(id: SfxId, variant?: Variant): void {
    const audio = this.context;
    if (!audio || !this.sfxEnabled || this.hidden) return;
    if (audio.state !== "running") {
      if (this.resumeRequest && this.pending.length < MAX_VOICES) this.pending.push([id, variant]);
      return;
    }

    const now = audio.currentTime;
    const rank = priority(id);
    let slot: VoiceSlot | undefined;
    for (const candidate of this.slots) {
      if (candidate.end <= now) { slot = candidate; break; }
      if (!slot || candidate.priority < slot.priority ||
          (candidate.priority === slot.priority && candidate.end < slot.end)) slot = candidate;
    }
    if (!slot || (slot.end > now && (slot.priority > rank || (rank >= 2 && slot.priority === rank)))) return;
    if (slot.end > now) slot.source?.stop(now);

    const key = variant ?? id;
    const clip = this.clips[key] ??= renderSfx(audio, id, variant);
    const source = audio.createBufferSource();
    source.buffer = clip;
    const rate = variant === "drag_bump" ? 0.97 + Math.random() * 0.06 : 1;
    if (variant === "drag_bump") source.playbackRate.value = rate;
    source.connect(this.sfxGain!);
    source.onended = disconnectSource;
    source.start(now);
    slot.source = source;
    slot.end = now + clip.duration / rate;
    slot.priority = rank;

    if (id === "win_jingle" || id === "lose_jingle") {
      this.duckUntil = Math.max(this.duckUntil, now + SFX_DURATION[id] / 1000);
      this.rampMusic(now, MUSIC_GAIN * DUCK_GAIN, ATTACK);
      const gain = this.musicGain!.gain;
      gain.setValueAtTime(MUSIC_GAIN * DUCK_GAIN, this.duckUntil);
      gain.linearRampToValueAtTime(MUSIC_GAIN, this.duckUntil + RELEASE);
    }
  }

  private suspend(audio: AudioContext): void {
    void audio.suspend().then(() => {
      if (!this.hidden) this.resume();
    }).catch(() => {});
  }

  private resume(gesture = false): void {
    const audio = this.context;
    if (!audio || this.hidden) return;
    if (audio.state === "running") {
      this.syncMusic();
      return;
    }
    if (this.resumeRequest && !gesture) return;
    const request = this.resumeRequest = audio.resume();
    void request.then(() => {
      if (this.resumeRequest !== request) return;
      this.resumeRequest = undefined;
      if (this.hidden) {
        if (this.suspendTimer === undefined) this.suspend(audio);
        return;
      }
      for (const [id, variant] of this.pending) this.play(id, variant);
      this.pending.length = 0;
      this.syncMusic();
    }).catch(() => {
      if (this.resumeRequest !== request) return;
      this.resumeRequest = undefined;
      this.pending.length = 0;
    });
  }

  private syncMusic(): void {
    this.music?.sync(this.mode, this.context?.state === "running" &&
      this.musicEnabled && !this.musicPaused && !this.hidden);
  }

  private rampMusic(now: number, to: number, duration: number): void {
    const gain = this.musicGain!.gain;
    if (typeof gain.cancelAndHoldAtTime === "function") gain.cancelAndHoldAtTime(now);
    else {
      const from = gain.value;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(from, now);
    }
    gain.linearRampToValueAtTime(to, now + duration);
  }
}

function disconnectSource(event: Event): void {
  (event.target as AudioBufferSourceNode).disconnect();
}

export const audio = new AudioBus(undefined, import.meta.env.VITE_HAS_MUSIC
  ? `${import.meta.env.BASE_URL}assets/audio/music.mp3` : undefined);

let listening = false;

export function listenForAudioGesture(): void {
  if (listening) return;
  listening = true;
  const unlock = (event: Event) => { if (event.isTrusted && !document.hidden) audio.unlock(); };
  document.addEventListener("pointerdown", unlock, { capture: true, passive: true });
  // Touch browsers may grant autoplay permission on release.
  document.addEventListener("pointerup", unlock, { capture: true, passive: true });
  document.addEventListener("keydown", unlock, { capture: true });
}
