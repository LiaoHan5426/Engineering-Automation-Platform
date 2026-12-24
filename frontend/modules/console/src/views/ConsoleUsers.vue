<script setup lang="ts">
import { ref } from "vue";
import { PageHeader } from "@eap/layout";
import { Badge, Card } from "@eap/ui";

const users = ref([
  { id: "u1", name: "admin", role: "平台管理员", status: "active" },
  { id: "u2", name: "architect", role: "架构师", status: "active" },
  { id: "u3", name: "developer", role: "研发工程师", status: "active" },
]);
</script>

<template>
  <div class="console-users">
    <PageHeader title="用户与权限" description="管理平台成员与 RBAC 角色授权" />
    <div class="user-list">
      <Card v-for="user in users" :key="user.id" class="user-row">
        <div>
          <strong>{{ user.name }}</strong>
          <span class="user-role">{{ user.role }}</span>
        </div>
        <Badge variant="secondary">{{ user.status }}</Badge>
      </Card>
    </div>
  </div>
</template>

<style scoped>
.console-users {
  padding: 20px;
}

.user-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.user-row {
  padding: 14px 16px;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.user-role {
  margin-left: 10px;
  color: var(--eap-muted);
  font-size: 13px;
}
</style>
