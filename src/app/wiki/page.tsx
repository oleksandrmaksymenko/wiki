import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { ListSkeleton, PageList } from "@/components/PageList";
import { getFolderContents, getRecentPages } from "@/lib/data";

export const metadata = { title: "Статті" };

export default function WikiIndex({ searchParams }: PageProps<"/wiki">) {
  return (
    <Suspense fallback={<ListSkeleton rows={8} />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: Pick<PageProps<"/wiki">, "searchParams">) {
  const folderId = Number((await searchParams).folder);
  if (Number.isInteger(folderId) && folderId > 0) return <FolderView id={folderId} />;

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">Нещодавні зміни</h1>
      <p className="text-zinc-500">Оберіть статтю чи папку ліворуч або перегляньте останні оновлення.</p>
      <PageList items={await getRecentPages(50)} empty="Статей ще немає." />
    </div>
  );
}

async function FolderView({ id }: { id: number }) {
  const data = await getFolderContents(id);
  if (!data) notFound();
  const { folder, subfolders, items, path } = data;
  return (
    <div className="space-y-6">
      <title>{`${folder.name} · Wiki`}</title>
      <div>
        <Breadcrumbs path={path} current={folder.name} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl font-bold">📂 {folder.name}</h1>
          <Link
            href={`/wiki/new?folder=${folder.id}`}
            className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
          >
            + Стаття в цій папці
          </Link>
        </div>
      </div>
      {subfolders.length > 0 && (
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {subfolders.map((subfolder) => (
            <li key={subfolder.id}>
              <Link
                href={`/wiki?folder=${subfolder.id}`}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-3 font-medium hover:border-blue-400 dark:border-zinc-800 dark:bg-zinc-900"
              >
                📁 <span className="truncate">{subfolder.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <PageList items={items} empty={subfolders.length ? "У цій папці лише підпапки." : "Папка порожня."} />
    </div>
  );
}
