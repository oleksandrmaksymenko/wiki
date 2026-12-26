import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { Markdown } from "@/components/Markdown";
import { ListSkeleton, PageList } from "@/components/PageList";
import { getProfile } from "@/lib/data";
import { formatDate, formatDateTime } from "@/lib/format";
import { getCurrentUser } from "@/lib/session";
import { decodeParam, pageHref } from "@/lib/slug";

export default function ProfilePage({ params }: PageProps<"/users/[username]">) {
  return (
    <Suspense fallback={<ListSkeleton rows={6} />}>
      <Profile params={params} />
    </Suspense>
  );
}

async function Profile({ params }: Pick<PageProps<"/users/[username]">, "params">) {
  const username = decodeParam((await params).username);
  const [data, me] = await Promise.all([getProfile(username), getCurrentUser()]);
  if (!data) notFound();
  const { user, created, contributions, totalEdits } = data;
  const isMe = me?.id === user.id;

  return (
    <div className="space-y-10">
      <title>{`${user.displayName} · Wiki`}</title>
      <section className="flex flex-col gap-6 rounded-2xl border border-zinc-200 bg-white p-6 sm:flex-row sm:items-center dark:border-zinc-800 dark:bg-zinc-900">
        <Avatar name={user.displayName} url={user.avatarUrl} size={96} />
        <div className="flex-1">
          <h1 className="text-3xl font-bold">{user.displayName}</h1>
          <p className="text-zinc-500">@{user.username} · учасник з {formatDate(user.createdAt)}</p>
          <dl className="mt-3 flex gap-6 text-sm">
            <div><dt className="text-zinc-500">Статей створено</dt><dd className="text-lg font-semibold">{created.length}</dd></div>
            <div><dt className="text-zinc-500">Усього правок</dt><dd className="text-lg font-semibold">{totalEdits}</dd></div>
          </dl>
        </div>
        {isMe && (
          <Link href="/settings" className="self-start rounded-lg border border-zinc-300 px-4 py-2 text-sm hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800">
            Редагувати профіль
          </Link>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Про себе</h2>
        {user.bio.trim() ? (
          <Markdown>{user.bio}</Markdown>
        ) : (
          <p className="text-zinc-500">
            {isMe ? <>Ви ще нічого не розповіли про себе. <Link href="/settings" className="text-blue-600 hover:underline">Додати</Link></> : "Користувач ще нічого не розповів про себе."}
          </p>
        )}
      </section>

      <div className="grid gap-10 lg:grid-cols-2">
        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Створені статті</h2>
          <PageList items={created} empty="Поки немає створених статей." />
        </section>
        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Останні правки</h2>
          {contributions.length ? (
            <ul className="space-y-2 text-sm">
              {contributions.map((contribution) => (
                <li key={contribution.id} className="flex flex-wrap gap-x-2">
                  <span className="font-mono text-xs text-zinc-500">{formatDateTime(contribution.createdAt)}</span>
                  <Link href={`${pageHref(contribution.slug)}/history/${contribution.id}`} className="text-blue-600 hover:underline dark:text-blue-400">{contribution.title}</Link>
                  {contribution.summary && <span className="italic text-zinc-500">— {contribution.summary}</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-zinc-500">Правок ще немає.</p>
          )}
        </section>
      </div>
    </div>
  );
}
