<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { buildIframeSrc, type AppRegistry } from "@eap/access";
import { Button } from "@eap/ui";

const props = defineProps<{
  registry: AppRegistry;
  activeAppId: string | null;
  activePath: string;
  maximized?: boolean;
  hostOffline?: boolean;
}>();

interface FrameEntry {
  appId: string;
  src: string;
  title: string;
  keepAlive: boolean;
  allow?: string;
  sandbox?: string;
}

type FrameStatus = "checking" | "ready" | "error";

const frames = ref<FrameEntry[]>([]);
const frameStatus = ref<Record<string, FrameStatus>>({});

async function probeFrame(appId: string, src: string) {
  if (props.hostOffline) {
    frameStatus.value[appId] = "error";
    return;
  }
  frameStatus.value[appId] = "checking";
  try {
    await fetch(src, {
      mode: "no-cors",
      cache: "no-store",
      signal: AbortSignal.timeout(2000),
    });
    frameStatus.value[appId] = "ready";
  } catch {
    frameStatus.value[appId] = "error";
  }
}

const activeIframeApp = computed(() => {
  if (!props.activeAppId) return null;
  const app = props.registry.get(props.activeAppId);
  if (!app || app.mount.kind !== "iframe") return null;
  return app;
});

watch(
  [activeIframeApp, () => props.activePath],
  ([app, path]) => {
    if (!app || app.mount.kind !== "iframe") return;
    const src = buildIframeSrc(app.mount.entry, path);
    const existing = frames.value.find((f) => f.appId === app.id);
    if (existing) {
      if (!app.mount.singleton && existing.src !== src) {
        existing.src = src;
        void probeFrame(app.id, src);
      }
      return;
    }
    const entry: FrameEntry = {
      appId: app.id,
      src,
      title: app.title,
      keepAlive: Boolean(app.mount.keepAlive),
      ...(app.mount.allow ? { allow: app.mount.allow } : {}),
      ...(app.mount.sandbox ? { sandbox: app.mount.sandbox } : {}),
    };
    frames.value.push(entry);
    void probeFrame(app.id, src);
  },
  { immediate: true },
);

function reloadFrame(appId: string) {
  const target = frames.value.find((f) => f.appId === appId);
  if (target) {
    void probeFrame(appId, target.src);
  }
}

defineExpose({ reloadFrame });
</script>

<template>
  <div class="iframe-host-layer" :class="{ 'is-active': Boolean(activeIframeApp) }">
    <div
      v-for="frame in frames"
      :key="frame.appId"
      class="iframe-pane"
      :class="{ 'is-hidden': activeAppId !== frame.appId, 'is-maximized': Boolean(maximized) }"
    >
      <div v-if="props.hostOffline" class="iframe-error">
        <div class="iframe-fallback-card">
          <h3>{{ frame.title }}：Host 未启动</h3>
          <p>当前处于 <code>dev:ui</code> 纯前端 Mock 模式，未挂载 DSH Host。</p>
        </div>
      </div>
      <div v-else-if="frameStatus[frame.appId] === 'checking'" class="iframe-error">
        <div class="iframe-fallback-card">
          <h3>正在连接 {{ frame.title }}…</h3>
          <p>正在检测目标服务 {{ frame.src }} 连通性</p>
        </div>
      </div>
      <div v-else-if="frameStatus[frame.appId] === 'error'" class="iframe-error">
        <div class="iframe-fallback-card">
          <h3>{{ frame.title }} 暂不可达</h3>
          <p>
            未能连接到 <code>{{ frame.src }}</code>。请确认 DSH Host 已启动（可在
            <code>frontend/</code> 目录执行 <code>vp run dev</code>）。
          </p>
          <Button size="sm" @click="reloadFrame(frame.appId)">重新连接</Button>
        </div>
      </div>
      <iframe
        v-else-if="frame.src && frameStatus[frame.appId] === 'ready'"
        :src="frame.src"
        :title="frame.title"
        :allow="frame.allow"
        :sandbox="frame.sandbox"
        class="iframe-el"
        @error="frameStatus[frame.appId] = 'error'"
      />
    </div>
  </div>
</template>

<style scoped>
.iframe-host-layer {
  position: relative;
  width: 100%;
  height: 100%;
}

.iframe-host-layer:not(.is-active) {
  position: absolute;
  inset: 0;
  visibility: hidden;
  pointer-events: none;
}

.iframe-pane {
  width: 100%;
  height: calc(100vh - var(--eap-header-height) - 38px);
}

.iframe-pane.is-maximized {
  height: calc(100vh - 38px);
}

/* PoC-1: visibility:hidden + offscreen avoids display:none timer/WS throttling */
.iframe-pane.is-hidden {
  visibility: hidden;
  position: absolute;
  left: -9999px;
  top: -9999px;
  width: 100%;
  height: 600px;
  pointer-events: none;
}

.iframe-el {
  width: 100%;
  height: 100%;
  border: 0;
  background: #fff;
}

.iframe-error {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  padding: 24px;
  background: var(--eap-bg);
  color: var(--eap-muted);
}

.iframe-fallback-card {
  max-width: 480px;
  width: 100%;
  padding: 24px;
  border-radius: 12px;
  border: 1px solid var(--eap-border);
  background: var(--eap-surface);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
}

.iframe-fallback-card h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--eap-text);
}

.iframe-fallback-card p {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--eap-muted);
}

.iframe-fallback-card code {
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--eap-soft);
  color: var(--eap-text);
  font-size: 12px;
}
</style>
