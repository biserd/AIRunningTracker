import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { localizeJSX } from "../../scripts/localizeJSX";
import path from "node:path";
export default defineConfig({
  plugins: [react({babel:{plugins:[localizeJSX]}})],
  resolve: {dedupe:["react","react-dom"],alias:{"@ra-language":path.resolve(import.meta.dirname,"../../shared/webLanguage.ts")}},
  css: { postcss: { plugins: [] } },
  server: { proxy: { "/api": "http://127.0.0.1:8787" } },
});
