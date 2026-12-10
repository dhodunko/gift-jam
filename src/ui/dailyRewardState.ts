import type { DailyReward } from "../meta";

export function isDailyCardClaimed(day: number, current: Pick<DailyReward, "day" | "canClaim">): boolean {
  return day < current.day || (day === current.day && !current.canClaim);
}

export function dailyCountdown(nextClaimAt: number, now: number): string {
  const minutes = Math.max(0, Math.ceil((nextClaimAt - now) / 60_000));
  const hours = String(Math.floor(minutes / 60)).padStart(2, "0");
  return `${hours}:${String(minutes % 60).padStart(2, "0")}`;
}
