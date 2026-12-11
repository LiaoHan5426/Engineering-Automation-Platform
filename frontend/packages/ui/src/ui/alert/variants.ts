import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";

export const alertVariants = cva("ui-alert", {
  variants: {
    variant: {
      default: "ui-alert-default",
      destructive: "ui-alert-destructive",
      success: "ui-alert-success",
      warning: "ui-alert-warning",
      info: "ui-alert-info",
    },
  },
  defaultVariants: {
    variant: "default",
  },
});

export type AlertVariants = VariantProps<typeof alertVariants>;
