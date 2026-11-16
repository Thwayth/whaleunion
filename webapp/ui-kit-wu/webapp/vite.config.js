import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const commit = (process.env.RENDER_GIT_COMMIT || process.env.GITHUB_SHA || "local").slice(0, 7);
const buildLabel = process.env.VITE_BUILD_LABEL || `v8 · ${commit}`;

export default defineConfig({
  plugins: [
    react(),
    {
      name: "inject-build-meta",
      transformIndexHtml(html) {
        return html.replace(
          "</head>",
          `<meta name="whaleunion-build" content="${buildLabel}"/></head>`,
        );
      },
    },
  ],
  envPrefix: ["VITE_"],
  define: {
    global: "globalThis",
    "import.meta.env.VITE_BUILD_LABEL": JSON.stringify(buildLabel),
  },
  build: { outDir: "dist", sourcemap: false, chunkSizeWarningLimit: 1500 },
});
