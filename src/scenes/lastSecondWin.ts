export function isLastSecondWin(timed: boolean, timeLeft: number): boolean {
  return timed && timeLeft > 0 && timeLeft <= 1;
}
