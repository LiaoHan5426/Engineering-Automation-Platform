<script setup lang="ts">
import { ref } from "vue";
import { Button, Card, Input, Label } from "@eap/ui";
import { resolveSafeRedirect } from "@eap/portal-runtime";
import { portalAuth } from "../auth.ts";

const username = ref("admin");
const error = ref("");

function handleLogin() {
  if (!username.value.trim()) {
    error.value = "请输入用户名";
    return;
  }
  if (!portalAuth.login(username.value)) {
    error.value = "无法创建模拟会话，请检查浏览器存储设置";
    return;
  }
  const redirect = new URLSearchParams(window.location.search).get("redirect");
  window.location.href = resolveSafeRedirect(redirect);
}
</script>

<template>
  <div id="login-page" class="login-wrap">
    <Card class="login-card">
      <div class="login-header">
        <h1>Engineering Automation Platform</h1>
        <p v-if="portalAuth.mock">模拟登录：使用 admin 体验管理权限，其他名称为普通用户。</p>
        <p v-else>控制面认证尚未接入，暂不开放登录。</p>
      </div>
      <form v-if="portalAuth.mock" class="login-form" @submit.prevent="handleLogin">
        <div class="field">
          <Label for="login-username">账号</Label>
          <Input id="login-username" v-model="username" placeholder="请输入用户名" />
        </div>
        <p v-if="error" class="login-error">{{ error }}</p>
        <Button id="login-submit" type="submit" class="w-full">登录进入门户</Button>
      </form>
      <a v-else href="/">返回门户首页</a>
    </Card>
  </div>
</template>

<style scoped>
.login-wrap {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--eap-bg);
  color: var(--eap-text);
  padding: 24px;
}

.login-card {
  width: 100%;
  max-width: 400px;
  padding: 28px;
}

.login-header h1 {
  font-size: 20px;
  font-weight: 600;
  margin: 0 0 6px;
}

.login-header p {
  font-size: 13px;
  color: var(--eap-muted);
  margin: 0 0 20px;
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.login-error {
  color: var(--eap-danger);
  font-size: 13px;
  margin: 0;
}
</style>
