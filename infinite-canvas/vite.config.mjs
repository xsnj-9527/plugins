import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

export default defineConfig({
  root: "app",
  plugins: [viteSingleFile()],
  build: {
    outDir: "../dist",
    emptyOutDir: false,
    target: "es2022",
    cssCodeSplit: false,
    assetsInlineLimit: 10000000,
    rollupOptions: {
      input: "app/index.html",
      output: {
        entryFileNames: "assets/app.js"
      }
    }
  }
});
