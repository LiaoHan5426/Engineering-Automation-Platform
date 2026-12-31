import { globSync, lstatSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

/** A moved package can leave a complete but obsolete lib directory behind. */
export function typertInputs(
  packages: string,
  localName: string,
  files: readonly string[],
): string {
  const name = localName.replace(/-vue$/, "");
  const matches = globSync("*/*/package.json", { cwd: packages })
    .map((file) => join(packages, file))
    .filter((file) => JSON.parse(readFileSync(file, "utf8")).name === name);
  const [manifest] = matches;
  if (!manifest) throw new Error(`No upstream package for ${name} under ${packages}`);
  if (matches.length > 1)
    throw new Error(`Ambiguous upstream package ${name}: ${matches.join(", ")}`);
  const lib = join(dirname(manifest), "lib");
  for (const file of files) {
    const input = join(lib, file);
    if (!lstatSync(input, { throwIfNoEntry: false })?.isFile())
      throw new Error(
        `Missing or invalid Typert input for ${name}: ${input}. Build the upstream workspace first.`,
      );
  }
  return lib;
}
