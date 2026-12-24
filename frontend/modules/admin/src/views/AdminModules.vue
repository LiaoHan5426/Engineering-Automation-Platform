<script setup lang="ts">
import { onMounted, ref } from "vue";
import { getApiClient, type PortalModuleRecord } from "@eap/api-client";
import { PageHeader } from "@eap/layout";
import { Badge, Button, Card, Input } from "@eap/ui";

const modules = ref<PortalModuleRecord[]>([
  {
    id: "website",
    name: "产品介绍门户",
    version: "0.1.0",
    entry: "http://127.0.0.1:5184/remoteEntry.js",
    status: "active",
  },
  {
    id: "workspace",
    name: "使用入口（对话 + 原型）",
    version: "0.1.0",
    entry: "http://127.0.0.1:5183/remoteEntry.js",
    status: "active",
  },
  {
    id: "console",
    name: "业务控制台",
    version: "0.1.0",
    entry: "http://127.0.0.1:5181/remoteEntry.js",
    status: "active",
  },
  {
    id: "admin",
    name: "平台管理",
    version: "0.1.0",
    entry: "http://127.0.0.1:5182/remoteEntry.js",
    status: "active",
  },
]);

const lastNotice = ref("");

onMounted(async () => {
  try {
    const { data } = await getApiClient().GET("/api/eap/portal/modules");
    if (data?.modules && data.modules.length > 0) {
      modules.value = data.modules;
    }
  } catch {
    // Keep default fallback list when control plane / MSW is offline
  }
});

async function applyModuleUpdate(mod: PortalModuleRecord) {
  try {
    const { data } = await getApiClient().PUT("/api/eap/portal/modules/{id}", {
      params: { path: { id: mod.id } },
      body: {
        version: mod.version,
        entry: mod.entry,
        status: mod.status,
      },
    });
    if (data?.module) {
      Object.assign(mod, data.module);
    }
  } catch {
    // Continue dispatching local hot-swap event even if control-plane API is absent
  }

  window.dispatchEvent(
    new CustomEvent("eap:module-updated", {
      detail: { id: mod.id, version: mod.version, entry: mod.entry },
    }),
  );
  lastNotice.value = `已下发 ${mod.id}@${mod.version} (${mod.entry}) 并触发基座热切换。`;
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
          <Input v-model="mod.version" class="ver-input" placeholder="版本号" />
          <Input v-model="mod.entry" class="entry-input" placeholder="remoteEntry.js URL" />
          <Button size="sm" @click="applyModuleUpdate(mod)">应用版本</Button>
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
