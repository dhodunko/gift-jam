import Phaser from "phaser";

/** Placeholder scene: title, cover art and build number. Replaced by the Scenes area. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super("Boot");
  }

  preload(): void {
    this.load.image("cover", "cover.png");
  }

  create(): void {
    const { width, height } = this.scale;
    const cover = this.add.image(width / 2, height / 2, "cover");
    cover.setScale(Math.min(width / cover.width, height / cover.height));
    this.add
      .text(width / 2, height - 28, `Gift Jam · build ${__BUILD__} · скоро буде гра`, {
        fontFamily: "Nunito, Arial, sans-serif",
        fontSize: "14px",
        color: "#ffffff",
        backgroundColor: "#7a3b2ecc",
        padding: { x: 10, y: 6 },
      })
      .setOrigin(0.5);
  }
}
