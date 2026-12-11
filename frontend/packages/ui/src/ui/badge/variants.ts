import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";

export const badgeVariants = cva("badge", {
  variants: {
    variant: {
      default: "badge-accent",
      secondary: "badge-neutral",
      destructive: "badge-danger",
      outline: "badge-outline",
      success: "badge-success",
      warning: "badge-warning",
      info: "badge-info",
      neutral: "badge-neutral",
    },
  },
  defaultVariants: {
    variant: "default",
  },
});

export type BadgeVariants = VariantProps<typeof badgeVariants>;
