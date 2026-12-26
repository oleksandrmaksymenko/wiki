"use client";

import { useActionState, useEffect, useLayoutEffect, useRef, useState, type ChangeEvent } from "react";
import {
  type FormState,
  changePassword,
  createPage,
  login,
  updatePage,
  updateProfile,
} from "@/lib/actions";
import { flattenFolders, type FolderRow } from "@/lib/tree";
import { isImageFile, uploadFiles } from "@/lib/uploadClient";
import { Avatar } from "./Avatar";
import { GoogleImport, type ImportApply } from "./GoogleImport";
import { MarkdownEditor } from "./MarkdownEditor";
import type { GoogleImportConfig } from "@/lib/googleAuth";
import { Field, FormMessage, SubmitButton } from "./ui";

function useFields<T extends Record<string, string>>(initial: T, state?: FormState) {
  const [values, setValues] = useState(initial);
  const initialRef = useRef(initial);
  const submitted = useRef(false);

  useEffect(
    function resetSubmitted() {
      submitted.current = false;
    },
    [state],
  );

  useLayoutEffect(function resetAfterSubmit() {
    const initialValues = initialRef.current;
    return function restoreInitial() {
      if (submitted.current) {
        submitted.current = false;
        setValues(initialValues);
      }
    };
  }, []);

  function handleChange(event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) {
    const { name, value } = event.target;
    setValues(function update(previous) {
      return { ...previous, [name]: value };
    });
  }

  function setField(key: keyof T & string, value: string) {
    setValues(function update(previous) {
      return { ...previous, [key]: value };
    });
  }

  function bind(key: keyof T & string) {
    return { name: key, value: values[key], onChange: handleChange };
  }

  function onSubmit() {
    submitted.current = true;
  }

  return { values, setValues, setField, bind, onSubmit };
}

const EMPTY_LOGIN = { login: "", password: "" };

export function LoginForm({ next }: { next: string }) {
  const [state, action] = useActionState(login, undefined);
  const { bind, onSubmit } = useFields(EMPTY_LOGIN, state);
  return (
    <form action={action} onSubmit={onSubmit} className="space-y-4">
      <input type="hidden" suppressHydrationWarning name="next" value={next} />
      <FormMessage state={state} />
      <Field label="Логін або email" autoComplete="username" required autoFocus {...bind("login")} />
      <Field label="Пароль" type="password" autoComplete="current-password" required {...bind("password")} />
      <SubmitButton pendingText="Вхід…">Увійти</SubmitButton>
    </form>
  );
}

export function PageForm({
  page,
  initialTitle = "",
  initialFolderId = null,
  folders,
  importConfig,
}: {
  page?: {
    id: number;
    title: string;
    content: string;
    folderId: number | null;
    googleFileId: string | null;
    googleFileKind: string | null;
  };
  initialTitle?: string;
  initialFolderId?: number | null;
  folders: FolderRow[];
  importConfig: GoogleImportConfig | null;
}) {
  const [state, action] = useActionState(page ? updatePage : createPage, undefined);
  const { values, setValues, setField, bind, onSubmit } = useFields({
    title: page?.title ?? initialTitle,
    content: page?.content ?? "",
    summary: "",
    folderId: String((page ? page.folderId : initialFolderId) ?? ""),
    googleFileId: page?.googleFileId ?? "",
    googleFileKind: page?.googleFileKind ?? "",
  }, state);

  function applyImport(imported: ImportApply) {
    setValues(function merge(previous) {
      return {
        ...previous,
        title: previous.title.trim() ? previous.title : imported.title,
        content:
          imported.mode === "replace" || !previous.content.trim()
            ? imported.markdown
            : `${previous.content.trimEnd()}\n\n${imported.markdown}`,
        googleFileId: imported.fileId,
        googleFileKind: imported.kind,
        summary: previous.summary || (imported.mode === "replace" ? "Імпорт з Google" : previous.summary),
      };
    });
  }

  function handleUnlink() {
    setValues(function unlink(previous) {
      return { ...previous, googleFileId: "", googleFileKind: "" };
    });
  }

  function handleContentChange(content: string) {
    setField("content", content);
  }

  const hasContent = Boolean(values.content.trim());
  const sourceUrl = values.googleFileId
    ? `https://docs.google.com/${values.googleFileKind === "spreadsheet" ? "spreadsheets" : "document"}/d/${values.googleFileId}/edit`
    : null;
  return (
    <form action={action} onSubmit={onSubmit} className="space-y-4">
      {page && <input type="hidden" suppressHydrationWarning name="pageId" value={page.id} />}
      <input type="hidden" suppressHydrationWarning name="googleFileId" value={values.googleFileId} />
      <input type="hidden" suppressHydrationWarning name="googleFileKind" value={values.googleFileKind} />
      <FormMessage state={state} />
      <input
        suppressHydrationWarning
        {...bind("title")}
        required
        placeholder="Заголовок статті"
        aria-label="Заголовок"
        className="w-full border-b border-zinc-300 bg-transparent pb-2 text-3xl font-bold outline-none focus:border-blue-500 dark:border-zinc-700"
      />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
      <label className="flex items-center gap-2 text-sm">
        <span className="text-zinc-500">Папка:</span>
        <select
          suppressHydrationWarning
          {...bind("folderId")}
          className="rounded-lg border border-zinc-300 bg-white px-2 py-1 dark:border-zinc-700 dark:bg-zinc-900"
        >
          <option value="">— Корінь —</option>
          {flattenFolders(folders).map((folder) => (
            <option key={folder.id} value={folder.id}>
              {"\u00a0\u00a0\u00a0".repeat(folder.depth)}📁 {folder.name}
            </option>
          ))}
        </select>
      </label>
      {sourceUrl && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-zinc-500">
          Джерело:
          <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline dark:text-blue-400">
            {values.googleFileKind === "spreadsheet" ? "Google Таблиця" : "Google Документ"} ↗
          </a>
          <GoogleImport config={importConfig} hasContent={hasContent} onApply={applyImport} refreshFileId={values.googleFileId} />
          <button
            type="button"
            onClick={handleUnlink}
            className="hover:text-zinc-900 hover:underline dark:hover:text-zinc-100"
            title="Більше не пов’язувати статтю з цим файлом"
          >
            відв’язати
          </button>
        </p>
      )}
      </div>
      <MarkdownEditor
        toolbarExtra={<GoogleImport config={importConfig} hasContent={hasContent} onApply={applyImport} />}
        name="content"
        value={values.content}
        onChange={handleContentChange}
        placeholder={"# Вступ\n\nПишіть Markdown тут — праворуч одразу побачите результат."}
      />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <Field label="Опис змін" placeholder="Що ви змінили? (необов'язково)" maxLength={300} {...bind("summary")} />
        </div>
        <SubmitButton pendingText="Зберігаємо…">{page ? "Зберегти зміни" : "Створити статтю"}</SubmitButton>
      </div>
    </form>
  );
}

export function ProfileForm({
  profile,
}: {
  profile: { displayName: string; avatarUrl: string | null; bio: string };
}) {
  const [state, action] = useActionState(updateProfile, undefined);
  const { values, setField, bind } = useFields({
    displayName: profile.displayName,
    avatarUrl: profile.avatarUrl ?? "",
    bio: profile.bio,
  });

  function handleAvatarUploaded(url: string) {
    setField("avatarUrl", url);
  }

  function handleBioChange(bio: string) {
    setField("bio", bio);
  }

  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <div className="flex items-center gap-4">
        <Avatar name={values.displayName || "?"} url={values.avatarUrl || null} size={64} />
        <div className="grid flex-1 gap-4 sm:grid-cols-2">
          <Field label="Ім'я для відображення" required maxLength={64} {...bind("displayName")} />
          <div className="space-y-1">
            <Field label="Аватар (URL або файл)" placeholder="https://…" {...bind("avatarUrl")} />
            <AvatarUpload onUploaded={handleAvatarUploaded} />
          </div>
        </div>
      </div>
      <div className="space-y-1">
        <span className="text-sm font-medium">Про себе</span>
        <MarkdownEditor
          name="bio"
          value={values.bio}
          onChange={handleBioChange}
          placeholder="Розкажіть про себе в Markdown…"
          minHeight="16rem"
        />
      </div>
      <SubmitButton pendingText="Зберігаємо…">Зберегти профіль</SubmitButton>
    </form>
  );
}

export function PasswordForm() {
  const [state, action] = useActionState(changePassword, undefined);
  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Поточний пароль" name="current" type="password" autoComplete="current-password" required />
        <Field label="Новий пароль" name="password" type="password" autoComplete="new-password" required minLength={8} />
      </div>
      <SubmitButton pendingText="Змінюємо…">Змінити пароль</SubmitButton>
    </form>
  );
}

function AvatarUpload({ onUploaded }: { onUploaded: (url: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError(null);
    if (!isImageFile(file)) {
      setError("Потрібне зображення PNG, JPEG, GIF, WebP або AVIF");
      return;
    }
    setBusy(true);
    const [uploaded] = await uploadFiles([file]);
    setBusy(false);
    if (uploaded?.url) onUploaded(uploaded.url);
    else setError(uploaded?.error ?? "Не вдалося завантажити");
  }

  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-blue-600 hover:underline dark:text-blue-400">
      <input
        suppressHydrationWarning
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp,image/avif"
        hidden
        disabled={busy}
        onChange={handleFileChange}
      />
      {busy ? "Завантажую…" : "⬆ Завантажити з комп’ютера"}
      {error && <span className="text-red-600">{error}</span>}
    </label>
  );
}
