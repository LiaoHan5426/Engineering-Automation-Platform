<script setup lang="ts">
import { computed, ref } from "vue";
import {
  Avatar,
  AvatarFallback,
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  MenuDropdown,
  type MenuDropdownItem,
} from "@eap/ui";

const props = withDefaults(
  defineProps<{
    username: string;
    roleLabel?: string;
  }>(),
  {
    roleLabel: "研发成员",
  },
);

const emit = defineEmits<{
  openPreferences: [];
  goHome: [];
  logout: [];
}>();

const profileOpen = ref(false);

const initials = computed(() => {
  const name = props.username.trim();
  return name ? name.slice(0, 2).toUpperCase() : "EA";
});

const menuItems: MenuDropdownItem[] = [
  { label: "个人中心", value: "profile" },
  { label: "偏好设置", value: "preferences" },
  { label: "返回门户首页", value: "home" },
  { label: "退出登录", value: "logout", separatorBefore: true, danger: true },
];

function handleSelect(value: string) {
  if (value === "profile") {
    profileOpen.value = true;
    return;
  }
  if (value === "preferences") {
    emit("openPreferences");
    return;
  }
  if (value === "home") {
    emit("goHome");
    return;
  }
  if (value === "logout") {
    emit("logout");
  }
}
</script>

<template>
  <MenuDropdown label="用户菜单" align="end" :items="menuItems" @select="handleSelect">
    <template #trigger>
      <button
        id="user-avatar-menu"
        type="button"
        class="eap-user-trigger"
        :title="username || 'guest'"
      >
        <Avatar size="sm" class="eap-user-avatar">
          <AvatarFallback>{{ initials }}</AvatarFallback>
        </Avatar>
      </button>
    </template>
  </MenuDropdown>

  <Dialog v-model:open="profileOpen">
    <DialogContent>
      <DialogHeader>
        <DialogTitle>个人中心</DialogTitle>
      </DialogHeader>
      <div class="eap-profile-card">
        <Avatar size="lg">
          <AvatarFallback>{{ initials }}</AvatarFallback>
        </Avatar>
        <div class="eap-profile-meta">
          <div class="eap-profile-name">
            <strong>{{ username || "guest" }}</strong>
            <Badge variant="secondary">{{ roleLabel }}</Badge>
          </div>
          <p class="eap-profile-sub">当前已登录 EAP 工程自动化平台门户基座</p>
        </div>
      </div>
      <div class="eap-profile-actions">
        <Button
          variant="outline"
          size="sm"
          @click="
            profileOpen = false;
            emit('openPreferences');
          "
        >
          打开偏好设置
        </Button>
        <Button variant="destructive" size="sm" @click="emit('logout')">退出登录</Button>
      </div>
    </DialogContent>
  </Dialog>
</template>

<style scoped>
.eap-user-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 2px;
  border: 1px solid var(--eap-border);
  border-radius: 999px;
  background: var(--eap-surface);
  cursor: pointer;
}

.eap-user-trigger:hover {
  border-color: var(--eap-accent);
}

.eap-profile-card {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 12px 0;
}

.eap-profile-meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.eap-profile-name {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
}

.eap-profile-sub {
  margin: 0;
  font-size: 13px;
  color: var(--eap-muted);
}

.eap-profile-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 8px;
}
</style>
