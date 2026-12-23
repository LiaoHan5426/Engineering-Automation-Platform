// @vitest-environment jsdom
import { h, computed, ref, defineComponent } from "vue";
const revision = ref(0);
import { afterEach, expect, it, onTestFinished, vi } from "vite-plus/test";
import { act, cleanup, render } from "../../../test-support/client-runtime/src/vue-test.ts";
import { fireEvent, screen } from "@testing-library/dom";
import type { SessionId } from "@deepseek-ai/dsh-session";
import { makeTranslate } from "@deepseek-ai/dsh-client-test-runtime";
import {
  TeamDisableConfirmation,
  type TeamDisableConfirmationProps,
} from "../src/client/TeamDisableConfirmation.tsx";
import { zh } from "../src/client/locales.ts";
import { brandString } from "@deepseek-ai/dsh-brand";
vi.mock("../src/client/TeamDisableConfirmation.module.css", () => ({ default: {} }));
vi.mock("@deepseek-ai/dsh-client-ui-primitives/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@deepseek-ai/dsh-client-ui-primitives/client")>();
  return {
    ...actual,
    // Deliver repeated activations to the form even while its native button would suppress them.
    Button: defineComponent({
      props: { disabled: Boolean },
      inheritAttrs: false,
      setup(props, { slots, attrs }) {
        return () =>
          h(actual.Button, { ...attrs, disabled: false, "aria-disabled": props.disabled }, slots);
      },
    }),
  };
});
afterEach(cleanup);
it("keeps one disable operation pending despite repeated callbacks without optional stylesheet classes", async () => {
  const pending = Promise.withResolvers<string | null>();
  onTestFinished(async () => {
    await act(async () => {
      pending.resolve(null);
    });
  });
  const sessionId = brandString<SessionId>("pending-disable-session");
  const disableTeam = vi.fn<TeamDisableConfirmationProps["disableTeam"]>(() => pending.promise);
  const cancelDisable = vi.fn<TeamDisableConfirmationProps["cancelDisable"]>();
  const useDisableRequest = ((
    select: (value: unknown) => unknown = (v) => v,
  ) =>
    computed(() => {
      void revision.value;
      return select({ sessionId });
    })) as TeamDisableConfirmationProps["useDisableRequest"];
  const props = {
    useDisableRequest,
    disableTeam,
    cancelDisable,
    t: makeTranslate(zh),
  } as TeamDisableConfirmationProps;
  render(h(TeamDisableConfirmation, { ...props }));
  await act(() => {});
  const confirm = screen.getByRole("button", { name: zh["disable.confirm"] });
  await act(() => {
    fireEvent.click(confirm);
  });
  expect(confirm.getAttribute("aria-disabled")).toBe("true");
  await act(() => {
    fireEvent.click(confirm);
  });
  await act(() => {
    fireEvent.click(screen.getByRole("button", { name: zh["disable.cancel"] }));
  });
  expect(disableTeam).toHaveBeenCalledExactlyOnceWith(sessionId);
  expect(cancelDisable).not.toHaveBeenCalled();
  expect(screen.getByRole("dialog", { name: zh["disable.title"] })).toBeTruthy();
  await act(async () => {
    pending.resolve(null);
  });
  expect(cancelDisable).toHaveBeenCalledExactlyOnceWith(sessionId);
});
