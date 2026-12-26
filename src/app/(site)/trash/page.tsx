import Link from "next/link";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/PageList";
import { RestorePageButton } from "@/components/PageDeletion";
import { getDeletedPages } from "@/lib/data";
import { formatDateTime } from "@/lib/format";
import { pageHref } from "@/lib/slug";

export const metadata = { title: "Кошик" };

export default function TrashPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">🗑 Кошик</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Видалені статті. Їхня історія збережена; будь-яку можна відновити разом з усіма версіями.
        </p>
      </div>
      <Suspense fallback={<ListSkeleton />}>
        <Trash />
      </Suspense>
    </div>
  );
}

async function Trash() {
  const list = await getDeletedPages();
  if (!list.length) return <p className="text-zinc-500">Кошик порожній.</p>;
  return (
    <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
      {list.map((page) => (
        <li key={page.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <div className="min-w-0 flex-1">
            <Link href={pageHref(page.slug)} className="font-medium text-blue-600 hover:underline dark:text-blue-400">
              {page.title}
            </Link>
            <p className="text-sm text-zinc-500">
              Видалено {formatDateTime(page.deletedAt!)}
              {page.deleterUsername ? (
                <>
                  {" "}
                  користувачем{" "}
                  <Link href={`/users/${page.deleterUsername}`} className="hover:underline">
                    {page.deleterName}
                  </Link>
                </>
              ) : (
                " (користувача видалено)"
              )}
              {page.deleteReason && <> · «{page.deleteReason}»</>}
              {" · "}
              <Link href={`${pageHref(page.slug)}/history`} className="hover:underline">
                історія
              </Link>
            </p>
          </div>
          <RestorePageButton pageId={page.id} />
        </li>
      ))}
    </ul>
  );
}
