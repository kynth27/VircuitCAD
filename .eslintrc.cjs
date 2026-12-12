/* eslint-env node */
module.exports = {
  root: true,
  env: {
    browser: true,
    node: true,
    es2022: true,
  },
  parser: "@typescript-eslint/parser",
  parserOptions: {
    ecmaVersion: "latest",
    sourceType: "module",
    ecmaFeatures: { jsx: true },
  },
  plugins: ["@typescript-eslint"],
  extends: [
    "eslint:recommended",
    "plugin:@typescript-eslint/recommended",
  ],
  ignorePatterns: ["out", "dist", "node_modules", "resources", "public"],
  rules: {
    // The renderer and the main process both talk to Electron and to the
    // preload bridge through `any` in a few places; that is deliberate while
    // the project is being reconstructed.
    "@typescript-eslint/no-explicit-any": "off",
    "@typescript-eslint/no-unused-vars": [
      "warn",
      { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrors: "none" },
    ],
    "@typescript-eslint/no-empty-function": "off",
    "@typescript-eslint/ban-ts-comment": "off",
    "no-empty": ["error", { allowEmptyCatch: true }],
  },
  overrides: [
    {
      files: ["*.js", "*.mjs", "*.cjs"],
      parser: "espree",
      parserOptions: { sourceType: "script" },
      rules: {
        "@typescript-eslint/no-var-requires": "off",
      },
    },
  ],
};
