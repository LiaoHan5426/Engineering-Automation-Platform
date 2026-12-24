<script setup lang="ts">
import { ref } from "vue";
import { defineStore, getActivePinia } from "pinia";
import { PageHeader } from "@eap/layout";
import {
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@eap/ui";

const useConsoleDemoStore = defineStore("console-demo", {
  state: () => ({ count: 1 }),
});

const store = useConsoleDemoStore();
const hasActivePinia = Boolean(getActivePinia());
const modalOpen = ref(false);
</script>

<template>
  <div class="console-home">
    <PageHeader
      title="业务控制台概览"
      description="统一管理用户、权限、知识库、强制规则与执行设备绑定"
    />
    <Card class="console-card">
      <h2 id="console-title">EAP Console Module (MF Remote)</h2>
      <p>Shared Pinia Active: <strong id="console-pinia-active">{{ hasActivePinia }}</strong></p>
      <div class="console-actions">
        <Button id="console-inc" @click="store.count++">
          Console Pinia Count: {{ store.count }}
        </Button>

        <Dialog v-model:open="modalOpen">
          <DialogTrigger as-child>
            <Button id="console-open-modal" variant="outline">打开 @eap/ui 全屏弹层</Button>
          </DialogTrigger>
          <DialogContent id="console-modal-content">
            <DialogHeader>
              <DialogTitle>同栈 MF 全屏弹层验证</DialogTitle>
            </DialogHeader>
            <p>此弹层直接 Teleport 到门户基座 body，无 iframe 裁切。</p>
          </DialogContent>
        </Dialog>
      </div>
    </Card>
  </div>
</template>

<style scoped>
.console-home {
  padding: 20px;
}

.console-card {
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.console-actions {
  display: flex;
  gap: 12px;
  margin-top: 8px;
}
</style>
