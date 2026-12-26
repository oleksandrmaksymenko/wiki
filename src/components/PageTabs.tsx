import Link from "next/link";
import type { ReactNode } from "react";
import { pageHref } from "@/lib/slug";

const TABS = [
  ["read", "Читати", ""],
  ["edit", "Редагувати", "/edit"],
  ["history", "Історія", "/history"],
] as const;

export function PageTabs({
  slug,
  active,
  deleted = false,
  actions,
}: {
  slug: string;
  active: (typeof TABS)[number][0];
  deleted?: boolean;
  actions?: ReactNode;
}) {
  return (
    <nav className="flex items-center gap-1 border-b border-zinc-200 text-sm dark:border-zinc-800">
      {TABS.filter(([key]) => !(deleted && key === "edit")).map(([key, label, suffix]) => (
        <Link
          key={key}
          href={pageHref(slug) + suffix}
          className={`-mb-px border-b-2 px-3 py-2 ${
            active === key
              ? "border-blue-600 font-medium text-blue-600 dark:text-blue-400"
              : "border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
          }`}
        >
          {label}
        </Link>
      ))}
      {actions && <div className="ml-auto flex items-center">{actions}</div>}
    </nav>
  );
}
