import Link from "next/link";
import { Suspense } from "react";
import { ListSkeleton, PageList } from "@/components/PageList";
import { searchPages } from "@/lib/data";

export const metadata = { title: "Пошук" };

export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">Пошук</h1>
      <Suspense fallback={<ListSkeleton />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Results({ searchParams }: Pick<PageProps<"/search">, "searchParams">) {
  const raw = (await searchParams).q;
  const query = (typeof raw === "string" ? raw : "").trim();
  return (
    <div className="space-y-6">
      <form className="flex max-w-lg gap-2">
        <input
          suppressHydrationWarning
          name="q"
          type="search"
          defaultValue={query}
          autoFocus
          placeholder="Назва або текст статті"
          className="flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-900"
        />
        <button className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700">Шукати</button>
      </form>
      {query && <SearchList query={query} />}
    </div>
  );
}

async function SearchList({ query }: { query: string }) {
  const items = await searchPages(query);
  return (
    <div className="space-y-3">
      <p className="text-sm text-zinc-500">Знайдено: {items.length}</p>
      <PageList items={items} empty="Нічого не знайдено." />
      <p className="text-sm">
        <Link href={`/wiki/new?title=${encodeURIComponent(query)}`} className="text-blue-600 hover:underline">
          Створити статтю «{query}»
        </Link>
      </p>
    </div>
  );
}
