export interface DataTableColumn<Row> {
  key: string;
  label: string;
  align?: "left" | "center" | "right";
  /** Render a plain value from the row when no `cell-<key>` slot is given. */
  value?: (row: Row) => string | number;
}
