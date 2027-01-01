import { defineConfig } from "vite";
import { resolve } from "node:path";
export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve("index.html"),
        present: resolve("present.html"),
        export: resolve("export.html"),
      },
    },
  },
});
