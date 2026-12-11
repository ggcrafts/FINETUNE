import { defineConfig } from "vite";
import { portfolioUpdate } from "./portfolio-update/plugin";

// FineTune — local development server.
// `npm run dev` (or start.bat on Windows) starts it and opens the browser.
// BASE_PATH lets the same build run at a sub-path (GitHub Pages: "/finetune/").
export default defineConfig({
  base: process.env.BASE_PATH || "/",
  // Portfolio Update (dev only): content editor API at /__portfolio — see portfolio-update/plugin.ts
  plugins: [portfolioUpdate()],
  server: {
    port: 5173,
    strictPort: false,
    open: true,
  },
  preview: {
    port: 4173,
  },
  worker: { format: "es" },
  build: {
    target: "es2022",
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1200,
    // the site (lab/v5) and the first version; scripts/seo-build.mjs puts each in its place
    rollupOptions: { input: { v2: "index.html", v5: "lab/v5/index.html" } },
  },
});
