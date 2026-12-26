"use server";

import bcrypt from "bcryptjs";
import { z } from "zod";
import { and, eq, isNull, like, ne, or, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { folders, pages, revisions, users } from "@/db/schema";
import { headers } from "next/headers";
import { clientIp } from "./http";
import { clearAttempts, recordAttempt, tooManyAttempts } from "./rateLimit";
import { createSession, destroySession, passwordLoginEnabled, requireUser, revokeSessions, safeNext } from "./session";
import { pageHref, slugify } from "./slug";
import { descendantIds } from "./tree";

export type FormState = { error?: string; ok?: string } | undefined;

function firstError(error: z.ZodError) {
  return error.issues[0]?.message ?? "Некоректні дані";
}

const loginSchema = z.object({
  login: z.string().trim().toLowerCase().min(1, "Вкажіть логін або email"),
  password: z.string().min(1, "Вкажіть пароль"),
});

const DUMMY_HASH = "$2b$12$fZyNfVDgFLVruRaOT7haQ./PC7Qcq5NqyBE5DGxuEA3Ir4I7qhbY.";
const LOGIN_WINDOW = 15 * 60 * 1000;

export async function login(_previousState: FormState, formData: FormData): Promise<FormState> {
  if (!passwordLoginEnabled()) return { error: "Вхід паролем вимкнено — увійдіть через Google" };
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { login, password } = parsed.data;

  const keys = [`login:${login}`, `ip:${clientIp(await headers())}`];
  if (tooManyAttempts(keys[0], 5) || tooManyAttempts(keys[1], 30)) {
    return { error: "Забагато невдалих спроб. Спробуйте за 15 хвилин" };
  }

  const [user] = await db
    .select({ id: users.id, passwordHash: users.passwordHash })
    .from(users)
    .where(or(eq(users.username, login), eq(users.email, login)))
    .limit(1);

  const valid = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user?.passwordHash || !valid) {
    for (const key of keys) recordAttempt(key, LOGIN_WINDOW);
    return { error: "Невірний логін або пароль" };
  }

  clearAttempts(keys[0]);
  await createSession(user.id);
  redirect(safeNext(formData.get("next")));
}

export async function logout() {
  await destroySession();
  redirect("/login");
}

function emptyToNull(value: string) {
  return value || null;
}

const profileSchema = z.object({
  displayName: z.string().trim().min(1, "Вкажіть ім'я").max(64, "Ім'я задовге"),
  avatarUrl: z
    .union([
      z.literal(""),
      z.string().regex(/^\/uploads\/[\w-]+$/),
      z.url({ protocol: /^https$/, error: "Аватар має бути https-посиланням або завантаженим файлом" }),
    ])
    .transform(emptyToNull),
  bio: z.string().max(20000, "Біографія задовга"),
});

export async function updateProfile(_previousState: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser("/settings");
  const parsed = profileSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };

  await db.update(users).set(parsed.data).where(eq(users.id, me.id));
  redirect(`/users/${me.username}`);
}

const passwordSchema = z.object({
  current: z.string().min(1, "Вкажіть поточний пароль"),
  password: z.string().min(8, "Новий пароль — щонайменше 8 символів").max(200),
});

export async function changePassword(_previousState: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser("/settings");
  const parsed = passwordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };

  const [row] = await db
    .select({ passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, me.id));
  if (!row?.passwordHash) return { error: "Ви входите через Google, пароль не використовується" };
  if (!(await bcrypt.compare(parsed.data.current, row.passwordHash))) {
    return { error: "Поточний пароль невірний" };
  }
  await db
    .update(users)
    .set({ passwordHash: await bcrypt.hash(parsed.data.password, 12) })
    .where(eq(users.id, me.id));
  await revokeSessions(me.id, true);
  return { ok: "Пароль змінено. Інші пристрої вийшли з акаунта" };
}

const pageSchema = z.object({
  title: z.string().trim().min(1, "Вкажіть заголовок").max(200, "Заголовок задовгий"),
  content: z.string().max(500_000, "Текст задовгий"),
  summary: z.string().trim().max(300, "Опис змін задовгий").default(""),
  folderId: z.coerce.number().int().positive().nullable().catch(null),
  googleFileId: z.string().regex(/^[\w-]{10,128}$/).nullable().catch(null),
  googleFileKind: z.enum(["document", "spreadsheet"]).nullable().catch(null),
});

function sourceOf(data: { googleFileId: string | null; googleFileKind: "document" | "spreadsheet" | null }) {
  return data.googleFileId && data.googleFileKind
    ? { googleFileId: data.googleFileId, googleFileKind: data.googleFileKind }
    : { googleFileId: null, googleFileKind: null };
}

async function folderExists(id: number | null) {
  if (id == null) return true;
  const [row] = await db.select({ id: folders.id }).from(folders).where(eq(folders.id, id)).limit(1);
  return Boolean(row);
}

async function uniqueSlug(base: string): Promise<string> {
  const existing = new Set(
    (
      await db
        .select({ slug: pages.slug })
        .from(pages)
        .where(or(eq(pages.slug, base), like(pages.slug, `${base}-%`)))
    ).map((row) => row.slug),
  );
  if (!existing.has(base)) return base;
  for (let suffix = 2; ; suffix++) if (!existing.has(`${base}-${suffix}`)) return `${base}-${suffix}`;
}

export async function createPage(_previousState: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser("/wiki/new");
  const parsed = pageSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { title, content, summary, folderId } = parsed.data;
  const source = sourceOf(parsed.data);
  if (!(await folderExists(folderId))) return { error: "Папку не знайдено" };

  const base = slugify(title);
  if (!base) return { error: "Заголовок має містити хоча б одну літеру чи цифру" };
  const slug = await uniqueSlug(base);

  await db.transaction(async (transaction) => {
    const [page] = await transaction
      .insert(pages)
      .values({ slug, title, content, folderId, ...source, authorId: me.id, updatedById: me.id })
      .returning({ id: pages.id });
    await transaction.insert(revisions).values({
      pageId: page.id,
      title,
      content,
      summary: summary || "Створено статтю",
      authorId: me.id,
    });
  });

  revalidatePath("/wiki", "layout");
  redirect(pageHref(slug));
}

export async function updatePage(_previousState: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser("/wiki");
  const id = Number(formData.get("pageId"));
  const [page] = Number.isInteger(id)
    ? await db.select().from(pages).where(eq(pages.id, id)).limit(1)
    : [];
  if (!page) return { error: "Статтю не знайдено" };
  if (page.deletedAt) return { error: "Статтю видалено. Спершу відновіть її з кошика" };

  const parsed = pageSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { title, content, summary, folderId } = parsed.data;
  const source = sourceOf(parsed.data);
  if (!(await folderExists(folderId))) return { error: "Папку не знайдено" };

  const textChanged = title !== page.title || content !== page.content;
  const metaChanged =
    folderId !== page.folderId || source.googleFileId !== page.googleFileId || source.googleFileKind !== page.googleFileKind;
  if (!textChanged && !metaChanged) redirect(pageHref(page.slug));

  await db.transaction(async (transaction) => {
    if (!textChanged) {
      await transaction.update(pages).set({ folderId, ...source }).where(eq(pages.id, page.id));
      return;
    }
    await transaction
      .update(pages)
      .set({ title, content, folderId, ...source, updatedById: me.id, updatedAt: new Date() })
      .where(eq(pages.id, page.id));
    await transaction
      .insert(revisions)
      .values({ pageId: page.id, title, content, summary, authorId: me.id });
  });

  revalidatePath("/wiki", "layout");
  redirect(pageHref(page.slug));
}

export type FolderResult = { error?: string };

const folderSchema = z.object({
  name: z.string().trim().min(1, "Вкажіть назву папки").max(100, "Назва задовга"),
  parentId: z.number().int().positive().nullable(),
});

async function siblingNameTaken(name: string, parentId: number | null, exceptId?: number) {
  const [row] = await db
    .select({ id: folders.id })
    .from(folders)
    .where(
      and(
        parentId == null ? isNull(folders.parentId) : eq(folders.parentId, parentId),
        sql`lower(${folders.name}) = lower(${name})`,
        exceptId ? ne(folders.id, exceptId) : undefined,
      ),
    )
    .limit(1);
  return Boolean(row);
}

export async function createFolder(input: { name: string; parentId: number | null }): Promise<FolderResult> {
  await requireUser("/wiki");
  const parsed = folderSchema.safeParse(input);
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { name, parentId } = parsed.data;
  if (!(await folderExists(parentId))) return { error: "Батьківську папку не знайдено" };
  if (await siblingNameTaken(name, parentId)) return { error: "Папка з такою назвою тут уже є" };

  await db.insert(folders).values({ name, parentId });
  revalidatePath("/wiki", "layout");
  return {};
}

export async function updateFolder(input: { id: number; name: string; parentId: number | null }): Promise<FolderResult> {
  await requireUser("/wiki");
  const parsed = folderSchema.safeParse(input);
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { name, parentId } = parsed.data;

  const all = await db.select({ id: folders.id, name: folders.name, parentId: folders.parentId }).from(folders);
  if (!all.some((folder) => folder.id === input.id)) return { error: "Папку не знайдено" };
  if (parentId != null && !all.some((folder) => folder.id === parentId)) return { error: "Батьківську папку не знайдено" };
  if (parentId != null && descendantIds(all, input.id).has(parentId)) {
    return { error: "Не можна перемістити папку саму в себе чи у вкладену папку" };
  }
  if (await siblingNameTaken(name, parentId, input.id)) return { error: "Папка з такою назвою тут уже є" };

  await db.update(folders).set({ name, parentId }).where(eq(folders.id, input.id));
  revalidatePath("/wiki", "layout");
  return {};
}

export async function deleteFolder(id: number): Promise<FolderResult> {
  await requireUser("/wiki");
  const [folder] = await db.select().from(folders).where(eq(folders.id, id)).limit(1);
  if (!folder) return { error: "Папку не знайдено" };

  await db.transaction(async (transaction) => {
    await transaction.update(pages).set({ folderId: folder.parentId }).where(eq(pages.folderId, id));
    await transaction.update(folders).set({ parentId: folder.parentId }).where(eq(folders.parentId, id));
    await transaction.delete(folders).where(eq(folders.id, id));
  });
  revalidatePath("/wiki", "layout");
  return {};
}

export async function movePage(input: { slug: string; folderId: number | null }): Promise<FolderResult> {
  await requireUser("/wiki");
  if (!(await folderExists(input.folderId))) return { error: "Папку не знайдено" };
  await db
    .update(pages)
    .set({ folderId: input.folderId })
    .where(and(eq(pages.slug, input.slug), isNull(pages.deletedAt)));
  revalidatePath("/wiki", "layout");
  return {};
}

const deleteSchema = z.object({
  pageId: z.coerce.number().int().positive(),
  reason: z.string().trim().max(250, "Причина задовга").default(""),
});

export async function deletePage(_previousState: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser("/wiki");
  const parsed = deleteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { pageId, reason } = parsed.data;

  const result = await db.transaction(async (transaction) => {
    const [page] = await transaction.select().from(pages).where(eq(pages.id, pageId)).for("update");
    if (!page) return { error: "Статтю не знайдено" };
    if (page.isProtected) return { error: "Це захищена стаття, її не можна видалити" };
    if (page.deletedAt) return { error: "Статтю вже видалено" };
    await transaction
      .update(pages)
      .set({ deletedAt: new Date(), deletedById: me.id, deleteReason: reason || null })
      .where(eq(pages.id, page.id));
    await transaction.insert(revisions).values({
      pageId: page.id,
      title: page.title,
      content: page.content,
      summary: reason ? `Видалено: ${reason}` : "Статтю видалено",
      action: "delete",
      authorId: me.id,
    });
    return null;
  });
  if (result) return result;

  revalidatePath("/wiki", "layout");
  revalidatePath("/trash");
  redirect("/trash");
}

export async function restorePage(_previousState: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser("/trash");
  const pageId = Number(formData.get("pageId"));
  if (!Number.isInteger(pageId)) return { error: "Статтю не знайдено" };

  const result = await db.transaction(async (transaction) => {
    const [page] = await transaction.select().from(pages).where(eq(pages.id, pageId)).for("update");
    if (!page) return { error: "Статтю не знайдено" };
    if (!page.deletedAt) return { slug: page.slug };
    const folderOk = await folderExists(page.folderId);
    await transaction
      .update(pages)
      .set({ deletedAt: null, deletedById: null, deleteReason: null, folderId: folderOk ? page.folderId : null })
      .where(eq(pages.id, page.id));
    await transaction.insert(revisions).values({
      pageId: page.id,
      title: page.title,
      content: page.content,
      summary: "Статтю відновлено",
      action: "restore",
      authorId: me.id,
    });
    return { slug: page.slug };
  });
  if ("error" in result) return result;

  revalidatePath("/wiki", "layout");
  revalidatePath("/trash");
  redirect(pageHref(result.slug));
}
