import type { ComputedRef, InjectionKey } from "vue";

export interface ReasoningContext {
  isStreaming: ComputedRef<boolean>;
  duration: ComputedRef<number | undefined>;
}

export const REASONING_CONTEXT_KEY: InjectionKey<ReasoningContext> = Symbol("ai-reasoning-context");
