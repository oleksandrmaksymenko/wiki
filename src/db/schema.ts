import {
  type AnyPgColumn,
  customType,
  index,
  integer,
  pgTable,
  boolean,
  serial,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: varchar("username", { length: 32 }).notNull().unique(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  passwordHash: text("password_hash"),
  googleSub: varchar("google_sub", { length: 64 }).unique(),
  displayName: varchar("display_name", { length: 64 }).notNull(),
  bio: text("bio").notNull().default(""),
  avatarUrl: text("avatar_url"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("sessions_user_idx").on(table.userId)],
);

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });

export const uploads = pgTable(
  "uploads",
  {
    id: varchar("id", { length: 32 }).primaryKey(),
    sha256: varchar("sha256", { length: 64 }).notNull(),
    mime: varchar("mime", { length: 32 }).notNull(),
    size: integer("size").notNull(),
    filename: varchar("filename", { length: 255 }).notNull().default(""),
    data: bytea("data").notNull(),
    uploaderId: integer("uploader_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("uploads_sha256_idx").on(table.sha256)],
);

export const folders = pgTable(
  "folders",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 100 }).notNull(),
    parentId: integer("parent_id").references((): AnyPgColumn => folders.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("folders_parent_idx").on(table.parentId)],
);

export const pages = pgTable("pages", {
  id: serial("id").primaryKey(),
  slug: varchar("slug", { length: 200 }).notNull().unique(),
  title: varchar("title", { length: 200 }).notNull(),
  content: text("content").notNull().default(""),
  folderId: integer("folder_id").references(() => folders.id, { onDelete: "set null" }),
  googleFileId: varchar("google_file_id", { length: 128 }),
  googleFileKind: varchar("google_file_kind", { length: 16 }),
  authorId: integer("author_id").references(() => users.id, { onDelete: "set null" }),
  updatedById: integer("updated_by_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  isProtected: boolean("is_protected").notNull().default(false),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  deletedById: integer("deleted_by_id").references(() => users.id, { onDelete: "set null" }),
  deleteReason: varchar("delete_reason", { length: 300 }),
});

export const revisions = pgTable(
  "revisions",
  {
    id: serial("id").primaryKey(),
    pageId: integer("page_id")
      .notNull()
      .references(() => pages.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 200 }).notNull(),
    content: text("content").notNull(),
    summary: varchar("summary", { length: 300 }).notNull().default(""),
    action: varchar("action", { length: 16 }).notNull().default("edit"),
    authorId: integer("author_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("revisions_page_idx").on(table.pageId),
    index("revisions_author_idx").on(table.authorId),
  ],
);

export type User = typeof users.$inferSelect;
export type Folder = typeof folders.$inferSelect;
export type Page = typeof pages.$inferSelect;
export type Revision = typeof revisions.$inferSelect;
