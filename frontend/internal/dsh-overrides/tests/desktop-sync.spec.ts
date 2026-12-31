import { expect, test, vi } from "vite-plus/test";
import { execGit, runCommand } from "@eap/node-utils";
import { runSyncDesktopHarness } from "../src/sync-desktop-harness.ts";

vi.mock("../src/paths.ts", () => ({ HARNESS_DIR: ".", UPSTREAM_LOCK: "lock" }));
vi.mock("@eap/node-utils", () => ({
  readJSON: () => ({ importedCommit: "a".repeat(40), acceptedCommit: "b".repeat(40) }),
  execGit: vi.fn<typeof execGit>(),
  runCommand: vi.fn<typeof runCommand>(),
}));

test("desktop follows the imported candidate without reverting to the accepted commit", () => {
  vi.mocked(execGit).mockReturnValueOnce("b".repeat(40)).mockReturnValueOnce("");
  runSyncDesktopHarness();
  expect(execGit).toHaveBeenCalledWith(".", ["checkout", "--detach", "a".repeat(40)]);
  expect(runCommand).toHaveBeenCalledOnce();
});
test("a dirty same-version checkout is not replaced during desktop sync", () => {
  vi.clearAllMocks();
  vi.mocked(execGit).mockReturnValueOnce("c".repeat(40)).mockReturnValueOnce(" M file");
  expect(() => runSyncDesktopHarness()).toThrow("uncommitted changes");
  expect(execGit).toHaveBeenCalledTimes(2);
  expect(runCommand).not.toHaveBeenCalled();
});
