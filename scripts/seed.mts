import "dotenv/config";
import bcrypt from "bcryptjs";
import pg from "pg";
import { readFileSync } from "node:fs";

if (process.env.NODE_ENV === "production" || process.env.PASSWORD_LOGIN !== "on") {
  console.error("Демо-дані (користувач demo з відомим паролем) — лише для локальної розробки з PASSWORD_LOGIN=on.");
  process.exit(1);
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

const hash = await bcrypt.hash("demo12345", 12);
const { rows: [user] } = await client.query(
  `insert into users (username, email, display_name, password_hash, bio)
   values ('demo', 'demo@example.com', 'Демо Користувач', $1, $2)
   on conflict (username) do update set display_name = excluded.display_name
   returning id`,
  [hash, "Привіт! Я **демо-користувач**.\n\n- люблю Markdown\n- пишу статті про [[Markdown]]"],
);

const pages = [
  {
    slug: "діаграми",
    title: "Діаграми",
    content: readFileSync(new URL("./content/diagrams.md", import.meta.url), "utf8"),
  },
  {
    slug: "імпорт-з-google",
    title: "Імпорт з Google Docs і Sheets",
    content: readFileSync(new URL("./content/google.md", import.meta.url), "utf8"),
  },
  {
    slug: "markdown",
    title: "Markdown",
    content: `**Markdown** — легка мова розмітки.

## Приклади

| Синтаксис | Результат |
| --- | --- |
| \`**жирний**\` | **жирний** |
| \`_курсив_\` | _курсив_ |

- [x] Таблиці
- [x] Чеклісти
- [ ] Ще щось

\`\`\`js
console.log("Привіт, вікі!");
\`\`\`

Див. також [[Ласкаво просимо]].`,
  },
  {
    slug: "ласкаво-просимо",
    title: "Ласкаво просимо",
    content: `# Ласкаво просимо!\n\nЦе перша стаття вікі. Посилання на неіснуючу статтю: [[Нова тема]].\n\n> Редагуйте будь-яку статтю — історія зберігається.`,
  },
];

for (const page of pages) {
  const { rows } = await client.query(
    `insert into pages (slug, title, content, author_id, updated_by_id, is_protected)
     values ($1, $2, $3, $4, $4, true) on conflict (slug) do nothing returning id`,
    [page.slug, page.title, page.content, user.id],
  );
  if (rows[0]) {
    await client.query(
      `insert into revisions (page_id, title, content, summary, author_id) values ($1, $2, $3, 'Створено статтю', $4)`,
      [rows[0].id, page.title, page.content, user.id],
    );
  }
}

await client.end();
console.log("Seeded: login demo / demo12345");
