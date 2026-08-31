import { resolve } from "path";
import { defineConfig } from "vite";

// Minimal config: only wires up the existing multi-page structure
// (index.html, home.html, admin.html, watch.html) so `vite build`
// finds every page. Nothing else about the project is changed.
export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        home: resolve(__dirname, "home.html"),
        admin: resolve(__dirname, "admin.html"),
        watch: resolve(__dirname, "watch.html")
      }
    }
  }
});
