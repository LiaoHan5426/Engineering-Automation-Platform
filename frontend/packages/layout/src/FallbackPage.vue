<script setup lang="ts">
import { computed } from "vue";
import { Button } from "@eap/ui";

export type FallbackStatus = "403" | "404" | "500" | "offline";

const props = withDefaults(
  defineProps<{
    status: FallbackStatus;
    title?: string;
    description?: string;
    actionLabel?: string;
    secondaryLabel?: string;
  }>(),
  {
    title: undefined,
    description: undefined,
    actionLabel: undefined,
    secondaryLabel: undefined,
  },
);

const emit = defineEmits<{
  action: [];
  secondary: [];
}>();

const PRESETS: Record<
  FallbackStatus,
  { code: string; title: string; description: string; actionLabel: string }
> = {
  "403": {
    code: "403",
    title: "无权访问该页面",
    description: "当前账号缺少访问该资源或模块的权限，请联系管理员分配角色后重试。",
    actionLabel: "返回门户首页",
  },
  "404": {
    code: "404",
    title: "页面不存在",
    description: "您访问的页面地址无效、已下线或所属业务模块尚未注册。",
    actionLabel: "返回门户首页",
  },
  "500": {
    code: "500",
    title: "服务或模块加载异常",
    description: "远程业务模块或控制面服务暂时不可用，请稍后重试。",
    actionLabel: "重新加载",
  },
  offline: {
    code: "OFFLINE",
    title: "网络连接已断开",
    description: "当前处于离线状态，请检查本地网络或代理设置后重试。",
    actionLabel: "重试连接",
  },
};

const resolved = computed(() => {
  const preset = PRESETS[props.status];
  return {
    code: preset.code,
    title: props.title ?? preset.title,
    description: props.description ?? preset.description,
    actionLabel: props.actionLabel ?? preset.actionLabel,
  };
});
</script>

<template>
  <div class="eap-fallback-page" :data-status="status">
    <div class="eap-fallback-card">
      <div class="eap-fallback-code">{{ resolved.code }}</div>
      <h2 class="eap-fallback-title">{{ resolved.title }}</h2>
      <p class="eap-fallback-desc">{{ resolved.description }}</p>
      <div class="eap-fallback-actions">
        <Button size="sm" @click="emit('action')">{{ resolved.actionLabel }}</Button>
        <Button v-if="secondaryLabel" variant="outline" size="sm" @click="emit('secondary')">
          {{ secondaryLabel }}
        </Button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.eap-fallback-page {
  min-height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 32px 20px;
  background: var(--eap-bg);
  color: var(--eap-text);
}

.eap-fallback-card {
  max-width: 440px;
  width: 100%;
  padding: 32px 28px;
  border-radius: 14px;
  border: 1px solid var(--eap-border);
  background: var(--eap-surface);
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.eap-fallback-code {
  font-size: 42px;
  font-weight: 700;
  line-height: 1.1;
  letter-spacing: -0.03em;
  color: var(--eap-accent);
}

.eap-fallback-title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: var(--eap-text);
}

.eap-fallback-desc {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--eap-muted);
}

.eap-fallback-actions {
  margin-top: 8px;
  display: flex;
  gap: 10px;
  justify-content: center;
}
</style>
