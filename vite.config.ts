import { existsSync } from "node:fs";
import { defineConfig } from "vite";

export default defineConfig({
  base: "/gift-jam/",
  define: {
    "import.meta.env.VITE_HAS_MUSIC": existsSync("public/assets/audio/music.mp3"),
    "import.meta.env.VITE_HAS_BOOSTER_ATLAS": existsSync("public/assets/boosters.png")
      && existsSync("public/assets/boosters.json"),
    __BUILD__: JSON.stringify(process.env.GITHUB_RUN_NUMBER ?? "dev"),
  },
  build: {
    sourcemap: false,
    target: "es2020",
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      // Phaser in its own long-cached chunk; game code stays small and changes often.
      output: { manualChunks: { phaser: ["phaser"] } },
    },
  },
});
