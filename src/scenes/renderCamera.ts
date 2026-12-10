import Phaser from "phaser";
import { HEIGHT, WIDTH } from "./geometry";

export class RenderCamera extends Phaser.Plugins.ScenePlugin {
  boot(): void {
    const scene = this.scene;
    if (!scene) return;
    // CameraManager recreates the main camera on restart, before this START listener.
    scene.events.on(Phaser.Scenes.Events.START, () => {
      const camera = scene.cameras.main;
      camera.setZoom(camera.width / WIDTH, camera.height / HEIGHT).centerOn(WIDTH / 2, HEIGHT / 2);
    });
  }
}

// Subtract this baseline from zero-scroll objects to anchor them to the screen.
export function cameraScrollAtRest(scene: Phaser.Scene): { x: number; y: number } {
  const camera = scene.cameras.main;
  return { x: (WIDTH - camera.width) / 2, y: (HEIGHT - camera.height) / 2 };
}
