import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: "serve",
  },
  plugins: [react()],
  // Pyodide loads its own files at runtime; don't let Vite pre-bundle it
  optimizeDeps: { exclude: ["pyodide"] },
  // Module workers, so the worker can import pyodide normally
  worker: { format: "es" },
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
});
