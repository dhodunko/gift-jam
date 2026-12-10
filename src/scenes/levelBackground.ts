import type { PillColors } from "./workshopControls";

const BACKGROUNDS = ["warm", "night", "snow"] as const;
export type LevelBackground = typeof BACKGROUNDS[number];

function shuffledBackgrounds(group: number): LevelBackground[] {
  let seed = (28 + group) | 0;
  const backgrounds = [...BACKGROUNDS];
  for (let index = backgrounds.length - 1; index > 0; index--) {
    // Mulberry32, seeded independently for each group of three pairs.
    seed = (seed + 0x6d2b79f5) | 0;
    let bits = Math.imul(seed ^ (seed >>> 15), seed | 1);
    bits ^= bits + Math.imul(bits ^ (bits >>> 7), bits | 61);
    const random = ((bits ^ (bits >>> 14)) >>> 0) / 0x100000000;
    const other = Math.floor(random * (index + 1));
    [backgrounds[index], backgrounds[other]] = [backgrounds[other], backgrounds[index]];
  }
  return backgrounds;
}

export function backgroundForLevel(level: number): LevelBackground {
  const pair = Number.isFinite(level) ? Math.floor((Math.max(1, level) - 1) / 2) : 0;
  const group = Math.floor(pair / BACKGROUNDS.length);
  const backgrounds = shuffledBackgrounds(group);
  // Only swap the first two, so the previous group's last background is always predictable.
  if (group > 0 && backgrounds[0] === shuffledBackgrounds(group - 1)[2]) {
    [backgrounds[0], backgrounds[1]] = [backgrounds[1], backgrounds[0]];
  }
  return backgrounds[pair % BACKGROUNDS.length];
}

export interface LevelTheme {
  boardRim: readonly [shadow: string, frame: string, highlight: string, lip: string];
  ink: string;
  stroke: string;
  feedback: string;
  hud?: PillColors;
  timerChip: number;
  timerTrack: number;
  timerFill: number;
  pause?: PillColors;
  pauseIcon?: number;
}

export const LEVEL_THEMES: Record<LevelBackground, LevelTheme> = {
  warm: {
    boardRim: ["rgba(84, 47, 48, 0.5)", "#87543d", "#ffe1a6", "#40262b"],
    ink: "#48292c", stroke: "#fff0d4", feedback: "#512d29",
    timerChip: 0xffedc5, timerTrack: 0xcd9c6c, timerFill: 0x8f2835,
  },
  night: {
    boardRim: ["rgba(25, 24, 42, 0.65)", "#c09472", "#ffe1b0", "#201927"],
    ink: "#fff2d1", stroke: "#292238", feedback: "#fff2d1",
    hud: { fill: 0x362b43, border: 0x201927, highlight: 0x997c9e },
    timerChip: 0x211a32, timerTrack: 0x695471, timerFill: 0xffd394,
    pause: { fill: 0x683e52, border: 0x291a29, highlight: 0xcf8d98 },
  },
  snow: {
    boardRim: ["rgba(72, 101, 122, 0.4)", "#607d90", "#f8fcff", "#233c50"],
    ink: "#233c50", stroke: "#f8fcff", feedback: "#233c50",
    hud: { fill: 0xf1f8ff, border: 0x7695ae, highlight: 0xffffff },
    timerChip: 0xffffff, timerTrack: 0xb6cddd, timerFill: 0x8f2835,
    pause: { fill: 0xffffff, border: 0x7695ae, highlight: 0xdbeefa },
    pauseIcon: 0x233c50,
  },
};
