import { Suspense } from "react";
import { PageForm } from "@/components/forms";
import { getFolderList } from "@/lib/data";
import { googleImportConfig } from "@/lib/googleAuth";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Нова стаття" };

export default function NewPage({ searchParams }: PageProps<"/wiki/new">) {
  return (
    <div className="space-y-6">
      <h1 className="text-sm font-medium uppercase tracking-wide text-zinc-500">Нова стаття</h1>
      <Suspense>
        <New searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function New({ searchParams }: Pick<PageProps<"/wiki/new">, "searchParams">) {
  const sp = await searchParams;
  const title = typeof sp.title === "string" ? sp.title : "";
  const folder = Number(sp.folder);
  const query = new URLSearchParams();
  if (title) query.set("title", title);
  if (sp.folder) query.set("folder", String(sp.folder));
  await requireUser(`/wiki/new${query.size ? `?${query}` : ""}`);
  const folders = await getFolderList();
  const initialFolderId = folders.some((candidate) => candidate.id === folder) ? folder : null;
  return <PageForm initialTitle={title} initialFolderId={initialFolderId} folders={folders} importConfig={googleImportConfig()} />;
}
