import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { PageForm } from "@/components/forms";
import { PageTabs } from "@/components/PageTabs";
import { getFolderList, getPage } from "@/lib/data";
import { googleImportConfig } from "@/lib/googleAuth";
import { requireUser } from "@/lib/session";
import { decodeParam, pageHref } from "@/lib/slug";

export default function EditPage({ params }: PageProps<"/wiki/[slug]/edit">) {
  return (
    <Suspense>
      <Edit params={params} />
    </Suspense>
  );
}

async function Edit({ params }: Pick<PageProps<"/wiki/[slug]/edit">, "params">) {
  const slug = decodeParam((await params).slug);
  await requireUser(`${pageHref(slug)}/edit`);
  const [row, folders] = await Promise.all([getPage(slug), getFolderList()]);
  if (!row) notFound();
  const { page } = row;
  if (page.deletedAt) redirect(pageHref(page.slug));
  return (
    <div className="space-y-6">
      <title>{`Редагування: ${page.title} · Wiki`}</title>
      <PageTabs slug={page.slug} active="edit" />
      <PageForm key={page.updatedAt.getTime()} page={{
          id: page.id,
          title: page.title,
          content: page.content,
          folderId: page.folderId,
          googleFileId: page.googleFileId,
          googleFileKind: page.googleFileKind,
        }}
        folders={folders}
        importConfig={googleImportConfig()}
      />
    </div>
  );
}
