import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Agent skill scaffolding dropped in the repo; not project source.
    ".agents/**",
    "work/**",
    "services/**/.venv/**",
    // Rendered visuals and the bundled HyperFrames runtime; not project source.
    "docs/visuals/**",
  ]),
]);

export default eslintConfig;
