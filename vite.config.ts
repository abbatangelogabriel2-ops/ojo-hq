import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        regia: resolve(__dirname, "regia/index.html"),
        radar: resolve(__dirname, "radar/index.html"),
        demo: resolve(__dirname, "demo/index.html"),
        agente: resolve(__dirname, "agente/index.html"),
        voce: resolve(__dirname, "voce/index.html"),
      },
    },
  },
});
