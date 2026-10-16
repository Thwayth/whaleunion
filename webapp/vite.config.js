import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // WalletConnect ожидает Node-глобал `global` — подменяем на globalThis
  define: { global: "globalThis" },
  build: { outDir: "dist", sourcemap: false, chunkSizeWarningLimit: 1500 },
});
