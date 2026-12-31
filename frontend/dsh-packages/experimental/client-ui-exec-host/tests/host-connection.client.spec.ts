// @vitest-environment jsdom
import { effectScope } from "vue";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { RemoteError, type RemoteResult } from "@deepseek-ai/dsh-typert-protocol";
import {
  connectStream,
  useHostConnection,
  type ConnectHost,
} from "../src/client/host-connection.ts";

it("forwards the host and signal, preserving streamed progress and typed failures", async () => {
  const signal = new AbortController().signal;
  const error = new RemoteError("execHostOption/unknown-host", "gone", { handle: "alpha" });
  const progress = vi.fn();
  const open = vi.fn(async function* (_handle: string, _signal: AbortSignal) {
    yield { kind: "stage", stage: "platform" } as const;
    yield { kind: "log", line: "checking" } as const;
    throw error;
  });
  const result = await connectStream(open)("alpha", signal, progress);
  expect(open).toHaveBeenCalledExactlyOnceWith("alpha", signal);
  expect(progress.mock.calls).toEqual([
    [{ kind: "stage", stage: "platform" }],
    [{ kind: "log", line: "checking" }],
  ]);
  expect(result).toMatchObject({ ok: false, error: { code: error.code, details: error.details } });
});

const host = { handle: "alpha", displayName: "Alpha" };
const success = { ok: true, value: undefined } as const;
function bench() {
  vi.useFakeTimers();
  const scope = effectScope();
  const done = vi.fn();
  const attempts: {
    signal: AbortSignal;
    progress: Parameters<ConnectHost>[2];
    resolve: (v: RemoteResult<void>) => void;
  }[] = [];
  const connection = scope.run(() =>
    useHostConnection(
      (_handle, signal, progress) =>
        new Promise((resolve) => attempts.push({ signal, progress, resolve })),
      done,
    ),
  )!;
  connection.start(host);
  return { scope, connection, done, attempts };
}
afterEach(() => vi.useRealTimers());

it("skips the dialog for cached connections and ignores late progress", async () => {
  const { connection, done, attempts } = bench();
  attempts[0]!.resolve(success);
  await vi.advanceTimersByTimeAsync(200);
  attempts[0]!.progress({ kind: "stage", stage: "daemon" });
  expect(done).toHaveBeenCalledExactlyOnceWith(host);
  expect(connection.opening.value).toBeUndefined();
});

it("reveals a slow attempt after 180ms with only its latest 200 diagnostic lines", () => {
  const { connection, attempts } = bench();
  const { progress } = attempts[0]!;
  progress({ kind: "stage", stage: "platform" });
  for (let i = 0; i < 201; i++) progress({ kind: "log", line: String(i) });
  vi.advanceTimersByTime(179);
  expect(connection.opening.value).toBeUndefined();
  vi.advanceTimersByTime(1);
  expect(connection.opening.value?.stage).toBe("platform");
  expect(connection.opening.value?.logs).toHaveLength(200);
  expect(connection.opening.value?.logs[0]).toBe("1");
  connection.cancel();
});

it("shows failure immediately and retries with a clean visible attempt", async () => {
  const { connection, attempts, done } = bench();
  const error = new RemoteError("execHostOption/unknown-host", "missing", { handle: host.handle });
  attempts[0]!.resolve({ ok: false, error });
  await vi.advanceTimersByTimeAsync(0);
  expect(connection.opening.value?.failure).toBe(error);
  connection.retry();
  expect(connection.opening.value).toEqual({ host, logs: [] });
  attempts[1]!.resolve(success);
  await vi.advanceTimersByTimeAsync(0);
  expect(done).toHaveBeenCalledExactlyOnceWith(host);
});

it("aborts replaced, cancelled and disposed attempts and ignores stale results", async () => {
  const { connection, attempts, done, scope } = bench();
  connection.start({ ...host, handle: "beta" });
  connection.cancel();
  connection.start(host);
  scope.stop();
  expect(attempts).toHaveLength(3);
  for (const attempt of attempts) {
    expect(attempt.signal.aborted).toBe(true);
    attempt.progress({ kind: "log", line: "stale" });
    attempt.resolve(success);
  }
  await vi.advanceTimersByTimeAsync(300);
  expect(done).not.toHaveBeenCalled();
  expect(connection.opening.value).toBeUndefined();
});
