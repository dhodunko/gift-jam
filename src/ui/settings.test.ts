import type Phaser from "phaser";
import { afterEach, expect, it, vi } from "vitest";
import { getLocale, initLocale } from "../i18n";
import { showSettings } from ".";
import { showModal } from "./modal";

vi.mock("phaser", () => ({ default: {} }));
vi.mock("./modal", () => ({
  showModal: vi.fn(() => ({ cleanup: [], finish: (callback: () => void) => callback() })),
}));

afterEach(async () => {
  vi.clearAllMocks();
  await initLocale(null, [], () => {});
});

it("highlights the active language and restarts the scene with the new catalog", async () => {
  const save = vi.fn();
  const back = vi.fn();
  const restart = vi.fn(() => expect(getLocale()).toBe("de"));
  const scene = { scene: { restart } } as unknown as Phaser.Scene;
  const open = () => {
    showSettings(scene, true, true, () => {}, back);
    return vi.mocked(showModal).mock.lastCall![1].actions.filter(action => action.choice);
  };

  await initLocale("uk", ["en-US"], save);
  const choices = open();
  expect(choices.filter(choice => choice.disabled).map(choice => choice.label)).toEqual(["Українська"]);
  expect(choices.filter(choice => choice.tone === "positive").map(choice => choice.label)).toEqual(["Українська"]);

  choices.find(choice => choice.label === "Deutsch")!.run?.();
  await vi.waitFor(() => expect(back).toHaveBeenCalledOnce());
  expect(restart).toHaveBeenCalledExactlyOnceWith({});
  expect(save).toHaveBeenCalledWith("de");
  expect(getLocale()).toBe("de");
  expect(open().filter(choice => choice.disabled && choice.tone === "positive").map(choice => choice.label))
    .toEqual(["Deutsch"]);
});
