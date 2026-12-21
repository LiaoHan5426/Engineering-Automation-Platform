/**
 * Browser stand-in for Node built-in modules imported as default imports by
 * `@deepseek-ai/cordis-plugin-loader` (its filesystem resolver is never called
 * in the browser because shell boot supplies `loader.internal`).
 */
const stub: Record<string, never> = {};

export default stub;
