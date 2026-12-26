import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import { UserMenu } from "@/components/UserMenu";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin", "cyrillic"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin", "cyrillic"] });

export const metadata: Metadata = {
  title: { default: "Wiki", template: "%s · Wiki" },
  description: "Спільна база знань",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="uk" suppressHydrationWarning className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body suppressHydrationWarning className="flex h-dvh flex-col overflow-hidden font-sans">
        <header className="z-10 shrink-0 border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
          <div className="flex h-14 items-center gap-4 px-4">
            <Link href="/wiki" className="text-lg font-bold tracking-tight">
              📚 Wiki
            </Link>
            <nav className="hidden gap-4 text-sm text-zinc-600 sm:flex dark:text-zinc-400">
              <Link href="/wiki" className="hover:text-zinc-900 dark:hover:text-white">Статті</Link>
              <Link href="/users" className="hover:text-zinc-900 dark:hover:text-white">Учасники</Link>
            </nav>
            <form action="/search" className="ml-auto hidden flex-1 md:block md:max-w-xs">
              <input
                suppressHydrationWarning
                name="q"
                type="search"
                placeholder="Пошук статей…"
                aria-label="Пошук"
                className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-sm outline-none focus:border-blue-500 dark:border-zinc-700"
              />
            </form>
            <div className="ml-auto md:ml-0">
              <Suspense fallback={<div className="h-8 w-24 animate-pulse rounded-lg bg-zinc-200 dark:bg-zinc-800" />}>
                <UserMenu />
              </Suspense>
            </div>
          </div>
        </header>
        <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      </body>
    </html>
  );
}
