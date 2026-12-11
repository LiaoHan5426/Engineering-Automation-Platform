import { addIcon } from "@iconify/vue";
import { createIconifyIcon } from "./create-icon";

addIcon("eap:brand", {
  width: 24,
  height: 24,
  body: `<path d="m12 3 10 5-10 5L2 8l10-5ZM3 12l9 5 9-5M3 16l9 5 9-5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>`,
});

export const BrandIcon = createIconifyIcon("eap:brand");
