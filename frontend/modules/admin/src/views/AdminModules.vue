<script setup lang="ts">
import { onMounted, ref } from "vue";
import { getApiClient, type PortalModuleRecord } from "@eap/api-client";
import { PageHeader } from "@eap/layout";
import { Badge, Button, Card, Input } from "@eap/ui";
import { publishModule } from "../module-update.ts";

const modules = ref<PortalModuleRecord[]>([]);
const lastNotice = ref("正在加载模块清单…");
const publishing = ref(false);

onMounted(async () => {
  try {
    const { data } = await getApiClient().GET("/api/eap/portal/modules");
    if (!Array.isArray(data?.modules)) throw new Error("Invalid module list");
    modules.value = data.modules;
    lastNotice.value = modules.value.length ? "" : "暂无可管理的模块。";
  } catch {
    lastNotice.value = "无法获取模块清单，请检查控制面连接并刷新页面。";
  }
});

async function applyModuleUpdate(mod: PortalModuleRecord) {
  if (publishing.value) return;
  publishing.value = true;
  lastNotice.value = `正在发布 ${mod.id} 并等待基座确认…`;
  try {
    const activated = await publishModule(mod);
    Object.assign(mod, activated);
    lastNotice.value = `基座已切换到 ${mod.id}@${mod.version} (${mod.entry})。`;
  } catch (error) {
    lastNotice.value = error instanceof Error ? error.message : "模块更新失败。";
  } finally {
    publishing.value = false;
  }
}
</script>

<template>
  <div class="admin-page">
    <PageHeader
      title="模块版本治理"
      description="动态管理同栈 MF 业务模块的激活版本与 remoteEntry.js 地址，无需重新发布基座"
    />
    <p v-if="lastNotice" class="admin-notice">{{ lastNotice }}</p>
    <div class="module-list">
      <Card v-for="mod in modules" :key="mod.id" class="module-card">
        <div class="module-head">
          <div>
            <strong>{{ mod.name }}</strong>
            <span class="module-id">({{ mod.id }})</span>
          </div>
          <Badge variant="secondary">{{ mod.status }}</Badge>
        </div>
        <div class="module-fields">
          <Input
            v-model="mod.version"
            :disabled="publishing"
            class="ver-input"
            placeholder="版本号"
          />
          <Input
            v-model="mod.entry"
            :disabled="publishing"
            class="entry-input"
            placeholder="remoteEntry.js URL"
          />
          <Button size="sm" :disabled="publishing" @click="applyModuleUpdate(mod)">应用版本</Button>
        </div>
      </Card>
    </div>
  </div>
</template>

<style scoped>
.admin-page {
  padding: 20px;
}

.admin-notice {
  padding: 10px 14px;
  border-radius: var(--eap-control-radius);
  background: var(--eap-info-soft);
  color: var(--eap-info);
  font-size: 13px;
  margin-bottom: 16px;
}

.module-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.module-card {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.module-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.module-id {
  margin-left: 6px;
  color: var(--eap-muted);
  font-size: 13px;
}

.module-fields {
  display: flex;
  gap: 10px;
  align-items: center;
}

.ver-input {
  width: 120px;
}

.entry-input {
  flex: 1;
}
</style>
