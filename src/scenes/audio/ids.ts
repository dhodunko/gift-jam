/** Keys are also the future Unity AudioClip names. Values are cue lengths in ms. */
export const SFX_DURATION = {
  ui_tap: 32,
  modal_open: 135,
  modal_close: 105,
  purchase_success: 230,
  insufficient_coins: 180,
  gift_pick_up: 95,
  cell_tick: 26,
  gift_drop: 90,
  gift_blocked: 110,
  gift_delivery: 260,
  color_complete: 580,
  booster: 240,
  booster_laugh: 330,
  timer_warning: 90,
  timer_timeout: 275,
  time_extended: 330,
  coins_to_wallet: 660,
  decoration_stage_up: 2000,
  decoration_accent: 190,
  tree_completed: 3000,
  wheel_prize: 2000,
  life_lost: 235,
  life_refilled: 250,
  win_jingle: 2800,
  lose_jingle: 2200,
  level_start: 1600,
} as const;

export type SfxId = keyof typeof SFX_DURATION;
export const MUSIC_IDS = ["menu_loop", "game_loop"] as const;
export type MusicId = typeof MUSIC_IDS[number];
