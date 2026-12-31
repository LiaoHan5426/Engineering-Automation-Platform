import ts from "typescript";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readJSON } from "@eap/node-utils";
import { inventory } from "./catalog-delta.ts";
import { FRONTEND_ROOT, HARNESS_DIR, UPSTREAM_LOCK } from "./paths.ts";
import { migrationPath, reviewBase } from "./policy.ts";

type Row = { name: string; directory: string };
export function pruneAliases(text: string, before: Row[], after: Row[]) {
  const retired = before.filter(
    (row) => !after.some((p) => p.name === row.name || p.directory === row.directory),
  );
  const live = new Set(after.map((row) => row.name));
  const keys: string[] = [];
  const file = ts.createSourceFile(
    "base.json",
    text,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JSON,
  );
  if (ts.parseConfigFileTextToJson("base.json", text).error)
    throw new Error("Invalid compiler configuration");
  const spans: { start: number; end: number }[] = [];
  function visit(node: ts.Node) {
    if (
      ts.isPropertyAssignment(node) &&
      ts.isStringLiteral(node.name) &&
      node.name.text === "paths" &&
      ts.isObjectLiteralExpression(node.initializer)
    ) {
      const owner = node.parent.parent;
      if (
        !ts.isPropertyAssignment(owner) ||
        owner.name.getText(file) !== '"compilerOptions"' ||
        !ts.isExpressionStatement(owner.parent.parent)
      )
        return;
      for (const prop of node.initializer.properties) {
        if (
          !ts.isPropertyAssignment(prop) ||
          !ts.isStringLiteral(prop.name) ||
          !ts.isArrayLiteralExpression(prop.initializer)
        )
          continue;
        const key = prop.name.text;
        const name = key.split("/", 2).join("/");
        const row = retired.find((p) => name === p.name || name === p.name + "-vue");
        if (!row || live.has(name)) continue;
        const [target] = prop.initializer.elements;
        if (prop.initializer.elements.length !== 1 || !target || !ts.isStringLiteral(target))
          continue;
        if (
          !["packages", "dsh-packages"].some(
            (root) =>
              target.text.startsWith(`./${root}/${row.directory}/src/`) ||
              target.text === `./${root}/${row.directory}/src`,
          ) ||
          target.text.includes("..")
        )
          continue;
        const start = text.lastIndexOf("\n", prop.getStart(file)) + 1;
        const end = text.indexOf("\n", prop.end) + 1;
        if (
          !end ||
          !/^\s*$/.test(text.slice(start, prop.getStart(file))) ||
          !/^,?\s*$/.test(text.slice(prop.end, end)) ||
          /\/\*|\/\//.test(prop.getText(file).replace(/"(?:\\.|[^"\\])*"/g, ""))
        )
          continue;
        spans.push({ start, end });
        keys.push(key);
      }
    } else ts.forEachChild(node, visit);
  }
  visit(file);
  for (const { start, end } of spans.toReversed()) text = text.slice(0, start) + text.slice(end);
  if (ts.parseConfigFileTextToJson("base.json", text).error) throw new Error("Invalid alias edit");
  return { keys, text };
}

const safePath = () =>
  join(
    FRONTEND_ROOT,
    migrationPath(FRONTEND_ROOT, { migrationManifest: "internal/tsconfig/base.json" }),
  );

export function runAliases(args: string[]) {
  const [target, flag, confirmation] = args;
  if (!target || !(args.length === 1 || (args.length === 3 && flag === "--apply" && confirmation)))
    throw new Error("aliases <target> [--apply <digest>]");
  const from = reviewBase(
    readJSON<{ importedCommit: string; acceptedCommit?: string }>(UPSTREAM_LOCK),
  );
  const to = execFileSync(
    "git",
    ["rev-parse", "--verify", "--end-of-options", `${target}^{commit}`],
    { cwd: HARNESS_DIR, encoding: "utf8" },
  ).trim();
  const original = readFileSync(safePath(), "utf8");
  const plan = pruneAliases(original, inventory(from), inventory(to));
  const digest = createHash("sha256")
    .update(JSON.stringify([from, to, original, plan.text]))
    .digest("hex");
  for (const key of plan.keys) process.stdout.write(`retired alias: ${key}\n`);
  if (confirmation) {
    if (confirmation !== digest || readFileSync(safePath(), "utf8") !== original)
      throw new Error("Alias plan changed; review again");
    if (plan.keys.length) writeFileSync(safePath(), plan.text);
  } else if (plan.keys.length)
    process.stdout.write(`Review ${plan.keys.length} aliases; confirmation: ${digest}\n`);
}
