# Wiki

Вікі на **Next.js 16** (App Router, Server Actions, Cache Components) + **PostgreSQL** (Drizzle ORM).

## Можливості

- **Вхід і реєстрація через Google** лише для акаунтів `@alldigitalads.com` (OpenID Connect з PKCE,
  перевірка `hd` і домену email на сервері). Вхід паролем лишився для вже наявних акаунтів;
  відкритої реєстрації з паролем немає.
- **Профілі користувачів**: сесії в БД (httpOnly-cookie), сторінка профілю
  `/users/<логін>` з аватаром, біографією в Markdown, створеними статтями та останніми правками;
  налаштування профілю та зміна пароля в `/settings`; список учасників `/users`.
- **Markdown-редактор із live-переглядом**: textarea і прев'ю поруч (або вкладки «Редактор/Перегляд»),
  панель форматування, гарячі клавіші `Ctrl+B / Ctrl+I / Ctrl+K`, `Tab` для відступу, лічильник слів.
  GFM: таблиці, чеклісти, закреслення, автопосилання.
- **Діаграми Mermaid**: блок ` ```mermaid ` малюється як діаграма (блок-схеми, sequence, Гант, pie, ER,
  стани, mindmap тощо) — і в статтях, і в живому перегляді; кнопка ◇ у редакторі вставляє заготовку,
  помилки синтаксису показуються з номером рядка. Довідка з прикладами — стаття «Діаграми» (`npm run db:seed`).
- **Зображення**: кнопка 🖼, перетягування файлу в редактор, вставка скріншота (Ctrl+V), завантаження аватара.
  Зберігаються в PostgreSQL (таблиця `uploads`), до 5 МБ, лише PNG/JPEG/GIF/WebP/AVIF (тип перевіряється за вмістом).
- **Вставка з Google Docs / Sheets / вебсторінок** зі збереженням форматування: заголовки, жирний/курсив, списки
  (з вкладеністю), посилання, таблиці; картинки з документа автоматично копіюються у вікі.
  Ctrl+Shift+V — вставити як простий текст.
- **Видалення статей** (кнопка «🗑 Видалити» біля вкладок): стаття потрапляє в **Кошик** (`/trash`),
  історія зберігається, в ній видно, хто і коли видалив і з якою причиною; відновити може будь-хто.
  Вбудовані довідкові статті (Markdown, Діаграми, Ласкаво просимо, Імпорт з Google) захищені від видалення
  (поле `pages.is_protected`).
- **Імпорт з Google Drive** (кнопка «⇩ Google» у редакторі): вибір файлу або посилання; документ → Markdown
  з картинками, таблиця → Markdown-таблиці з вибором аркушів. Стаття пам'ятає джерело — «↻ Оновити з Google».
- **Вікі-посилання** `[[Назва статті]]` і `[[Назва|текст]]`. Посилання на неіснуючу статтю пропонує її створити.
- **Статті**: створення, редагування, історія версій з переглядом будь-якої версії, пошук.
- **Папки з необмеженою вкладеністю**: дерево ліворуч (згортання запам'ятовується, гілка поточної
  статті розкривається сама), створення / перейменування / переміщення / видалення папок прямо в дереві,
  перетягування статей і папок мишкою, вибір папки у формі статті, «хлібні крихти» над статтею,
  перегляд вмісту папки `/wiki?folder=ID`. Під час видалення папки її вміст переходить на рівень вище.

## Запуск

```bash
cp .env.example .env        # DATABASE_URL
npm install
npm run db:up               # PostgreSQL 17 у Docker (127.0.0.1:5432)
npm run db:migrate          # застосувати міграції з ./drizzle
npm run db:seed             # (необов'язково, лише з PASSWORD_LOGIN=on) демо-дані: demo / demo12345
npm run dev                 # http://localhost:3000
```

Production: `npm run build && npm start` — див. «Перед запуском на сервері» нижче.

## Вхід через Google

1. [Google Cloud Console](https://console.cloud.google.com/apis/credentials) → **Create credentials → OAuth client ID**,
   тип **Web application** (OAuth consent screen можна зробити типу **Internal** — тоді Google сам пускатиме лише
   акаунти вашого Workspace).
2. **Authorized redirect URIs**: `http://localhost:3000/api/auth/google/callback` (і production-адреса, напр.
   `https://wiki.example.com/api/auth/google/callback`).
3. У `.env`:

   ```
   APP_URL=http://localhost:3000          # адреса, з якої відкривають вікі (має збігатися з redirect URI)
   GOOGLE_CLIENT_ID=...apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=...
   GOOGLE_ALLOWED_DOMAIN=alldigitalads.com
   ```

### Імпорт з Google Drive (додатково)

Той самий OAuth-клієнт, плюс:

1. У проєкті Google Cloud увімкніть **Google Drive API**, **Google Sheets API** і **Google Picker API**.
2. В OAuth-клієнті додайте **Authorized JavaScript origins**: `http://localhost:3000` (і production-адресу).
3. Створіть **API key** (Credentials → Create credentials → API key) і обмежте його Picker API та адресою сайту.
4. У `.env`: `GOOGLE_API_KEY=…` і `GOOGLE_PROJECT_NUMBER=…` (номер проєкту — на головній сторінці Cloud Console).

Доступ запитується лише під час імпорту і тільки до вибраних файлів (scope `drive.file`); токен живе в браузері
й не зберігається на сервері. Без цих налаштувань кнопка підкаже, що можна просто скопіювати й вставити текст.

Новий користувач створюється при першому вході (логін — з частини email до `@`, ім'я та аватар — з Google).
Якщо акаунт із таким email уже існував, Google просто прив'язується до нього.

## Безпека

Вікі — внутрішня документація, тому **все закрито для тих, хто не увійшов**: статті, історія, пошук, профілі,
картинки, API. Перевірка двошарова: `src/proxy.ts` не пускає запити без cookie сесії на сторінки,
а шар даних (`src/lib/data.ts`) і кожен API-обробник ще раз перевіряють сесію в базі (підроблена чи
прострочена cookie нічого не відкриває).

- **Вхід** — лише Google-акаунти домену `GOOGLE_ALLOWED_DOMAIN` (OIDC + PKCE, перевірка `hd`, email_verified).
  Вхід паролем вимкнений (`PASSWORD_LOGIN=off`); вмикається лише для локальної розробки з демо-акаунтом.
  Ліміт: 5 невдалих спроб на акаунт і 30 на IP за 15 хвилин.
- **Сесії** — випадковий токен у cookie `httpOnly`, `SameSite=Lax`, `Secure` у production; у базі лише sha256.
  Живуть 7 днів, тож людина, видалена з Google Workspace, втрачає доступ щонайпізніше за тиждень;
  миттєво — `npm run user:revoke -- email`. Зміна пароля завершує сесії на інших пристроях.
- **CSRF** — server actions перевіряє Next (Origin = Host); API-маршрути приймають лише запити з `APP_URL`.
- **XSS** — Markdown рендериться без сирого HTML, `javascript:`-посилання відкидаються, Mermaid у режимі
  `strict`; плюс Content-Security-Policy, заборона вбудовування сайту у фрейми (`frame-ancestors 'none'`).
- **Файли** — лише растрові картинки до 5 МБ, тип перевіряється за вмістом (SVG/HTML не приймаються),
  віддаються з `nosniff` і `sandbox`, кешуються лише браузером. Копіювання картинок з інтернету — тільки з
  CDN Google (захист від SSRF).
- **Посилання повернення** (`?next=`) — лише шляхи цього сайту (`//evil`, `/\evil` тощо відкидаються).
- **Referrer** — іншим сайтам передається лише адреса вікі, без шляху (назви статей не витікають).

### Перед запуском на сервері

1. Відкривайте вікі лише через **HTTPS** і пропишіть `APP_URL=https://…` **до** `npm run build`
   (тоді вмикаються HSTS і `upgrade-insecure-requests`).
2. `PASSWORD_LOGIN=off`, не запускайте `db:seed`; якщо демо-акаунт уже є — `npm run user:revoke -- demo`
   і видаліть його.
3. Postgres: довгий випадковий `POSTGRES_PASSWORD` (і такий самий у `DATABASE_URL`); порт не відкривати назовні
   (у `docker-compose.yml` він прив'язаний до `127.0.0.1`). Робіть резервні копії (`pg_dump`).
4. `.env` з секретами — тільки на сервері, не в git (вже в `.gitignore`). API key Google обмежте Picker API
   і адресою сайту.
5. За reverse proxy (nginx/Caddy): `TRUST_PROXY=on`, передавайте правильні `Host` і `X-Forwarded-For`;
   бажано ще ліміт запитів і `client_max_body_size 110m`.
6. Оновлюйте залежності: `npm audit` (зараз 0 вразливостей).

## Скрипти БД

| Скрипт | Що робить |
| --- | --- |
| `npm run db:up` | запускає Postgres через `docker compose` |
| `npm run db:generate` | генерує міграцію після зміни `src/db/schema.ts` |
| `npm run db:migrate` | застосовує міграції |
| `npm run db:studio` | Drizzle Studio (перегляд даних) |
| `npm run db:seed` | демо-користувач і статті (лише для локальної розробки) |
| `npm run user:revoke -- <email>` | звільнення: завершує всі сесії людини й видаляє її пароль |

## Структура

```
src/
  db/schema.ts            таблиці users, sessions, folders, pages, revisions
  db/index.ts             пул pg + drizzle
  lib/session.ts          сесії, getCurrentUser, requireUser
  lib/google.ts           перевірка Google ID-токена й домену
  app/api/auth/google/    початок входу через Google і callback
  lib/actions.ts          Server Actions: auth, профіль, статті
  lib/data.ts             читання даних для сторінок
  lib/tree.ts             утиліти для дерева папок
  components/WikiSidebar.tsx      дерево папок і статей (drag & drop)
  components/MarkdownEditor.tsx   редактор з live-прев'ю
  components/Markdown.tsx         рендер Markdown + [[вікі-посилання]]
  components/Mermaid.tsx          рендер діаграм Mermaid
  components/GoogleImport.tsx     вікно імпорту з Google Drive
  lib/htmlToMarkdown.ts           вставка HTML (Docs/Sheets) → Markdown
  lib/googleImport.ts             експорт Docs/Sheets через Google API
  lib/uploads.ts                  збереження й перевірка зображень
  app/uploads/[id]/               віддача зображень
  app/                    маршрути: /wiki (сюди ж редирект з /), /wiki/[slug](/edit|/history), /users, /settings, /search
```

Markdown рендериться через `react-markdown` без сирого HTML, тож XSS через вміст статей неможливий.
