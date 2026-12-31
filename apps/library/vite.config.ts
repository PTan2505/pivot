import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { browserScript } from "../../plugin/skills/design/scripts/chart.mjs";

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));

/** The charts are the ones PIVOT's skills draw with; that file also runs in Node, so the page gets its browser half. */
const charts: Plugin = {
  name: "pivot-charts",
  resolveId: (id) => (id === "virtual:charts" ? "\0charts" : null),
  load: (id) => (id === "\0charts" ? `${browserScript()}\nexport { charts };` : null),
};

// The interface is PIVOT's own: "@/…" are the app's components, used where they are and never copied. Two of Next's
// packages have a small stand-in here, because this site is one page served by a Worker.
export default defineConfig({
  plugins: [charts, react(), tailwindcss()],
  resolve: {
    alias: {
      "@": at("../web/src"),
      "next/link": at("src/shim/link.tsx"),
      "next-themes": at("src/shim/themes.tsx"),
    },
    dedupe: ["react", "react-dom", "sonner"],
  },
  // the pages' policy allows no inline script, and no data: address for one
  build: { target: "es2022", modulePreload: { polyfill: false }, assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
  server: { port: 4602 },
});
