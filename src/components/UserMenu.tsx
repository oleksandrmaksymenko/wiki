import Link from "next/link";
import { logout } from "@/lib/actions";
import { getCurrentUser } from "@/lib/session";
import { Avatar } from "./Avatar";

export async function UserMenu() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <div className="flex items-center gap-2 text-sm">
        <Link href="/login" className="rounded-lg px-3 py-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800">Увійти</Link>
        <Link href="/register" className="rounded-lg bg-blue-600 px-3 py-1.5 font-medium text-white hover:bg-blue-700">Реєстрація</Link>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2 text-sm">
      <Link href="/wiki/new" className="rounded-lg bg-blue-600 px-3 py-1.5 font-medium text-white hover:bg-blue-700">+ Стаття</Link>
      <Link href={`/users/${user.username}`} className="flex items-center gap-2 rounded-lg px-2 py-1 hover:bg-zinc-100 dark:hover:bg-zinc-800" title="Мій профіль">
        <Avatar name={user.displayName} url={user.avatarUrl} size={28} />
        <span className="hidden max-w-32 truncate lg:inline">{user.displayName}</span>
      </Link>
      <Link href="/settings" className="hidden rounded-lg px-2 py-1.5 hover:bg-zinc-100 sm:block dark:hover:bg-zinc-800" title="Налаштування">⚙</Link>
      <form action={logout}>
        <button className="rounded-lg px-2 py-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800" title="Вийти">Вийти</button>
      </form>
    </div>
  );
}
