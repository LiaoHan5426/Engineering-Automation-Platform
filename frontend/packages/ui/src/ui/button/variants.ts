import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";
import type { ComputedRef, InjectionKey } from "vue";

export const buttonVariants = cva("ui-button", {
  variants: {
    variant: {
      default: "ui-button-default",
      destructive: "ui-button-destructive",
      outline: "ui-button-outline",
      secondary: "ui-button-secondary",
      ghost: "ui-button-ghost",
      link: "ui-button-link",
    },
    size: {
      default: "ui-button-size-default",
      sm: "ui-button-size-sm",
      lg: "ui-button-size-lg",
      icon: "ui-button-size-icon",
    },
  },
  defaultVariants: {
    variant: "default",
    size: "default",
  },
});

export type ButtonVariants = VariantProps<typeof buttonVariants>;

export interface ButtonGroupContext {
  variant: ComputedRef<ButtonVariants["variant"] | undefined>;
  size: ComputedRef<ButtonVariants["size"] | undefined>;
}

export const BUTTON_GROUP_INJECTION_KEY: InjectionKey<ButtonGroupContext> =
  Symbol("eap-button-group");
