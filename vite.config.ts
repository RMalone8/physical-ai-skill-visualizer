import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const rawBase = process.env.APP_BASE_PATH?.trim();
const base = !rawBase || rawBase === "/" ? "/" : "/" + rawBase.replace(/^\/+|\/+$/g, "") + "/";

export default defineConfig({
  base,
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      [`${base}api`]: "http://localhost:8787"
    }
  },
  build: {
    outDir: "dist"
  }
});
