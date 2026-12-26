import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { GoogleButton } from "@/components/GoogleButton";
import { allowedDomain } from "@/lib/googleAuth";
import { getCurrentUser } from "@/lib/session";

export const metadata = { title: "Реєстрація" };

export default function RegisterPage() {
  return (
    <div className="mx-auto max-w-sm space-y-6">
      <h1 className="text-2xl font-bold">Реєстрація</h1>
      <Suspense>
        <Register />
      </Suspense>
      <p className="text-sm text-zinc-500">
        Вже маєте акаунт? <Link href="/login" className="text-blue-600 hover:underline">Увійдіть</Link>
      </p>
    </div>
  );
}

async function Register() {
  const user = await getCurrentUser();
  if (user) redirect(`/users/${user.username}`);
  return (
    <div className="space-y-6">
      <p className="text-zinc-600 dark:text-zinc-400">
        Реєстрація — через робочий акаунт Google. Дозволені лише адреси{" "}
        <strong className="text-zinc-900 dark:text-zinc-100">@{allowedDomain()}</strong>.
      </p>
      <GoogleButton label="Зареєструватися через Google" />
    </div>
  );
}
