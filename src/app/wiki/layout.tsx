import { Suspense } from "react";
import { WikiSidebar } from "@/components/WikiSidebar";
import { getSidebarTree } from "@/lib/data";

export default function WikiLayout({ children }: LayoutProps<"/wiki">) {
  return (
    <div className="flex min-h-0 flex-1">
      <aside className="hidden w-72 shrink-0 border-r border-zinc-200 bg-white px-4 pt-6 pb-4 lg:block dark:border-zinc-800 dark:bg-zinc-950">
        <Suspense fallback={<SidebarSkeleton />}>
          <Sidebar />
        </Suspense>
      </aside>
      <main id="wiki-content" className="min-w-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto w-full max-w-5xl px-4 py-8 lg:px-8">
          <details className="mb-6 rounded-xl border border-zinc-200 bg-white p-3 lg:hidden dark:border-zinc-800 dark:bg-zinc-900">
            <summary className="cursor-pointer text-sm font-medium">Список статей</summary>
            <div className="mt-3 h-80">
              <Suspense fallback={<SidebarSkeleton />}>
                <Sidebar />
              </Suspense>
            </div>
          </details>
          {children}
        </div>
      </main>
    </div>
  );
}

async function Sidebar() {
  const { folders, pages } = await getSidebarTree();
  return <WikiSidebar folders={folders} pages={pages} />;
}

function SidebarSkeleton() {
  return (
    <div className="space-y-2" aria-busy>
      {Array.from({ length: 8 }, (_row, index) => (
        <div key={index} className="h-6 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
      ))}
    </div>
  );
}
