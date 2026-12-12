import { bindings, defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "learn-mcp-step-03",
    compatibilityDate: "2026-12-11",
    entrypoint: "src/index.ts",
    env: {
      // Step-03 gets its own KV namespace (never reuse step-02).
      NOTES: bindings.kv({
        id: "597a244dca2b43caa1d981aed846346c",
      }),
    },
  },
});
