# SpotLight: Hidden Gems & Travel Integration Platform

Built from the approved design package (SDD v2.0, SRS v2.0, `docs/spotlight_openapi.yaml`,
UI/UX Documentation v1.0, database scripts). Phase 0 foundation: 8 Dec 2026.
Phase 1 (9 Dec 2026): all 29 API endpoints, the auth/upload/security middleware, and the 14 screens.

Three tiers (SDD §4.1): static Bootstrap pages in `public/` call the JSON API at `/api`;
one Node.js/Express server; MySQL 8. Only the server talks to the database.

## What is built

| Module (owner) | Endpoints | Tests | Screens (`public/`) |
|---|---|---|---|
| Accounts and Access (Yumna) | #1-#7 `/auth/*`, `/users/me*` | `tests/accounts.test.js` | `login.html`, `register.html`, `profile.html` |
| Destination Catalog (Shahad, Gaida; admin: Shaden) | #10-#13, #27-#28 | `tests/catalog.test.js` | `index.html`, `explore.html`, `destination.html`, `admin/destinations.html` |
| Reviews (Basmalh) and Favorites (Dina) | #8, #14-#20 | `tests/reviews.test.js` | reviews on `destination.html`, `favorites.html`, profile tabs |
| Submissions and Moderation (Shaden) | #9, #21-#26, #29 | `tests/submissions.test.js` | `submit.html` (add / `?id=` edit), `admin/index.html`, `admin/submissions.html`, `admin/users.html` |

Each owner can run just their module's tests, e.g. `node --test tests/reviews.test.js`.
The endpoint tests run against your development database: each test file creates its own users
(unique `t<random>_` prefix), and deletes exactly those users, their rows, any destinations they
published and any images they uploaded when it finishes. Seed and sample rows are only read.

Shared pieces: `middleware/auth.js` (requireAuth, requireRole), `middleware/upload.js` (multer in memory,
MIME + extension + file-signature check, 5 MB, saved as `uploads/YYYY/MM/<uuid>.<ext>` only after all
checks pass), `middleware/originCheck.js` (CSRF same-origin check on POST/PUT/PATCH/DELETE),
login rate limit in `accounts.routes.js` (10 failed logins / 15 min / IP), `utils/mapsLink.js`,
`utils/gemForm.js` (the shared submission/destination form rules).

Front end: plain ES modules, no build step. `public/js/api.js` (one function per endpoint),
`layout.js` (menu from `GET /api/auth/me` + role guard), `ui.js` (safe DOM builder, toasts, states,
cards, pagination), `forms.js` / `gemForm.js` (client copies of the validation rules), one script per
page in `public/js/pages/`. Bootstrap 5.3.9 and Bootstrap Icons 1.13.2 are local copies in
`public/vendor/`, so the app works offline. User data is only rendered with `textContent`.

## Quick start (each laptop)

Prerequisites: Node.js 24 LTS (22 also works), MySQL 8.4 LTS (any 8.0.16+ works).

```bash
npm ci                     # install exact versions from package-lock.json
cp .env.example .env       # then edit .env (see below)
npm run db:reset           # DROP + recreate spotlight, seed, sample data, app account, sample images
npm run db:check           # read-only check of the database as the app account
npm test                   # foundation + endpoint tests (needs the database)
npm run dev                # start with auto-restart (node --watch) -> http://localhost:3000
npm start                  # start without auto-restart
```

`.env`: fill in the 9 variables. `DB_USER` is the app account (e.g. `spotlight_app`), never root.
Make up a `DB_PASSWORD`; `db:reset` creates the account with it. `SESSION_SECRET` must be 32+ characters:
`node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.
For `db:reset` only, also set `DB_ADMIN_USER=root` and `DB_ADMIN_PASSWORD`.

Without `db:reset` (manual, as in the design README):
```bash
mysql -u root -p < database/spotlight_schema.sql
mysql -u root -p spotlight < database/spotlight_seed.sql
mysql -u root -p spotlight < database/spotlight_sample_data.sql      # laptops only
mysql -u root -p -e "CREATE USER 'spotlight_app'@'localhost' IDENTIFIED BY '<password>';
  GRANT SELECT, INSERT, UPDATE, DELETE ON spotlight.* TO 'spotlight_app'@'localhost';"
# then copy database/sample-uploads/*.jpg into your UPLOAD_DIR (uploads/)
```

**`db:reset` and the schema script drop the whole database.** Never run them against a database with real data.
Dev logins from the seed/sample data: `admin@spotlight.local` / `Admin@2026`; sample users use `User@2026`.

## Folder structure (SDD §4.6)

```
spotlight-app/
  database/            schema, seed, sample SQL (unchanged copies) + sample-uploads/ placeholder images
  docs/                OpenAPI contract + design PDFs
  public/              14 static pages, css/styles.css, js/ (api, layout, ui, forms), js/pages/, admin/, vendor/ (Bootstrap)
  scripts/             db-reset.js, db-check.js
  src/
    app.js             builds the Express app (middleware order below)
    server.js          entry point: DB check, listen, clean shutdown
    config/index.js    loads .env, fails fast on missing/invalid values
    config/session.js  express-session + MySQL store settings
    db/pool.js         the one mysql2 pool + withTransaction() + ping()
    db/connectionOptions.js  shared connection settings
    middleware/        errorHandler.js, validate.js, auth.js, upload.js, originCheck.js
    modules/
      accounts/        accounts.routes|controller|service|repository.js
      catalog/         catalog.routes|controller|service|repository.js
      reviews/         reviews.routes|controller|service|repository.js
      submissions/     submissions.routes|controller|service|repository.js
    utils/             errors.js, paginate.js, mapsLink.js, gemForm.js
  tests/               foundation + accounts / catalog / reviews / submissions endpoint tests, helpers/
  uploads/             user images (git-ignored)
```

Middleware order in `app.js`: trust proxy (production) -> `express.json` (100 kb) -> session ->
`/api` [origin check] -> the 4 module routers -> `/api` 404 -> `/uploads` static ->
`public/` static -> error handler.

## Rules for module developers

- **Routes**: path + middleware chain + one controller function. Each module's router uses full paths
  relative to `/api` (e.g. `router.get('/categories', ...)`). Planned endpoints are listed at the top of each routes file.
- **Controllers**: read `req.validated.*` and `req.session.userId/role`, call one service, send the OpenAPI status. No SQL.
  Express 5 makes `req.query` read-only, so read query values from `req.validated.query`.
- **Services**: business rules only, no `req`/`res`. Throw `errors.*` from `src/utils/errors.js`.
- **Repositories**: the only files that `require('../../db/pool')`. `pool.execute(sql, [params])` with `?` only;
  `withTransaction(async (conn) => ...)` for multi-step writes; map snake_case rows to camelCase.
- **Errors**: `throw errors.notFound()` etc. The error handler returns `{ error: { code, message, fields? } }`.
  MySQL 1062 -> 409 DUPLICATE, 3819 -> 400, 1452 -> 400, multer size -> 413 FILE_TOO_LARGE, anything else -> 500
  SERVER_ERROR (stack in the server log only).
- **Validation**: `validate({ body, query, params })`, rules documented at the top of `src/middleware/validate.js`.
- **Pagination**: `pageParams()` / `pageResult()` in `src/utils/paginate.js` (default 12, max 50).
- **Keyword search (plan G-1)**: run `MATCH ... AGAINST` on `destinations d` and join `v_destination_summary` on
  `destination_id`; MATCH on the view fails with MySQL error 1214.
- Any endpoint change updates `docs/spotlight_openapi.yaml` in the same PR. Schema changes only through
  `database/migrations/NNN_description.sql` in a reviewed PR.

## Setup decisions recorded (Phase 0)

| # | Decision | Why |
|---|---|---|
| D-5 / G-12 | Validation: hand-written `validate(schema)`, no library | Plan recommendation; no new dependency |
| D-5 / G-12 | Login rate limit: `express-rate-limit` 8.7 (installed, wired by Accounts module: 10 per 15 min per IP) | Plan recommendation |
| D-5 / G-12 | Password hashing: `bcrypt` 6.0, cost 10. Ships prebuilt binaries for Windows/macOS/Linux; use `bcryptjs` only if a laptop cannot load it (same hash format) | Plan recommendation |
| G-2 | Cookie `secure` only when `NODE_ENV=production` (with trust proxy) | Local dev is plain HTTP |
| G-3 | `rolling: true`, cookie maxAge 2 h, store expiration 2 h | 2-hour idle expiry (D12) |
| G-4 | Session store `createDatabaseTable: false`, table `sessions` | App account has no CREATE right |
| G-6 | No `/api/health` endpoint; smoke test is `npm test` / `npm run db:check`, then `GET /api/categories` once built | No contract change |
| G-7 | 5 placeholder images in `database/sample-uploads/`, copied by `db:reset` | Sample data references them |
| new | `package.json` `overrides` forces `express-mysql-session` to use our `mysql2` 3.26.1 | Its pinned mysql2 3.10.2 has 2 security advisories (`npm audit` was 1 high, 1 moderate; now 0) |
| new | `allowPublicKeyRetrieval` only when `DB_HOST` is localhost/127.0.0.1/::1 | MySQL 8 `caching_sha2_password` + mysql2 3.24+ otherwise fail the first login after a MySQL restart. A remote DB (demo host) must use TLS instead |
| new | Every DB connection runs `SET time_zone = '+00:00'` | DATETIME values are UTC whatever the laptop's MySQL time zone |
| new | Session store uses its own 2-connection mysql2 pool built with the same settings | So it gets the loopback/charset settings above |

Libraries (exact versions in `package-lock.json`): express 5.3.0, express-session 1.19.0,
express-mysql-session 3.0.3, mysql2 3.26.1, bcrypt 6.0.0, multer 2.5.0, dotenv 18.0.10, express-rate-limit 8.7.5.
