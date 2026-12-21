import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["node_modules", "client/**", "server/**", "golden-project/**"] },
  ...tseslint.configs.recommended,
  {
    rules: {
      "no-empty": ["error", { allowEmptyCatch: false }], // no swallowed errors
      "no-console": "warn",
    },
  },
);
