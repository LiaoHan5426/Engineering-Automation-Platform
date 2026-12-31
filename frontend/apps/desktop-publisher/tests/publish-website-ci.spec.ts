import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vite-plus/test";
import * as desktopCos from "@deepseek-ai/dsh-desktop-publisher/desktop-cos.ts";
import { answer, cosError, startCosLoopback } from "./cos-loopback.ts";
import { teo } from "tencentcloud-sdk-nodejs-teo";
import {
  publishWebsiteCi,
  websiteApproval,
} from "@deepseek-ai/dsh-desktop-publisher/publish-website-ci.ts";

vi.mock("node:timers/promises", () => ({ setTimeout: async () => {} }));
afterEach(() => vi.restoreAllMocks());

async function withWebsiteFixture(
  options: { edgeOneZoneId?: string },
  run: (f: {
    root: string;
    config: string;
    records: string;
    credentialsFile: string;
    route: Record<string, string>;
    manifest: {
      schemaVersion: number;
      source: Record<string, string | null>;
      files: Array<{ name: string; size: number; sha512: string }>;
    };
    approval: string;
    env: Record<string, string>;
  }) => Promise<void>,
) {
  const root = await mkdtemp(join(tmpdir(), "website-ci-"));
  try {
    const config = join(root, "packaging");
    const records = join(root, "upload-records", "website-99-mac-arm64");
    await mkdir(join(config, "publishing"), { recursive: true });
    await mkdir(join(root, "releases", "12", "1"), { recursive: true });
    await mkdir(records, { recursive: true });
    const credentialsFile = join(root, "credentials.json");
    await writeFile(
      credentialsFile,
      JSON.stringify({ secretId: "fixture-id", secretKey: "fixture-key" }),
    );
    await writeFile(
      join(config, "publishing", "production.json"),
      JSON.stringify({
        edgeOneZoneId: options.edgeOneZoneId,
        bucket: "production-123",
        origin: "https://download.deepseek.com",
        credentialsFile,
        githubApp: { clientId: "app", privateKeyFile: join(root, "app.pem") },
      }),
    );
    const route = {
      runId: "12",
      attempt: "1",
      commit: "a".repeat(40),
      sourceRef: "master",
      channel: "stable",
      runnerName: "mini",
      runnerLabel: "dsh-mini",
      target: "mac-arm64",
      preset: "production",
    };
    const manifest = {
      schemaVersion: 1,
      source: {
        repository: "owner/repo",
        runId: "12",
        attempt: "1",
        commit: route.commit,
        workflowCommit: route.commit,
        sourceRef: "master",
        channel: route.channel,
        runnerName: "mini",
        target: "mac-arm64",
        preset: "production",
        productVersion: "1.0.0",
        version: "1.0.0",
        testReleaseId: null,
        qualification: "notarized",
      },
      files: [
        {
          name: "deepseek-harness-1.0.0-mac-arm64.dmg",
          size: 1,
          sha512: createHash("sha512").update("x").digest("base64"),
        },
      ],
    };
    await writeFile(join(root, "releases", "12", "1", "manifest.json"), JSON.stringify(manifest));
    const approval = websiteApproval(manifest, "production-123");
    await writeFile(join(records, "state.json"), JSON.stringify({ approval, upload: "uploaded" }));
    const env = {
      RUNNER_NAME: "mini",
      GITHUB_REPOSITORY: "owner/repo",
      GITHUB_RUN_ID: "99",
      GITHUB_RUN_ATTEMPT: "1",
      DSH_PACKAGING_CONFIG_DIR: config,
      DESKTOP_PUBLISH_ROUTE: JSON.stringify(route),
      DESKTOP_WEBSITE_APPROVAL: approval,
      DOWNLOAD_PROD_EO_ZONE_ID: "zone-ignored",
      GITHUB_OUTPUT: join(root, "output"),
    };
    await run({ root, config, records, credentialsFile, route, manifest, approval, env });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

it("requires edgeOneZoneId in publishing/production.json for missing-zone", async () => {
  await withWebsiteFixture({}, async ({ credentialsFile, env }) => {
    await rm(credentialsFile);
    for (const mode of ["upload", "purge"] as const) {
      await expect(
        publishWebsiteCi(mode, { ...env, DOWNLOAD_PROD_EO_ZONE_ID: "zone-legacy" }),
      ).rejects.toThrow("edgeOneZoneId in publishing/production.json");
    }
  });
});

it("refuses metadata-retry when recorded upload no longer matches", async () => {
  await withWebsiteFixture(
    { edgeOneZoneId: "zone-fixture" },
    async ({ root, records, manifest, approval, env }) => {
      await writeFile(
        join(records, "state.json"),
        JSON.stringify({ approval, upload: "upload-intent", uploadConfirmed: true }),
      );
      await writeFile(join(root, "releases", "12", "1", manifest.files[0]!.name), "x");
      const server = await startCosLoopback(async (request, response) => {
        if (request.method === "PUT") {
          answer(response);
          return;
        }
        answer(response, 200, "y", {
          "content-disposition": `attachment; filename="${manifest.files[0]!.name}"`,
        });
      });
      const original = desktopCos.createDesktopCos;
      vi.spyOn(desktopCos, "createDesktopCos").mockImplementation((credentials) => {
        const client = original(credentials);
        server.redirect(client);
        return client;
      });
      try {
        await expect(publishWebsiteCi("upload", env)).rejects.toThrow(
          "recorded upload no longer matches",
        );
        expect(server.requests.map((request) => request.method)).toEqual(["GET"]);
      } finally {
        await server.close();
      }
    },
  );
});

it("refuses upload when approved build or destination changed", async () => {
  await withWebsiteFixture({ edgeOneZoneId: "zone-fixture" }, async ({ root, manifest, env }) => {
    await writeFile(join(root, "releases", "12", "1", manifest.files[0]!.name), "x");
    const server = await startCosLoopback(async (_request, response) => {
      answer(response, 404, cosError("NoSuchKey"));
    });
    const original = desktopCos.createDesktopCos;
    vi.spyOn(desktopCos, "createDesktopCos").mockImplementation((credentials) => {
      const client = original(credentials);
      server.redirect(client);
      return client;
    });
    try {
      await expect(
        publishWebsiteCi("upload", { ...env, DESKTOP_WEBSITE_APPROVAL: "changed" }),
      ).rejects.toThrow("approved build or destination changed");
      expect(server.requests).toHaveLength(0);
    } finally {
      await server.close();
    }
  });
});

it.each(["upload", "put", "uploaded", "metadata", "stable"] as const)(
  "preserves upload confirmation and recovery for %s",
  async (scenario) => {
    await withWebsiteFixture(
      { edgeOneZoneId: "zone-fixture" },
      async ({ root, records, manifest, approval, env }) => {
        if (scenario === "metadata") {
          await writeFile(
            join(records, "state.json"),
            JSON.stringify({
              approval,
              upload: "uploaded",
              purgeAttempt: "1",
              purge: {
                zoneId: "zone-fixture",
                publicUrl: "https://download.deepseek.com/desktop/dsh-latest-macos-arm64.dmg",
                submittedAt: "2026-10-30T00:00:00.000Z",
                jobId: "old-job",
                status: "success",
              },
            }),
          );
        }
        await writeFile(join(root, "releases", "12", "1", manifest.files[0]!.name), "x");
        if (scenario === "upload" || scenario === "put") await rm(join(records, "state.json"));
        let stored = scenario !== "put";
        let headerStored = scenario !== "metadata";
        const putAssertions: Array<{
          body: string;
          disposition: string | string[] | undefined;
          state: unknown;
        }> = [];
        const server = await startCosLoopback(async (request, response) => {
          if (request.method === "PUT") {
            const state: unknown = JSON.parse(await readFile(join(records, "state.json"), "utf8"));
            putAssertions.push({
              body: request.body.toString(),
              disposition: request.headers["content-disposition"],
              state,
            });
            stored = true;
            headerStored = true;
            answer(response);
            return;
          }
          if (!stored) answer(response, 404, cosError("NoSuchKey"));
          else
            answer(
              response,
              200,
              "x",
              headerStored
                ? { "content-disposition": `attachment; filename="${manifest.files[0]!.name}"` }
                : {},
            );
        });
        const original = desktopCos.createDesktopCos;
        vi.spyOn(desktopCos, "createDesktopCos").mockImplementation((credentials) => {
          const client = original(credentials);
          server.redirect(client);
          return client;
        });
        try {
          const output = vi.spyOn(process.stdout, "write").mockReturnValue(true);
          await publishWebsiteCi("upload", env);
          expect(output.mock.calls.map((call) => String(call[0])).join("")).toContain(
            scenario === "put" || scenario === "metadata"
              ? "Website installer uploaded:"
              : "identical remote bytes and download filename confirmed; skipped",
          );
          expect(server.requests[0]!.path).toBe("/desktop/dsh-latest-macos-arm64.dmg");
          expect(server.requests.map((request) => request.method)).toEqual(
            scenario === "put" || scenario === "metadata" ? ["GET", "PUT", "GET"] : ["GET"],
          );
          expect(putAssertions).toHaveLength(scenario === "put" || scenario === "metadata" ? 1 : 0);
          for (const put of putAssertions) {
            expect(put.body).toBe("x");
            expect(put.disposition).toBe(`attachment; filename="${manifest.files[0]!.name}"`);
            const state = put.state as Record<string, unknown>;
            expect(state.upload).toBe("upload-intent");
            expect(state.uploadConfirmed).toBe(scenario === "metadata");
            expect("purge" in state).toBe(false);
            expect("purgeAttempt" in state).toBe(false);
          }
          expect(JSON.parse(await readFile(join(records, "state.json"), "utf8"))).toMatchObject({
            approval,
            upload: "uploaded",
          });
          expect(await readFile(env.GITHUB_OUTPUT, "utf8")).toContain(`record=${records}`);
        } finally {
          await server.close();
        }
      },
    );
  },
);

it("submits fresh purge after metadata upload overwrite", async () => {
  await withWebsiteFixture(
    { edgeOneZoneId: "zone-fixture" },
    async ({ root, records, manifest, approval, env }) => {
      await writeFile(
        join(records, "state.json"),
        JSON.stringify({
          approval,
          upload: "uploaded",
          purgeAttempt: "1",
          purge: {
            zoneId: "zone-fixture",
            publicUrl: "https://download.deepseek.com/desktop/dsh-latest-macos-arm64.dmg",
            submittedAt: "2026-10-30T00:00:00.000Z",
            jobId: "old-job",
            status: "success",
          },
        }),
      );
      await writeFile(join(root, "releases", "12", "1", manifest.files[0]!.name), "x");
      let headerStored = false;
      const server = await startCosLoopback(async (request, response) => {
        if (request.method === "PUT") {
          headerStored = true;
          answer(response);
          return;
        }
        answer(
          response,
          200,
          "x",
          headerStored
            ? { "content-disposition": `attachment; filename="${manifest.files[0]!.name}"` }
            : {},
        );
      });
      const original = desktopCos.createDesktopCos;
      vi.spyOn(desktopCos, "createDesktopCos").mockImplementation((credentials) => {
        const client = original(credentials);
        server.redirect(client);
        return client;
      });
      try {
        await publishWebsiteCi("upload", env);
        const submit = vi
          .spyOn(teo.v20220901.Client.prototype, "CreatePurgeTask")
          .mockResolvedValue({ JobId: "new-job" });
        vi.spyOn(teo.v20220901.Client.prototype, "DescribePurgeTasks").mockRejectedValue(
          new Error("unavailable"),
        );
        await publishWebsiteCi("purge", env);
        expect(submit).toHaveBeenCalledOnce();
        expect(submit.mock.calls[0]?.[0]).toMatchObject({ ZoneId: "zone-fixture" });
        expect(JSON.parse(await readFile(join(records, "state.json"), "utf8"))).toMatchObject({
          purge: { jobId: "new-job" },
        });
      } finally {
        await server.close();
      }
    },
  );
});

it.each(["incomplete", "wrong-journal"] as const)(
  "refuses purge for %s journal state",
  async (scenario) => {
    await withWebsiteFixture(
      { edgeOneZoneId: "zone-fixture" },
      async ({ records, approval, env }) => {
        const submit = vi
          .spyOn(teo.v20220901.Client.prototype, "CreatePurgeTask")
          .mockResolvedValue({ JobId: "job-1" });
        await writeFile(
          join(records, "state.json"),
          JSON.stringify({
            approval: scenario === "wrong-journal" ? "other" : approval,
            upload: "upload-intent",
          }),
        );
        const query = vi.spyOn(teo.v20220901.Client.prototype, "DescribePurgeTasks");
        await expect(publishWebsiteCi("purge", env)).rejects.toThrow(
          scenario === "incomplete"
            ? "upload completion is not confirmed"
            : "journal belongs to another approved build",
        );
        expect(submit).not.toHaveBeenCalled();
        expect(query).not.toHaveBeenCalled();
      },
    );
  },
);

it.each(["accepted", "unconfirmed"] as const)(
  "preserves purge recovery and summary for %s",
  async (scenario) => {
    await withWebsiteFixture(
      { edgeOneZoneId: "zone-fixture" },
      async ({ root, config, records, route, approval }) => {
        const submit = vi
          .spyOn(teo.v20220901.Client.prototype, "CreatePurgeTask")
          .mockResolvedValue({ JobId: "job-1" });
        const query = vi
          .spyOn(teo.v20220901.Client.prototype, "DescribePurgeTasks")
          .mockRejectedValue(new Error("fixture-key"));
        if (scenario === "unconfirmed") submit.mockRejectedValue(new Error("lost response"));
        const output = vi.spyOn(process.stdout, "write").mockReturnValue(true);
        vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-10-30T00:00:00.000Z"));
        const summary = join(root, "summary.md");
        await publishWebsiteCi("purge", {
          RUNNER_NAME: "mini",
          GITHUB_REPOSITORY: "owner/repo",
          GITHUB_RUN_ID: "99",
          GITHUB_RUN_ATTEMPT: "1",
          DSH_PACKAGING_CONFIG_DIR: config,
          DESKTOP_PUBLISH_ROUTE: JSON.stringify(route),
          DESKTOP_WEBSITE_APPROVAL: approval,
          GITHUB_STEP_SUMMARY: summary,
        });
        expect(submit).toHaveBeenCalledOnce();
        expect(submit.mock.calls[0]?.[0]).toMatchObject({ ZoneId: "zone-fixture" });
        expect(query).toHaveBeenCalledTimes(2);
        expect(output.mock.calls.map((call) => String(call[0])).join("")).toContain(
          "::warning title=官网缓存刷新结果未确认::",
        );
        expect(JSON.parse(await readFile(join(records, "state.json"), "utf8"))).toMatchObject({
          upload: "uploaded",
          purge: { status: "unknown" },
        });
        await expect(await readFile(summary, "utf8")).toMatchFileSnapshot(
          `./expected/website-purge-${scenario}.md`,
        );
        expect(await readFile(summary, "utf8")).not.toContain("fixture-key");
      },
    );
  },
);
