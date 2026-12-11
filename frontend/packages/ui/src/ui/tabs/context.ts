import type { ComputedRef, InjectionKey } from "vue";

export type TabsVariant = "line" | "card" | "segmented";

export const TABS_VARIANT_KEY: InjectionKey<ComputedRef<TabsVariant>> = Symbol("eap-tabs-variant");
