/// <reference types="vitest/config" />
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { configDefaults } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import { resolveApiToken } from "./src/server/auth.js";

// Web-first PWA shell for the action queue (installable, offline-aware; layout
// reversal 2026-07-01 — desktop is the primary target, mobile still supported).
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      // Custom worker (src/sw.ts) instead of the generated one: T8 needs push
      // + notificationclick handlers, which generateSW can't express.
      strategies: "injectManifest",
      srcDir: "src",
      filename: "sw.ts",
      // Serve the real worker in `npm run dev` too, so push can be tested
      // against the dev server rather than only a production build.
      devOptions: { enabled: true, type: "module" },
      includeAssets: ["icon.svg"],
      manifest: {
        name: "Gmail Triage",
        short_name: "Triage",
        description: "Only the emails you owe a reply or action on.",
        theme_color: "#1a73e8",
        background_color: "#ffffff",
        display: "standalone",
        start_url: "/",
        icons: [
          { src: "icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any maskable" },
        ],
      },
    }),
  ],
  server: {
    // The API server (npm run server) serves the classified spine; proxy /api
    // to it so the dev app is same-origin (no CORS). The API now requires a
    // local bearer token — inject it here so the browser never handles it. Both
    // sides resolve the same token (env var or data/.api-token file).
    proxy: {
      "/api": {
        target: "http://localhost:8787",
        headers: { Authorization: `Bearer ${resolveApiToken()}` },
      },
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/ui/test-setup.ts"],
    // Tool-owned state dirs can be permission-locked while a daemon runs; the
    // crawler must never descend into them (scandir EPERM crashes collection).
    // Local-DX only — these dirs don't exist in CI.
    exclude: [...configDefaults.exclude, "**/.gstack/**", "**/.codex/**"],
  },
});
