export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="flex min-h-full flex-col">
        <main className="mx-auto w-full flex-1 px-4 py-8">{children}</main>
        <footer className="border-t border-zinc-200 py-6 text-center text-xs text-zinc-500 dark:border-zinc-800">
          Next.js · PostgreSQL · Markdown
        </footer>
      </div>
    </div>
  );
}
