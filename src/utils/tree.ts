export interface TreeNode {
  children?: TreeNode[];
  [key: string]: unknown;
}
/** 查找任意深度节点的索引路径，替代原 Array.prototype 扩展。 */
export function findTreeIndex(tree: TreeNode[], predicate: (item: TreeNode) => boolean): number[] {
  for (let i = 0; i < tree.length; i++) {
    if (predicate(tree[i])) return [i];
    const child = findTreeIndex(tree[i].children || [], predicate);
    if (child[0] !== -1) return [i, ...child];
  }
  return [-1];
}
