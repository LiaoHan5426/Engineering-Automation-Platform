<script setup lang="ts">
import {
  Button,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  Switch,
} from "@eap/ui";

export type ThemePreference = "light" | "dark" | "system";

const props = defineProps<{
  open: boolean;
  theme: ThemePreference;
  showTabbar: boolean;
}>();

const emit = defineEmits<{
  "update:open": [value: boolean];
  "update:theme": [value: ThemePreference];
  "update:showTabbar": [value: boolean];
  reset: [];
}>();

const THEME_OPTIONS: ReadonlyArray<{ label: string; value: ThemePreference }> = [
  { label: "浅色", value: "light" },
  { label: "深色", value: "dark" },
  { label: "跟随系统", value: "system" },
];
</script>

<template>
  <Sheet :open="props.open" @update:open="emit('update:open', $event)">
    <SheetContent side="right" class="eap-pref-sheet">
      <SheetHeader>
        <SheetTitle>偏好设置</SheetTitle>
        <SheetDescription>自定义工作台外观、主题与标签栏显示</SheetDescription>
      </SheetHeader>

      <div class="eap-pref-body">
        <section class="eap-pref-section">
          <div class="eap-pref-label">主题模式</div>
          <div class="eap-pref-theme-grid">
            <button
              v-for="opt in THEME_OPTIONS"
              :key="opt.value"
              type="button"
              class="eap-pref-theme-btn"
              :class="{ 'is-active': props.theme === opt.value }"
              @click="emit('update:theme', opt.value)"
            >
              {{ opt.label }}
            </button>
          </div>
        </section>

        <section class="eap-pref-section">
          <div class="eap-pref-label">界面布局</div>
          <label class="eap-pref-row">
            <span>显示多标签页栏</span>
            <Switch
              :model-value="props.showTabbar"
              @update:model-value="emit('update:showTabbar', Boolean($event))"
            />
          </label>
        </section>
      </div>

      <SheetFooter>
        <Button variant="outline" size="sm" @click="emit('reset')">恢复默认</Button>
        <Button size="sm" @click="emit('update:open', false)">完成</Button>
      </SheetFooter>
    </SheetContent>
  </Sheet>
</template>

<style scoped>
.eap-pref-body {
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 16px 0;
}

.eap-pref-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.eap-pref-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--eap-muted);
  text-transform: uppercase;
}

.eap-pref-theme-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}

.eap-pref-theme-btn {
  padding: 8px 10px;
  border-radius: var(--eap-control-radius);
  border: 1px solid var(--eap-border);
  background: var(--eap-surface);
  color: var(--eap-text);
  font-size: 13px;
  cursor: pointer;
}

.eap-pref-theme-btn.is-active {
  border-color: var(--eap-accent);
  background: var(--eap-accent-soft);
  color: var(--eap-accent);
  font-weight: 600;
}

.eap-pref-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-radius: var(--eap-control-radius);
  border: 1px solid var(--eap-border);
  background: var(--eap-surface);
  font-size: 13px;
  cursor: pointer;
}
</style>
