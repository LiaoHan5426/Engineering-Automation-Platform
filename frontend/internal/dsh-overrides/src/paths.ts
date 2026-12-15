import { resolveFrontendPaths } from "@eap/node-utils";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));

export const {
  frontendRoot: FRONTEND_ROOT,
  repoRoot: REPO_ROOT,
  harnessDir: HARNESS_DIR,
  harnessDistNpm: HARNESS_DIST_NPM,
  tarballsDir: TARBALLS_DIR,
  workspaceYaml: WORKSPACE_YAML,
  upstreamLock: UPSTREAM_LOCK,
  overridesManifest: OVERRIDES_MANIFEST,
} = resolveFrontendPaths(HERE);
