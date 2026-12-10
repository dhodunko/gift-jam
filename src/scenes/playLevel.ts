import { onLocaleChange } from "../i18n";
import { Board } from "../core/board";
import { scenePorts, type ScenePorts } from "./ports";

let levelsByPorts = new WeakMap<ScenePorts, Map<number, ReturnType<typeof loadLevel>>>();

// Level titles are resolved by the scene port in the active locale.
onLocaleChange(() => { levelsByPorts = new WeakMap(); });

function loadLevel(ports: ScenePorts, id: number) {
  const level = ports.getLevel(id);
  return { level, rules: new Board(level) };
}

// Preview rules are read-only. Core still creates a fresh game for every attempt.
export function playLevel(id: number) {
  const ports = scenePorts();
  let levels = levelsByPorts.get(ports);
  if (!levels) levelsByPorts.set(ports, levels = new Map());
  let entry = levels.get(id);
  if (!entry) {
    entry = loadLevel(ports, id);
    levels.set(id, entry);
  }
  return entry;
}
