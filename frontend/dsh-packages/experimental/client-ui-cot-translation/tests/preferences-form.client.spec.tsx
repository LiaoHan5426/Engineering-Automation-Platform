// @vitest-environment jsdom
/** Preferences remain staged until one explicit Settings save. */
import type { TranslationProvider } from "@deepseek-ai/dsh-experimental-translator/types";
import { createSnapshotStore } from "@deepseek-ai/dsh-client-store";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { fireEvent, within } from "@testing-library/dom";
import {
  cleanupVue as cleanup,
  flushVue as act,
  renderVue,
} from "../../../vue-ui/primitives/tests/vue-render.ts";
import { h } from "vue";
function render(node: Parameters<typeof renderVue>[0]) {
  const view = renderVue(node);
  return { ...view, ...within(document.body) };
}
import {
  bindSnapshotSelector,
  makeTranslate,
  stubConfigForm,
} from "@deepseek-ai/dsh-client-test-runtime";
import { TranslationPreferencesForm } from "../src/client/preferences-form.ts";
import {
  TranslationSettings,
  type TranslationSettingsProps,
} from "../src/client/TranslationSettings.tsx";
import type { CotTranslationPreferences } from "../src/preferences.ts";
import { en, zh, formLabels } from "../src/client/locales.ts";
afterEach(cleanup);
it("stages provider and language together, rejects malformed codes, and resets the language", async () => {
  const scope = stubConfigForm<CotTranslationPreferences>();
  scope.publish({
    status: "ready",
    value: { provider: "bing", targetLanguage: "auto" },
    base: { provider: "bing", targetLanguage: "auto" },
    user: {},
    writable: true,
    revision: 7,
  });
  const form = new TranslationPreferencesForm(scope.scope),
    { hooks, ...actions } = form.inject();
  const props = {
    view: "page" as const,
    ...actions,
    refreshProviders: vi.fn(),
    useAvailableProviders: bindSnapshotSelector(
      createSnapshotStore<readonly TranslationProvider[]>(["bing", "google"]),
    ),
    useTranslationForm: bindSnapshotSelector(hooks.translationForm),
    t: (key: keyof typeof en) => en[key],
  } as TranslationSettingsProps;
  const view = render(
    h(TranslationSettings, {
      ...props,
    }),
  );
  expect(view.getByLabelText(en.provider)).toHaveProperty("value", "bing");
  expect(view.getByLabelText(en.targetLanguage)).toHaveProperty("value", "auto");
  expect(view.getByText(en.privacy)).toBeTruthy();
  await act(() =>
    fireEvent.change(view.getByLabelText(en.provider), { target: { value: "google" } }),
  );
  await act(() =>
    fireEvent.input(view.getByLabelText(en.targetLanguage), {
      target: { value: "invalid code!" },
    }),
  );
  expect(view.getByRole("button", { name: en.save })).toHaveProperty("disabled", true);
  expect(scope.mutate).not.toHaveBeenCalled();
  await act(() =>
    fireEvent.input(view.getByLabelText(en.targetLanguage), { target: { value: "zh-Hant" } }),
  );
  await act(() => fireEvent.click(view.getByRole("button", { name: en.save })));
  await vi.waitFor(() => {
    expect(scope.mutate).toHaveBeenCalledWith(
      [
        { op: "set", path: ["provider"], value: "google" },
        { op: "set", path: ["targetLanguage"], value: "zh-Hant" },
      ],
      7,
    );
  });
  await act(() =>
    fireEvent.input(view.getByLabelText(en.targetLanguage), { target: { value: "ja" } }),
  );
  await act(() => fireEvent.click(view.getAllByRole("button", { name: en.reset }).at(-1)!));
  expect(view.getByLabelText(en.targetLanguage)).toHaveProperty("value", "auto");
  view.unmount();
  form.dispose();
  expect(scope.listenerCount()).toBe(0);
});
it("uses the shared unavailable and read-only states and supplies both dictionaries", async () => {
  const scope = stubConfigForm<CotTranslationPreferences>();
  const form = new TranslationPreferencesForm(scope.scope),
    { hooks, ...actions } = form.inject();
  try {
    expect(Object.keys(en)).toEqual(Object.keys(zh));
    expect(formLabels(makeTranslate(zh)).save).toBe("保存");
    const props = {
      view: "page" as const,
      ...actions,
      refreshProviders: vi.fn(),
      useAvailableProviders: bindSnapshotSelector(
        createSnapshotStore<readonly TranslationProvider[]>(["bing", "google"]),
      ),
      useTranslationForm: bindSnapshotSelector(hooks.translationForm),
      t: (key: keyof typeof en) => en[key],
    } as TranslationSettingsProps;
    const view = render(
      h(TranslationSettings, {
        ...props,
      }),
    );
    expect(view.getByText(en.unavailable)).toBeTruthy();
    scope.publish({ status: "ready", value: { provider: "bing", targetLanguage: "auto" } });
    await act(() => {
      view.rerender(
        h(TranslationSettings, {
          ...props,
        }),
      );
    });
    expect(view.getByText(en.readOnly)).toBeTruthy();
    expect(view.getByLabelText(en.provider)).toHaveProperty("disabled", true);
  } finally {
    form.dispose();
  }
});
it("reports provider overrides, rejects an invalid draft, and resets to the inherited choice", async () => {
  const scope = stubConfigForm<CotTranslationPreferences>();
  scope.publish({
    status: "ready",
    value: { provider: "google", targetLanguage: "auto" },
    base: { provider: "bing", targetLanguage: "auto" },
    user: { provider: "google" },
    writable: true,
    revision: 3,
  });
  const form = new TranslationPreferencesForm(scope.scope),
    { hooks, ...actions } = form.inject();
  const props = {
    view: "page" as const,
    ...actions,
    refreshProviders: vi.fn(),
    useAvailableProviders: bindSnapshotSelector(
      createSnapshotStore<readonly TranslationProvider[]>(["bing", "google"]),
    ),
    useTranslationForm: bindSnapshotSelector(hooks.translationForm),
    t: (key: keyof typeof en) => en[key],
  } as TranslationSettingsProps;
  const view = render(
    h(TranslationSettings, {
      ...props,
    }),
  );
  try {
    expect(view.getByText(en.overridden)).toBeTruthy();
    expect(view.getByRole("button", { name: en.reset })).toBeTruthy();
    actions.edit("provider", "bing");
    expect(hooks.translationForm.getSnapshot().invalid).toBe(false);
    actions.edit("provider", "unsupported");
    await act(() => {
      view.rerender(
        h(TranslationSettings, {
          ...props,
        }),
      );
    });
    expect(view.getByText(en.invalidProvider)).toBeTruthy();
    expect(view.getByRole("button", { name: en.save })).toHaveProperty("disabled", true);
    actions.discard();
    await act(() => {
      view.rerender(
        h(TranslationSettings, {
          ...props,
        }),
      );
    });
    await act(() => fireEvent.click(view.getByRole("button", { name: en.reset })));
    expect(view.getByLabelText(en.provider)).toHaveProperty("value", "bing");
    await act(() => fireEvent.click(view.getByRole("button", { name: en.save })));
    await vi.waitFor(() => {
      expect(scope.mutate).toHaveBeenCalledWith([{ op: "unset", path: ["provider"] }], 3);
    });
    actions.edit("provider", "");
    expect(hooks.translationForm.getSnapshot().invalid).toBe(false);
  } finally {
    view.unmount();
    form.dispose();
  }
});
it("keeps model selection staged and dismisses the hint only after Host acceptance", async () => {
  const scope = stubConfigForm<CotTranslationPreferences>();
  scope.publish({
    status: "ready",
    value: { provider: "bing", targetLanguage: "auto" },
    base: { provider: "bing", targetLanguage: "auto" },
    user: {},
    writable: true,
    revision: 4,
  });
  const form = new TranslationPreferencesForm(scope.scope),
    { hooks, ...actions } = form.inject();
  const availability = createSnapshotStore<readonly TranslationProvider[]>([
    "bing",
    "google",
    "llm",
  ]);
  const refreshProviders = vi.fn(),
    t: TranslationSettingsProps["t"] = makeTranslate(en);
  const props = {
    view: "page" as const,
    ...actions,
    useTranslationForm: bindSnapshotSelector(hooks.translationForm),
    useAvailableProviders: bindSnapshotSelector(availability),
    refreshProviders,
    t,
  } as TranslationSettingsProps;
  const view = render(
    h(TranslationSettings, {
      ...props,
    }),
  );
  try {
    expect(refreshProviders).toHaveBeenCalledOnce();
    expect(view.getByLabelText(en.provider)).toHaveProperty("value", "bing");
    expect(view.getByRole("option", { name: en.selectedModel })).toBeTruthy();
    const hint = view.getByLabelText(en.provider).getAttribute("aria-describedby");
    expect(document.getElementById(hint ?? "")?.textContent).toContain(en.selectedModel);
    expect(view.getByText(en.anonymousNotice)).toBeTruthy();
    expect(view.queryByText(en.modelNotice)).toBeNull();
    await act(() =>
      fireEvent.change(view.getByLabelText(en.provider), {
        target: { value: "llm" },
      }),
    );
    expect(view.getByText(en.modelNotice)).toBeTruthy();
    expect(en.modelNotice).toContain("Each uncached fragment is sent in a separate request to the translation model you choose on this page");
    expect(en.modelNotice).toContain("The model provider may charge for these requests");
    expect(zh.modelNotice).toContain("模型提供商可能会收费");
    expect(en.modelNotice).toContain("Reopening reasoning reuses saved results");
    expect(zh.modelNotice).toContain("每个未缓存片段");
    expect(zh.modelNotice).toContain("重新展开会复用已保存的译文");
    expect(view.queryByText(en.anonymousNotice)).toBeNull();
    expect(scope.mutate).not.toHaveBeenCalled();
    await act(() => fireEvent.click(view.getByRole("button", { name: en.save })));
    await vi.waitFor(() => {
      expect(scope.mutate).toHaveBeenCalledWith(
        [{ op: "set", path: ["provider"], value: "llm" }],
        4,
      );
    });
    expect(view.getByLabelText(en.provider).getAttribute("aria-describedby")).toBe(hint);
    await act(() => scope.publish({
      status: "ready", revision: 5, writable: true,
      value: { provider: "llm", targetLanguage: "auto" },
      base: { provider: "bing", targetLanguage: "auto" }, user: { provider: "llm" },
    }));
    expect(view.getByLabelText(en.provider).hasAttribute("aria-describedby")).toBe(false);
    expect(hooks.translationForm.getSnapshot().invalid).toBe(false);
    expect(view.getByText(en.modelNotice)).toBeTruthy();
  } finally {
    view.unmount();
    form.dispose();
  }
});
it("keeps an unavailable paid choice disabled and offers repair or an explicit reset without selecting a free fallback", async () => {
  const scope = stubConfigForm<CotTranslationPreferences>();
  scope.publish({
    status: "ready",
    value: { provider: "llm", targetLanguage: "auto" },
    base: { provider: "bing", targetLanguage: "auto" },
    user: { provider: "llm" },
    writable: true,
    revision: 6,
  });
  const form = new TranslationPreferencesForm(scope.scope),
    { hooks, ...actions } = form.inject();
  const availability = createSnapshotStore<readonly TranslationProvider[]>(["bing", "google"]);
  const t: TranslationSettingsProps["t"] = makeTranslate(en);
  const props = {
    view: "page" as const,
    ...actions,
    useTranslationForm: bindSnapshotSelector(hooks.translationForm),
    useAvailableProviders: bindSnapshotSelector(availability),
    refreshProviders: vi.fn(),
    t,
  } as TranslationSettingsProps;
  const view = render(
    h(TranslationSettings, {
      ...props,
    }),
  );
  try {
    expect(view.getByLabelText(en.provider)).toHaveProperty("value", "llm");
    const selected = view.getByRole("option", { name: `${en.selectedModel} — unavailable` });
    expect(selected).toHaveProperty("disabled", true);
    expect(view.queryByRole("option", { name: en.selectedModel })).toBeNull();
    expect(view.getByText(en.providerUnavailable)).toBeTruthy();
    expect(view.getByText(en.modelNotice)).toBeTruthy();
    expect(scope.mutate).not.toHaveBeenCalled();
    await act(() => {
      availability.set(["bing", "google", "llm"]);
    });
    expect(view.getByLabelText(en.provider)).toHaveProperty("value", "llm");
    expect(view.getByRole("option", { name: en.selectedModel })).toHaveProperty(
      "disabled",
      false,
    );
    expect(view.queryByText(en.providerUnavailable)).toBeNull();
    expect(scope.mutate).not.toHaveBeenCalled();
    await act(() => fireEvent.click(view.getByRole("button", { name: en.reset })));
    expect(view.getByLabelText(en.provider)).toHaveProperty("value", "bing");
    expect(view.getByText(en.anonymousNotice)).toBeTruthy();
  } finally {
    view.unmount();
    form.dispose();
  }
});
