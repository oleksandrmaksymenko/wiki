import "server-only";
import { connection } from "next/server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentUser } from "./session";
import { alias } from "drizzle-orm/pg-core";
import { and, count, desc, eq, ilike, isNotNull, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { folders, pages, revisions, users } from "@/db/schema";

const editor = alias(users, "editor");
const creator = alias(users, "creator");
const deleter = alias(users, "deleter");

const authorFields = {
  username: users.username,
  displayName: users.displayName,
  avatarUrl: users.avatarUrl,
};

const alive = isNull(pages.deletedAt);

async function signedIn() {
  await connection();
  if (await getCurrentUser()) return;
  const next = (await headers()).get("x-wiki-path");
  redirect(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
}

export async function getRecentPages(limit = 20) {
  await signedIn();
  return db
    .select({
      slug: pages.slug,
      title: pages.title,
      updatedAt: pages.updatedAt,
      editorName: editor.displayName,
      editorUsername: editor.username,
    })
    .from(pages)
    .leftJoin(editor, eq(editor.id, pages.updatedById))
    .where(alive)
    .orderBy(desc(pages.updatedAt))
    .limit(limit);
}

export async function searchPages(query: string) {
  await signedIn();
  const pattern = `%${query.replace(/[%_\\]/g, "\\$&")}%`;
  return db
    .select({ slug: pages.slug, title: pages.title, updatedAt: pages.updatedAt })
    .from(pages)
    .where(and(alive, or(ilike(pages.title, pattern), ilike(pages.content, pattern))))
    .orderBy(
      desc(sql`${pages.title} ilike ${pattern}`),
      desc(pages.updatedAt),
    )
    .limit(50);
}

export async function getPage(slug: string) {
  await signedIn();
  const [row] = await db
    .select({
      page: pages,
      creatorName: creator.displayName,
      creatorUsername: creator.username,
      editorName: editor.displayName,
      editorUsername: editor.username,
      deleterName: deleter.displayName,
      deleterUsername: deleter.username,
    })
    .from(pages)
    .leftJoin(creator, eq(creator.id, pages.authorId))
    .leftJoin(editor, eq(editor.id, pages.updatedById))
    .leftJoin(deleter, eq(deleter.id, pages.deletedById))
    .where(eq(pages.slug, slug))
    .limit(1);
  return row ?? null;
}

export async function getRevisions(pageId: number) {
  await signedIn();
  return db
    .select({
      id: revisions.id,
      summary: revisions.summary,
      action: revisions.action,
      createdAt: revisions.createdAt,
      length: sql<number>`length(${revisions.content})`,
      ...authorFields,
    })
    .from(revisions)
    .leftJoin(users, eq(users.id, revisions.authorId))
    .where(eq(revisions.pageId, pageId))
    .orderBy(desc(revisions.id));
}

export async function getRevision(pageId: number, revisionId: number) {
  await signedIn();
  const [row] = await db
    .select({ revision: revisions, ...authorFields })
    .from(revisions)
    .leftJoin(users, eq(users.id, revisions.authorId))
    .where(and(eq(revisions.pageId, pageId), eq(revisions.id, revisionId)))
    .limit(1);
  return row ?? null;
}

export async function getUsers() {
  await signedIn();
  return db
    .select({
      ...authorFields,
      createdAt: users.createdAt,
      edits: count(revisions.id),
    })
    .from(users)
    .leftJoin(revisions, eq(revisions.authorId, users.id))
    .groupBy(users.id)
    .orderBy(desc(count(revisions.id)), users.username);
}

export async function getProfile(username: string) {
  await signedIn();
  const [user] = await db
    .select({
      id: users.id,
      bio: users.bio,
      createdAt: users.createdAt,
      ...authorFields,
    })
    .from(users)
    .where(eq(users.username, username.toLowerCase()))
    .limit(1);
  if (!user) return null;

  const [created, contributions, [{ total }]] = await Promise.all([
    db
      .select({ slug: pages.slug, title: pages.title, createdAt: pages.createdAt })
      .from(pages)
      .where(and(alive, eq(pages.authorId, user.id)))
      .orderBy(desc(pages.createdAt))
      .limit(50),
    db
      .select({
        id: revisions.id,
        summary: revisions.summary,
        createdAt: revisions.createdAt,
        slug: pages.slug,
        title: pages.title,
      })
      .from(revisions)
      .innerJoin(pages, eq(pages.id, revisions.pageId))
      .where(eq(revisions.authorId, user.id))
      .orderBy(desc(revisions.id))
      .limit(20),
    db.select({ total: count() }).from(revisions).where(eq(revisions.authorId, user.id)),
  ]);

  return { user, created, contributions, totalEdits: total };
}

export async function getProfileForEdit(userId: number) {
  await signedIn();
  const [row] = await db
    .select({
      displayName: users.displayName,
      bio: users.bio,
      avatarUrl: users.avatarUrl,
      email: users.email,
      username: users.username,
      hasPassword: sql<boolean>`${users.passwordHash} is not null`,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return row ?? null;
}

export async function getSidebarTree() {
  await signedIn();
  const [folderRows, pageRows] = await Promise.all([
    db
      .select({ id: folders.id, name: folders.name, parentId: folders.parentId })
      .from(folders)
      .orderBy(sql`lower(${folders.name})`),
    db
      .select({ slug: pages.slug, title: pages.title, folderId: pages.folderId })
      .from(pages)
      .where(alive)
      .orderBy(sql`lower(${pages.title})`),
  ]);
  return { folders: folderRows, pages: pageRows };
}

export async function getFolderList() {
  await signedIn();
  return db
    .select({ id: folders.id, name: folders.name, parentId: folders.parentId })
    .from(folders)
    .orderBy(sql`lower(${folders.name})`);
}

export async function getFolderPath(folderId: number | null) {
  if (folderId == null) return [];
  await signedIn();
  const { rows } = await db.execute<{ id: number; name: string }>(sql`
    with recursive chain as (
      select id, name, parent_id, 0 as depth from folders where id = ${folderId}
      union all
      select folder.id, folder.name, folder.parent_id, chain.depth + 1
      from folders folder join chain on folder.id = chain.parent_id
      where chain.depth < 100
    )
    select id, name from chain order by depth desc
  `);
  return rows;
}

export async function getFolderContents(folderId: number) {
  await signedIn();
  const [folder] = await db.select().from(folders).where(eq(folders.id, folderId)).limit(1);
  if (!folder) return null;
  const [subfolders, items, path] = await Promise.all([
    db
      .select({ id: folders.id, name: folders.name })
      .from(folders)
      .where(eq(folders.parentId, folderId))
      .orderBy(sql`lower(${folders.name})`),
    db
      .select({
        slug: pages.slug,
        title: pages.title,
        updatedAt: pages.updatedAt,
        editorName: editor.displayName,
        editorUsername: editor.username,
      })
      .from(pages)
      .leftJoin(editor, eq(editor.id, pages.updatedById))
      .where(and(alive, eq(pages.folderId, folderId)))
      .orderBy(sql`lower(${pages.title})`),
    getFolderPath(folder.parentId),
  ]);
  return { folder, subfolders, items, path };
}

export async function getDeletedPages() {
  await signedIn();
  return db
    .select({
      id: pages.id,
      slug: pages.slug,
      title: pages.title,
      deletedAt: pages.deletedAt,
      deleteReason: pages.deleteReason,
      deleterName: deleter.displayName,
      deleterUsername: deleter.username,
    })
    .from(pages)
    .leftJoin(deleter, eq(deleter.id, pages.deletedById))
    .where(isNotNull(pages.deletedAt))
    .orderBy(desc(pages.deletedAt));
}
