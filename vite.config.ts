import { defineConfig } from "vite";

// Relative asset paths let the build run from any folder or host.
export default defineConfig({
  base: "./",
  server: { port: 5177 }
});
