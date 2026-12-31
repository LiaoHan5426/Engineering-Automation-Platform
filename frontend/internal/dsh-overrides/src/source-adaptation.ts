import ts from "typescript";
export type SourceRules = Record<
  string,
  string | { addedImport: string } | { addedText: string } | { afterText: string }
>;
export function adaptSource(
  path: string,
  text: string,
  rules: SourceRules = {},
  side: "before" | "after",
) {
  for (const [original, rule] of Object.entries(rules)) {
    let replacement: string;
    if (typeof rule === "string") replacement = rule;
    else if (rule && typeof rule === "object" && "afterText" in rule) {
      // The upstream snippet existed on both sides; only the new port needs the fix.
      if (typeof rule.afterText !== "string" || Object.keys(rule).length !== 1)
        throw new Error(`Ambiguous adaptation: ${path}`);
      replacement = side === "before" ? original : rule.afterText;
    } else if (rule && typeof rule === "object" && "addedText" in rule) {
      if (
        !original ||
        typeof rule.addedText !== "string" ||
        Object.keys(rule).length !== 1 ||
        (side === "before" && text.includes(original))
      )
        throw new Error(`Ambiguous adaptation: ${path}`);
      if (side === "before") continue;
      replacement = rule.addedText;
    } else {
      const imports = ts
        .preProcessFile(text, true, true)
        .importedFiles.filter((f) => f.fileName === original);
      if (
        !original ||
        !rule?.addedImport ||
        typeof rule.addedImport !== "string" ||
        imports.length !== (side === "before" ? 0 : 1)
      )
        throw new Error(`Ambiguous adaptation: ${path}`);
      if (side === "before") continue;
      replacement = rule.addedImport;
    }
    if (!original || typeof replacement !== "string" || text.split(original).length !== 2)
      throw new Error(`Ambiguous adaptation: ${path}`);
    text = text.replace(original, () => replacement);
  }
  return text;
}
