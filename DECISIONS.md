# DECISIONS (accepted by all three in #hackathon-team5)

- Team: Jingle Devs. Game: Gift Jam. Theme: Santa's winter workshop; other seasons = LiveOps.
- Mechanic: gifts slide on a grid to the first obstacle; exits are Santa's conveyors on the board
  edge, each with a colour and a width; a gift leaves only through its colour and if not wider than the exit.
  No repainting, no colour mixing, no extra rule.
- Board is not always a square: cut corners, holes, L/plus shapes, or two separate parts (gifts cannot cross the gap).
- 30 levels, each verified by a solver; balance later.
- Monetization: hybrid mock — rewarded (+30 s once per attempt, x2 first-clear reward), interstitial
  between levels (not on 1–5, max once per 3 levels and 3 min), shop: coins, +30 s, starter pack, No Ads. No boosters.
- Stack: Phaser 3 + Vite + TypeScript, GitHub Pages. Juicy VFX with tight performance budget (see AGENTS.md).
- Art: elves at every conveyor packing gifts, Santa's sleigh, level mascot (Santa / reindeer / snowman, random per level).
- #10: level goals panel (icons + counts) and queued gifts appearing in freed cells, only on some levels from 13, one hidden layer.
- #11: next to each conveyor's elf stands Santa's sleigh or Santa's sack (random festive colour/shape); when a colour is done the sleigh drives off / sack disappears, the elf leaves, the conveyor vanishes with an effect.
- Open: meta tree decoration now or as an update.
- Portrait only: landscape shows a rotate-phone overlay.
