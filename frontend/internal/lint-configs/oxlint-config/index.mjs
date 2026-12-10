import { fileURLToPath } from "node:url";

const INTERNAL_PACKAGE_GROUPS = [
  {
    group: ["@eap/dsh-pack", "@eap/dsh-pack/*"],
    message: "@eap/dsh-pack 属于 internal 构建包，仅允许在指定构建/测试配置文件中引入。",
  },
  {
    group: ["@eap/oxfmt-config", "@eap/oxlint-config", "@eap/commitlint-config", "@eap/tsconfig"],
    message: "internal/lint-configs 与 internal/tsconfig 仅允许在仓库工程配置中引入。",
  },
];

export const lintConfig = {
  plugins: ["eslint", "typescript", "unicorn", "import", "vue", "node", "vitest", "oxc"],
  jsPlugins: [
    { name: "vite-plus", specifier: "vite-plus/oxlint-plugin" },
    {
      name: "import-x-js",
      specifier: fileURLToPath(import.meta.resolve("eslint-plugin-import-x")),
    },
  ],
  categories: { correctness: "error", suspicious: "warn" },
  env: { browser: true, es2024: true, node: true },
  globals: { document: "readonly", navigator: "readonly", window: "readonly" },
  ignorePatterns: [
    "**/dist/**",
    "**/lib/**",
    "**/coverage/**",
    "**/node_modules/**",
    "**/build-overrides/**",
    "dsh-packages/**",
    "apps/desktop/**",
    "apps/desktop-host/**",
    "**/*.md",
    "**/*.svg",
  ],
  rules: {
    "vite-plus/prefer-vite-plus-imports": "error",
    "import-x-js/no-relative-packages": "error",
    "import/no-cycle": "error",
    "import/no-self-import": "error",
    "import/no-absolute-path": "error",
    "no-restricted-imports": [
      "error",
      {
        patterns: INTERNAL_PACKAGE_GROUPS,
      },
    ],
    "accessor-pairs": ["error", { enforceForClassMembers: true, setWithoutGet: true }],
    "array-callback-return": "error",
    "block-scoped-var": "error",
    "default-case-last": "error",
    eqeqeq: ["error", "always"],
    "no-alert": "error",
    "no-array-constructor": "error",
    "no-case-declarations": "error",
    "no-console": ["error", { allow: ["warn", "error"] }],
    "no-empty": ["error", { allowEmptyCatch: true }],
  },
  overrides: [
    {
      // 仅允许根工程配置、apps/web 构建配置与 internal/ 自身引入 @eap/dsh-pack 等 internal 包
      files: [
        "vite.config.ts",
        "vitest.config.ts",
        "apps/web/vite.config.ts",
        "apps/web/product-isolation.ts",
        "internal/**",
      ],
      rules: {
        "no-restricted-imports": "off",
      },
    },
  ],
};
