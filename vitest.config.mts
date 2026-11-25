import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
    },
  },
  ssr: {
    resolve: {
      // Inlined node_modules deps resolve through the SSR pipeline; the
      // "server-only" package exports an empty entry under this condition,
      // letting query modules (scenario-queries, run-queries) import cleanly
      // in integration tests.
      conditions: ["react-server"],
    },
  },
  test: {
    testTimeout: 30_000,
    maxWorkers: process.env.CI ? 2 : undefined,
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx", "scripts/**/*.test.ts"],
    setupFiles: ["./vitest.setup.ts"],
    server: {
      deps: {
        // server-only would otherwise be externalized (loaded by Node, which
        // ignores export conditions); inlining lets Vite's SSR resolver apply
        // the react-server condition above.
        inline: ["server-only"],
      },
    },
  },
});
