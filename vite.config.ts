/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// Mobile-first PWA shell for the action queue (design: installable, offline-aware).
// The app currently renders from src/ui/fixtures; real Gmail data plugs in behind
// the Ingest interface (T1) with no change to the UI layer.
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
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
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/ui/test-setup.ts"],
  },
});
