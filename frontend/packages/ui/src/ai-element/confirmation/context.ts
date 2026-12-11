import type { InjectionKey, Ref } from "vue";

export type ConfirmationState = "approval-requested" | "approval-responded" | "output-available";

export type ToolApproval = {
  id?: string;
  approved?: boolean;
  reason?: string;
};

export type ConfirmationContextValue = {
  approval: Ref<ToolApproval | undefined>;
  state: Ref<ConfirmationState>;
};

export const confirmationKey: InjectionKey<ConfirmationContextValue> = Symbol("ai-confirmation");
