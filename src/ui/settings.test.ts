import type Phaser from "phaser";
import { afterEach, expect, it, vi } from "vitest";
import { areCheatsEnabled } from "../cheats";
import { getLocale, initLocale } from "../i18n";
import { showSettings } from ".";
import { showModal } from "./modal";

vi.mock("phaser", () => ({ default: {} }));
vi.mock("../cheats", () => ({ areCheatsEnabled: vi.fn(() => false) }));
vi.mock("./modal", () => ({
  showModal: vi.fn(() => ({ cleanup: [], finish: (callback: () => void) => callback() })),
}));

afterEach(async () => {
  vi.clearAllMocks();
  await initLocale(null, [], () => {});
});

it("places story replay below the ten language choices and shows the build only with cheats", async () => {
  await initLocale("en", [], () => {});
  const replay = vi.fn();
  const open = () => {
    showSettings({} as Phaser.Scene, true, true, () => {}, () => {}, false, replay);
    return vi.mocked(showModal).mock.lastCall![1];
  };

  const { actions, footer } = open();
  expect(footer).toBeUndefined();
  expect(actions.slice(0, 3).every(action => action.checked !== undefined)).toBe(true);
  expect(actions[3].group).toBe("Language");
  expect(actions.filter(action => action.choice)).toEqual(actions.slice(3, 13));
  expect(actions[13]).toMatchObject({ label: "Watch the story", variant: "secondary", fullWidth: true, video: true });
  expect(actions[14]).toMatchObject({ primary: true });
  actions[13].run?.();
  expect(replay).toHaveBeenCalledOnce();

  vi.mocked(areCheatsEnabled).mockReturnValueOnce(true);
  expect(open().footer).toContain(__BUILD__);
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
