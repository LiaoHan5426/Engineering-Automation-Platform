import type { InjectionKey, Ref } from "vue";

export type FileTreeContextValue = {
  selectedPath: Ref<string>;
  select: (path: string) => void;
};

export const fileTreeKey: InjectionKey<FileTreeContextValue> = Symbol("ai-file-tree");
