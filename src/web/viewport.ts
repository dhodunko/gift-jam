import type Phaser from "phaser";

const RESIZE_DEBOUNCE_MS = 60;

export function installViewportRefresh(game: Phaser.Game): void {
  const { canvas, scale } = game;
  const parent = canvas.parentElement;
  if (!parent) return;

  const listeners = new AbortController();
  const { signal } = listeners;
  const orientation = window.screen.orientation;
  let pendingRefresh: number | undefined;

  const refresh = () => {
    window.clearTimeout(pendingRefresh);
    pendingRefresh = undefined;
    if (parent.clientWidth === 0 || parent.clientHeight === 0) return;

    // FIT uses the cached parent size before refresh updates the canvas and input bounds.
    scale.getParentBounds();
    scale.refresh();
  };

  const scheduleRefresh = () => {
    window.clearTimeout(pendingRefresh);
    pendingRefresh = window.setTimeout(refresh, RESIZE_DEBOUNCE_MS);
  };

  window.addEventListener("resize", scheduleRefresh, { signal });
  window.visualViewport?.addEventListener("resize", scheduleRefresh, { signal });
  if (orientation) orientation.addEventListener("change", scheduleRefresh, { signal });
  else window.addEventListener("orientationchange", scheduleRefresh, { signal });

  // If a touch arrives during the debounce, let Phaser map it using the latest bounds.
  const refreshBeforeTouch = () => {
    if (pendingRefresh !== undefined) refresh();
  };
  for (const event of ["touchstart", "touchmove", "touchend"]) {
    canvas.addEventListener(event, refreshBeforeTouch, { capture: true, passive: true, signal });
  }

  game.events.once("destroy", () => {
    listeners.abort();
    window.clearTimeout(pendingRefresh);
  });
}
