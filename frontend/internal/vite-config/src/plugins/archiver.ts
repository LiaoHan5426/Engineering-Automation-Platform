import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { zipSync } from "fflate";
import type { Plugin } from "vite-plus";

export interface ArchiverOptions {
  /** Archive filename without `.zip` extension. @default basename(outDir) */
  name?: string;
  /** Output directory where the `.zip` file is written. @default dirname(outDir) */
  outputDir?: string;
}

function collectFiles(
  rootDir: string,
  currentDir: string,
  files: Record<string, Uint8Array>,
): void {
  for (const entry of readdirSync(currentDir)) {
    const fullPath = join(currentDir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      collectFiles(rootDir, fullPath, files);
    } else if (stat.isFile()) {
      const relPath = relative(rootDir, fullPath).replaceAll("\\", "/");
      files[relPath] = new Uint8Array(readFileSync(fullPath));
    }
  }
}

/**
 * Packages the built output directory into a `.zip` archive after build completes.
 * Uses `fflate` from the workspace catalog (no native dependencies).
 */
export function viteArchiverPlugin(options: ArchiverOptions = {}): Plugin {
  let root = process.cwd();
  let outDir = "dist";

  return {
    name: "eap:archiver",
    apply: "build",
    configResolved(config) {
      root = config.root;
      outDir = config.build.outDir;
    },
    closeBundle() {
      const absOutDir = resolve(root, outDir);
      const files: Record<string, Uint8Array> = {};
      collectFiles(absOutDir, absOutDir, files);
      if (Object.keys(files).length === 0) return;

      const archiveName = options.name ?? basename(absOutDir);
      const targetDir = options.outputDir ? resolve(root, options.outputDir) : dirname(absOutDir);
      mkdirSync(targetDir, { recursive: true });
      const archivePath = join(targetDir, `${archiveName}.zip`);
      writeFileSync(archivePath, zipSync(files));
    },
  };
}
