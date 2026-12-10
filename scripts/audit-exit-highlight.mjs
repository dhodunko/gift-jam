import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";

// Load the game's TypeScript rules and frame geometry without Phaser or disk output.
const { outputFiles } = buildSync({
  stdin: {
    contents: `
      export { Board, createGame } from "./src/core/index.ts";
      export { GameStatus, Side } from "./src/shared/types.ts";
      export { frameGaps } from "./src/scenes/boardFrame.ts";
      export { reachableExitIds, updateEntranceHighlights } from "./src/scenes/exitHighlight.ts";
    `,
    resolveDir: fileURLToPath(new URL("../", import.meta.url)),
  },
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const { Board, createGame, GameStatus, Side, frameGaps, reachableExitIds, updateEntranceHighlights } = await import(
  `data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString("base64")}`
);

function describeExits(exits) {
  return exits.map(exit => `${exit.id}(${Side[exit.side].toLowerCase()}/${exit.offset})`).join(", ");
}

console.log("State 0 is the starting board. Exits are listed as id(side/zero-based offset).");
const affected = [];
const repeatedColours = [];
let stateCount = 0;
let pickupCount = 0;

for (let id = 1; id <= 30; id++) {
  const label = `L${String(id).padStart(2, "0")}`;
  const file = new URL(`../levels/level-${label.slice(1)}.json`, import.meta.url);
  const level = JSON.parse(readFileSync(file, "utf8"));
  if (level.id !== id || !Array.isArray(level.solution)) throw new Error(`${label}: invalid level or missing solution`);

  const board = new Board(level);
  const game = createGame(level);
  const belts = frameGaps(level.grid, level.exits).map(({ exit }) => exit);
  if (new Set(belts.map(exit => exit.color)).size < belts.length) repeatedColours.push(label);
  let cases = 0;
  let falseHighlights = 0;
  let startCases = 0;
  let startFalseHighlights = 0;

  for (let index = 0; index <= level.solution.length; index++) {
    if (index > 0 && game.apply(level.solution[index - 1]).blocked) {
      throw new Error(`${label}: stored solution move ${index} was blocked`);
    }
    const state = game.state();
    stateCount++;
    for (const gift of state.gifts) {
      if (gift.delivered) continue;
      pickupCount++;
      const placements = board.reachable(state, gift.id);
      const highlightedIds = new Set();
      const mouths = new Map(belts.map(({ id }) => [id, {
        mouthGlow: { setVisible(visible) { if (visible) highlightedIds.add(id); } },
      }]));
      updateEntranceHighlights(mouths, reachableExitIds(placements));
      const highlighted = belts.filter(exit => highlightedIds.has(exit.id));
      const reachable = new Map();
      for (const placement of placements) {
        for (const exit of placement.exits) reachable.set(exit.id, exit);
      }
      const unreachable = highlighted.filter(exit => !reachable.has(exit.id));
      const missing = [...reachable.values()].filter(exit => !highlightedIds.has(exit.id));
      if (!unreachable.length && !missing.length) continue;

      cases++;
      falseHighlights += unreachable.length;
      if (index === 0) {
        startCases++;
        startFalseHighlights += unreachable.length;
      }
      console.log(`${label} state=${index} gift=${gift.id} highlighted=[${describeExits(highlighted)}] `
        + `reachable=[${describeExits([...reachable.values()])}] `
        + `highlighted-but-unreachable=[${describeExits(unreachable)}] `
        + `reachable-but-not-highlighted=[${describeExits(missing)}]`);
    }
  }

  if (game.state().status !== GameStatus.Won) throw new Error(`${label}: stored solution did not win`);
  if (cases) affected.push({ label, cases, falseHighlights, startCases, startFalseHighlights });
}

console.log(`Audited 30 levels, ${stateCount} states, ${pickupCount} gift-state checks.`);
console.log(`Levels with multiple exits of the same colour: ${repeatedColours.join(", ") || "none"}`);
console.log("Affected levels (mismatching gift-states/false highlights; start only in parentheses):");
for (const { label, cases, falseHighlights, startCases, startFalseHighlights } of affected) {
  console.log(`${label} ${cases}/${falseHighlights} (${startCases}/${startFalseHighlights})`);
}
const totalCases = affected.reduce((sum, level) => sum + level.cases, 0);
const totalFalseHighlights = affected.reduce((sum, level) => sum + level.falseHighlights, 0);
console.log(`Total: ${affected.length} affected levels, ${totalCases} mismatching gift-states, ${totalFalseHighlights} false highlights.`);
if (totalCases) process.exitCode = 1;
