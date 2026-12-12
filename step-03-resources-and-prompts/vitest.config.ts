import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

// Run tests inside the Workers runtime (Miniflare), using this step's
// cloudflare.config.ts so tests see the same entry point and bindings as production.
export default defineConfig({
  plugins: [
    cloudflareTest({
      config: true,
    }),
  ],
});
