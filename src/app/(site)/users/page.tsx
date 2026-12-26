import Link from "next/link";
import { Suspense } from "react";
import { Avatar } from "@/components/Avatar";
import { ListSkeleton } from "@/components/PageList";
import { getUsers } from "@/lib/data";
import { formatDate } from "@/lib/format";

export const metadata = { title: "Учасники" };

export default function UsersPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">Учасники</h1>
      <Suspense fallback={<ListSkeleton />}>
        <Users />
      </Suspense>
    </div>
  );
}

async function Users() {
  const list = await getUsers();
  if (!list.length) return <p className="text-zinc-500">Ще ніхто не зареєструвався.</p>;
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {list.map((user) => (
        <li key={user.username}>
          <Link
            href={`/users/${user.username}`}
            className="flex items-center gap-3 rounded-xl border border-zinc-200 bg-white p-4 hover:border-blue-400 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <Avatar name={user.displayName} url={user.avatarUrl} size={44} />
            <div className="min-w-0">
              <p className="truncate font-medium">{user.displayName}</p>
              <p className="text-xs text-zinc-500">
                @{user.username} · {user.edits} правок · з {formatDate(user.createdAt)}
              </p>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
