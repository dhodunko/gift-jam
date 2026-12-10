import { getLocale, LANGUAGES, setLocale, t } from "./i18n";
// Debug cheat panel for testers. Plain DOM overlay: edits the save record and reloads,
// and can sample rendered frames when the FPS HUD is enabled.
// Open: add ?cheats=1 to the URL once (remembered), or tap the top-left corner 5 times quickly.
import type Phaser from "phaser";
import economy from "./meta/economy.json";
import { BOOSTER_KINDS, SAVE_KEY, INTERSTITIAL_KEY, INTERSTITIAL_PROMPT_KEY, normalizeSave } from "./meta/storage";
import type { LevelBackground } from "./scenes/levelBackground";

const cheatText: typeof t = (key, params) => t(key, params, "uk");
const FLAG_KEY = "gift-jam/cheats";
let cheatsEnabled = false;
export const areCheatsEnabled = () => cheatsEnabled;
let stopHud: (() => void) | undefined;
const BACKGROUND_KEY = "gift-jam/level-background";
const FIRST = economy.campaign.firstLevel;
const LAST = economy.campaign.lastLevel;
const POINTS_PER_CLEAR = economy.firstClear.decorationPoints;
const POINTS_PER_STAGE = economy.demoBalance.decoration.pointsPerStage;
const MAX_STAGE = economy.demoBalance.decoration.maxStage;

type Save = Record<string, unknown>;

function store(): Storage | null {
  try { return window.localStorage; } catch { return null; }
}

export function forcedLevelBackground(): LevelBackground | undefined {
  try {
    const value = store()?.getItem(BACKGROUND_KEY);
    if (value === "warm" || value === "night" || value === "snow") return value;
  } catch { return undefined; }
}

function readSave(): Save {
  try { return JSON.parse(store()?.getItem(SAVE_KEY) ?? "{}") as Save; } catch { return {}; }
}

function writeSave(save: Save): void {
  store()?.setItem(SAVE_KEY, JSON.stringify({ version: 1, ...save }));
}

function edit(change: (save: Save) => void): void {
  const save = readSave();
  change(save);
  writeSave(save);
  location.reload();
}

function setDecorationStage(save: Save, stage: number, points = stage * POINTS_PER_STAGE): void {
  delete save.decorationPoints;
  save.earnedDecorationPoints = points;
  save.placedDecorationStage = stage;
}

/** Marks levels FIRST..level-1 as cleared and makes `level` the current one. */
function jumpTo(level: number): void {
  const target = Math.max(FIRST, Math.min(LAST + 1, Math.round(level)));
  edit(save => {
    const cleared: number[] = [];
    const stars = Array<number>(LAST + 1).fill(0);
    for (let id = FIRST; id < target; id++) { cleared.push(id); stars[id] = 1; }
    save.firstClearRewarded = cleared;
    save.stars = stars;
    save.unlockedLevel = Math.min(LAST, target);
    const points = cleared.length * POINTS_PER_CLEAR;
    setDecorationStage(save, Math.min(MAX_STAGE, Math.floor(points / POINTS_PER_STAGE)), points);
    save.gameCompleted = target > LAST;
  });
}

function resetAll(): void {
  const s = store();
  if (s) {
    for (let i = s.length - 1; i >= 0; i--) {
      const key = s.key(i);
      if (key && key.startsWith("gift-jam/") && key !== FLAG_KEY) s.removeItem(key);
    }
  }
  location.reload();
}

function button(label: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement("button");
  b.textContent = label;
  b.style.cssText = "padding:10px 8px;border:0;border-radius:10px;background:#2f5d46;color:#fff7e6;font:600 14px system-ui;min-height:44px";
  b.addEventListener("click", onClick);
  return b;
}

export function startLevelTiming(id: number): (() => void) | undefined {
  if (!cheatsEnabled) return;
  const name = `[Gift Jam] Level ${id}: init → first render`;
  const start = performance.now();
  return () => console.info(`${name}: ${(performance.now() - start).toFixed(1)} ms`);
}

function showPerfHud(game: Phaser.Game): () => void {
  const hud = document.createElement("output");
  hud.style.cssText = "position:fixed;top:env(safe-area-inset-top);right:env(safe-area-inset-right);z-index:9998;background:#281810e8;color:#fff7e6;padding:3px 6px;font:11px monospace;pointer-events:none";
  hud.textContent = cheatText("cheats.frameTime");
  document.body.append(hud);

  const samples = new Float64Array(120);
  let index = 0;
  let count = 0;
  let sum = 0;
  let previous = 0;
  let painted = 0;
  const reset = () => {
    previous = painted = sum = count = index = 0;
    samples.fill(0);
  };
  const sample = (_renderer: unknown, now: number) => {
    if (previous) {
      const frame = now - previous;
      sum += frame - samples[index];
      samples[index] = frame;
      index = (index + 1) % samples.length;
      count = Math.min(samples.length, count + 1);
      if (now - painted >= 250) {
        let worst = 0;
        for (let i = 0; i < count; i++) worst = Math.max(worst, samples[i]);
        const text = cheatText("cheats.frameSample", { fps: (1000 * count / sum).toFixed(0), ms: worst.toFixed(1) });
        if (hud.textContent !== text) hud.textContent = text;
        painted = now;
      }
    }
    previous = now;
  };
  game.events.on("postrender", sample);
  document.addEventListener("visibilitychange", reset);
  return () => {
    game.events.off("postrender", sample);
    document.removeEventListener("visibilitychange", reset);
    hud.remove();
  };
}

function buildPanel(game: Phaser.Game, closePanel: () => void): HTMLDivElement {
  const panel = document.createElement("div");
  panel.style.cssText = "position:absolute;inset:auto 8px 8px 8px;background:rgba(40,24,16,.94);color:#fff7e6;border-radius:14px;padding:12px;font:14px system-ui;max-height:80dvh;overflow:auto;overscroll-behavior:contain;touch-action:manipulation;box-shadow:0 6px 24px rgba(0,0,0,.4)";
  const save = readSave();
  const head = document.createElement("div");
  head.style.cssText = "display:flex;justify-content:space-between;align-items:center;margin-bottom:8px";
  const heading = document.createElement("b");
  heading.textContent = `${cheatText("cheats.title")} · ${cheatText("common.build", { build: __BUILD__ })}`;
  const summary = document.createElement("span");
  summary.style.opacity = "0.8";
  summary.textContent = cheatText("cheats.summary", { level: String(save.unlockedLevel ?? FIRST), coins: String(save.coins ?? "—") });
  head.append(heading, summary);
  const grid = document.createElement("div");
  grid.style.cssText = "display:grid;grid-template-columns:1fr 1fr;gap:6px";

  const levelInput = document.createElement("input");
  levelInput.type = "number"; levelInput.min = String(FIRST); levelInput.max = String(LAST);
  levelInput.value = String(save.unlockedLevel ?? FIRST);
  levelInput.style.cssText = "min-height:44px;border-radius:10px;border:0;padding:0 10px;font:600 16px system-ui";

  grid.append(
    levelInput,
    button(cheatText("cheats.jump"), () => jumpTo(Number(levelInput.value))),
    button(cheatText("cheats.unlock"), () => jumpTo(LAST)),
    button(cheatText("cheats.finish"), () => jumpTo(LAST + 1)),
    button(cheatText("cheats.addCoins"), () => edit(s => { s.coins = Number(s.coins ?? economy.initial.coins) + 1000; })),
    button(cheatText("cheats.zeroCoins"), () => edit(s => { s.coins = 0; })),
    button(cheatText("shop.fullLives"), () => edit(s => { s.lives = economy.demoBalance.lives.max; })),
    button(cheatText("cheats.zeroLives"), () => edit(s => { s.lives = 0; })),
    button(cheatText("cheats.addTime"), () => edit(s => { s.timeStock = Number(s.timeStock ?? 0) + 5; })),
    button(cheatText("cheats.addBoosters"), () => edit(s => {
      const { boosters } = normalizeSave(s);
      for (const kind of BOOSTER_KINDS) boosters[kind] = Math.min(Number.MAX_SAFE_INTEGER, boosters[kind] + 3);
      s.boosters = boosters;
    })),
    button(cheatText("cheats.unlockBoosters"), () => edit(s => {
      const { boosters, boostersUnlocked } = normalizeSave(s);
      for (const kind of BOOSTER_KINDS) {
        if (!boostersUnlocked[kind]) {
          boosters[kind] = Math.min(Number.MAX_SAFE_INTEGER, boosters[kind] + economy.boosters.unlockGrant);
          boostersUnlocked[kind] = true;
        }
      }
      s.boosters = boosters;
      s.boostersUnlocked = boostersUnlocked;
    })),
    button(cheatText("cheats.resetWheel"), () => edit(s => { s.wheel = { day: null, spinsUsed: 0 }; })),
    button(cheatText("cheats.resetDaily"), () => edit(s => { delete s.dailyReward; })),
    button(cheatText("cheats.addMilestone"), () => edit(s => {
      const { stars } = normalizeSave(s);
      let remaining = economy.demoBalance.milestones.span;
      for (let id = FIRST; id <= LAST && remaining > 0; id++) {
        if (stars[id] !== 0) continue;
        stars[id] = economy.firstClear.stars;
        remaining--;
      }
      s.stars = stars;
    })),
    button(cheatText("cheats.resetMilestone"), () => edit(s => { delete s.milestonesClaimed; })),
    button(cheatText("cheats.toggleAds"), () => edit(s => { s.noAds = s.noAds !== true; })),
    button(cheatText("cheats.resetAds"), () => {
      store()?.removeItem(INTERSTITIAL_KEY); store()?.removeItem(INTERSTITIAL_PROMPT_KEY); location.reload();
    }),
  );
  for (let stage = 0; stage <= MAX_STAGE; stage++) {
    grid.append(button(stage === 0 ? cheatText("cheats.resetDecor") : cheatText("cheats.stage", { stage }),
      () => edit(save => setDecorationStage(save, stage))));
  }
  for (const code of Object.keys(LANGUAGES)) {
    const choice = button(cheatText("cheats.language", { code }), () => {
      void setLocale(code).then(applied => { if (applied) location.reload(); });
    });
    choice.disabled = code === getLocale();
    grid.append(choice);
  }
  const reset = button(cheatText("cheats.reset"), () => { if (confirm(cheatText("cheats.resetConfirm"))) resetAll(); });
  reset.style.background = "#9b3b32";
  const close = button(cheatText("action.close"), closePanel);
  close.style.background = "#6b5644";
  const perf = button(cheatText("cheats.frameTime"), () => {
    if (stopHud) {
      stopHud();
      stopHud = undefined;
    } else stopHud = showPerfHud(game);
    perf.setAttribute("aria-pressed", String(Boolean(stopHud)));
  });
  perf.setAttribute("aria-pressed", String(Boolean(stopHud)));
  grid.append(perf, reset, close);

  const background = document.createElement("label");
  background.textContent = "Фон рівня: ";
  background.style.cssText = "display:block;margin-top:8px";
  const select = document.createElement("select");
  select.style.cssText = "min-height:44px;border-radius:10px;padding:0 10px;font:600 16px system-ui";
  select.add(new Option("авто", "auto"));
  select.add(new Option("тепла", "warm"));
  select.add(new Option("ніч", "night"));
  select.add(new Option("сніг", "snow"));
  select.value = forcedLevelBackground() ?? "auto";
  select.addEventListener("change", () => {
    const storage = store();
    if (select.value === "auto") storage?.removeItem(BACKGROUND_KEY);
    else storage?.setItem(BACKGROUND_KEY, select.value);
    location.reload();
  });
  background.append(select);
  panel.append(head, grid, background);
  return panel;
}

export function installCheats(game: Phaser.Game): void {
  const s = store();
  const params = new URLSearchParams(location.search);
  if (params.get("cheats") === "1") s?.setItem(FLAG_KEY, "1");
  if (params.get("cheats") === "0") {
    s?.removeItem(FLAG_KEY);
    s?.removeItem(BACKGROUND_KEY);
  }

  cheatsEnabled = params.get("cheats") === "1" || s?.getItem(FLAG_KEY) === "1";

  let overlay: HTMLDivElement | null = null;
  const open = (): void => {
    if (overlay) return;
    cheatsEnabled = true;
    const backdrop = document.createElement("div");
    backdrop.style.cssText = "position:fixed;inset:0;z-index:9999";
    for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel", "touchstart", "touchmove", "touchend", "touchcancel", "mousedown", "mousemove", "mouseup", "click", "wheel"]) {
      backdrop.addEventListener(type, event => {
        event.stopPropagation();
        // Touch and press defaults inside the panel enable scrolling, focus and native clicks.
        if (event.target === backdrop || type === "pointerup" || type === "mouseup" ||
          (type === "click" && event.target instanceof HTMLButtonElement)) event.preventDefault();
      }, { passive: false });
    }
    const panel = buildPanel(game, () => {
      // Leave only the input shield during the trailing events of the close tap.
      panel.remove();
      window.setTimeout(() => {
        backdrop.remove();
        overlay = null;
      }, 150);
    });
    backdrop.append(panel);
    overlay = backdrop;
    document.body.append(backdrop);
  };

  if (cheatsEnabled) {
    const toggle = document.createElement("button");
    toggle.textContent = "🛠";
    toggle.setAttribute("aria-label", cheatText("cheats.title"));
    toggle.style.cssText = "position:fixed;left:6px;top:58%;z-index:9998;width:40px;height:40px;border-radius:20px;border:0;background:rgba(40,24,16,.55);font-size:20px";
    // Keep taps on the button away from the game canvas underneath.
    for (const type of ["pointerdown", "pointerup", "touchstart", "touchend"]) toggle.addEventListener(type, e => e.stopPropagation());
    toggle.addEventListener("click", open);
    document.body.append(toggle);
  }

  // Hidden gesture: 5 taps within 2 s in the top-left 60x60 corner.
  let taps: number[] = [];
  window.addEventListener("pointerdown", e => {
    if (overlay || e.clientX > 60 || e.clientY > 60) return;
    const now = performance.now();
    taps = taps.filter(t => now - t < 2000);
    taps.push(now);
    if (taps.length >= 5) {
      e.preventDefault();
      e.stopPropagation();
      taps = [];
      open();
    }
  }, { capture: true });
}
