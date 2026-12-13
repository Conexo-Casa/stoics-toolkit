import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { VitePWA } from "vite-plugin-pwa";

// Same framework as Conexo-Casa/conexo-network: Vite + React + Tailwind/shadcn +
// Supabase + vite-plugin-pwa. Differences: a custom service worker
// (injectManifest) so we can handle Web Push for the daily reminder, and a
// configurable base path so the app can be served from GitHub Pages
// (/stoics-toolkit/) or from a custom domain root (/).
const BASE = process.env.VITE_BASE_PATH || "/";

const VENDOR_CHUNKS: Record<string, string[]> = {
  "vendor-react": ["react", "react-dom", "react-router-dom"],
  "vendor-supabase": ["@supabase/supabase-js"],
  "vendor-radix": [
    "@radix-ui/react-dialog",
    "@radix-ui/react-tabs",
    "@radix-ui/react-select",
    "@radix-ui/react-accordion",
    "@radix-ui/react-switch",
  ],
};

export default defineConfig(({ mode }) => ({
  base: BASE,
  define: { __APP_VERSION__: JSON.stringify(process.env.npm_package_version || "dev") },
  server: { host: "::", port: 8080 },
  plugins: [
    react(),
    VitePWA({
      strategies: "injectManifest",
      srcDir: "src",
      filename: "sw.ts",
      registerType: "autoUpdate",
      injectRegister: false,
      includeAssets: ["favicon.svg", "favicon.ico", "apple-touch-icon.png", "logo.svg", "logo-dark.svg", "wordmark.svg", "wordmark-dark.svg", "icons/*.png"],
      devOptions: { enabled: mode === "development", type: "module" },
      injectManifest: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
      },
      manifest: {
        name: "Stoic's Toolkit",
        short_name: "Stoic's Toolkit",
        description:
          "Applied Stoicism in your pocket: learn from Marcus Aurelius, map what you control, and get a daily plan with a Stoic approach to each task.",
        theme_color: "#1f2933",
        background_color: "#f5f1e8",
        display: "standalone",
        orientation: "portrait",
        scope: BASE,
        start_url: BASE,
        categories: ["education", "lifestyle", "productivity"],
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
        shortcuts: [
          { name: "Today's plan", short_name: "Today", url: `${BASE}` },
          { name: "Library", short_name: "Library", url: `${BASE}library` },
        ],
      },
    }),
  ],
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  esbuild: {
    pure: mode === "production" ? ["console.log", "console.debug", "console.info"] : [],
  },
  build: {
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        // Function form: Vite 8 (rolldown) rejects the object map.
        manualChunks(id: string) {
          if (!id.includes("node_modules")) return undefined;
          for (const [chunk, pkgs] of Object.entries(VENDOR_CHUNKS)) {
            if (pkgs.some((p) => id.includes(`node_modules/${p}/`))) return chunk;
          }
          return undefined;
        },
      },
    },
  },
}));
