import type Phaser from "phaser";
import { Axis, COLOR_SYMBOL, type GiftDef } from "../shared/types";
import { palette } from "./presentation";

const DENSITY = 3;
export const GIFT_SCALE = 1 / DENSITY;

// Reuse the same vector silhouettes as the belts, including the open snowflake strokes.
const symbols = import.meta.glob<string>("../../art/src/symbol-*.svg", {
  eager: true, query: "?raw", import: "default",
});

export const PARCEL_ATLAS = "workshop-parcels";

function parcelFrame(gift: GiftDef): string {
  return `parcel-${gift.color}-${gift.w}x${gift.h}-${gift.axis ?? Axis.Any}`;
}

export function giftTexture(scene: Phaser.Scene, gift: GiftDef, cell: number): Phaser.Textures.Frame {
  const key = parcelFrame(gift);
  if (scene.textures.exists(PARCEL_ATLAS) && scene.textures.get(PARCEL_ATLAS).has(key)) {
    return scene.textures.getFrame(PARCEL_ATLAS, key);
  }
  if (scene.textures.exists(key)) return scene.textures.getFrame(key);
  const w = cell * gift.w - 6;
  const h = cell * gift.h - 6;
  const texture = scene.textures.createCanvas(key, w * DENSITY, h * DENSITY)!;
  const ctx = texture.context;
  ctx.scale(DENSITY, DENSITY);
  const accent = palette(scene).giftColors[gift.color];
  const paper = ctx.createLinearGradient(0, 0, w * 0.35, h);
  paper.addColorStop(0, accent);
  paper.addColorStop(1, "#432938");
  const box = (x: number, y: number, width: number, height: number, radius: number, fill: string | CanvasGradient) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    ctx.fill();
  };
  box(0, 2, w, h - 2, 8, "#673f36");
  box(1, 0, w - 2, h - 4, 8, paper);
  ctx.strokeStyle = "#ffdfb4";
  ctx.lineWidth = 1;
  ctx.stroke();
  box(4, 3, w - 8, h - 12, 6, accent);
  const knotX = w * 0.25;
  const knotY = 13;
  const ribbon = ctx.createLinearGradient(knotX - 4, 0, knotX + 4, 0);
  ribbon.addColorStop(0, "#d89067");
  ribbon.addColorStop(0.45, "#ffedbb");
  ribbon.addColorStop(1, "#e6ac78");
  ctx.fillStyle = ribbon;
  ctx.fillRect(knotX - 4, 1, 8, h - 6);
  box(1, knotY - 3, w - 2, 6, 1, "#f6d49f");
  ctx.save();
  ctx.translate(knotX, knotY);
  const bow = new Path2D("M0 0C-20 2 -15 -17 -6 -9L0 -2C5 -15 19 -13 13 -4Q9 1 0 0Z");
  ctx.fillStyle = "#fff0c7";
  ctx.strokeStyle = "#99603e";
  ctx.lineWidth = 1.6;
  ctx.fill(bow);
  ctx.stroke(bow);
  box(-3, -4, 6, 6, 2, "#e9ae64");
  ctx.restore();

  ctx.save();
  ctx.translate(w * 0.60, h * 0.57);
  ctx.beginPath();
  ctx.arc(0, 0, 16, 0, Math.PI * 2);
  ctx.fillStyle = "#472b34";
  ctx.globalAlpha = 0.76;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = "#ffdfa0";
  ctx.stroke();
  ctx.translate(-11, -11);
  ctx.scale(22 / 24, 22 / 24);
  const name = COLOR_SYMBOL[gift.color];
  const svg = symbols[`../../art/src/symbol-${name}.svg`];
  const symbol = new Path2D(/ d="([^"]+)"/.exec(svg)![1]);
  ctx.fillStyle = ctx.strokeStyle = "#fff2d2";
  ctx.lineWidth = 1.9;
  ctx.lineCap = ctx.lineJoin = "round";
  if (name === "snowflake") ctx.stroke(symbol);
  else ctx.fill(symbol);
  ctx.restore();
  if (gift.axis === Axis.Horizontal || gift.axis === Axis.Vertical) {
    box(w - 22, 1, 20, 16, 5, "#493039");
    ctx.fillStyle = "#fff5dc";
    ctx.font = "bold 16px Arial";
    ctx.textAlign = "center";
    ctx.fillText(gift.axis === Axis.Horizontal ? "↔" : "↕", w - 12, 14);
  }
  texture.refresh();
  return scene.textures.getFrame(key);
}
