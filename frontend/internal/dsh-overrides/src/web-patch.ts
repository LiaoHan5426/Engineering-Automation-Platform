import { parseDocument } from "yaml";
import ts from "typescript";

export const clientScript = /(?<!\.d)\.[cm]?[jt]sx?$/;

const runtime = (node: ts.Node | undefined) =>
  !!node &&
  ts.isStringLiteralLike(node) &&
  /^(?:react(?:-dom)?|@deepseek-ai\/dsh-client-ui-react)(?:\/|$)/.test(node.text);
function visit(node: ts.Node): boolean {
  if (ts.isJsxElement(node) || ts.isJsxFragment(node) || ts.isJsxSelfClosingElement(node))
    return true;
  if (ts.isImportDeclaration(node)) {
    const clause = node.importClause;
    const bindings = clause?.namedBindings;
    if (
      clause?.isTypeOnly ||
      (!clause?.name &&
        bindings &&
        ts.isNamedImports(bindings) &&
        bindings.elements.length &&
        bindings.elements.every((e) => e.isTypeOnly))
    )
      return false;
    return runtime(node.moduleSpecifier);
  }
  if (ts.isExportDeclaration(node)) return !node.isTypeOnly && runtime(node.moduleSpecifier);
  if (
    ts.isCallExpression(node) &&
    (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
      (ts.isIdentifier(node.expression) && node.expression.text === "require")) &&
    runtime(node.arguments[0])
  )
    return true;
  return ts.forEachChild(node, visit) ?? false;
}

/** Treat JSX as requiring review, but not Vue render functions in .tsx files. */
export function usesReactRuntime(path: string, source: string) {
  if (!clientScript.test(path) || (!path.endsWith("x") && !source.includes("react"))) return false;
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest);
  return visit(file);
}

export interface WebPatchData {
  ids: Set<string>;
  disabled: Set<string>;
  inserted: { id: string; name: string }[];
}

function collectInsertRow(row: unknown, out: WebPatchData): void {
  const item = row as { id?: unknown; name?: unknown; group?: unknown; config?: unknown } | null;
  if (typeof item?.id !== "string" || !item.id || typeof item.name !== "string" || !item.name)
    throw new Error("Invalid Web insert row");
  out.ids.add(item.id);
  out.inserted.push({ id: item.id, name: item.name });
  if (item.group === true && Array.isArray(item.config)) {
    for (const child of item.config) collectInsertRow(child, out);
  }
}

/** Read only Cordis operations, never plugin configuration or executable tags. */
export function webPatch(text: string): WebPatchData {
  const doc = parseDocument(text, {
    customTags: [
      {
        tag: "tag:yaml.org,2002:js",
        resolve: (value: string) => value,
      },
    ],
  });
  if (doc.errors.length) throw new Error("Invalid Web patch YAML");
  const operations: unknown = doc.toJS();
  if (!Array.isArray(operations)) throw new Error("Expected Web patch operations");
  const out: WebPatchData = { ids: new Set<string>(), disabled: new Set<string>(), inserted: [] };
  for (const op of operations) {
    if (op?.insert !== undefined) {
      if (!Array.isArray(op.insert)) throw new Error("Invalid Web insert list");
      for (const row of op.insert) collectInsertRow(row, out);
    } else {
      if (typeof op?.id !== "string" || !op.id) throw new Error("Invalid Web patch row");
      out.ids.add(op.id);
      if (op.disabled === true) out.disabled.add(op.id);
      if (op.disabled === false) out.disabled.delete(op.id);
    }
  }
  return out;
}

/** Merge multiple Cordis patch YAML documents (e.g. cordis.patch.yml, cua.patch.yml, presets/*.patch.yml). */
export function mergeWebPatches(texts: readonly string[]): WebPatchData {
  const merged: WebPatchData = {
    ids: new Set<string>(),
    disabled: new Set<string>(),
    inserted: [],
  };
  for (const text of texts) {
    const part = webPatch(text);
    for (const id of part.ids) merged.ids.add(id);
    for (const id of part.disabled) merged.disabled.add(id);
    merged.inserted.push(...part.inserted);
  }
  return merged;
}
