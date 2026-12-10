# DECISIONS (accepted by all three in #hackathon-team5)

- Team: Jingle Devs. Game: Gift Jam. Theme: Santa's winter workshop; other seasons = LiveOps.
- Mechanic (updated by #13): gifts follow free four-neighbour paths and stop where released; exits are Santa's conveyors on the board
  edge, each with a colour and a width; a gift leaves only through its colour and if not wider than the exit.
  No repainting, no colour mixing, no extra rule.
- Board is not always a square: cut corners, holes, L/plus shapes, or two separate parts (gifts cannot cross the gap).
- 30 levels, each verified by a solver; balance later.
- Monetization: hybrid mock with rewarded ads (+30 s once per attempt, x2 first-clear reward) and a shop with coins, +30 s, starter pack and No Ads. No boosters.
- #45 (2 votes): automatically start interstitials on win and finalized-loss transitions from level 7 through the penultimate campaign level. No Ads and a completed rewarded ad on the attempt suppress the interstitial. The first ad can start on the second finish in range. After an impression, two missed finishes in range make the following finish due. Wait at least 120,000 ms after the latest impression or prompt and carry the count forward while blocked.
- Stack: Phaser 3 + Vite + TypeScript, GitHub Pages. Juicy VFX with tight performance budget (see AGENTS.md).
- Art: elves at every conveyor packing gifts, Santa's sleigh, level mascot (Santa / reindeer / snowman, random per level).
- #10: level goals panel (icons + counts) and queued gifts appearing in freed cells, only on some levels from 13, one hidden layer.
- #11: next to each conveyor's elf stands Santa's sleigh or Santa's sack (random festive colour/shape); when a colour is done the sleigh drives off / sack disappears, the elf leaves, the conveyor vanishes with an effect.
- #12: free movement — a dragged gift stops under the finger (whole cells), blocked by obstacles; delivered when dragged out through its matching exit. Levels rebalanced for this.
- #13 (accepted 3/3): one drag may turn through any reachable placement of the full gift footprint.
  Axis locks still apply. A drag counts once if it changes the anchor or crosses a matching exit.
  The campaign uses blocked routes and parking spaces to make free-path drags a traffic puzzle.
- #34 (2 votes + captain approval): remove queued gift spawns and colour goals from #10. Win by delivering all gifts on the board.
- #37 (accepted 3/3): remove colour badges from gifts and conveyors. Use matching colours and plain UI swatches. Tone-on-tone patterns are a separate task.
- Open: meta tree decoration now or as an update.
- Portrait only: landscape shows a rotate-phone overlay.
