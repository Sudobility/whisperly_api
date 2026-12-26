# CLAUDE.md - whisperly_api

> **Git policy — never auto-commit or auto-push.** Leave work in the working tree. Run
> `git commit`/`git push`/`gh pr create` **only when the user explicitly asks in that turn**.
> Finishing a task is not permission to commit it. Stay on the current branch (no feature branches).

## What it is

`@sudobility/whisperly_api` — backend REST API for the Whisperly localization SaaS. Hono app
on the **Bun** runtime. PostgreSQL via Drizzle ORM (schema `whisperly`), Firebase JWT auth, Zod
validation, Resend email, RevenueCat-based rate limiting. Private, BUSL-1.1. Backend only.

## Package manager: Bun

`bun install`, `bun run <script>`, `bun add <pkg>` — **not** npm/yarn. Bun runs TypeScript
directly (`tsconfig` is `noEmit`). `@sudobility/*` deps resolve from GitHub Packages
(`.npmrc` → `npm.pkg.github.com`); needs a read token to install.

## Commands (verified)

```bash
bun run dev          # watch-mode server (src/index.ts)
bun run start        # run once (Docker CMD / production)
bun run typecheck    # tsc --noEmit
bun run lint         # eslint src   (passes clean)
bun run format       # prettier --write src
bun run test:unit    # vitest run — 146 tests, no DB; this is what CI runs
bun run test:watch   # vitest watch
bun run test:db      # vitest --config vitest.db.config.ts (manual; see Testing)
bun run verify       # typecheck + lint + test:unit
bun run db:generate|db:migrate|db:push|db:studio   # drizzle-kit
```

There is **no `test` script** — `bun run test` silently runs the `/bin/test` shell builtin and
fails. Use `bun run test:unit`.

## Architecture

```
src/
├── index.ts            # Entry: initDatabase() + Bun server export. Serves the app from app.ts
├── app.ts              # Hono setup: error handler, CORS, logger, 2MB body limit,
│                       # health checks (/ , /health — single payload w/ detail), /api/v1 routes,
│                       # MCP mount. Opens no DB connection and no listener (tests import it)
├── mcp/                # MCP server: index.ts (wiring), tools/ (one tool per route)
├── config/             # languages.json (supported langs), rateLimits.ts (tier definitions)
├── db/
│   ├── index.ts        # lazy Proxy `db` + initDatabase() (creates schema/enums/tables/indexes)
│   ├── schema.ts       # Drizzle tables (see Tables)
│   └── setup.ts        # standalone schema setup → bun run src/db/setup.ts
├── lib/                # env-helper, error-codes, entity-config, entity-helpers
├── middleware/         # firebaseAuth.ts (JWT), rateLimit.ts (per-entity, RevenueCat)
├── routes/             # index.ts mounts all under /api/v1; one file per resource
├── schemas/index.ts    # Zod request schemas
└── services/           # translation, dictionaryCache, email (Resend), firebase
skills/                 # Claude skills shipped in GET /mcp/plugin.zip (must be in the Docker image)
tests/                  # vitest; mirrors src/ layout; __mocks__/ holds alias mocks
drizzle/                # drizzle-kit migrations (0001 = MCP OAuth tables, see "MCP server")
```

### Routing & auth (src/routes/index.ts)
- Everything under `/api/v1`. `POST /translate/:orgPath/:projectName` is the only **public** route.
- All other routes are mounted on an `adminRoutes` group with `firebaseAuthMiddleware` on `*`.
  **`/available-languages` is therefore authenticated**, despite being static config.
- `firebaseAuth` sets `c.get('userId')`, `userEmail`, `firebaseUser`, `siteAdmin`. Anonymous
  users rejected (403). Token verification cached 5 min. User record ensured in background.
  It also accepts MCP access tokens (`mcpat_...`) as the user who approved them; for those,
  `firebaseUser` carries only `uid`, `email`, `email_verified`, `firebase.sign_in_provider: "mcp"`,
  so do not read other Firebase claims from it in routes.
- Entity permissions via `@sudobility/entity_service` helpers: owner > manager > member.

### Translation pipeline (core)
1. Load project dictionary cache → find terms in input → wrap as `{{term}}`.
2. Call external translation service (`TRANSLATION_SERVICE_URL`).
3. Replace `{{term}}` with the target-language dictionary translation.
4. Record usage to `usage_records` (non-blocking).
Extras: per-project API key (`wh_<hex>`, Bearer or `?api_key=`), IP allowlist, `?testMode=true`
debug info, `skip_dictionaries` bypass, placeholder-retry on unresolved brackets.

The translation service is the ShapeShyft `localization` project (`translate-batch`). When you change a ShapeShyft endpoint's payload (input) or response (output) structure, save the latest structures to the top-level `schemas/<endpoint-name>.json` (`endpoint_name`, `http_method`, `model`, `input_schema`, `output_schema`; see `schemas/README.md`) in the same change, so the snapshot always matches the live endpoint. This is the top-level `schemas/` folder, not `src/schemas`, which holds the Zod request schemas.

### Dictionary cache (services/dictionaryCache.ts)
In-memory, lazy per project, key `"entityId:projectId"`, invalidated on dictionary mutation.
Whole-word, case-insensitive, longest-match-first; indexes all language entries.

### Rate limiting
Per-entity, tied to RevenueCat tier: `none` (10/h,50/d,200/m), `whisperly`, `pro`, `enterprise`
(unlimited). Site-admin entities bypass. `?testMode=true` uses sandbox subscriptions. Disabled
gracefully when `REVENUECAT_API_KEY` unset. All singletons lazy-init (no env needed at import).

## MCP server (keep in sync with the API)

This API serves its own MCP server at `/mcp` (`@sudobility/mcp_service`), wired in
`src/mcp/index.ts` and mounted in `src/app.ts`. The tools live in `src/mcp/tools/`, one file
per route file. Each tool wraps one route and calls it in-process with the caller's
credential, so a tool can never do more than the route allows.

**Whenever a route is added, changed, or removed, update the MCP server in the same change:**

- New route: add a tool for it in `src/mcp/tools/` (and to `tools/index.ts` if it is a new file).
- Changed path, parameters, body, or behavior: update the tool's `route`, `input`, and
  `description`. Tool inputs restate the Zod schemas in `src/schemas/index.ts`; change both.
- Removed route: remove its tool.
- If the change affects how the API is used, update `skills/*/SKILL.md` too; those files are
  what users download from `GET /mcp/plugin.zip`.

`bun run test:unit` enforces this: `tests/mcp/coverage.test.ts` fails when a route has no
tool or a tool names a route that no longer exists. A route may be listed in that test's
`ignore` only with a comment saying why (it is empty today: all 40 routes have a tool).

Other facts:

- Sign-in is OAuth (`/oauth/*`, `/.well-known/oauth-*`): the MCP client sends the user to
  `APP_URL/oauth/authorize` in `whisperly_app`, which approves with the user's Firebase ID
  token. The issued access token (`mcpat_...`) is accepted by the route middleware as that
  user: `src/middleware/firebaseAuth.ts` wraps `verifyIdToken` with `mcp.wrapVerifyIdToken`.
  `src/mcp/index.ts` must keep passing the *unwrapped* verifier (`services/firebase.ts`) to
  the approval endpoint, so an MCP token cannot approve new connections.
- A project API key as the bearer token (`Authorization: Bearer wh_...`) skips OAuth and is
  forwarded unchanged, for headless clients. It opens only what it opens over REST: the
  translate route. The `translate` tool otherwise sends the key as `?api_key=`.
- A tool has a `run` only where the default handler cannot make the call: `translate`
  (key in the query), the dictionary writes (the language map is the whole body),
  `update_entity` (`newEntitySlug` → body `entitySlug`), and the `/users/:userId` tools
  (default `userId` to the caller).
- OAuth state lives in `whisperly.mcp_oauth_{clients,requests,tokens}`. **These tables are
  NOT created by `initDatabase()`**: their DDL is the drizzle-kit migration
  `drizzle/0001_mcp_oauth_tables.sql` (the output of `mcpOAuthDdl({ schema: "whisperly" })`,
  idempotent). Until it has been applied to a database, OAuth sign-in on that database
  fails; everything else, including `/mcp/info` and the plugin download, works. It is a
  *custom* migration: the tables are queried with raw SQL by the package, so they are
  deliberately not in `src/db/schema.ts` and `drizzle/meta/0001_snapshot.json` equals the
  0000 snapshot. Do not add them to one without the other, or `db:generate` will emit a
  create or drop for them. `db:push` compares against the live database and may offer to
  drop them: decline.
- `GET /mcp/plugin.zip` zips `skills/` with an MCP config; `GET /mcp/info` describes it for
  the frontend. Set `API_URL` in production so both carry the public origin. The Docker
  image must contain `skills/` (`COPY . .` does; `.dockerignore` re-includes it after `*.md`).

## Database

- `db` is a **lazy Proxy** — connecting on first query, but it does NOT run migrations; schema
  creation happens only inside `initDatabase()` (called on startup).
- Tables in `db/schema.ts`: `users`, `user_settings`, `projects`, `project_languages`,
  `dictionary`, `dictionary_entry`, `usage_records`. Entity tables (`entities`, `entity_members`)
  are created by `@sudobility/entity_service` factory functions during `initDatabase`, not here.
  There is **no** local rate-limit table (rate limiting is external via RevenueCat).
- Some routes need explicit column selection because bare `.select()` doesn't work on the
  entity_service factory-created tables.

## Testing

- Vitest, node env, tests in `tests/`. Mocking is via `resolve.alias` (not `vi.mock()`):
  `ratelimit_service`, `auth_service`, `entity_service` map to `tests/__mocks__/*`.
  **These aliases are duplicated in both `vitest.config.ts` and `vitest.db.config.ts`.**
- `@sudobility/subscription_service` has no mock; it's inlined via `server.deps.inline`
  (ships extensionless relative imports that Node's ESM resolver would reject).
- Two configs: `test:unit` excludes `**/*.db.test.ts` (CI never touches a DB); `test:db`
  collects only those files and runs manually (`fileParallelism: false`). No `*.db.test.ts`
  files exist yet, so `test:db` exits non-zero with "No test files found" — expected.
- DB suites use **`TEST_DATABASE_URL`** (must be exactly `localhost`); `tests/setup.ts` deletes
  `DATABASE_URL` so unit tests cannot reach a real DB.

## Conventions

- Responses via `successResponse()` / `errorResponse()` from `@sudobility/whisperly_types`.
  Some errors add an `errorCode` (`ErrorCode` enum in `src/lib/error-codes.ts`) for client i18n.
- Validation: `zValidator("json"|"param"|"query", schema)` with schemas from `src/schemas`.
- Env read via `getEnv()`/`getRequiredEnv()` (`src/lib/env-helper.ts`): `.env.local` → `.env` → `process.env`.
  MCP-related: `API_URL` (public origin of this API; set in production) and `APP_URL` (web app
  origin; also the MCP approval page's origin, falling back to `https://whisperly.io`).
- Each route file creates its own `createEntityHelpers(config)` (intentional per-route singleton).
- `getEntityWithPermission` is duplicated across `dictionary.ts`, `project-languages.ts`,
  `projects.ts` (projects.ts variant adds `errorCode`).

### Adding a route
1. New file in `src/routes/`. 2. Zod schema in `src/schemas/index.ts`. 3. Mount in
`src/routes/index.ts` (under `adminRoutes` for authed routes). 4. Add its MCP tool in
`src/mcp/tools/` (see "MCP server"; `test:unit` fails without it). 5. Add tests mirroring the dir.

## Gotchas

- **Docker port**: Dockerfile `EXPOSE`s and health-checks `8021`, but the app listens on `PORT`
  (default 3000). Set `PORT=8021` in the container or the health check fails.
- **Docker build arg** is `GH_PACKAGES_TOKEN` (writes `~/.npmrc` for GitHub Packages), not `NPM_TOKEN`.
- **Frontend port**: `whisperly_app` defaults its API base to `http://localhost:3001`; align ports.
- No `bunfig.toml` — it was dead Bun-test config (the runner is vitest) and was removed; the
  Dockerfile `COPY ... bunfig.toml*` glob tolerates its absence.

## CI

`.github/workflows/ci-cd.yml` calls the reusable `johnqh/workflows/.../unified-cicd.yml`. `main`
runs tests and deploys the Docker image (Docker Hub); npm publish is skipped (API server, not a lib).
