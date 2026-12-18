/** Vue Adapter composables for subscribing to immutable DSH ObservableSnapshot sources. */
export { useObservableSelector, useSource } from './vue-observable.ts'

/** Cordis Host-side no-op plugin entry so `ui-react-vue` activates cleanly in the profile loader. */
export function apply(): void {}
