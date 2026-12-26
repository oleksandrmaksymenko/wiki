"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  createContext,
  use,
  useMemo,
  useState,
  useSyncExternalStore,
  useTransition,
  type ChangeEvent,
  type DragEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createFolder, deleteFolder, movePage, updateFolder, type FolderResult } from "@/lib/actions";
import { decodeParam, pageHref } from "@/lib/slug";
import { ancestorIds, descendantIds, flattenFolders, groupByParent, type FolderRow } from "@/lib/tree";

type PageRow = { slug: string; title: string; folderId: number | null };
type Editing = { kind: "new"; parentId: number | null } | { kind: "edit"; id: number } | null;
type DragData = { type: "page"; slug: string } | { type: "folder"; id: number };
type DropTarget = number | "root" | null;
type ParentOption = FolderRow & { depth: number };

const STORAGE_KEY = "wiki:folders-open";
const DRAG_MIME = "application/x-wiki-item";
const NO_FOLDERS: FolderRow[] = [];
const NO_PAGES: PageRow[] = [];
const ROW_BUTTON_CLASS =
  "rounded px-1 py-0.5 text-xs text-zinc-500 hover:bg-zinc-200 hover:text-zinc-900 dark:hover:bg-zinc-700 dark:hover:text-zinc-100";

const overrideListeners = new Set<() => void>();

function subscribeOverrides(listener: () => void) {
  overrideListeners.add(listener);
  window.addEventListener("storage", listener);
  return function unsubscribe() {
    overrideListeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function readOverrides() {
  return localStorage.getItem(STORAGE_KEY) ?? "{}";
}

function readServerOverrides() {
  return "{}";
}

function parseOverrides(json: string): Record<number, boolean> {
  try {
    return JSON.parse(json);
  } catch {
    return {};
  }
}

function writeOverrides(overrides: Record<number, boolean>) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(overrides));
  for (const listener of overrideListeners) listener();
}

function readDragData(event: DragEvent): DragData | null {
  try {
    return JSON.parse(event.dataTransfer.getData(DRAG_MIME));
  } catch {
    return null;
  }
}

function startDrag(event: DragEvent, data: DragData) {
  event.dataTransfer.setData(DRAG_MIME, JSON.stringify(data));
  event.dataTransfer.effectAllowed = "move";
}

type SidebarState = {
  folders: FolderRow[];
  pages: PageRow[];
  foldersByParent: Map<number | null, FolderRow[]>;
  pagesByFolder: Map<number | null, PageRow[]>;
  activeSlug: string | undefined;
  activeFolderParam: number | null;
  editing: Editing;
  setEditing: (editing: Editing) => void;
  dropTarget: DropTarget;
  setDropTarget: (target: DropTarget) => void;
  pending: boolean;
  isOpen: (folderId: number) => boolean;
  toggle: (folderId: number, open?: boolean) => void;
  run: (action: () => Promise<FolderResult>, onOk?: () => void) => void;
  dropOn: (event: DragEvent, target: number | null) => void;
};

const SidebarContext = createContext<SidebarState | null>(null);

function useSidebar() {
  const state = use(SidebarContext);
  if (!state) throw new Error("useSidebar outside WikiSidebar");
  return state;
}

export function WikiSidebar({ folders, pages }: { folders: FolderRow[]; pages: PageRow[] }) {
  const pathname = decodeParam(usePathname());
  const activeSlug = pathname.match(/^\/wiki\/([^/]+)/)?.[1];
  const activeFolderParam = useActiveFolderParam(pathname);

  const [filter, setFilter] = useState("");
  const [editing, setEditing] = useState<Editing>(null);
  const [error, setError] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget>(null);
  const [pending, startTransition] = useTransition();

  const overridesJson = useSyncExternalStore(subscribeOverrides, readOverrides, readServerOverrides);
  const overrides = useMemo(() => parseOverrides(overridesJson), [overridesJson]);

  const activeFolderId = activeSlug
    ? (pages.find((page) => page.slug === activeSlug)?.folderId ?? null)
    : activeFolderParam;
  const onPath = useMemo(() => ancestorIds(folders, activeFolderId), [folders, activeFolderId]);

  const foldersByParent = useMemo(() => groupByParent(folders), [folders]);
  const pagesByFolder = useMemo(() => {
    const byFolder = new Map<number | null, PageRow[]>();
    for (const page of pages) {
      const list = byFolder.get(page.folderId);
      if (list) list.push(page);
      else byFolder.set(page.folderId, [page]);
    }
    return byFolder;
  }, [pages]);

  function isOpen(folderId: number) {
    return overrides[folderId] ?? onPath.has(folderId);
  }

  function toggle(folderId: number, open = !isOpen(folderId)) {
    writeOverrides({ ...overrides, [folderId]: open });
  }

  function run(action: () => Promise<FolderResult>, onOk?: () => void) {
    setError(null);
    startTransition(async function runAction() {
      const result = await action();
      if (result?.error) setError(result.error);
      else onOk?.();
    });
  }

  function dropOn(event: DragEvent, target: number | null) {
    event.preventDefault();
    event.stopPropagation();
    setDropTarget(null);
    const data = readDragData(event);
    if (!data) return;
    function openTarget() {
      if (target != null) toggle(target, true);
    }
    if (data.type === "page") {
      const page = pages.find((candidate) => candidate.slug === data.slug);
      if (!page || page.folderId === target) return;
      run(function move() {
        return movePage({ slug: data.slug, folderId: target });
      }, openTarget);
      return;
    }
    const folder = folders.find((candidate) => candidate.id === data.id);
    if (!folder || folder.parentId === target) return;
    if (target != null && descendantIds(folders, folder.id).has(target)) {
      setError("Не можна перемістити папку саму в себе чи у вкладену папку");
      return;
    }
    run(function move() {
      return updateFolder({ id: folder.id, name: folder.name, parentId: target });
    }, openTarget);
  }

  const state: SidebarState = {
    folders,
    pages,
    foldersByParent,
    pagesByFolder,
    activeSlug,
    activeFolderParam,
    editing,
    setEditing,
    dropTarget,
    setDropTarget,
    pending,
    isOpen,
    toggle,
    run,
    dropOn,
  };

  function handleNewRootFolder() {
    setEditing({ kind: "new", parentId: null });
  }

  function handleFilterChange(event: ChangeEvent<HTMLInputElement>) {
    setFilter(event.target.value);
  }

  function handleDismissError() {
    setError(null);
  }

  function handleRootDragOver(event: DragEvent) {
    if (!event.dataTransfer.types.includes(DRAG_MIME)) return;
    event.preventDefault();
    setDropTarget("root");
  }

  function handleRootDragLeave(event: DragEvent) {
    if (!event.currentTarget.contains(event.relatedTarget as Node)) setDropTarget(null);
  }

  function handleRootDrop(event: DragEvent) {
    dropOn(event, null);
  }

  const query = filter.trim().toLowerCase();
  const matchingPages = query ? pages.filter((page) => page.title.toLowerCase().includes(query)) : NO_PAGES;

  return (
    <SidebarContext value={state}>
      <div className={`flex h-full flex-col gap-3 ${pending ? "opacity-70" : ""}`}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Статті <span className="font-normal">({pages.length})</span>
          </h2>
          <div className="flex gap-3 text-sm">
            <button type="button" onClick={handleNewRootFolder} className="text-blue-600 hover:underline dark:text-blue-400" title="Нова папка в корені">
              + Папка
            </button>
            <Link href="/wiki/new" className="text-blue-600 hover:underline dark:text-blue-400">
              + Стаття
            </Link>
          </div>
        </div>
        <input
          suppressHydrationWarning
          type="search"
          value={filter}
          onChange={handleFilterChange}
          placeholder="Фільтр…"
          aria-label="Фільтр статей"
          className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-900"
        />
        {error && (
          <p role="alert" className="flex items-start justify-between gap-2 rounded-md bg-red-50 px-2 py-1.5 text-xs text-red-700 dark:bg-red-950 dark:text-red-300">
            {error}
            <button type="button" onClick={handleDismissError} aria-label="Закрити">✕</button>
          </p>
        )}
        <nav
          onDragOver={handleRootDragOver}
          onDragLeave={handleRootDragLeave}
          onDrop={handleRootDrop}
          className={`-mx-2 min-h-24 flex-1 overflow-y-auto overscroll-contain rounded-md ${dropTarget === "root" ? "bg-blue-50 ring-2 ring-blue-300 dark:bg-blue-950" : ""}`}
          aria-label="Список статей"
        >
          {query ? (
            <ul className="space-y-0.5">
              {matchingPages.map((page) => (
                <PageItem key={page.slug} page={page} depth={-1} showPath />
              ))}
            </ul>
          ) : (
            <ul className="space-y-0.5">
              <FolderLevel parentId={null} depth={0} />
            </ul>
          )}
          {!pages.length && !folders.length && !editing && <p className="px-2 text-sm text-zinc-500">Статей ще немає</p>}
          {!query && (folders.length > 0 || pages.length > 0) && (
            <p className="px-2 pt-3 text-xs text-zinc-400">Перетягуйте статті й папки, щоб упорядкувати.</p>
          )}
          <Link href="/trash" className="mt-2 block rounded px-2 py-1 text-sm text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100">
            🗑 Кошик
          </Link>
        </nav>
      </div>
    </SidebarContext>
  );
}

function FolderLevel({ parentId, depth }: { parentId: number | null; depth: number }) {
  const { foldersByParent, pagesByFolder, editing } = useSidebar();
  const creatingHere = editing?.kind === "new" && editing.parentId === parentId;
  return (
    <>
      {creatingHere && <NewFolderRow parentId={parentId} depth={depth} />}
      {(foldersByParent.get(parentId) ?? NO_FOLDERS).map((folder) => (
        <FolderItem key={folder.id} folder={folder} depth={depth} />
      ))}
      {(pagesByFolder.get(parentId) ?? NO_PAGES).map((page) => (
        <PageItem key={page.slug} page={page} depth={depth} />
      ))}
    </>
  );
}

function NewFolderRow({ parentId, depth }: { parentId: number | null; depth: number }) {
  const { pending, setEditing, run } = useSidebar();

  function handleCancel() {
    setEditing(null);
  }

  function handleSave(name: string) {
    run(function create() {
      return createFolder({ name, parentId });
    }, handleCancel);
  }

  return (
    <li style={{ paddingLeft: `${depth * 14 + 8}px` }}>
      <FolderEditor pending={pending} onCancel={handleCancel} onSave={handleSave} />
    </li>
  );
}

function PageItem({ page, depth, showPath = false }: { page: PageRow; depth: number; showPath?: boolean }) {
  const { activeSlug, folders, setDropTarget } = useSidebar();
  const active = page.slug === activeSlug;
  const path = showPath ? folderPath(folders, page.folderId) : "";

  function handleDragStart(event: DragEvent) {
    startDrag(event, { type: "page", slug: page.slug });
  }

  function handleDragEnd() {
    setDropTarget(null);
  }

  return (
    <li>
      <Link
        href={pageHref(page.slug)}
        draggable
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        aria-current={active ? "page" : undefined}
        style={{ paddingLeft: `${depth * 14 + 26}px` }}
        className={`block truncate rounded-md py-1.5 pr-2 text-sm ${
          active
            ? "bg-blue-50 font-medium text-blue-700 dark:bg-blue-950 dark:text-blue-300"
            : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
        }`}
        title={page.title}
      >
        📄 {page.title}
        {path && <span className="block truncate text-xs font-normal text-zinc-400">{path}</span>}
      </Link>
    </li>
  );
}

function FolderItem({ folder, depth }: { folder: FolderRow; depth: number }) {
  const {
    folders,
    foldersByParent,
    pagesByFolder,
    activeFolderParam,
    editing,
    setEditing,
    dropTarget,
    setDropTarget,
    pending,
    isOpen,
    toggle,
    run,
    dropOn,
  } = useSidebar();
  const open = isOpen(folder.id);
  const count = (pagesByFolder.get(folder.id)?.length ?? 0) + (foldersByParent.get(folder.id)?.length ?? 0);
  const highlighted = dropTarget === folder.id;

  function handleCancelEdit() {
    setEditing(null);
  }

  function handleSaveEdit(name: string, parentId?: number | null) {
    run(function update() {
      return updateFolder({ id: folder.id, name, parentId: parentId ?? null });
    }, handleCancelEdit);
  }

  function handleToggle() {
    toggle(folder.id);
  }

  function handleOpen() {
    toggle(folder.id, true);
  }

  function handleNewSubfolder() {
    toggle(folder.id, true);
    setEditing({ kind: "new", parentId: folder.id });
  }

  function handleEdit() {
    setEditing({ kind: "edit", id: folder.id });
  }

  function handleDelete() {
    if (!confirm(`Видалити папку «${folder.name}»?\nСтатті та підпапки з неї перемістяться на рівень вище.`)) return;
    run(function remove() {
      return deleteFolder(folder.id);
    });
  }

  function handleDragStart(event: DragEvent) {
    startDrag(event, { type: "folder", id: folder.id });
  }

  function handleDragEnd() {
    setDropTarget(null);
  }

  function handleDragOver(event: DragEvent) {
    if (!event.dataTransfer.types.includes(DRAG_MIME)) return;
    event.preventDefault();
    event.stopPropagation();
    setDropTarget(folder.id);
  }

  function handleDragLeave(event: DragEvent) {
    if (!event.currentTarget.contains(event.relatedTarget as Node)) setDropTarget(null);
  }

  function handleDrop(event: DragEvent) {
    dropOn(event, folder.id);
  }

  if (editing?.kind === "edit" && editing.id === folder.id) {
    const blocked = descendantIds(folders, folder.id);
    const parentOptions = flattenFolders(folders).filter((option) => !blocked.has(option.id));
    return (
      <li style={{ paddingLeft: `${depth * 14 + 8}px` }}>
        <FolderEditor
          initialName={folder.name}
          initialParentId={folder.parentId}
          parentOptions={parentOptions}
          pending={pending}
          onCancel={handleCancelEdit}
          onSave={handleSaveEdit}
        />
      </li>
    );
  }

  return (
    <li onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDrop}>
      <div
        draggable
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        style={{ paddingLeft: `${depth * 14}px` }}
        className={`group flex items-center rounded-md text-sm ${
          highlighted
            ? "bg-blue-100 ring-2 ring-blue-400 dark:bg-blue-900"
            : activeFolderParam === folder.id
              ? "bg-zinc-100 dark:bg-zinc-800"
              : "hover:bg-zinc-100 dark:hover:bg-zinc-800"
        }`}
      >
        <button
          type="button"
          onClick={handleToggle}
          aria-expanded={open}
          aria-label={open ? `Згорнути «${folder.name}»` : `Розгорнути «${folder.name}»`}
          className="flex h-7 w-6 shrink-0 items-center justify-center text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
        >
          <span className={`inline-block text-[10px] transition-transform ${open ? "rotate-90" : ""}`}>▶</span>
        </button>
        <Link
          href={`/wiki?folder=${folder.id}`}
          onClick={handleOpen}
          className="min-w-0 flex-1 truncate py-1.5 font-medium text-zinc-800 dark:text-zinc-200"
          title={folder.name}
        >
          {open ? "📂" : "📁"} {folder.name}
          <span className="ml-1 text-xs font-normal text-zinc-400">{count || ""}</span>
        </Link>
        <span className="hidden shrink-0 group-focus-within:flex group-hover:flex [@media(hover:none)]:flex">
          <Link href={`/wiki/new?folder=${folder.id}`} title="Нова стаття в цій папці" aria-label="Нова стаття в цій папці" className={ROW_BUTTON_CLASS}>
            ＋📄
          </Link>
          <RowButton title="Нова підпапка" onClick={handleNewSubfolder}>＋📁</RowButton>
          <RowButton title="Перейменувати / перемістити" onClick={handleEdit}>✎</RowButton>
          <RowButton title="Видалити папку" onClick={handleDelete}>🗑</RowButton>
        </span>
      </div>
      {open && (
        <ul className="space-y-0.5">
          <FolderLevel parentId={folder.id} depth={depth + 1} />
        </ul>
      )}
    </li>
  );
}

function folderPath(folders: FolderRow[], folderId: number | null) {
  const names = new Map(folders.map((folder) => [folder.id, folder.name]));
  return Array.from(ancestorIds(folders, folderId))
    .reverse()
    .map((ancestorId) => names.get(ancestorId))
    .join(" / ");
}

function useActiveFolderParam(pathname: string): number | null {
  const value = Number(useSearchParams().get("folder"));
  return pathname === "/wiki" && Number.isInteger(value) && value > 0 ? value : null;
}

function RowButton({ title, onClick, children }: { title: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} title={title} aria-label={title} className={ROW_BUTTON_CLASS}>
      {children}
    </button>
  );
}

function FolderEditor({
  initialName = "",
  initialParentId,
  parentOptions,
  pending,
  onSave,
  onCancel,
}: {
  initialName?: string;
  initialParentId?: number | null;
  parentOptions?: ParentOption[];
  pending: boolean;
  onSave: (name: string, parentId?: number | null) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [parent, setParent] = useState(initialParentId == null ? "" : String(initialParentId));

  function save() {
    onSave(name, parent ? Number(parent) : null);
  }

  function handleNameChange(event: ChangeEvent<HTMLInputElement>) {
    setName(event.target.value);
  }

  function handleNameKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      save();
    }
    if (event.key === "Escape") onCancel();
  }

  function handleParentChange(event: ChangeEvent<HTMLSelectElement>) {
    setParent(event.target.value);
  }

  return (
    <div className="space-y-1.5 rounded-md border border-blue-300 bg-white p-2 dark:border-blue-800 dark:bg-zinc-900">
      <input
        suppressHydrationWarning
        autoFocus
        value={name}
        onChange={handleNameChange}
        onKeyDown={handleNameKeyDown}
        placeholder="Назва папки"
        aria-label="Назва папки"
        maxLength={100}
        className="w-full rounded border border-zinc-300 bg-transparent px-2 py-1 text-sm outline-none focus:border-blue-500 dark:border-zinc-700"
      />
      {parentOptions && (
        <select
          suppressHydrationWarning
          value={parent}
          onChange={handleParentChange}
          aria-label="Батьківська папка"
          className="w-full rounded border border-zinc-300 bg-transparent px-1 py-1 text-sm dark:border-zinc-700"
        >
          <option value="">— Корінь —</option>
          {parentOptions.map((option) => (
            <option key={option.id} value={option.id}>
              {"  ".repeat(option.depth)}
              {option.name}
            </option>
          ))}
        </select>
      )}
      <div className="flex justify-end gap-1.5 text-xs">
        <button type="button" onClick={onCancel} className="rounded px-2 py-1 hover:bg-zinc-100 dark:hover:bg-zinc-800">Скасувати</button>
        <button type="button" onClick={save} disabled={pending || !name.trim()} className="rounded bg-blue-600 px-2 py-1 font-medium text-white disabled:opacity-50">
          Зберегти
        </button>
      </div>
    </div>
  );
}
