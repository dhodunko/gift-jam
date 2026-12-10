import type Phaser from "phaser";
import { afterEach, expect, it, vi } from "vitest";
import { showLose } from "./index";
import { showModal } from "./modal";

vi.mock("phaser", () => ({ default: {} }));
vi.mock("./modal", () => ({
  showModal: vi.fn(() => ({
    close: vi.fn(),
    finish: (action: () => void) => action(),
  })),
}));

afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

it.each(["retry", "exit"])("requires a deliberate confirmation to %s after a loss", (action) => {
  const clock = vi.spyOn(performance, "now").mockReturnValue(1000);
  const retry = vi.fn();
  const exit = vi.fn();
  showLose({} as Phaser.Scene, true, retry, vi.fn(), exit);

  const loss = vi.mocked(showModal).mock.calls[0][1];
  if (action === "retry") loss.actions.at(-1)!.run!();
  else loss.close!();

  const confirm = vi.mocked(showModal).mock.calls[1][1].actions[0].run!;
  confirm();
  expect(retry).not.toHaveBeenCalled();
  expect(exit).not.toHaveBeenCalled();

  clock.mockReturnValue(1300);
  confirm();
  expect(retry).toHaveBeenCalledTimes(action === "retry" ? 1 : 0);
  expect(exit).toHaveBeenCalledTimes(action === "exit" ? 1 : 0);
});
