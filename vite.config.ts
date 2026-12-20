import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";

/** Adds the Cloudflare Web Analytics script to builds if a token is set. */
function cloudflareWebAnalytics(token: string | undefined): Plugin {
  return {
    name: "cloudflare-web-analytics",
    apply: "build",
    transformIndexHtml() {
      if (!token) {
        return [];
      }
      return [
        {
          tag: "script",
          attrs: {
            type: "module",
            src: "https://static.cloudflareinsights.com/beacon.min.js",
            "data-cf-beacon": JSON.stringify({ token }),
          },
          injectTo: "body",
        },
      ];
    },
  };
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, __dirname, "CF_WEB_ANALYTICS_");

  return {
    devtools: {
      // Remove this `apply` property to enable devtools for build as well
      apply: "serve",
    },
    plugins: [react(), cloudflareWebAnalytics(env.CF_WEB_ANALYTICS_TOKEN)],
    // Pyodide loads its own files at runtime; don't let Vite pre-bundle it
    optimizeDeps: { exclude: ["pyodide"] },
    // Module workers, so the worker can import pyodide normally
    worker: { format: "es" },
    resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  };
});
