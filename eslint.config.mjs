import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Only lib/pass-key.ts may create Backblaze keys, with capabilities from lib/pass-rules.ts.
  // scripts/b2-setup.ts is the one exception: it runs by hand with the master key.
  {
    ignores: ["lib/pass-key.ts", "scripts/b2-setup.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.property.name='createKey']",
          message: "Create keys only through createPassKey in lib/pass-key.ts.",
        },
        {
          selector: "CallExpression[callee.property.name='b2_create_key']",
          message: "Create keys only through createPassKey in lib/pass-key.ts.",
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
