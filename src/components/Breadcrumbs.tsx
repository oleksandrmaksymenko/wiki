import Link from "next/link";

export function Breadcrumbs({ path, current }: { path: { id: number; name: string }[]; current?: string }) {
  if (!path.length && !current) return null;
  return (
    <nav aria-label="Шлях" className="mb-2 flex flex-wrap items-center gap-1 text-sm text-zinc-500">
      <Link href="/wiki" className="hover:text-zinc-900 hover:underline dark:hover:text-zinc-100">Статті</Link>
      {path.map((folder) => (
        <span key={folder.id} className="flex items-center gap-1">
          <span aria-hidden>/</span>
          <Link href={`/wiki?folder=${folder.id}`} className="hover:text-zinc-900 hover:underline dark:hover:text-zinc-100">
            {folder.name}
          </Link>
        </span>
      ))}
      {current && (
        <span className="flex items-center gap-1">
          <span aria-hidden>/</span>
          <span className="text-zinc-900 dark:text-zinc-100">{current}</span>
        </span>
      )}
    </nav>
  );
}
