import type { HTMLAttributes } from "vue";

export type ContextMenuTriggerProps = Pick<
  HTMLAttributes,
  "onContextmenu" | "onKeydown" | "tabindex"
>;

export interface MenuPoint {
  x: number;
  y: number;
}

export function contextMenuHook<Target extends object = object>(
  open: (target: Target, point: MenuPoint) => void = () => {
    throw new Error("Unexpected context menu");
  },
): () => {
  getTriggerProps: (
    target: Target | (() => Target) | undefined,
    handlers?: ContextMenuTriggerProps,
  ) => ContextMenuTriggerProps;
} {
  return () => ({
    getTriggerProps(target, handlers) {
      const resolveTarget = () => (typeof target === "function" ? target() : target);
      return {
        tabindex: handlers?.tabindex ?? 0,
        onContextmenu(event: PointerEvent) {
          handlers?.onContextmenu?.(event);
          if (event.defaultPrevented) return;
          const resolved = resolveTarget();
          if (resolved === undefined) return;
          event.preventDefault();
          open(resolved, { x: event.clientX, y: event.clientY });
        },
        onKeydown(event: KeyboardEvent) {
          handlers?.onKeydown?.(event);
          if (event.defaultPrevented) return;
          if (!(event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey))) return;
          const resolved = resolveTarget();
          if (resolved === undefined) return;
          event.preventDefault();
          const el = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
          el?.focus();
          const rect = el?.getBoundingClientRect();
          open(resolved, { x: rect?.left ?? 0, y: rect?.bottom ?? 0 });
        },
      };
    },
  });
}
