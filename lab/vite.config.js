// Dev server for the V5 lab only: `node node_modules/vite/bin/vite.js --config lab/vite.config.js`
// then open http://localhost:5181/lab/v5/. The site itself is built with ../vite.config.ts.
import { defineConfig } from "vite";

export default defineConfig({
  server: { port: 5181, strictPort: true, open: false },
  worker: { format: "es" },
});
