export const COMIC_PANELS = 4;

export function nextComicPanel(panel: number, skip = false): number | null {
  return skip || panel === COMIC_PANELS ? null : panel + 1;
}
