import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/forms";
import { GoogleButton, googleErrorMessage } from "@/components/GoogleButton";
import { allowedDomain } from "@/lib/googleAuth";
import { getCurrentUser, passwordLoginEnabled, safeNext } from "@/lib/session";

export const metadata = { title: "Вхід" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <div className="mx-auto max-w-sm space-y-6">
      <h1 className="text-2xl font-bold">Вхід</h1>
      <Suspense>
        <Login searchParams={searchParams} />
      </Suspense>
      <p className="text-sm text-zinc-500">
        Немає акаунта? <Link href="/register" className="text-blue-600 hover:underline">Зареєструйтеся</Link>
      </p>
    </div>
  );
}

async function Login({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  if (await getCurrentUser()) redirect(next);
  const error = googleErrorMessage(sp.error, allowedDomain());
  return (
    <div className="space-y-6">
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {error}
        </p>
      )}
      <GoogleButton next={next} />
      {passwordLoginEnabled() && (
        <>
          <div className="flex items-center gap-3 text-xs text-zinc-400">
            <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
            або паролем
            <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
          </div>
          <LoginForm next={next} />
        </>
      )}
    </div>
  );
}
