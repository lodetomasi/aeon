import { defineConfig } from "vite";
import { RESEARCH_QUESTION, SITE_NAME } from "./src/config.js";

export default defineConfig({
  plugins: [
    {
      name: "site-meta",
      transformIndexHtml(html) {
        return html
          .replaceAll("__SITE_NAME__", SITE_NAME)
          .replaceAll("__RESEARCH_QUESTION__", RESEARCH_QUESTION);
      },
    },
  ],
  build: {
    outDir: "dist",
    assetsDir: "assets",
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
  },
});
