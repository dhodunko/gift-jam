const BUMP_COOLDOWN_MS = 450;
const SAME_BLOCKER_COOLDOWN_MS = 900;

export class BumpGate {
  private touching = false;
  private lastPlayed = -Infinity;
  private readonly lastByBlocker = new Map<string, number>();

  endContact(): void {
    this.touching = false;
  }

  shouldPlay(nowMs: number, blockerKey: string | undefined): boolean {
    if (blockerKey === undefined) {
      this.endContact();
      return false;
    }
    if (this.touching) return false;
    this.touching = true;
    if (nowMs - this.lastPlayed < BUMP_COOLDOWN_MS ||
        nowMs - (this.lastByBlocker.get(blockerKey) ?? -Infinity) < SAME_BLOCKER_COOLDOWN_MS) return false;
    this.lastPlayed = nowMs;
    this.lastByBlocker.set(blockerKey, nowMs);
    return true;
  }
}
