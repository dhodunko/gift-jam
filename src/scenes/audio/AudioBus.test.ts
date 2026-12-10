import { afterEach, describe, expect, it, vi } from "vitest";
import { AudioBus, DUCK_GAIN, MAX_VOICES, MUSIC_GAIN } from "./AudioBus";
import { SFX_DURATION, type SfxId } from "./ids";
import { renderSfx } from "./sfx";
import { BEAT_MS, SAMPLE_RATE } from "./synth";

class FakeGain {
  gain = {
    value: 1,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
    cancelAndHoldAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
  };
  connect = vi.fn((node: unknown) => node);
  disconnect = vi.fn();
}

class FakeSource {
  buffer?: AudioBuffer;
  loop = false;
  playbackRate = { value: 1 };
  start = vi.fn();
  stop = vi.fn();
  connect = vi.fn((node: unknown) => node);
  disconnect = vi.fn();
}

class FakeAudioContext {
  state = "suspended";
  currentTime = 0;
  destination = {};
  gains: FakeGain[] = [];
  sources: FakeSource[] = [];

  resume = vi.fn(async () => { this.state = "running"; });
  suspend = vi.fn(async () => { this.state = "suspended"; });
  decodeAudioData = vi.fn(async (_data: ArrayBuffer) => this.createBuffer(1, 440, 22050));

  createGain() {
    const gain = new FakeGain();
    this.gains.push(gain);
    return gain;
  }

  createBufferSource() {
    const source = new FakeSource();
    this.sources.push(source);
    return source;
  }

  createBuffer(_channels: number, length: number, sampleRate: number) {
    const samples = new Float32Array(length);
    return { length, duration: length / sampleRate, getChannelData: () => samples };
  }
}

function setup(url?: string) {
  const context = new FakeAudioContext();
  const webAudio = context as unknown as AudioContext;
  const create = vi.fn(() => webAudio);
  return { context, webAudio, create, bus: new AudioBus(create, url) };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("AudioBus", () => {
  it("softens and varies only the drag bump variant", async () => {
    const { bus, context } = setup();
    bus.unlock();
    await Promise.resolve();
    const random = vi.spyOn(Math, "random").mockReturnValueOnce(0);
    bus.play("gift_blocked", "drag_bump");
    bus.play("gift_blocked");
    random.mockRestore();
    const [drag, fallback] = context.sources;
    expect(drag.playbackRate.value).toBe(0.97);
    expect(fallback.playbackRate.value).toBe(1);
    const peak = Math.round(0.003 * SAMPLE_RATE);
    expect(drag.buffer?.getChannelData(0)[peak]).toBeCloseTo(fallback.buffer!.getChannelData(0)[peak] * 0.75, 6);
  });

  it("creates one context on unlock and carries the first cue through a pending resume", async () => {
    const { bus, create, context } = setup();
    bus.setMusic("menu_loop");
    bus.play("gift_pick_up");
    expect(create).not.toHaveBeenCalled();

    let finish = () => {};
    context.resume.mockImplementationOnce(() => new Promise<void>(resolve => {
      finish = () => { context.state = "running"; resolve(); };
    }));
    bus.unlock();
    bus.play("gift_pick_up");
    expect(context.sources).toHaveLength(0);
    finish();
    await Promise.resolve();
    bus.unlock();
    expect(create).toHaveBeenCalledTimes(1);
    expect(context.resume).toHaveBeenCalledTimes(1);
    expect(context.sources.map(source => source.loop)).toEqual([false, true]);
    expect(context.sources[0].buffer?.duration).toBeCloseTo(0.095, 4);
  });

  it("retries a suspended context on a later gesture", async () => {
    const { bus, context } = setup();
    context.resume.mockImplementationOnce(() => new Promise(() => {}));
    bus.unlock();
    bus.play("ui_tap");
    bus.unlock();
    await Promise.resolve();
    expect(context.resume).toHaveBeenCalledTimes(2);
    expect(context.sources).toHaveLength(1);
  });

  it("applies saved music and SFX toggles independently and fades on pause", () => {
    const { bus, context } = setup();
    bus.setSettings(false, true);
    bus.setMusic("game_loop");
    bus.unlock();
    bus.play("time_extended");
    expect(context.sources).toHaveLength(1);
    expect(context.sources[0].loop).toBe(false);

    bus.setSettings(true, false);
    expect(context.gains[2].gain.setTargetAtTime).toHaveBeenCalledWith(0, 0, 0.005);
    expect(context.sources[0].stop).toHaveBeenCalledWith(0.02);
    expect(context.sources[1].loop).toBe(true);
    expect(context.gains[1].gain.value).toBeCloseTo(MUSIC_GAIN);
    bus.play("timer_warning");
    expect(context.sources).toHaveLength(2);

    context.currentTime = 2;
    bus.pauseMusic(true);
    expect(context.sources[1].stop).toHaveBeenCalledWith(2.1);
    context.currentTime = 3;
    bus.pauseMusic(false);
    expect(context.sources[2].start).toHaveBeenCalledWith(3, 2.1);
    bus.setSettings(true, true);
    bus.play("timer_warning");
    expect(context.sources).toHaveLength(4);
  });

  it.each(["win_jingle", "lose_jingle"] as const)("ducks music over the %s tail", id => {
    const { bus, context } = setup();
    bus.unlock();
    context.currentTime = 5;
    bus.play(id);
    const gain = context.gains[1].gain;
    const end = 5 + SFX_DURATION[id] / 1000;
    expect(gain.cancelAndHoldAtTime).toHaveBeenCalledWith(5);
    expect(gain.linearRampToValueAtTime).toHaveBeenNthCalledWith(1, MUSIC_GAIN * DUCK_GAIN, 5.07);
    expect(gain.setValueAtTime).toHaveBeenCalledWith(MUSIC_GAIN * DUCK_GAIN, end);
    expect(gain.linearRampToValueAtTime).toHaveBeenNthCalledWith(2, MUSIC_GAIN, end + 0.3);
  });

  it("caps playback at eight sources and gives result and delivery cues priority", () => {
    const { bus, context } = setup();
    bus.unlock();
    for (let index = 0; index < MAX_VOICES; index++) bus.play("gift_delivery");
    bus.play("cell_tick");
    expect(context.sources).toHaveLength(MAX_VOICES);
    bus.play("win_jingle");
    expect(context.sources).toHaveLength(MAX_VOICES + 1);
    expect(context.sources.filter(source => !source.stop.mock.calls.length)).toHaveLength(MAX_VOICES);
    expect(context.sources[0].stop).toHaveBeenCalledWith(0);
    context.currentTime = 0.27;
    bus.play("cell_tick");
    expect(context.sources).toHaveLength(MAX_VOICES + 2);
    expect(context.sources.at(-1)?.buffer?.duration).toBeCloseTo(0.026, 4);
  });

  it("blocks cues while hidden, suspends after fading, then resumes the same context", async () => {
    vi.useFakeTimers();
    const { bus, context, create } = setup();
    bus.setMusic("menu_loop");
    bus.unlock();
    await Promise.resolve();
    bus.setSuspended(true);
    bus.play("ui_tap");
    expect(context.gains[0].gain.setTargetAtTime).toHaveBeenCalledWith(0, 0, 0.02);
    expect(context.sources).toHaveLength(1);
    expect(context.sources[0].stop).toHaveBeenCalledWith(0.1);
    await vi.advanceTimersByTimeAsync(120);
    expect(context.state).toBe("suspended");
    bus.setSuspended(false);
    await Promise.resolve();
    expect(create).toHaveBeenCalledTimes(1);
    expect(context.state).toBe("running");
    expect(context.sources[1].loop).toBe(true);
  });

  it("keeps the seamless eight-bar beds when the optional file is missing", async () => {
    const fetch = vi.fn(async () => new Response(null, { status: 404 }));
    vi.stubGlobal("fetch", fetch);
    const { bus, context } = setup("/assets/audio/music.mp3");
    bus.setMusic("menu_loop");
    bus.unlock();
    await Promise.resolve();
    expect(fetch).toHaveBeenCalledWith("/assets/audio/music.mp3", { method: "HEAD", mode: "same-origin" });
    expect(fetch).toHaveBeenCalledTimes(1);
    bus.setMusic("menu_loop");
    expect(context.sources).toHaveLength(1);
    bus.setMusic("game_loop");
    expect(context.sources).toHaveLength(2);
    for (const source of context.sources) {
      expect(source.loop).toBe(true);
      expect(source.buffer!.duration).toBeCloseTo(32 * BEAT_MS / 1000, 4);
      const samples = source.buffer!.getChannelData(0);
      expect(samples[0]).toBe(0);
      expect(samples.at(-1)).toBe(0);
    }
  });

  it("switches to a decoded loop after a successful HEAD", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(new ArrayBuffer(8), {
      headers: { "Content-Type": "audio/mpeg" },
    })));
    const { bus, context } = setup("/assets/audio/music.mp3");
    bus.setMusic("menu_loop");
    bus.unlock();
    await vi.waitFor(() => expect(context.sources).toHaveLength(2));
    expect(context.decodeAudioData).toHaveBeenCalledTimes(1);
    expect(context.sources[1].loop).toBe(true);
    bus.setMusic("game_loop");
    expect(context.sources).toHaveLength(2);
  });
});

it("renders all 26 cues to their specified lengths with silent endpoints", () => {
  const { webAudio } = setup();
  const ids = Object.keys(SFX_DURATION) as SfxId[];
  expect(ids).toHaveLength(26);
  for (const id of ids) {
    const clip = renderSfx(webAudio, id);
    const samples = clip.getChannelData(0);
    const ms = id === "coins_to_wallet" ? 540 : SFX_DURATION[id];
    expect(samples.length, id).toBe(Math.round(ms * SAMPLE_RATE / 1000));
    expect(samples[0], id).toBe(0);
    expect(samples.at(-1), id).toBe(0);
    expect(samples.some(value => Math.abs(value) > 0.01), id).toBe(true);
  }
  expect(renderSfx(webAudio, "coins_to_wallet", "wallet").duration).toBeCloseTo(0.12, 4);
});
