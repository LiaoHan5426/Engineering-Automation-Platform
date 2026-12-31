import { beforeEach, expect, test, vi } from "vite-plus/test";
import { runCommand } from "@eap/node-utils";
import { writeBaseline as writeJSON } from "../src/lock-format.ts";
vi.mock("../src/lock-format.ts", () => ({ writeBaseline: vi.fn<typeof writeJSON>() }));
import { runUpgradeBaseline, upgradeArgs } from "../src/upgrade-baseline.ts";
import { versionPlan } from "../src/version-plan.ts";
import { verifyTargetWeb } from "../src/target-web.ts";
vi.mock("../src/target-web.ts", () => ({ verifyTargetWeb: vi.fn<typeof verifyTargetWeb>() }));
vi.mock("../src/version-plan.ts", () => ({ versionPlan: vi.fn<typeof versionPlan>() }));
import { runOverlays } from "../src/overlay.ts";
import { syncScripts } from "../src/sync-scripts.ts";
import { runPrepareUpstream } from "../src/prepare-upstream.ts";
import { assertNoRetiredConsumers, syncCatalog } from "../src/catalog-delta.ts";
vi.mock("../src/catalog-delta.ts", () => ({
  assertNoRetiredConsumers: vi.fn<typeof assertNoRetiredConsumers>(),
  syncCatalog: vi.fn<typeof syncCatalog>(),
}));
vi.mock("../src/overlay.ts", () => ({ runOverlays: vi.fn<typeof runOverlays>() }));
vi.mock("../src/sync-scripts.ts", () => ({
  syncScripts: vi.fn<typeof import("../src/sync-scripts.ts").syncScripts>(),
}));

const archives = vi.hoisted(() => ({ files: [] as string[] }));
vi.mock("../src/policy.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/policy.ts")>()),
  assertArchiveSet: vi.fn<typeof import("../src/policy.ts").assertArchiveSet>(),
  tarballPolicy: () => [],
}));
vi.mock("node:fs", () => ({
  existsSync: () => false,
  readdirSync: (dir: string) => {
    if (dir !== "tarballs") throw new Error("attempted manifest migration");
    return archives.files;
  },
}));

vi.mock("../src/paths.ts", () => ({
  FRONTEND_ROOT: "nonexistent-upgrade-fixture",
  HARNESS_DIR: "harness",
  UPSTREAM_LOCK: "lock",
  HARNESS_DIST_NPM: "dist",
  TARBALLS_DIR: "tarballs",
}));
vi.mock("../src/diff-baseline.ts", () => ({
  ensureHarnessRef: (ref: string) => (ref === "different" ? "other" : "candidate"),
  printBaselineDiff: vi.fn<typeof import("../src/diff-baseline.ts").printBaselineDiff>(),
}));
vi.mock("../src/prepare-upstream.ts", () => ({
  runPrepareUpstream: vi.fn<typeof import("../src/prepare-upstream.ts").runPrepareUpstream>(),
}));
vi.mock("../src/sync-tarballs.ts", () => ({
  runSyncTarballs: vi.fn<typeof import("../src/sync-tarballs.ts").runSyncTarballs>(),
}));
const release = vi.hoisted(() => ({
  commit: "1.0.0",
  checkout: "1.0.0",
  status: "",
  head: "candidate",
}));
vi.mock("@eap/node-utils", () => ({
  execGit: (_cwd: string, args: string[]) =>
    args[0] === "status"
      ? release.status
      : args[0] === "show"
        ? JSON.stringify({ version: release.commit })
        : release.head,
  readPackageJson: (dir: string) => ({
    version: dir.endsWith("store") ? release.checkout : "1.0.0",
  }),
  readJSON: () => ({
    importedCommit: "old",
    acceptedCommit: "old",
    validatedCommit: "old",
    status: "accepted",
  }),
  runCommand: vi.fn<typeof runCommand>(),
  removePath: vi.fn<typeof import("@eap/node-utils").removePath>(),
}));

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(versionPlan).mockReturnValue(new Map());
  archives.files = [];
  release.commit = release.checkout = "1.0.0";
  release.status = "";
  release.head = "candidate";
});

test.each([
  ["--tag", "next"],
  ["--version", "1.0.0", "--skip-build"],
])("dirty harness blocks import but permits Git preview %j", async (...args) => {
  release.status = "?? local.ts";
  await runUpgradeBaseline([...args, "--dry-run"]);
  await expect(runUpgradeBaseline([...args, "--apply"])).rejects.toThrow("uncommitted changes");
  expect(runCommand).not.toHaveBeenCalled();
  expect(runPrepareUpstream).not.toHaveBeenCalled();
  expect(writeJSON).not.toHaveBeenCalled();
});

test.each(["status", "head"] as const)(
  "rejects harness %s drift during build before publishing",
  async (key) => {
    vi.mocked(runPrepareUpstream).mockImplementation(async () => {
      release[key] = "changed";
    });
    await expect(runUpgradeBaseline(["--tag", "next", "--apply"])).rejects.toThrow(
      /uncommitted changes|HEAD changed/,
    );
    expect(syncCatalog).not.toHaveBeenCalled();
    expect(writeJSON).not.toHaveBeenCalled();
  },
);

test.each([[], ["--apply"]])("unported target Web rows stop before checkout", async (...flags) => {
  vi.mocked(verifyTargetWeb).mockImplementationOnce(() => {
    throw new Error("unported row");
  });
  await expect(runUpgradeBaseline(["--tag", "next", ...flags])).rejects.toThrow("unported row");
  expect(verifyTargetWeb).toHaveBeenCalledWith("candidate");
  expect(runCommand).not.toHaveBeenCalled();
  expect(writeJSON).not.toHaveBeenCalled();
});

test("short upgrade previews by default and requires an explicit apply", () => {
  expect(upgradeArgs(["0.4.0-rc.1"])).toEqual(["--tag", "dsh-v0.4.0-rc.1", "--dry-run"]);
  expect(upgradeArgs(["dsh-v0.4.0-rc.1", "--apply"])).toEqual([
    "--tag",
    "dsh-v0.4.0-rc.1",
    "--apply",
  ]);
  expect(() => upgradeArgs(["0.4.0", "--aply"])).toThrow("usage: vp run upgrade");
  expect(() => upgradeArgs([])).toThrow("usage: vp run upgrade");
});

test.each([
  ["--tag", "next", "--dry-rnu"],
  ["--tag=next", "--apply", "--dry-run"],
  ["--tag=next", "--apply", "--apply"],
  ["--tag", "next", "--tag=other"],
  ["--tag", "next", "--version", "--dry-run"],
  ["--tag", "next", "--version="],
  ["--tag=next", "extra"],
  ["--tag", "next", "--offline", "--prefer-offline"],
  ["--tag", "next", "--skip-build", "--pack-only"],
  ["--tag", "next", "--dry-run", "--dry-run"],
  ["--tag", "different", "--skip-checkout"],
])("invalid advanced arguments stop before any migration: %j", async (...args) => {
  await expect(runUpgradeBaseline(args)).rejects.toThrow("upgrade-baseline:");
  expect(runCommand).not.toHaveBeenCalled();
  expect(runPrepareUpstream).not.toHaveBeenCalled();
  expect(runOverlays).not.toHaveBeenCalled();
  expect(writeJSON).not.toHaveBeenCalled();
});

test.each([["--dry-run"], ["--apply"]])(
  "invalid workspace versions block checkout and writes (%s)",
  async (...flags) => {
    vi.mocked(versionPlan).mockImplementation(() => {
      throw new Error("Invalid pnpm workspace patterns");
    });
    await expect(runUpgradeBaseline(["--tag", "next", ...flags])).rejects.toThrow(
      "Invalid pnpm workspace patterns",
    );
    expect(runCommand).not.toHaveBeenCalled();
    expect(runPrepareUpstream).not.toHaveBeenCalled();
    expect(writeJSON).not.toHaveBeenCalled();
  },
);

test.each([[], ["--dry-run"]])(
  "preview checks overlays without checkout or writing files",
  async (...flags) => {
    await runUpgradeBaseline(["--tag", "next", ...flags]);
    expect(syncCatalog).toHaveBeenCalledExactlyOnceWith("old", "candidate", false, new Map(), {});
    expect(runOverlays).toHaveBeenCalledExactlyOnceWith(
      ["--from", "old", "--tag", "candidate"],
      new Map(),
    );
    expect(runCommand).not.toHaveBeenCalled();
    expect(writeJSON).not.toHaveBeenCalled();
  },
);

test("formatter failure cannot hide catalog and overlay blockers", async () => {
  vi.mocked(syncCatalog).mockReturnValueOnce(6);
  vi.mocked(runOverlays).mockReturnValueOnce(1);
  vi.mocked(syncScripts).mockImplementationOnce(() => {
    throw new Error("formatter unavailable");
  });
  await expect(runUpgradeBaseline(["--tag", "next", "--dry-run"])).rejects.toThrow(
    /6 retired references, 1 overlay blockers[\s\S]*formatter unavailable/,
  );
  expect(runCommand).not.toHaveBeenCalled();
  expect(writeJSON).not.toHaveBeenCalled();
});

test("preview reports both retired references and blocked overlays before failing without writes", async () => {
  vi.mocked(syncCatalog).mockReturnValueOnce(6);
  vi.mocked(runOverlays).mockReturnValueOnce(1);
  await expect(runUpgradeBaseline(["--tag", "next", "--dry-run"])).rejects.toThrow(
    "6 retired references, 1 overlay blockers",
  );
  expect(syncScripts).toHaveBeenCalledWith(expect.anything(), "candidate", false);
  expect(runCommand).not.toHaveBeenCalled();
  expect(writeJSON).not.toHaveBeenCalled();
});

test("install precedes strict overlay writes and unresolved imports prevent lock advancement", async () => {
  const pending = new Map([["group/pkg/tests/example.ts", new Set(["dep"])]]);
  vi.mocked(assertNoRetiredConsumers).mockReturnValue(pending);
  let installed = false;
  vi.mocked(runCommand).mockImplementation((cmd, args) => {
    if (cmd === "vp" && args[0] === "install") installed = true;
    if (cmd === process.execPath && installed) throw new Error("missing after installation");
  });
  vi.mocked(runOverlays).mockImplementation((args, allowed) => {
    expect(args).not.toContain("--write");
    expect(allowed).toBe(pending);
    return 0;
  });
  await expect(runUpgradeBaseline(["--tag", "next", "--apply"])).rejects.toThrow(
    "missing after installation",
  );
  expect(installed).toBe(true);
  expect(runCommand).toHaveBeenLastCalledWith(
    process.execPath,
    [expect.any(String), "overlays", "--from", "old", "--tag", "candidate", "--write"],
    { cwd: "nonexistent-upgrade-fixture" },
  );
  expect(writeJSON).not.toHaveBeenCalled();
});

test("retired consumers stop upgrades before checkout or any writes", async () => {
  vi.mocked(assertNoRetiredConsumers).mockImplementation(() => {
    throw new Error("retired consumer");
  });
  await expect(runUpgradeBaseline(["--tag", "next", "--apply"])).rejects.toThrow(
    "retired consumer",
  );
  expect(runCommand).not.toHaveBeenCalled();
  expect(runOverlays).not.toHaveBeenCalled();
  expect(writeJSON).not.toHaveBeenCalled();
});

test.each(["overlay", "mirror"])(
  "%s conflicts stop apply before checkout and build",
  async (kind) => {
    if (kind === "overlay")
      vi.mocked(runOverlays).mockImplementation((args) => {
        if (args.includes("--check") || args.includes("--write")) throw new Error("local conflict");
      });
    else
      vi.mocked(syncScripts).mockImplementation(() => {
        throw new Error("local conflict");
      });
    await expect(runUpgradeBaseline(["--tag", "next", "--apply"])).rejects.toThrow(
      "local conflict",
    );
    expect(runCommand).not.toHaveBeenCalled();
    expect(runPrepareUpstream).not.toHaveBeenCalled();
    expect(runOverlays).not.toHaveBeenCalledWith(expect.arrayContaining(["--write"]));
    expect(writeJSON).not.toHaveBeenCalled();
  },
);

test.each([
  ["--tag", "dsh-v2.0.0"],
  ["--tag", "next", "--version=2.0.0"],
  ["--version", "2.0.0"],
  ["--tag", "dsh-v2.0.0", "--dry-run"],
  ["--version=2.0.0", "--dry-run"],
])("rejects mismatched release before checkout: %j", async (...args) => {
  await expect(runUpgradeBaseline(args)).rejects.toThrow("version mismatch");
  expect(runCommand).not.toHaveBeenCalled();
  expect(runPrepareUpstream).not.toHaveBeenCalled();
  expect(writeJSON).not.toHaveBeenCalled();
});

test("checkout version must match the preflight commit", async () => {
  release.checkout = "2.0.0";
  await expect(runUpgradeBaseline(["--tag", "next", "--apply"])).rejects.toThrow(
    "version mismatch",
  );
  expect(runPrepareUpstream).not.toHaveBeenCalled();
  expect(writeJSON).not.toHaveBeenCalled();
});

test("missing upstream artifacts stop the upgrade before rewriting manifests", async () => {
  release.commit = release.checkout = "2.0.0";
  archives.files = ["example-1.0.0.tgz"];
  await expect(runUpgradeBaseline(["--version", "2.0.0", "--apply"])).rejects.toThrow(
    "example-2.0.0.tgz",
  );
  expect(syncCatalog).not.toHaveBeenCalled();
  expect(runOverlays).not.toHaveBeenCalledWith(expect.arrayContaining(["--write"]));
  expect(writeJSON).not.toHaveBeenCalled();
});

test("same-version commit changes require fresh tarballs before overlay writes", async () => {
  archives.files = ["example-1.0.0.tgz"];
  await expect(runUpgradeBaseline(["--tag", "next", "--apply"])).rejects.toThrow(
    "example-1.0.0.tgz",
  );
  expect(runOverlays).not.toHaveBeenCalledWith(expect.arrayContaining(["--write"]));
  expect(writeJSON).not.toHaveBeenCalled();
});

test("post-migration stubs rebuild before checks and cannot replace the running upgrade CLI", async () => {
  vi.mocked(runCommand).mockImplementation((_, args) => {
    if (args.includes("stub")) throw new Error("stub failed");
  });
  await expect(
    runUpgradeBaseline(["--tag", "next", "--ignore-scripts", "--apply"]),
  ).rejects.toThrow("stub failed");
  const calls = vi.mocked(runCommand).mock.calls.map(([, args]) => args);
  expect(calls.at(-1)).toEqual([
    "run",
    "--no-cache",
    "--filter",
    "@eap/dsh-pack",
    "--filter",
    "./dsh-packages/**",
    "stub",
  ]);
  expect(calls.some((args) => args.includes("--write"))).toBe(true);
  expect(calls.some((args) => args.includes("check:fast"))).toBe(false);
  expect(writeJSON).not.toHaveBeenCalled();
});

test("failed validation never publishes candidate metadata", async () => {
  vi.mocked(runCommand).mockImplementation((_, args) => {
    if (args.includes("check:fast")) throw new Error("check failed");
  });
  await expect(runUpgradeBaseline(["--tag", "next", "--apply"])).rejects.toThrow("check failed");
  expect(syncCatalog).toHaveBeenCalledExactlyOnceWith("old", "candidate", true);
  expect(writeJSON).not.toHaveBeenCalled();
});

test("fast checks record an import, not product acceptance", async () => {
  await runUpgradeBaseline(["--tag", "next", "--apply"]);
  expect(runCommand).toHaveBeenCalledWith(
    "vp",
    ["install", "--no-frozen-lockfile", "--force"],
    expect.anything(),
  );
  expect(runCommand).toHaveBeenCalledWith(
    process.execPath,
    [expect.any(String), "overlays", "--from", "old", "--tag", "candidate", "--write"],
    { cwd: "nonexistent-upgrade-fixture" },
  );
  expect(writeJSON).toHaveBeenCalledExactlyOnceWith("lock", {
    importedCommit: "candidate",
    acceptedCommit: "old",
    validatedCommit: "old",
    status: "pending-review",
  });
});
