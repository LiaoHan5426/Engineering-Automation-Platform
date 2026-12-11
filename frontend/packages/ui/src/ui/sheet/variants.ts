import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";

export const sheetVariants = cva("eap-sheet-content", {
  variants: {
    side: {
      top: "eap-sheet-top",
      bottom: "eap-sheet-bottom",
      left: "eap-sheet-left",
      right: "eap-sheet-right",
    },
  },
  defaultVariants: {
    side: "right",
  },
});

export type SheetVariants = VariantProps<typeof sheetVariants>;
