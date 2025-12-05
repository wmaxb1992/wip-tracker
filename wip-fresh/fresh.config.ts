import { defineConfig } from "$fresh/server.ts";
import tailwind from "$fresh/plugins/tailwind.ts";

export default defineConfig({
  plugins: [tailwind()],
  // Build optimization settings
  build: {
    // Target modern browsers for smaller bundle
    target: ["chrome100", "firefox100", "safari15"],
  },
  // Static file optimization
  staticDir: "./static",
});
