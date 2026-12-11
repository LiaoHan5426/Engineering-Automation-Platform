// @vitest-environment jsdom
import { describe, expect, it } from "vite-plus/test";
import {
  capitalizeFirstLetter,
  cloneDeep,
  cn,
  createStorage,
  deepMerge,
  filterTree,
  formatDateTime,
  formatErrorMessage,
  isEmpty,
  isHttpUrl,
  isNetworkError,
  isObject,
  isString,
  joinFolderPath,
  kebabToCamelCase,
  traverseTreeValues,
  uniqueByField,
} from "../index";

describe("@eap/utils", () => {
  it("persists and reads JSON values safely via StorageManager", () => {
    const store = createStorage("test-eap:", "local");
    expect(store.getItem("missing", { a: 1 })).toEqual({ a: 1 });

    store.setItem("prefs", { theme: "dark" });

    expect(store.getItem("prefs", { theme: "light" })).toEqual({ theme: "dark" });

    store.removeItem("prefs");
    expect(store.getItem("prefs", { theme: "light" })).toEqual({ theme: "light" });
  });

  it("joins folder paths preserving separator style", () => {
    expect(joinFolderPath("J:\\Code\\", "cabinet")).toBe("J:\\Code\\cabinet");
    expect(joinFolderPath("/workspace/", "cabinet")).toBe("/workspace/cabinet");
    expect(joinFolderPath("", "cabinet")).toBe("cabinet");
  });

  it("does not invoke arbitrary object stringification while detecting network errors", () => {
    const err = {
      toString: () => {
        throw new Error("must not stringify");
      },
    };
    expect(isNetworkError(err)).toBe(false);
    expect(isNetworkError("ECONNREFUSED")).toBe(true);
  });

  it("formats errors and detects network failures", () => {
    expect(formatErrorMessage(new Error("boom"))).toBe("boom");
    expect(formatErrorMessage({ code: "409", message: "busy" })).toBe("409 · busy");
    expect(isNetworkError(new TypeError("Failed to fetch"))).toBe(true);
    expect(isNetworkError(new Error("validation failed"))).toBe(false);
  });

  it("provides tree, date, and deduplication utilities", () => {
    const tree = [{ id: "1", name: "root", children: [{ id: "2", name: "target" }] }];
    expect(traverseTreeValues(tree, (n) => n.name)).toEqual(["root", "target"]);
    expect(filterTree(tree, (n) => n.name === "target")[0]?.children).toHaveLength(1);
    expect(uniqueByField([{ id: 1 }, { id: 1 }, { id: 2 }], "id")).toHaveLength(2);
    expect(formatDateTime(null)).toBe("-");
  });
});

describe("cn, inference, letter, merge", () => {
  it("merges tailwind classes with cn", () => {
    expect(cn("px-2 py-1", "px-4")).toBe("py-1 px-4");
  });

  it("checks inference helpers", () => {
    expect(isString("abc")).toBe(true);
    expect(isObject({ a: 1 })).toBe(true);
    expect(isObject([])).toBe(false);
    expect(isEmpty("")).toBe(true);
    expect(isEmpty({})).toBe(true);
    expect(isEmpty({ a: 1 })).toBe(false);
    expect(isHttpUrl("https://example.com")).toBe(true);
    expect(isHttpUrl("/local/path")).toBe(false);
  });

  it("formats letters and camelCase", () => {
    expect(capitalizeFirstLetter("hello")).toBe("Hello");
    expect(kebabToCamelCase("my-component-name")).toBe("myComponentName");
  });

  it("clones and deep-merges objects", () => {
    const base = { a: 1, nested: { x: 1, y: 2 } };
    const merged = deepMerge(base, { nested: { y: 9 } });
    expect(merged).toEqual({ a: 1, nested: { x: 1, y: 9 } });
    expect(base.nested.y).toBe(2);
    const cloned = cloneDeep(base);
    expect(cloned).toEqual(base);
    expect(cloned).not.toBe(base);
  });
});
