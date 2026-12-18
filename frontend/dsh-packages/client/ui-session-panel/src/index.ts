/**
 * Node half of the Session panel plugin. The browser half in `src/client/`
 * owns every contribution; this entry exists so the package appears as an
 * ordinary Loader row.
 * @module @deepseek-ai/dsh-client-ui-session-panel-vue
 */

/** Loader-visible no-op body; the browser half carries the feature. */
export function apply(): void {}
