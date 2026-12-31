import { execGit } from "@eap/node-utils";
import { HARNESS_DIR } from "./paths.ts";

export function assertCleanHarness(operation: string, expected?: string) {
  if (expected && execGit(HARNESS_DIR, ["rev-parse", "HEAD"]) !== expected)
    throw new Error(`${operation}: Harness HEAD changed after upgrade preflight`);
  let status: string;
  try {
    status = execGit(HARNESS_DIR, ["status", "--porcelain", "--untracked-files=normal"]);
  } catch (error) {
    // An unmaterialized clone can report every tracked file as deleted.
    if (!(error instanceof Error && "code" in error && error.code === "ENOBUFS")) throw error;
    throw new Error(
      `${operation}: too many uncommitted changes to inspect; verify checkout and git status in ${HARNESS_DIR}`,
      { cause: error },
    );
  }
  if (status)
    throw new Error(
      `${operation}: ${HARNESS_DIR} has uncommitted changes; preserve them before continuing`,
    );
}
