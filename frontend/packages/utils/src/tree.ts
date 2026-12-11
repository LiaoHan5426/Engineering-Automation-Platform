export interface TreeNode {
  children?: this[];
  [key: string]: unknown;
}

export function traverseTreeValues<T extends TreeNode, R>(
  tree: T[],
  map: (node: T) => R,
  childrenKey: keyof T = "children",
): R[] {
  const result: R[] = [];
  for (const node of tree) {
    result.push(map(node));
    const children = node[childrenKey];
    if (Array.isArray(children) && children.length > 0) {
      result.push(...traverseTreeValues(children as T[], map, childrenKey));
    }
  }
  return result;
}

export function filterTree<T extends TreeNode>(
  tree: T[],
  predicate: (node: T) => boolean,
  childrenKey: keyof T = "children",
): T[] {
  const result: T[] = [];
  for (const node of tree) {
    const children = node[childrenKey];
    const filteredChildren = Array.isArray(children)
      ? filterTree(children as T[], predicate, childrenKey)
      : undefined;
    if (predicate(node) || (filteredChildren && filteredChildren.length > 0)) {
      result.push({
        ...node,
        ...(filteredChildren !== undefined ? { [childrenKey]: filteredChildren } : {}),
      });
    }
  }
  return result;
}
