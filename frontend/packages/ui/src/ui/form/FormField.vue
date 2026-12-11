<script setup lang="ts">
import {
  cloneVNode,
  Comment,
  computed,
  defineComponent,
  Fragment,
  h,
  inject,
  provide,
  Text,
  toRef,
} from "vue";
import type { VNode } from "vue";
import { isDefined, isObject, isString } from "@eap/utils";
import FormControl from "./FormControl.vue";
import FormDescription from "./FormDescription.vue";
import FormItem from "./FormItem.vue";
import FormLabel from "./FormLabel.vue";
import FormMessage from "./FormMessage.vue";
import { FORM_CONTEXT, FORM_FIELD_INJECTION_KEY } from "./injectionKeys";

const props = withDefaults(
  defineProps<{
    dirty?: boolean;
    error?: string;
    name: string;
    label?: string;
    description?: string;
    /** Marks the field as required and automatically validates non-empty on submit. */
    required?: boolean | string;
    /** Renders label and control inline on the same row (ideal for Checkbox/Switch). */
    inline?: boolean;
    touched?: boolean;
    valid?: boolean;
    validators?: Record<string, unknown>;
  }>(),
  { dirty: false, inline: false, required: false, touched: false, valid: true },
);
const form = inject(FORM_CONTEXT, undefined);
const isRequired = computed(() => Boolean(props.required));
const isIntegrated = computed(
  () => props.label !== undefined || props.description !== undefined || isRequired.value,
);

const resolvedValidators = computed(() => {
  const userValidators = props.validators ?? {};
  if (!isRequired.value) return userValidators;
  const requiredMessage =
    typeof props.required === "string"
      ? props.required
      : props.label
        ? `请填写${props.label}`
        : "此项为必填项";
  const userOnSubmit = userValidators.onSubmit as
    | ((args: { value: unknown }) => unknown)
    | undefined;
  return {
    ...userValidators,
    onSubmit: (args: { value: unknown }) => {
      const v = args.value;
      const empty =
        v === undefined ||
        v === null ||
        v === false ||
        (typeof v === "string" && v.trim() === "") ||
        (Array.isArray(v) && v.length === 0);
      if (empty) return requiredMessage;
      return userOnSubmit ? userOnSubmit(args) : undefined;
    },
  };
});

function fieldError(errors: readonly unknown[]) {
  const first = errors.find((item) => isDefined(item) && item !== "");
  if (isString(first)) return first;
  if (isObject(first) && "message" in first) return String(first.message);
  return isDefined(first) ? String(first) : undefined;
}

function makeBind(field: any, control: Record<string, unknown>) {
  return {
    id: control.id as string,
    modelValue: field?.state.value ?? "",
    "onUpdate:modelValue": (value: unknown) => field?.handleChange(value),
    invalid: Boolean(control.invalid),
    required: isRequired.value || undefined,
    describedBy: control.describedBy as string,
    "aria-invalid": Boolean(control.invalid) || undefined,
    "aria-describedby": control.describedBy as string,
  };
}

const FieldState = defineComponent({
  props: {
    dirty: { type: Boolean, required: true },
    error: { type: String, default: undefined },
    fieldName: { type: String, required: true },
    touched: { type: Boolean, required: true },
    valid: { type: Boolean, required: true },
  },
  setup(state, { slots }) {
    provide(FORM_FIELD_INJECTION_KEY, {
      dirty: toRef(state, "dirty"),
      error: toRef(state, "error"),
      name: toRef(state, "fieldName"),
      touched: toRef(state, "touched"),
      valid: toRef(state, "valid"),
    });
    return () => slots.default?.();
  },
});

function injectIntoFirstNode(
  nodes: VNode[],
  bindProps: Record<string, unknown>,
): { nodes: VNode[]; injected: boolean } {
  let injected = false;
  const next = nodes.map((node) => {
    if (injected || node.type === Comment || node.type === Text) return node;
    if (node.type === Fragment && Array.isArray(node.children)) {
      const inner = injectIntoFirstNode(node.children as VNode[], bindProps);
      if (inner.injected) {
        injected = true;
        return h(Fragment, node.props, inner.nodes);
      }
      return node;
    }
    injected = true;
    return cloneVNode(node, bindProps);
  });
  return { nodes: next, injected };
}

const AutoControl = defineComponent({
  props: {
    bindProps: { type: Object, required: true },
  },
  setup(controlProps, { slots }) {
    return () => {
      const nodes = slots.default?.() ?? [];
      return injectIntoFirstNode(nodes, controlProps.bindProps).nodes;
    };
  },
});

defineSlots<{
  default(props: {
    field?: any;
    control?: Record<string, unknown>;
    bind?: Record<string, any>;
  }): any;
}>();

const boundError = computed(() => props.error);
</script>
<template>
  <component
    :is="form?.Field"
    v-if="form"
    :name="name"
    :validators="resolvedValidators"
    v-slot="{ field }"
  >
    <FieldState
      :field-name="name"
      :dirty="field.state.meta.isDirty"
      :touched="field.state.meta.isTouched"
      :valid="field.state.meta.isValid"
      :error="fieldError(field.state.meta.errors)"
    >
      <FormItem v-if="isIntegrated" :inline="props.inline">
        <FormLabel v-if="props.label">
          {{ props.label }}
          <span v-if="isRequired" class="form-required" aria-hidden="true">*</span>
        </FormLabel>
        <FormControl v-slot="control">
          <AutoControl :bind-props="makeBind(field, control)">
            <slot :field="field" :control="control" :bind="makeBind(field, control)" />
          </AutoControl>
        </FormControl>
        <FormDescription v-if="props.description">{{ props.description }}</FormDescription>
        <FormMessage />
      </FormItem>
      <slot v-else :field="field" />
    </FieldState>
  </component>
  <FieldState
    v-else
    :field-name="name"
    :dirty="dirty"
    :touched="touched"
    :valid="valid"
    :error="boundError"
  >
    <FormItem v-if="isIntegrated" :inline="props.inline">
      <FormLabel v-if="props.label">
        {{ props.label }}
        <span v-if="isRequired" class="form-required" aria-hidden="true">*</span>
      </FormLabel>
      <FormControl v-slot="control">
        <AutoControl :bind-props="makeBind(undefined, control)">
          <slot :control="control" :bind="makeBind(undefined, control)" />
        </AutoControl>
      </FormControl>
      <FormDescription v-if="props.description">{{ props.description }}</FormDescription>
      <FormMessage />
    </FormItem>
    <slot v-else />
  </FieldState>
</template>

<style scoped lang="scss">
.form-required {
  margin-left: 2px;
  color: var(--eap-danger);
}
</style>
