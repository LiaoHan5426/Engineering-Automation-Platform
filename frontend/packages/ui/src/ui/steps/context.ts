import type { ComputedRef, InjectionKey } from "vue";

export type StepStatus = "wait" | "process" | "finish" | "error" | "success";
export type StepsDirection = "horizontal" | "vertical";

export interface StepsContext {
  active: ComputedRef<number>;
  direction: ComputedRef<StepsDirection>;
  alignCenter: ComputedRef<boolean>;
  simple: ComputedRef<boolean>;
  finishStatus: ComputedRef<StepStatus>;
  processStatus: ComputedRef<StepStatus>;
  stepIds: ComputedRef<number[]>;
  registerStep: (uid: number) => void;
  unregisterStep: (uid: number) => void;
}

export const STEPS_CONTEXT_KEY: InjectionKey<StepsContext> = Symbol("eap-steps-context");
