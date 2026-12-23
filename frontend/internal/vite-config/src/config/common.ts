import vue from "@vitejs/plugin-vue";
import type { UserConfig } from "vite-plus";

/** Settings shared by applications and libraries. */
export function getCommonConfig(): UserConfig {
  return {
    plugins: [vue()],
    resolve: {
      dedupe: ["vue", "@vue/runtime-core", "@vue/runtime-dom", "@vue/reactivity", "@vue/shared"],
    },
  };
}
