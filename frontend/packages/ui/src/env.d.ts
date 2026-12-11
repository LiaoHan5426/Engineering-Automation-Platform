// Oxlint's TypeScript engine resolves SFC imports through this declaration.
// vue-tsc separately checks the actual component implementation and templates.
declare module "vue-sonner/style.css";

declare module "*.vue" {
  import type { DefineComponent } from "vue";
  const component: DefineComponent;
  export default component;
}
