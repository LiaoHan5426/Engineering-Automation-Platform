<script setup lang="ts">
import { computed, useAttrs } from "vue";
import type { Component } from "vue";
import { isFunction, isHttpUrl, isObject, isString } from "@eap/utils";
import { Icon as IconifyIcon } from "@iconify/vue";
import { resolveDecorativeAria } from "../../lib/aria";
import type { AriaProps } from "../../lib/aria";
import { Menu as IconDefault } from "../../plugin/iconify/lucide";

defineOptions({ inheritAttrs: false });
const props = defineProps<
  {
    fallback?: boolean;
    icon?: Component | string;
  } & /* @vue-ignore */ AriaProps
>();
const attrs = useAttrs();
const ariaAttrs = computed(() => resolveDecorativeAria(attrs));
const isRemoteIcon = computed(() => isString(props.icon) && isHttpUrl(props.icon));
const isComponent = computed(() => isFunction(props.icon) || isObject(props.icon));
const iconComponent = computed(() => (isComponent.value ? (props.icon as Component) : undefined));
const iconName = computed(() => (isString(props.icon) && !isRemoteIcon.value ? props.icon : ""));
const remoteSrc = computed(() => (isRemoteIcon.value ? String(props.icon) : ""));
</script>
<template>
  <component :is="iconComponent" v-if="iconComponent" v-bind="{ ...ariaAttrs, ...$attrs }" />
  <img v-else-if="remoteSrc" :src="remoteSrc" alt="" v-bind="{ ...ariaAttrs, ...$attrs }" />
  <IconifyIcon v-else-if="iconName" v-bind="{ ...ariaAttrs, ...$attrs }" :icon="iconName" />
  <IconDefault v-else-if="fallback" v-bind="{ ...ariaAttrs, ...$attrs }" />
</template>
