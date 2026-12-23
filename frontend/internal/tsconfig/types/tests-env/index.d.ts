/** CSS module names emitted by the browser bundle, for package tests that import stylesheets. */
declare module "*.module.css" {
  const classes: Record<string, string>;
  export default classes;
}

/** Vite `?raw` imports reached through package sources: the file's text. */
declare module "*?raw" {
  const source: string;
  export default source;
}
