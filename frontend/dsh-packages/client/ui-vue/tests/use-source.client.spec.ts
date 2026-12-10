import { effectScope, ref } from "vue";
import { describe, expect, it, vi } from "vite-plus/test";
import type { ObservableSnapshot } from "@deepseek-ai/dsh-client-store";
import { useObservableSelector, useSource } from "../src/index.ts";

function makeSource<T>(initial: T): ObservableSnapshot<T> & { push(next: T): void; listenerCount(): number } {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => value,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    push(next: T) {
      value = next;
      for (const listener of [...listeners]) listener();
    },
    listenerCount: () => listeners.size,
  };
}

describe("@deepseek-ai/dsh-client-ui-vue", () => {
  it("tracks snapshot updates and disposes subscription on scope stop", () => {
    const source = makeSource({ count: 1 });
    const scope = effectScope();
    let view!: ReturnType<typeof useSource<{ count: number }>>;
    scope.run(() => {
      view = useSource(source);
    });
    expect(view.value).toEqual({ count: 1 });
    expect(source.listenerCount()).toBe(1);

    source.push({ count: 2 });
    expect(view.value).toEqual({ count: 2 });

    scope.stop();
    expect(source.listenerCount()).toBe(0);
  });

  it("switches sources and preserves equal slices", () => {
    const first = makeSource({ label: "a", n: 1 });
    const second = makeSource({ label: "b", n: 2 });
    const active = ref(first);
    const scope = effectScope();
    const selectorSpy = vi.fn((s: { label: string; n: number }) => s.label);
    let selected!: ReturnType<typeof useObservableSelector<{ label: string; n: number }, string>>;

    scope.run(() => {
      selected = useObservableSelector(() => active.value, () => selectorSpy);
    });
    expect(selected.value).toBe("a");
    expect(first.listenerCount()).toBe(1);

    first.push({ label: "a", n: 99 });
    expect(selected.value).toBe("a");

    active.value = second;
    expect(selected.value).toBe("b");
    expect(first.listenerCount()).toBe(0);
    expect(second.listenerCount()).toBe(1);

    scope.stop();
    expect(second.listenerCount()).toBe(0);
  });
});
