import type { VxeGlobalConfig, VxeUIExport } from "@vxe-ui/core";

export interface VxeTableColumn<Row = Record<string, unknown>> {
  key: string;
  label: string;
  align?: "left" | "center" | "right";
  value?: (row: Row) => string | number;
}

export type VxeGridInstance<T extends Record<string, any> = any> = {
  commitProxy: (code: string, ...args: any[]) => Promise<any>;
  getTableData: () => { fullData: T[] };
  [key: string]: any;
};

export type VxeGridListeners<_T extends Record<string, any> = any> = Record<
  string,
  (...args: any[]) => any
>;

export interface VxeTableGridOptions<T extends Record<string, any> = any> {
  columns?: Record<string, any>[];
  data?: T[];
  loading?: boolean;
  align?: "left" | "center" | "right";
  border?: boolean | "full" | "outer" | "inner" | "none";
  round?: boolean;
  stripe?: boolean;
  size?: "medium" | "small" | "mini";
  showOverflow?: boolean | "ellipsis" | "title" | "tooltip";
  height?: number | string;
  maxHeight?: number | string;
  rowConfig?: Record<string, any>;
  columnConfig?: Record<string, any>;
  toolbarConfig?: Record<string, any>;
  pagerConfig?: Record<string, any>;
  proxyConfig?: Record<string, any>;
  formConfig?: Record<string, any>;
  expandConfig?: Record<string, any>;
  treeConfig?: Record<string, any>;
  sortConfig?: Record<string, any>;
  filterConfig?: Record<string, any>;
  showFooter?: boolean;
  footerData?: Record<string, any>[];
  footerMethod?: (params: { columns: any[]; data: T[] }) => any[][];
  [key: string]: any;
}

export interface VxeGridProps<T extends Record<string, any> = any> {
  /** Optional title rendered in the grid toolbar left area. */
  tableTitle?: string;
  /** Optional tooltip/help text next to `tableTitle`. */
  tableTitleHelp?: string;
  /** Underlying vxe-grid options. */
  gridOptions?: VxeTableGridOptions<T>;
  /** Underlying vxe-grid event listeners. */
  gridEvents?: VxeGridListeners<T>;
  /** Extra class name(s) applied to the grid root wrapper. */
  gridClass?: string;
}

export interface SetupVxeTableOptions {
  /** Hook to customize VxeUI global config, renderers, or interceptors. */
  configVxeTable?: (vxeUI: VxeUIExport) => void;
  /** Optional global config passed directly to `VxeUITable.install` / `VxeUI.setConfig`. */
  globalConfig?: VxeGlobalConfig;
}

export type { VxeGlobalConfig, VxeUIExport };
