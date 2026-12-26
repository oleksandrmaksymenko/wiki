import { Suspense } from "react";
import { redirect } from "next/navigation";
import { PasswordForm, ProfileForm } from "@/components/forms";
import { getProfileForEdit } from "@/lib/data";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Налаштування профілю" };

export default function SettingsPage() {
  return (
    <div className="space-y-10">
      <h1 className="text-3xl font-bold">Налаштування профілю</h1>
      <Suspense>
        <Settings />
      </Suspense>
    </div>
  );
}

async function Settings() {
  const me = await requireUser("/settings");
  const profile = await getProfileForEdit(me.id);
  if (!profile) redirect("/login");
  return (
    <>
      <section className="space-y-4">
        <p className="text-sm text-zinc-500">
          @{profile.username} · {profile.email}
        </p>
        <ProfileForm profile={profile} />
      </section>
      <section className="space-y-4 border-t border-zinc-200 pt-8 dark:border-zinc-800">
        <h2 className="text-xl font-semibold">Вхід</h2>
        {profile.hasPassword ? (
          <PasswordForm />
        ) : (
          <p className="text-sm text-zinc-500">Ви входите через Google ({profile.email}). Пароль не потрібен.</p>
        )}
      </section>
    </>
  );
}
