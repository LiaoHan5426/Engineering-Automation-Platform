import { computed, inject } from "vue";
import { FORM_FIELD_INJECTION_KEY, FORM_ITEM_INJECTION_KEY } from "./injectionKeys";

export function useFormField() {
  const fieldContext = inject(FORM_FIELD_INJECTION_KEY);
  const fieldItemContext = inject(FORM_ITEM_INJECTION_KEY);
  if (!fieldContext) throw new Error("useFormField should be used within <FormField>");
  if (!fieldItemContext) throw new Error("useFormField should be used within <FormItem>");
  const id = fieldItemContext;
  return {
    id,
    name: fieldContext.name,
    error: fieldContext.error,
    valid: computed(() => fieldContext.valid.value),
    isDirty: computed(() => fieldContext.dirty.value),
    isTouched: computed(() => fieldContext.touched.value),
    formItemId: `${id}-form-item`,
    formDescriptionId: `${id}-form-item-description`,
    formMessageId: `${id}-form-item-message`,
  };
}
