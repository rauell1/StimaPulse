import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Styles belong in stylesheets using the design tokens in globals.css, so the
    // CSP can eventually drop 'unsafe-inline' for styles. Data-driven geometry
    // uses SVG attributes, <progress> or <meter>. See docs/DESIGN_TOKENS.md.
    files: ["src/**/*.tsx"],
    rules: {
      "react/forbid-dom-props": ["error", { forbid: [{ propName: "style", message: "Use a class and the design tokens instead of an inline style." }] }],
      "react/forbid-component-props": ["error", { forbid: [{ propName: "style", message: "Use a class and the design tokens instead of an inline style." }] }],
    },
  },
  {
    // Exceptions: OG images render through Satori, which only reads inline styles;
    // the global error page renders when the root layout and its stylesheet failed.
    files: ["src/app/og/**/*.tsx", "src/app/global-error.tsx"],
    rules: { "react/forbid-dom-props": "off", "react/forbid-component-props": "off" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Cloudflare (OpenNext) build output, Wrangler state and copied runtime files:
    ".open-next/**",
    ".wrangler/**",
    "public/_bundled/**",
    // Agent skill scaffolding dropped in the repo; not project source.
    ".agents/**",
    "work/**",
    "services/**/.venv/**",
    // Rendered visuals and the bundled HyperFrames runtime; not project source.
    "docs/visuals/**",
    // Marketing kit and launch tour rendering scripts; not application source.
    "marketing/**",
    "services/video-templates/*/assets/vendor/**",
  ]),
]);

export default eslintConfig;
