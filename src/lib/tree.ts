export type FolderRow = { id: number; name: string; parentId: number | null };

const NO_CHILDREN: never[] = [];

export function flattenFolders(folders: FolderRow[]): (FolderRow & { depth: number })[] {
  const byParent = groupByParent(folders);
  const flat: (FolderRow & { depth: number })[] = [];
  function walk(parentId: number | null, depth: number) {
    for (const folder of byParent.get(parentId) ?? NO_CHILDREN) {
      flat.push({ ...folder, depth });
      walk(folder.id, depth + 1);
    }
  }
  walk(null, 0);
  return flat;
}

export function groupByParent<T extends { parentId: number | null }>(items: T[]) {
  const byParent = new Map<number | null, T[]>();
  for (const item of items) {
    const list = byParent.get(item.parentId);
    if (list) list.push(item);
    else byParent.set(item.parentId, [item]);
  }
  return byParent;
}

export function ancestorIds(folders: FolderRow[], folderId: number | null): Set<number> {
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const ancestors = new Set<number>();
  let current = folderId;
  while (current != null && !ancestors.has(current)) {
    ancestors.add(current);
    current = byId.get(current)?.parentId ?? null;
  }
  return ancestors;
}

export function descendantIds(folders: FolderRow[], folderId: number): Set<number> {
  const byParent = groupByParent(folders);
  const descendants = new Set<number>([folderId]);
  const stack = [folderId];
  while (stack.length) {
    for (const child of byParent.get(stack.pop()!) ?? NO_CHILDREN) {
      if (!descendants.has(child.id)) {
        descendants.add(child.id);
        stack.push(child.id);
      }
    }
  }
  return descendants;
}
