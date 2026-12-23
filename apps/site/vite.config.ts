import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

// A static site: `pnpm --filter site build` writes apps/site/dist, which any static host serves as is.
// base "./" keeps every asset path relative, so it also works under a sub-path (GitHub Pages).
// The build renders the page to HTML (prerender.mjs), so it reads without JavaScript; React then hydrates it.
export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  build: { target: "es2022", assetsInlineLimit: 0, cssCodeSplit: false },
  server: { port: 4500, host: "127.0.0.1" },
  preview: { port: 4501, host: "127.0.0.1" },
});
