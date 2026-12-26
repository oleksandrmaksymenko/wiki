import Link from "next/link";
import { formatDateTime } from "@/lib/format";
import { pageHref } from "@/lib/slug";

export function PageList({
  items,
  empty = "Поки що порожньо.",
}: {
  items: { slug: string; title: string; updatedAt?: Date; createdAt?: Date; editorName?: string | null; editorUsername?: string | null }[];
  empty?: string;
}) {
  if (!items.length) return <p className="text-zinc-500">{empty}</p>;
  return (
    <ul className="divide-y divide-zinc-200 overflow-hidden rounded-xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
      {items.map((item) => {
        const date = item.updatedAt ?? item.createdAt;
        return (
          <li key={item.slug} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3">
            <Link href={pageHref(item.slug)} className="font-medium text-blue-600 hover:underline dark:text-blue-400">
              {item.title}
            </Link>
            <span className="text-xs text-zinc-500">
              {item.editorUsername && (
                <>
                  <Link href={`/users/${item.editorUsername}`} className="hover:underline">{item.editorName}</Link>
                  {" · "}
                </>
              )}
              {date && formatDateTime(date)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2" aria-busy>
      {Array.from({ length: rows }, (_row, index) => (
        <div key={index} className="h-11 animate-pulse rounded-lg bg-zinc-200 dark:bg-zinc-800" />
      ))}
    </div>
  );
}
