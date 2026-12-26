import Link from "next/link";
import { Suspense } from "react";
import { Markdown } from "@/components/Markdown";
import { PageTabs } from "@/components/PageTabs";
import { ListSkeleton } from "@/components/PageList";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { DeletePageButton, RestorePageButton } from "@/components/PageDeletion";
import { getFolderPath, getPage } from "@/lib/data";
import { formatDateTime } from "@/lib/format";
import { decodeParam } from "@/lib/slug";

export default function WikiPage({ params }: PageProps<"/wiki/[slug]">) {
  return (
    <Suspense fallback={<ListSkeleton rows={6} />}>
      <Article params={params} />
    </Suspense>
  );
}

async function Article({ params }: Pick<PageProps<"/wiki/[slug]">, "params">) {
  const slug = decodeParam((await params).slug);
  const row = await getPage(slug);

  if (!row) {
    return (
      <div className="space-y-4 py-12 text-center">
        <h1 className="text-2xl font-semibold">Статті «{slug}» ще немає</h1>
        <p className="text-zinc-500">Ви можете стати її автором.</p>
        <Link
          href={`/wiki/new?title=${encodeURIComponent(slug.replace(/-/g, " "))}`}
          className="inline-block rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700"
        >
          Створити статтю
        </Link>
      </div>
    );
  }

  const { page } = row;
  const path = await getFolderPath(page.folderId);
  return (
    <article className="space-y-6">
      <title>{`${page.title} · Wiki`}</title>
      <PageTabs
        slug={page.slug}
        active="read"
        deleted={Boolean(page.deletedAt)}
        actions={!page.deletedAt && <DeletePageButton pageId={page.id} title={page.title} isProtected={page.isProtected} />}
      />
      {page.deletedAt && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
        >
          <span className="flex-1">
            🗑 Статтю видалено {formatDateTime(page.deletedAt)}
            {row.deleterUsername && (
              <>
                {" "}
                користувачем{" "}
                <Link href={`/users/${row.deleterUsername}`} className="font-medium underline">
                  {row.deleterName}
                </Link>
              </>
            )}
            {page.deleteReason && <> · «{page.deleteReason}»</>}. Її немає в списку й пошуку.
          </span>
          <RestorePageButton pageId={page.id} />
        </div>
      )}
      <header className={page.deletedAt ? "opacity-60" : undefined}>
        <Breadcrumbs path={path} />
        <h1 className="text-4xl font-bold tracking-tight">{page.title}</h1>
        <p className="mt-2 text-sm text-zinc-500">
          {row.creatorUsername && (
            <>
              Автор: <Link href={`/users/${row.creatorUsername}`} className="hover:underline">{row.creatorName}</Link> ·{" "}
            </>
          )}
          Оновлено {formatDateTime(page.updatedAt)}
          {row.editorUsername && (
            <>
              {" "}
              користувачем <Link href={`/users/${row.editorUsername}`} className="hover:underline">{row.editorName}</Link>
            </>
          )}
        </p>
      </header>
      <div className={page.deletedAt ? "opacity-60" : undefined}>
        {page.content.trim() ? <Markdown>{page.content}</Markdown> : <p className="text-zinc-500">Стаття порожня.</p>}
      </div>
    </article>
  );
}
