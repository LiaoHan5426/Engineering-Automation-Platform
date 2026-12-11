import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";

export const toggleVariants = cva("ui-toggle", {
  variants: {
    variant: {
      default: "ui-toggle-default",
      outline: "ui-toggle-outline",
    },
    size: {
      default: "ui-toggle-size-default",
      sm: "ui-toggle-size-sm",
      lg: "ui-toggle-size-lg",
    },
  },
  defaultVariants: {
    variant: "default",
    size: "default",
  },
});

export type ToggleVariants = VariantProps<typeof toggleVariants>;
