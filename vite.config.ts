/// <reference types="vitest/config" />
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { configDefaults } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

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
    // to it so the dev app is same-origin (no CORS).
    proxy: {
      "/api": "http://localhost:8787",
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/ui/test-setup.ts"],
    // .gstack/ is a tool-owned state dir that can be permission-locked while
    // its daemon runs; the crawler must never descend into it (EPERM crash).
    exclude: [...configDefaults.exclude, "**/.gstack/**"],
  },
});
