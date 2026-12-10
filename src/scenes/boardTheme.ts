import type { LevelBackground } from "./levelBackground";

export const WORKSHOP_CELL_COLOR = "#e8b881";

interface BoardPalette {
  cell: string;
  hole: string;
  rim: readonly [shadow: string, frame: string, highlight: string, lip: string];
  plate: number;
  track: number;
  entranceHighlight: string;
}

export const BOARD_THEMES: Record<LevelBackground, BoardPalette> = {
  warm: {
    cell: "#f2c995",
    hole: "#422835",
    rim: ["rgba(84, 47, 48, 0.5)", "#87543d", "#ffe1a6", "#40262b"],
    plate: 0xb78152,
    track: 0x795234,
    entranceHighlight: "rgba(255, 249, 228, 0.65)",
  },
  night: {
    cell: "#434368",
    hole: "#22243e",
    rim: ["rgba(21, 19, 45, 0.65)", "#39385e", "#a48b80", "#222038"],
    plate: 0x4a476d,
    track: 0x302d4e,
    entranceHighlight: "rgba(251, 219, 172, 0.65)",
  },
  snow: {
    cell: "#e0f2ff",
    hole: "#526d85",
    rim: ["rgba(72, 101, 122, 0.4)", "#a8c2d4", "#ffffff", "#6e879e"],
    plate: 0xb7cedf,
    track: 0x607d90,
    entranceHighlight: "rgba(255, 255, 255, 0.9)",
  },
};
