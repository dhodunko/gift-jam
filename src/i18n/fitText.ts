import type Phaser from "phaser";

/** Fit each explicit line at its original size where possible, wrapping at the minimum. */
export function fitText(text: Phaser.GameObjects.Text, maxWidth: number, minFontSize: number): Phaser.GameObjects.Text {
  const wrap = text.style.wordWrapWidth;
  if (wrap) text.setWordWrapWidth(0);
  let size = Number.parseFloat(String(text.style.fontSize));
  while (text.width > maxWidth && size > minFontSize) {
    size = Math.max(minFontSize, size - 1);
    text.setFontSize(size);
  }
  if (text.width > maxWidth || wrap) text.setWordWrapWidth(maxWidth, true);
  return text;
}
