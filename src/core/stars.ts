export function starsForTime(usedFraction: number): number {
  if (usedFraction <= 0.20) return 3;
  if (usedFraction <= 0.50) return 2;
  return 1;
}

export function starsForClear(levelTime: number, timeLeft: number): number {
  // Untimed levels use zero of their time. Grants change timeLeft, while the base stays fixed.
  return starsForTime(levelTime > 0 ? (levelTime - timeLeft) / levelTime : 0);
}
