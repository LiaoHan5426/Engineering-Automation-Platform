<script setup lang="ts">
import { useRouter } from "vue-router";
import { defineStore } from "pinia";
import { Button } from "@eap/ui";
import { remoteLoadError, remoteLoading } from "./remote-loader.ts";

const usePortalShellStore = defineStore("portal-shell-demo", {
  state: () => ({ clicks: 0 }),
});

const router = useRouter();
const shellStore = usePortalShellStore();

function openConsole() {
  void router.push("/app/console");
}
</script>

<template>
  <div style="font-family: sans-serif; padding: 20px">
    <header style="display: flex; align-items: center; gap: 12px; margin-bottom: 16px">
      <strong>EAP Portal Shell</strong>
      <Button id="nav-home" variant="outline" @click="router.push('/')">首页</Button>
      <Button id="nav-console" @click="openConsole">控制台 (MF Remote)</Button>
      <span id="shell-clicks">Shell Pinia: {{ shellStore.clicks }}</span>
      <Button id="shell-inc" variant="secondary" @click="shellStore.clicks++">+1</Button>
    </header>
    <p v-if="remoteLoading" id="remote-loading" style="color: #64748b">正在加载模块…</p>
    <p v-if="remoteLoadError" id="remote-error" style="color: #dc2626">
      模块加载失败: {{ remoteLoadError }}
    </p>
    <main style="border: 1px solid #e5e7eb; border-radius: 8px; min-height: 240px">
      <router-view />
    </main>
  </div>
</template>
