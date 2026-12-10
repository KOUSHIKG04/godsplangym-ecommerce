import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const inWeb = (configs) =>
  configs.map((config) => ({
    ...config,
    files: (config.files ?? ["**/*.{js,jsx,mjs,ts,tsx}"]).map((glob) => `apps/web/${glob}`),
  }));

export default defineConfig([
  globalIgnores([
    "**/node_modules/**",
    ".claude/**",
    ".agents/**",
    "**/.next/**",
    "**/dist/**",
    "**/next-env.d.ts",
    "supabase/**",
    "scripts/check-architecture.mjs",
  ]),
  ...inWeb(nextVitals.filter((config) => !config.ignores || config.rules)),
  ...nextTs.filter((config) => !config.ignores || config.rules),
  {
    files: ["**/*.{ts,tsx}"],
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", ignoreRestSiblings: true },
      ],
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
      eqeqeq: ["error", "smart"],
      "no-console": "off",
    },
  },
  {
    files: ["apps/web/**/*.{ts,tsx}"],
    settings: { next: { rootDir: "apps/web" }, react: { version: "19.3" } },
    // Product images are pre-sized WebP files with srcset (scripts/images.ts, images.unoptimized),
    // so next/image would add nothing.
    rules: { "@next/next/no-img-element": "off" },
  },
  {
    files: ["apps/api/src/**/*.ts", "packages/shared/src/**/*.ts"],
    ignores: ["apps/api/src/index.ts"],
    rules: { "no-console": "error" },
  },
]);
