import "dotenv/config";
import pg from "pg";

const who = process.argv[2]?.trim().toLowerCase();
if (!who) {
  console.error("Usage: npm run user:revoke -- <email|username>");
  process.exit(1);
}
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
const { rows } = await client.query(
  "update users set password_hash = null where lower(email) = $1 or username = $1 returning id, username, email",
  [who],
);
if (!rows.length) {
  console.error(`Користувача «${who}» не знайдено`);
  process.exitCode = 1;
} else {
  const { rowCount } = await client.query("delete from sessions where user_id = $1", [rows[0].id]);
  console.log(`${rows[0].username} <${rows[0].email}>: завершено сесій — ${rowCount}, пароль видалено.`);
}
await client.end();
