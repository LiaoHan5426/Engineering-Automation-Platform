import type { ComputedRef, InjectionKey, Ref } from "vue";

export type AppForm = {
  Field: any;
  handleSubmit: (...args: any[]) => Promise<any>;
  [key: string]: any;
};

export interface FormFieldContext {
  dirty: Readonly<Ref<boolean>>;
  error: Readonly<Ref<string | undefined>>;
  name: Readonly<Ref<string>>;
  touched: Readonly<Ref<boolean>>;
  valid: Readonly<Ref<boolean>>;
}

export const FORM_CONTEXT: InjectionKey<ComputedRef<AppForm | undefined>> = Symbol("eap-form");
export const FORM_ITEM_INJECTION_KEY: InjectionKey<string> = Symbol("eap-form-item");
export const FORM_FIELD_INJECTION_KEY: InjectionKey<FormFieldContext> = Symbol("eap-form-field");
