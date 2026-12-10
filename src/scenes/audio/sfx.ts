import { SFX_DURATION, type SfxId } from "./ids";
import { bells, musicBox, pizzicato, render, type Note, type Voice } from "./synth";

type Variant = "urgent" | "wallet" | "perfect_win" | "second_star" | "third_star" | "belt_whoosh" | "drag_bump";
type Recipe = (variant?: Variant) => readonly Voice[];

const fixed = (...voices: Voice[]): Recipe => () => voices;

function sting(notes: Note[], bass: [number, number][], shimmer: number[], gain = 0.069): Recipe {
  return fixed(
    ...musicBox(notes, gain),
    ...bass.map(([beat, midi]) => pizzicato(beat, midi, gain * 0.53)),
    ...shimmer.map(beat => bells(beat, gain * 0.42)),
  );
}

function starChime(pitch: number): readonly Voice[] {
  return [["sine", 1319 * pitch, 1568 * pitch, 130, 0.046], ["sine", 2093 * pitch, 2093 * pitch, 140, 0.025, 50]];
}

const winJingle = sting(
  [[0, 64, 220], [0.5, 67, 210], [1, 72, 280], [1.5, 76, 310], [2, 74, 290], [2.5, 77, 310],
    [3.5, 76, 925], [3.5, 79, 860], [3.5, 84, 900]],
  [[0, 48], [1, 52], [2, 55], [3.5, 48]], [0.5, 1.5, 3.5, 3.75]);

const warning = fixed(["sine", 698, 698, 90, 0.068]);
const urgent = fixed(["sine", 880, 880, 90, 0.068]);
const coinSweep = fixed(["sine", 660, 1175, 540, 0.037]);
const walletClink = fixed(["triangle", 1568, 1319, 120, 0.068]);
const deliveryBell = fixed(["sine", 880, 880, 190, 0.076], ["sine", 1319, 1319, 190, 0.053, 70]);
const beltWhooshMs = 55;
const beltWhoosh = fixed(["sine", 440, 170, beltWhooshMs, 0.042]);
const blocked = fixed(["triangle", 165, 78, 110, 0.097]);
const dragBump = fixed(["triangle", 165, 78, 110, 0.097 * 0.75]);

export const sfx: Record<SfxId, Recipe> = {
  ui_tap: fixed(["triangle", 880, 660, 32, 0.055]),
  modal_open: fixed(["sine", 330, 660, 135, 0.050]),
  modal_close: fixed(["sine", 523, 262, 105, 0.045]),
  purchase_success: fixed(["sine", 660, 660, 145, 0.056], ["sine", 1047, 1047, 165, 0.045, 65]),
  insufficient_coins: fixed(["triangle", 300, 245, 85, 0.063], ["triangle", 245, 185, 95, 0.049, 85]),
  gift_pick_up: fixed(["triangle", 330, 620, 95, 0.065]),
  cell_tick: fixed(["triangle", 820, 510, 26, 0.030]),
  gift_drop: fixed(["triangle", 215, 95, 90, 0.082]),
  gift_blocked: variant => variant === "drag_bump" ? dragBump() : blocked(),
  gift_delivery: variant => variant === "belt_whoosh" ? beltWhoosh() : deliveryBell(),
  color_complete: fixed(["sine", 1047, 1047, 190, 0.052, 100], ["triangle", 1568, 392, 360, 0.036, 220]),
  booster: fixed(["triangle", 370, 990, 190, 0.062], ["sine", 740, 1480, 150, 0.036, 65]),
  booster_laugh: fixed(["triangle", 330, 270, 90, 0.044], ["triangle", 355, 275, 90, 0.04, 100],
    ["triangle", 330, 230, 120, 0.036, 200]),
  timer_warning: variant => variant === "urgent" ? urgent() : warning(),
  timer_timeout: fixed(["triangle", 530, 150, 275, 0.080]),
  time_extended: fixed(["sine", 523, 523, 140, 0.055], ["sine", 659, 659, 155, 0.055, 80],
    ["sine", 1047, 1047, 170, 0.050, 160]),
  coins_to_wallet: variant => variant === "wallet" ? walletClink() : coinSweep(),
  decoration_stage_up: sting(
    [[0, 60, 230], [0.5, 64, 250], [1, 67, 280], [1.5, 72, 430], [2.5, 76, 660]],
    [[0, 48], [2, 55]], [0.5, 2.5]),
  decoration_accent: variant => starChime(variant === "third_star" ? 1.5 : variant === "second_star" ? 1.25 : 1),
  tree_completed: sting(
    [[0, 60, 230], [0.5, 64, 250], [1, 67, 250], [1.5, 72, 280], [2, 76, 280], [2.5, 79, 380],
      [3.5, 77, 250], [4, 72, 855], [4, 76, 720], [4, 79, 740]],
    [[0, 48], [2, 53], [3.5, 55], [4, 48]], [0, 2.5, 4, 4.25]),
  wheel_prize: sting(
    [[0, 67, 220], [0.5, 72, 220], [1, 76, 290], [1.5, 79, 350], [2.5, 84, 660], [2.5, 76, 500]],
    [[0, 48], [1, 55], [2.5, 48]], [2.5, 2.75]),
  life_lost: fixed(["sine", 215, 120, 105, 0.081], ["sine", 165, 83, 115, 0.062, 120]),
  life_refilled: fixed(["sine", 330, 523, 115, 0.070], ["sine", 523, 784, 135, 0.053, 115]),
  win_jingle: variant => variant === "perfect_win"
    ? winJingle().map(([wave, start, end, duration, gain, offset]) => [wave, start, end, duration, gain * 1.35, offset])
    : winJingle(),
  lose_jingle: sting(
    [[0, 72, 340], [0.75, 69, 325], [1.5, 67, 380], [2, 64, 375], [2.75, 60, 726], [2.75, 64, 675]],
    [[0, 45], [1.5, 55], [2.75, 48]], [0, 2.75], 0.053),
  level_start: sting(
    [[0, 60, 210], [0.5, 64, 235], [1, 67, 250], [2, 72, 530], [2, 76, 420]],
    [[0, 48], [2, 48]], [2], 0.056),
};

export function renderSfx(context: AudioContext, id: SfxId, variant?: Variant): AudioBuffer {
  let duration: number = SFX_DURATION[id];
  if (id === "coins_to_wallet") duration = variant === "wallet" ? 120 : 540;
  if (id === "gift_delivery" && variant === "belt_whoosh") duration = beltWhooshMs;
  return render(context, duration, sfx[id](variant));
}
