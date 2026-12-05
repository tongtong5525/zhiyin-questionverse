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
    ".netlify/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "public/trea/journey-stage-runtime/**",
    "public/trea/magic-garden-runtime/**",
    "public/trea/time-machine-runtime/**",
    "public/trea/shared/**",
  ]),
]);

export default eslintConfig;
