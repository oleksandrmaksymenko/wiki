"use client";

import { useActionState, useRef, useState, type ChangeEvent, type MouseEvent } from "react";
import { deletePage, restorePage } from "@/lib/actions";
import { FormMessage } from "./ui";

export function DeletePageButton({ pageId, title, isProtected }: { pageId: number; title: string; isProtected: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, action, pending] = useActionState(deletePage, undefined);
  const [reason, setReason] = useState("");

  function handleOpen() {
    dialog.current?.showModal();
  }

  function handleClose() {
    dialog.current?.close();
  }

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === dialog.current) dialog.current.close();
  }

  function handleReasonChange(event: ChangeEvent<HTMLInputElement>) {
    setReason(event.target.value);
  }

  if (isProtected) {
    return (
      <span title="Вбудована довідка: її можна редагувати, але не можна видалити" className="px-3 py-2 text-zinc-400">
        🔒 Захищена
      </span>
    );
  }
  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className="px-3 py-2 text-zinc-500 hover:text-red-600 dark:hover:text-red-400"
      >
        🗑 Видалити
      </button>
      <dialog
        ref={dialog}
        aria-label="Видалити статтю"
        onClick={handleBackdropClick}
        className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-2xl border border-zinc-200 bg-white p-0 text-zinc-900 shadow-2xl backdrop:bg-black/40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
      >
        <form action={action} className="space-y-4 p-5">
          <input type="hidden" suppressHydrationWarning name="pageId" value={pageId} />
          <h2 className="text-lg font-semibold">Видалити «{title}»?</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Стаття зникне зі списку й пошуку і потрапить у кошик. Історія змін збережеться, в ній буде видно,
            хто видалив статтю. Відновити її може будь-хто з кошика.
          </p>
          <FormMessage state={state} />
          <label className="block space-y-1">
            <span className="text-sm font-medium">Причина (необов’язково)</span>
            <input
              suppressHydrationWarning
              name="reason"
              value={reason}
              onChange={handleReasonChange}
              maxLength={250}
              placeholder="Наприклад: застаріла, є нова стаття"
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-red-500 dark:border-zinc-700 dark:bg-zinc-900"
            />
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-lg px-4 py-2 text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              Скасувати
            </button>
            <button
              disabled={pending}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60"
            >
              {pending ? "Видаляю…" : "Видалити"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}

export function RestorePageButton({ pageId, className = "" }: { pageId: number; className?: string }) {
  const [state, action, pending] = useActionState(restorePage, undefined);
  return (
    <form action={action} className={className}>
      <input type="hidden" suppressHydrationWarning name="pageId" value={pageId} />
      <button
        disabled={pending}
        className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
      >
        {pending ? "Відновлюю…" : "↩ Відновити"}
      </button>
      {state?.error && <p role="alert" className="mt-1 text-sm text-red-600">{state.error}</p>}
    </form>
  );
}
