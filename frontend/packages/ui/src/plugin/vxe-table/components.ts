import type { App, GlobalComponents } from "vue";
import VxeUITable from "vxe-table";

const pkg = VxeUITable as unknown as {
  install: (app: App, options?: Record<string, unknown>) => void;
  VxeTable: GlobalComponents["VxeTable"];
  VxeColumn: GlobalComponents["VxeColumn"];
  VxeColgroup: GlobalComponents["VxeColgroup"];
  VxeGrid: GlobalComponents["VxeGrid"];
  VxeToolbar: GlobalComponents["VxeToolbar"];
};

export const VxeTable: GlobalComponents["VxeTable"] = pkg.VxeTable;
export const VxeColumn: GlobalComponents["VxeColumn"] = pkg.VxeColumn;
export const VxeColgroup: GlobalComponents["VxeColgroup"] = pkg.VxeColgroup;
export const VxeGrid: GlobalComponents["VxeGrid"] = pkg.VxeGrid;
export const VxeToolbar: GlobalComponents["VxeToolbar"] = pkg.VxeToolbar;
export { VxeUITable };
