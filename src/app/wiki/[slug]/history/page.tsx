import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { ListSkeleton } from "@/components/PageList";
import { PageTabs } from "@/components/PageTabs";
import { getPage, getRevisions } from "@/lib/data";
import { formatDateTime } from "@/lib/format";
import { decodeParam, pageHref } from "@/lib/slug";

export default function HistoryPage({ params }: PageProps<"/wiki/[slug]/history">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <History params={params} />
    </Suspense>
  );
}

async function History({ params }: Pick<PageProps<"/wiki/[slug]/history">, "params">) {
  const row = await getPage(decodeParam((await params).slug));
  if (!row) notFound();
  const { page } = row;
  const revisions = await getRevisions(page.id);

  return (
    <div className="space-y-6">
      <title>{`Історія: ${page.title} · Wiki`}</title>
      <PageTabs slug={page.slug} active="history" deleted={Boolean(page.deletedAt)} />
      <h1 className="text-2xl font-bold">Історія змін «{page.title}»</h1>
      <ol className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
        {revisions.map((revision, index) => {
          const previous = revisions[index + 1];
          const delta = previous ? revision.length - previous.length : revision.length;
          const event = revision.action === "delete" || revision.action === "restore";
          return (
            <li
              key={revision.id}
              className={`flex flex-wrap items-center gap-3 px-4 py-3 text-sm ${
                revision.action === "delete" ? "bg-red-50 dark:bg-red-950/40" : revision.action === "restore" ? "bg-green-50 dark:bg-green-950/40" : ""
              }`}
            >
              {revision.action === "delete" && (
                <span className="rounded bg-red-100 px-1.5 py-0.5 text-xs font-medium text-red-700 dark:bg-red-900 dark:text-red-200">🗑 видалено</span>
              )}
              {revision.action === "restore" && (
                <span className="rounded bg-green-100 px-1.5 py-0.5 text-xs font-medium text-green-700 dark:bg-green-900 dark:text-green-200">↩ відновлено</span>
              )}
              <Link href={`${pageHref(page.slug)}/history/${revision.id}`} className="font-mono text-blue-600 hover:underline dark:text-blue-400">
                {formatDateTime(revision.createdAt)}
              </Link>
              {revision.username ? (
                <Link href={`/users/${revision.username}`} className="flex items-center gap-1.5 hover:underline">
                  <Avatar name={revision.displayName!} url={revision.avatarUrl} size={20} />
                  {revision.displayName}
                </Link>
              ) : (
                <span className="text-zinc-400">видалений користувач</span>
              )}
              {!event && <span className={`font-mono text-xs ${delta > 0 ? "text-green-600" : delta < 0 ? "text-red-600" : "text-zinc-400"}`}>
                ({delta > 0 ? "+" : ""}
                {delta})
              </span>}
              {revision.summary && <span className="italic text-zinc-500">{revision.summary}</span>}
              {index === 0 && !page.deletedAt && <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-xs dark:bg-zinc-800">поточна</span>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
