import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Markdown } from "@/components/Markdown";
import { PageTabs } from "@/components/PageTabs";
import { getPage, getRevision } from "@/lib/data";
import { formatDateTime } from "@/lib/format";
import { decodeParam, pageHref } from "@/lib/slug";

export default function RevisionPage({ params }: PageProps<"/wiki/[slug]/history/[id]">) {
  return (
    <Suspense>
      <Revision params={params} />
    </Suspense>
  );
}

async function Revision({ params }: Pick<PageProps<"/wiki/[slug]/history/[id]">, "params">) {
  const { slug, id } = await params;
  const revId = Number(id);
  const row = await getPage(decodeParam(slug));
  if (!row || !Number.isInteger(revId)) notFound();
  const rev = await getRevision(row.page.id, revId);
  if (!rev) notFound();

  return (
    <article className="space-y-6">
      <title>{`${rev.revision.title} (версія) · Wiki`}</title>
      <PageTabs slug={row.page.slug} active="history" deleted={Boolean(row.page.deletedAt)} />
      <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
        Версія від {formatDateTime(rev.revision.createdAt)}
        {rev.username && (
          <>
            {" "}— <Link href={`/users/${rev.username}`} className="underline">{rev.displayName}</Link>
          </>
        )}
        {rev.revision.summary && <> · «{rev.revision.summary}»</>}.{" "}
        <Link href={pageHref(row.page.slug)} className="underline">Перейти до поточної версії</Link>
      </div>
      <h1 className="text-4xl font-bold tracking-tight">{rev.revision.title}</h1>
      <Markdown>{rev.revision.content}</Markdown>
    </article>
  );
}
