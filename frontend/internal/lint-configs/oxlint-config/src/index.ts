import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import type { UserConfig } from "vite-plus";

/** Reviewed upstream diagnostics stay visible; any local change restores normal severity. */
export function mirrorWarnings(
  entries: readonly { file: string; sha256: string; rules: string[] }[],
  packages: readonly string[],
  read: (file: string) => string | undefined,
) {
  return entries.flatMap(({ file, sha256, rules }) => {
    if (
      !file.split("/").every((part) => /^[\w-][\w.-]*$/.test(part)) ||
      !packages.some((pkg) => file.startsWith(`${pkg}/`))
    )
      return [];
    const source = read(file);
    if (
      source === undefined ||
      createHash("sha256").update(source.replaceAll("\r\n", "\n")).digest("hex") !== sha256
    )
      return [];
    return [
      { files: [file], rules: Object.fromEntries(rules.map((rule) => [rule, "warn" as const])) },
    ];
  });
}

const INTERNAL_PACKAGE_GROUPS = [
  {
    group: ["@eap/dsh-pack", "@eap/dsh-pack/*", "@eap/dsh-overrides", "@eap/node-utils"],
    message:
      "@eap/dsh-pack、@eap/dsh-overrides 与 @eap/node-utils 属于 internal 构建包，仅允许在指定构建/测试配置文件中引入。",
  },
  {
    group: ["@eap/oxfmt-config", "@eap/oxlint-config", "@eap/commitlint-config", "@eap/tsconfig"],
    message: "internal/lint-configs 与 internal/tsconfig 仅允许在仓库工程配置中引入。",
  },
];

const VITE_CONFIG_GROUP = {
  group: ["@eap/vite-config"],
  message:
    "@eap/vite-config 仅允许在 apps/*、portals/*、modules/*、packages/* 的 vite.config.ts 中引入。",
};

export const lintConfig: NonNullable<UserConfig["lint"]> = {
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
    "apps/web/tests/**",
    "apps/web/stress-tests/**",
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
        patterns: [...INTERNAL_PACKAGE_GROUPS, VITE_CONFIG_GROUP],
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
    "import/no-unassigned-import": "off",
    "no-underscore-dangle": [
      "warn",
      {
        allow: [
          "__DSH_BOOT_READY__",
          "__DSH_TRANSPORT__",
          "__DSH_BOOT__",
          "__ModuleLoader__",
          "__$dsh_client_module_manifest",
        ],
      },
    ],
  },
  overrides: [
    {
      // 应用、基座、业务模块与包的 vite.config.ts 只放行 @eap/vite-config，其余 internal 包限制不变
      files: [
        "apps/*/vite.config.ts",
        "portals/*/vite.config.ts",
        "modules/*/vite.config.ts",
        "packages/*/vite.config.ts",
      ],
      rules: {
        "no-restricted-imports": ["error", { patterns: INTERNAL_PACKAGE_GROUPS }],
      },
    },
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
    {
      // 上游沿用文件保留原样行为（Cordis 空类型导入、构建期排序与 Vite 中间件回调），放行对应非阻断警告
      files: [
        "internal/dsh-pack/src/client-build-environment.ts",
        "internal/dsh-pack/src/manifest.ts",
        "internal/dsh-pack/src/pack.client.ts",
        "apps/web/src/main.ts",
        "apps/web/vite.config.ts",
      ],
      rules: {
        "eslint/no-shadow": "off",
        "eslint/preserve-caught-error": "off",
        "import/no-empty-named-blocks": "off",
        "oxc/no-async-endpoint-handlers": "off",
        "unicorn/consistent-function-scoping": "off",
        "unicorn/no-array-sort": "off",
        "unicorn/prefer-add-event-listener": "off",
        "unicorn/require-module-specifiers": "off",
      },
    },
  ],
};
