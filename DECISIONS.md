# DECISIONS (ADR log)

Architecture decision records for this repository. Each entry states the context, the decision and its consequences. A decision changes only through a new ADR that supersedes the old one. Versions were verified against the npm registry / official images on the date shown.

## Version table (verified 2026-12-06)

Policy: exact pins, every version at least 24 hours old (pnpm `minimumReleaseAge`), never `rc`/`beta`/`canary`/`next` tags. Packages added in later phases are verified with `npm view <pkg> dist-tags` at install time and appended here.

| Area    | Package / image                                   | Version                | License          | Notes                                                      |
| ------- | ------------------------------------------------- | ---------------------- | ---------------- | ---------------------------------------------------------- |
| Runtime | Node.js                                           | 26.14.0                | MIT              | Active LTS; downloaded by pnpm (ADR-0002)                  |
| Tooling | pnpm                                              | 12.26.0                | MIT              | `packageManager` field                                     |
| Tooling | turbo                                             | 2.11.13                | MIT              | 2.11.14 was < 24 h old when pinned                         |
| Tooling | typescript                                        | 6.0.3                  | Apache-2.0       | ADR-0004                                                   |
| Tooling | eslint / @eslint/js                               | 10.16.0 / 10.0.1       | MIT              | ADR-0005                                                   |
| Tooling | typescript-eslint                                 | 8.74.0                 | MIT              | supports TS < 6.1                                          |
| Tooling | prettier                                          | 3.10.2                 | MIT              |                                                            |
| Tooling | tsx / esbuild                                     | 4.23.15 / 0.28.2       | MIT              | scripts / server bundles                                   |
| Tests   | vitest / @vitest/coverage-v8 / vite               | 5.1.2 / 5.1.2 / 8.4.1  | MIT              | vite is an explicit peer                                   |
| Tests   | fast-check                                        | 4.11.0                 | MIT              | property tests                                             |
| Tests   | @playwright/test                                  | 1.65.2                 | Apache-2.0       |                                                            |
| Tests   | @axe-core/playwright                              | 4.14.1                 | MPL-2.0          | test-only, never bundled                                   |
| Tests   | @lhci/cli                                         | 0.16.1                 | Apache-2.0       |                                                            |
| Tests   | supertest / autocannon / testcontainers           | 7.3.2 / 9.0.0 / 12.2.2 | MIT              | testcontainers: ADR-0024                                   |
| Tests   | @electric-sql/pglite / pglite-socket              | 0.6.1 / 0.3.1          | Apache-2.0       | PostgreSQL 19.0 in WASM for DB unit tests (ADR-0024)       |
| Shared  | zod                                               | 4.6.7                  | MIT              | v4 API (`z.url()`, `{ error }`)                            |
| Shared  | pino                                              | 10.4.0                 | MIT              |                                                            |
| Web     | next                                              | 16.5.0                 | MIT              | App Router, Turbopack, `proxy.ts`                          |
| Web     | react / react-dom                                 | 19.3.1                 | MIT              |                                                            |
| Web     | next-intl                                         | 4.16.3                 | MIT              | ADR-0008                                                   |
| Web     | tailwindcss / @tailwindcss/postcss                | 4.3.5                  | MIT              | CSS-first config                                           |
| Web     | radix-ui                                          | 1.8.2                  | MIT              | shadcn/ui primitives                                       |
| Web     | lucide-react                                      | 1.88.0                 | ISC              |                                                            |
| Web     | web-vitals                                        | 6.2.3                  | Apache-2.0       |                                                            |
| Engine  | pdf-lib                                           | 1.17.1                 | MIT              |                                                            |
| Engine  | pdfjs-dist                                        | 6.5.438                | Apache-2.0       | legacy build (ADR-0012)                                    |
| Engine  | upng-js                                           | 2.1.0                  | MIT              | PNG quantization                                           |
| Engine  | fflate                                            | 0.8.3                  | MIT              | ZIP                                                        |
| Engine  | comlink                                           | 4.4.2                  | Apache-2.0       | worker RPC                                                 |
| API     | express / @types/express                          | 5.3.0 / 5.0.6          | MIT              |                                                            |
| API     | helmet / cors                                     | 8.3.0 / 2.8.6          | MIT              |                                                            |
| API     | express-rate-limit / rate-limit-redis             | 8.7.5 / 6.0.2          | MIT              |                                                            |
| API     | pino-http                                         | 11.0.0                 | MIT              |                                                            |
| API     | @types/cors / @types/supertest                    | 2.8.19 / 7.2.1         | MIT              | type definitions (dev only)                                |
| API     | argon2                                            | 0.45.2                 | MIT              | argon2id                                                   |
| API     | otplib                                            | 13.6.0                 | MIT              | TOTP                                                       |
| API     | bowser / isbot                                    | 2.15.1 / 5.2.5         | MIT / Unlicense  |                                                            |
| API     | sharp                                             | 0.35.6                 | Apache-2.0       | bundles libvips (LGPL-3.0, unmodified, dynamically linked) |
| API     | file-type                                         | 22.3.0                 | MIT              | magic bytes                                                |
| API     | nodemailer                                        | 10.6.3                 | MIT-0            | optional alerts                                            |
| Jobs    | bullmq / ioredis                                  | 6.7.12 / 6.1.1         | MIT              | ADR-0011                                                   |
| Data    | drizzle-orm / drizzle-kit                         | 0.45.4 / 0.31.11       | Apache-2.0 / MIT | ADR-0010                                                   |
| Data    | pg / @types/pg                                    | 8.23.1                 | MIT              | node-postgres                                              |
| Image   | postgres (official)                               | 19.0                   | PostgreSQL       | pinned by digest                                           |
| Image   | valkey (official)                                 | 9.2.1                  | BSD-3-Clause     | pinned by digest                                           |
| Web     | @fontsource-variable/inter / noto-sans-devanagari | 5.3.0 / 5.3.0          | OFL-1.1          | self-hosted fonts (ADR-0036, ADR-0039)                     |
| Web     | @types/react / @types/react-dom                   | 19.3.3 / 19.3.0        | MIT              | type definitions (dev only)                                |
| Tooling | @next/eslint-plugin-next                          | 16.5.0                 | MIT              | ADR-0038                                                   |
| Tooling | eslint-plugin-react-hooks                         | 7.1.1                  | MIT              | ADR-0038                                                   |
| Tooling | @eslint-react/eslint-plugin                       | 5.30.8                 | MIT              | ADR-0038                                                   |
| Tooling | eslint-plugin-jsx-a11y-x                          | 0.2.1                  | MIT              | ADR-0038                                                   |
| Engine  | pako (via upng-js)                                | 1.0.11                 | MIT AND Zlib     | ADR-0050                                                   |
| Engine  | @types/upng-js                                    | 2.1.5                  | MIT              | type definitions (dev only)                                |
| Tests   | @vitest/browser-playwright / playwright           | 5.1.2 / 1.65.2         | MIT / Apache-2.0 | engine browser tests (ADR-0051)                            |
| Web     | mdast-util-from-markdown / @types/mdast           | 2.1.0 / 4.0.4          | MIT              | guides' Markdown, server only (ADR-0073)                   |
| Web     | micromark-extension-gfm-table                     | 2.1.2                  | MIT              | GFM tables in guides (ADR-0073)                            |
| Web     | mdast-util-gfm-table                              | 2.0.1                  | MIT              | GFM tables in guides (ADR-0073)                            |

---

## ADR-0001 — Source-of-truth files and commit workflow

- Date: 2026-12-06 · Status: accepted
- Context: The build runs autonomously across many sessions; the owner deploys later and is non-technical.
- Decision: `AGENTS.md` (verbatim brief), `PROGRESS.md` (checklist) and this file are authoritative. Work is committed on the local `main` branch in Conventional Commits after every completed task; the owner pushes to GitHub when ready (CI then runs). Git identity is configured repo-locally only.
- Consequences: Any session can resume from the first unchecked item. No remote is assumed during the build.

## ADR-0002 — Node.js 26 provisioned by pnpm

- Date: 2026-12-06 · Status: accepted
- Context: The workstation has Node.js 24 installed system-wide; installing system software is an owner-only step, and the stack requires Node 26.
- Decision: `package.json` declares `engines.node: ">=26 <27"` and `devEngines.runtime: { name: "node", version: "26.14.0", onFail: "download" }`; pnpm downloads and uses Node 26.14.0 for every script. `.nvmrc` holds the same version for nvm/fnm users and Docker images.
- Consequences: `pnpm <script>` always runs on 26.14.0. Running `npm` inside the repo fails the devEngines check, so one-off `npm view` lookups run outside the repo. Docker images pin the same Node version.

## ADR-0003 — Dependency install policy (supply chain)

- Date: 2026-12-06 · Status: accepted
- Decision: all versions live once in the pnpm `catalog:`; `savePrefix: ''` (exact pins); lockfile committed; `minimumReleaseAge: 1440` with `minimumReleaseAgeStrict: true` (never install a release younger than 24 h — pick the previous one instead of exempting); `strictDepBuilds: true` with an explicit `allowBuilds` list for lifecycle scripts; `engineStrict` and `strictPeerDependencies`.
- Consequences: a freshly published compromised version cannot enter the lockfile on day one; every native build script is reviewed before it is allowed. Renovate (weekly, grouped) proposes updates.

## ADR-0004 — TypeScript 6.0.x instead of 7.x

- Date: 2026-12-06 · Status: accepted
- Context: TypeScript 7 (native compiler) is published, but typescript-eslint 8.74 supports `<6.1.0` and needs the classic compiler API, which TS 7 does not provide.
- Decision: pin TypeScript 6.0.3. Every tsconfig sets the strict flags required by AGENTS.md §0.5 and lists `types` explicitly (TS 6 defaults `types` to `[]`).
- Consequences: revisit when typescript-eslint and Next.js type checking support TS 7.

## ADR-0005 — ESLint 10 flat config and plugin set

- Date: 2026-12-06 · Status: accepted
- Context: ESLint 9 is deprecated upstream. `eslint-config-next` bundles `eslint-plugin-react`, `eslint-plugin-import` and `eslint-plugin-jsx-a11y`, which do not declare ESLint 10 support.
- Decision: ESLint 10.16.0 with one shared preset (`packages/config/eslint`): typescript-eslint `strictTypeChecked` + `stylisticTypeChecked`, eslint-comments (every disable needs a description), bans on `any`, ts-comments, non-null assertions, TODO/FIXME comments and `console`. The web app adds `@next/eslint-plugin-next`, `eslint-plugin-react-hooks`, `@eslint-react/eslint-plugin` and `eslint-plugin-jsx-a11y-x` (ESLint 10-compatible equivalents), verified when the web app is created.
- Consequences: same rule coverage as `eslint-config-next` without unsupported peer ranges.

## ADR-0006 — Internal packages ship TypeScript source

- Date: 2026-12-06 · Status: accepted
- Decision: `@formtools/*` workspace packages export `.ts` source (no per-package build). Next.js compiles them via `transpilePackages`; the API and worker are bundled with esbuild into single files for their Docker images; scripts run with `tsx`.
- Consequences: no stale `dist/` folders, instant cross-package type checking. Every package is type-checked and tested on its own.

## ADR-0007 — Next.js 16 rendering model

- Date: 2026-12-06 · Status: accepted
- Decision: App Router with classic static generation + ISR (`cacheComponents` stays off). `proxy.ts` (Node.js runtime) rewrites the secret admin prefix to an internal route group, returns 404 for direct internal access, and sets the nonce-based CSP for admin/setup only. Public pages never read cookies or headers, so they stay static and CDN-cacheable. On-demand revalidation goes through an HMAC-signed internal route handler.
- Consequences: public HTML is cacheable at Cloudflare; the admin is dynamic (nonce CSP forces dynamic rendering, ADR-0016).

## ADR-0008 — Internationalization with next-intl

- Date: 2026-12-06 · Status: accepted
- Decision: next-intl 4.16.3 with `localePrefix: 'as-needed'` (English unprefixed, Hindi under `/hi`), `localeDetection: false` (no locale/IP auto-redirects, AGENTS.md §8), `localeCookie: false` (no cookies on public pages), `alternateLinks: false` (hreflang comes from page metadata and the sitemap, one source). Static rendering via `setRequestLocale` + `generateStaticParams`. Message catalogs live in `packages/shared/src/i18n/messages`, and `i18n:check` fails CI on missing keys or mismatched ICU placeholders.
- Consequences: adding a locale needs only catalogs and content files plus one entry in `LOCALES`.

## ADR-0009 — Web ↔ API data boundary

- Date: 2026-12-06 · Status: accepted
- Decision: the web app never connects to Postgres or Valkey. It reads settings, content overrides, presets and redirects from the API's public endpoints with the shared HTTP client. Docker builds have no API, so build output uses neutral defaults; the post-deploy `warmup.ts` revalidates every page so real branding appears immediately. A failed fetch during ISR regeneration throws, so Next.js keeps serving the last good page instead of caching a degraded one.
- Consequences: one security boundary for data; public pages and tools keep working when the API, DB or Valkey is down.

## ADR-0010 — PostgreSQL 19 with Drizzle ORM 0.45

- Date: 2026-12-06 · Status: accepted
- Decision: official `postgres:19.0` image pinned by digest; Drizzle ORM 0.45.4 + drizzle-kit 0.31.11 + node-postgres. SQL migrations are generated with drizzle-kit and committed; production runs `migrate` only (never `push`). The monthly-partitioned `events` table and its BRIN/btree indexes are created in a hand-written custom migration because drizzle-kit does not model declarative partitioning; its Drizzle table definition is used for typed queries only and is kept out of drizzle-kit's schema input. Two roles: a migrator (DDL owner) and an app role with DML only.
- Consequences: schema drift is caught by `drizzle-kit check`; partitions are created ahead of time and expired by scheduled jobs.

## ADR-0011 — Valkey with BullMQ

- Date: 2026-12-06 · Status: accepted (compatibility to be confirmed by integration tests)
- Decision: Valkey 9.2.1 (BSD) for cache, rate limits, analytics stream, live presence and BullMQ 6.7.12 queues via ioredis 6.1.1. Valkey runs with `maxmemory-policy noeviction` (required by BullMQ), a password, and only on the internal Docker network. Workers use `maxRetriesPerRequest: null`; recurring jobs use `upsertJobScheduler`.
- Consequences: if the BullMQ integration suite fails on Valkey, switch to the last BSD-licensed Redis line through a superseding ADR.

## ADR-0012 — Browser engine libraries

- Date: 2026-12-06 · Status: accepted
- Decision: Canvas/OffscreenCanvas in Web Workers (comlink RPC); pdf-lib for writing PDFs; pdfjs-dist (legacy build, wider browser support) for rendering, loaded only on PDF tools; UPNG.js for PNG quantization; fflate for ZIP; date-fns for calculators. Each engine chunk loads on first interaction or idle. If pdf.js cannot run in a browser, raster modes report `PDF_RENDERER_UNSUPPORTED` and lossless mode still works.
- Consequences: all engine code is permissively licensed and stays out of the initial bundle.

## ADR-0013 — HEIC: native decoding only

- Date: 2026-12-06 · Status: accepted
- Context: available JavaScript/WASM HEIC decoders bundle libheif/libde265 (LGPL-3.0), which AGENTS.md §0.5 forbids in browser bundles.
- Decision: decode HEIC only where the browser supports it natively (e.g., Safari). Elsewhere the tool shows `HEIC_UNSUPPORTED` with clear steps to get a JPG (camera "Most Compatible" setting, or sharing the photo as JPG).
- Consequences: no license risk; some Android/desktop users need one extra step.

## ADR-0014 — Testing stack and Docker-dependent suites

- Date: 2026-12-06 · Status: accepted
- Decision: Vitest (+ coverage v8, fast-check) for unit tests run by `pnpm test`; integration tests against real Postgres/Valkey run with `pnpm test:integration` (Docker required), Playwright e2e with `pnpm test:e2e`. CI runs all of them.
- Consequences: on a machine without Docker, unit tests, lint, typecheck and build still run; Docker-based checks are reported as not run (never faked).

## ADR-0015 — Analytics pipeline and privacy

- Date: 2026-12-06 · Status: accepted
- Decision: the tracker posts batches to same-origin `POST /e`; the API validates, filters bots, enriches and appends to a Valkey stream; the worker batch-inserts every ≤ 2 s. `visitorHash = sha256(dailySalt ‖ ip ‖ userAgent)`, salts rotate daily and are deleted after 48 h; raw IPs, file names and file contents are never stored. Live presence uses Valkey sorted sets only. Any analytics failure is swallowed; the site never fails because of analytics.
- Consequences: cookieless by default; the optional persistent anonymous ID is disabled for EEA/UK/CH visitors and when GPC is set.

## ADR-0016 — CSP split (public static vs admin nonce)

- Date: 2026-12-06 · Status: accepted (mandated by AGENTS.md §14)
- Decision: public pages enforce a non-nonce baseline (`object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests`) plus a strict Report-Only policy reporting to `/v1/csp-report`; admin and setup enforce a strict nonce + `strict-dynamic` CSP from `proxy.ts`.
- Consequences: public pages remain static and cacheable with AdSense; the admin gets the strongest policy.

## ADR-0017 — Traffic sources: the most specific host pattern wins

- Date: 2026-12-06 · Status: accepted
- Context: default rules overlap (`google.*` is search, `mail.google.com` is email, `gemini.google.com` is an AI assistant), and admins can reorder rules.
- Decision: when several host patterns match a referrer, the pattern with the most fixed labels wins (exact beats `label.*` wildcards); ties keep rule order. UTM parameters are checked before referrers.
- Consequences: classification does not depend on rule order for overlapping hosts.

## ADR-0018 — Text lengths are measured in grapheme clusters

- Date: 2026-12-06 · Status: accepted
- Context: Devanagari vowel signs are separate code points, so `.length` overcounts Hindi copy (e.g., "हिंदी" is 5 code points but 2 user-perceived characters).
- Decision: SEO title/description limits and visible headline limits are measured with `Intl.Segmenter` grapheme clusters (`graphemeLength` in `@formtools/shared/seo`); raw-length caps remain only as abuse bounds.
- Consequences: English and Hindi copy follow the same visible limits.

## ADR-0019 — OpenAPI from zod 4 JSON Schema

- Date: 2026-12-06 · Status: accepted (implemented in P2, see ADR-0026)
- Decision: build the OpenAPI 3.1 document from the shared zod schemas with zod 4's native JSON Schema output (draft 2020-12, which OpenAPI 3.1 uses), avoiding an extra dependency. Served only outside production.

## ADR-0020 — One outbound HTTP client

- Date: 2026-12-06 · Status: accepted
- Decision: all outbound calls (Google APIs, IndexNow, Cloudflare, internal web↔API) go through `@formtools/shared/http` on global `fetch`: per-request timeouts, retries with full-jitter backoff for idempotent requests only, Retry-After support, a circuit breaker, `redirect: 'error'`, typed AppErrors. URLs come only from code or owner settings, never from visitors.

## ADR-0021 — Package scope `@formtools`

- Date: 2026-12-06 · Status: accepted
- Decision: workspace packages are named `@formtools/*`. They are private and never published; the public brand comes only from admin Settings (AGENTS.md §1), so the internal scope never appears in the UI.

## ADR-0022 — Local development services on non-default ports

- Date: 2026-12-06 · Status: accepted
- Context: developer machines often already run PostgreSQL or Redis on the default ports (this workstation runs a PostgreSQL 17 service on 5432). A client that silently reaches the wrong server fails with confusing authentication errors, and must never touch someone else's database.
- Decision: `infra/compose.dev.yml` publishes Postgres on `127.0.0.1:55432` and Valkey on `127.0.0.1:56379` (loopback only); `pnpm setup:dev` writes matching URLs into `.env` (`DEV_PORTS` in `infra/scripts/lib/dev-env.ts`). Production services publish no ports at all; they are reachable only on the internal Docker network.
- Consequences: the dev stack never collides with, or connects to, a locally installed database or cache.

## ADR-0023 — License policy in CI, inventory refreshed after merge

- Date: 2026-12-06 · Status: accepted
- Context: THIRD_PARTY_LICENSES.md must list every dependency, but requiring every dependency-update pull request to regenerate it would leave Renovate PRs permanently red.
- Decision: `pnpm licenses:policy` runs in CI on every pull request and push. It fails when a production dependency is outside the allowlist; SPDX expressions (`OR`/`AND`/`WITH`) are evaluated and anything unparseable fails closed. Exceptions exist only in a reviewed list keyed by the exact license string, so a license change forces a new review. The `License inventory` workflow regenerates the file on `main` after dependency changes and commits it as `github-actions[bot]`. `pnpm licenses:check` also fails when the committed inventory is stale; it is part of the release checklist.
- Consequences: a forbidden license cannot merge; the inventory can lag a merge by one workflow run. If branch protection rejects the bot's push, run `pnpm licenses:write` locally and commit the result.

## ADR-0024 — Database tests: PGlite in process, real PostgreSQL in containers

- Date: 2026-12-06 · Status: accepted
- Context: Docker is not available on the build workstation (owner-only install), yet schema constraints, privileges and migrations must be tested with real PostgreSQL semantics.
- Decision: `pnpm test` runs migrations, constraint, privilege and schema-contract tests on PGlite 0.6.1 (PostgreSQL 19.0 compiled to WASM, in process) and drives the node-postgres code paths (`runMigrations`, `createDatabase`, the migrate CLI) through pglite-socket. PGlite serves one connection at a time and ignores credentials, so the concurrent-migration (advisory lock) and login-role tests live in `*.integration.test.ts`. That suite starts the exact `postgres` image pinned in `compose.dev.yml` with testcontainers and runs in the CI `integration` job, or locally once Docker is installed. testcontainers' transitive install scripts are denied in `allowBuilds`. `ssh2` and `cpu-features` only build optional native SSH speed-ups that have JavaScript fallbacks (used only for SSH Docker hosts), and the `protobufjs` postinstall only prints version-scheme warnings.
- Consequences: nearly all database behavior is verified on every machine, including this one; the container suite covers the rest in CI.

## ADR-0025 — CI pipeline and dependency updates

- Date: 2026-12-06 · Status: accepted
- Decision: GitHub Actions workflow `CI` with three jobs. `verify` runs lint (ESLint + Prettier), typecheck, unit tests with coverage thresholds, build, `i18n:check`, `licenses:policy`, `db:check`, a migration drift check (`db:generate` must not change `packages/db/drizzle`) and `pnpm audit --prod --audit-level high`. `integration` runs the Docker-backed suites. `secrets` runs gitleaks over the full history from a digest-pinned image. Every action is pinned to a full commit SHA with its version in a comment, workflows default to `contents: read`, and checkouts do not persist credentials (except the inventory job, which must push). Later phases add e2e, Lighthouse CI, ZAP and the restore test as their own jobs. Renovate opens grouped PRs before 06:00 IST on Mondays, after a 3-day minimum release age, and keeps exact pins, action SHAs and image digests. Security fixes are not held to the schedule. TypeScript stays `<6.1.0` (ADR-0004) and Node.js stays on the 26 line.
- Consequences: deploying never depends on CI (AGENTS.md §2), but every push to GitHub runs the same checks as the local `pnpm check`.

## ADR-0026 — API request pipeline and route specs

- Date: 2026-12-06 · Status: accepted (confirms ADR-0019)
- Decision: `createApp(deps)` builds the Express 5 app from injected dependencies; `main.ts` only wires real connections. Middleware order follows AGENTS.md §13: request context (request ID + client address) → pino-http → helmet → CORS (site origin only) → origin guard (refuses cross-site browser writes) → body parsers (per-path size limits and content types) → routes (per-route rate limits → zod validation → handler) → 404 → central error handler. Each route is a spec (`defineRoute`: method, path, zod schemas for body/query/params, responses) that drives registration, validation (RFC 9457 field errors), `405` with `Allow`, and the OpenAPI 3.1 document (served only outside production). Request context lives in a `WeakMap` keyed by the request instead of augmenting Express types. Errors: `AppError`s keep their catalog status; body-parser errors map to catalog codes; connection failures (`ECONNREFUSED`, `57P0x`, `08xxx`, pool timeouts, …) become `DEPENDENCY_UNAVAILABLE` (503, retryable); anything else is `INTERNAL`, logged with its stack and never exposed in production. Security headers come from `@formtools/shared/security` constants (the CSP as a directive map, so every server emits the same policy).
- Consequences: the documented API cannot drift from the validated one, and handlers never see unvalidated input.

## ADR-0027 — Client IP and CGNAT-aware rate limits

- Date: 2026-12-06 · Status: accepted
- Context: Indian mobile networks put many visitors behind one carrier-grade NAT address, so per-IP limits alone would block real people; IP addresses are personal data.
- Decision: the client address is `CF-Connecting-IP` only when the TCP peer matches `TRUST_PROXY` (CIDRs or presets, checked with `node:net` `BlockList`); otherwise the peer address. `X-Forwarded-For` is never used for identity. The country comes from `CF-IPCountry` (ISO 3166 alpha-2 only; `XX`/`T1` dropped). Rate limits use express-rate-limit with rate-limit-redis on Valkey (prefix `ft:rl:<rule>:`, shared by every API instance). Keys are HMAC-SHA-256 pseudonyms (key derived with HKDF from the active encryption key) of the network — the IPv4 address or the IPv6 /56 — and, for visitor rules, network + User-Agent. Each endpoint combines a generous network ceiling with a tight per-visitor limit: contact 60/h + 5/h, CSP reports 600/min + 30/min, public reads 1200/min (network). When Valkey fails, limiters fail open and log it: an outage must never block the public site (AGENTS.md §11, §15). Cloudflare rate-limiting rules stay the edge backstop (P10/P12).
- Consequences: no raw IP address is stored or logged anywhere, not even inside Valkey keys; a shared address does not lock out its other users.

## ADR-0028 — Contact form spam controls and integration secrets

- Date: 2026-12-06 · Status: accepted
- Decision: the hidden honeypot field `website` passes schema validation; when it is filled the API answers with the normal `201` and silently discards the message (bots learn nothing). Turnstile is enforced only when both the site key (`settings.integrations`) and the encrypted secret exist; Siteverify runs through the shared HTTP client (5 s timeout, retries with one idempotency key) and, in production, the verified hostname must match `SITE_URL`. Messages store the country, never the IP. A privacy request must name its type (schema rule). Integration secrets are stored AES-256-GCM encrypted with a key ID, bound to their name as associated data (`INTEGRATION_SECRET_NAMES`), so a ciphertext cannot be swapped between integrations. A secret that cannot be decrypted (for example after a key was retired) makes the integration behave as unconfigured and is logged under `secretName` (the logger redacts every field called `secret`).
- Consequences: spam protection costs real visitors nothing until the owner connects Turnstile (P9), and a broken key degrades one integration instead of the form.

## ADR-0029 — CSP violation reports

- Date: 2026-12-06 · Status: accepted
- Decision: `POST /v1/csp-report` accepts `application/csp-report` (legacy `report-uri`), `application/reports+json` (Reporting API) and `application/json`, up to 16 KiB and 20 reports per request. Report URLs are reduced to origin + path (at most 200 characters) because query strings can carry personal data; keyword sources pass unchanged. Violations of enforced policies log at `warn`, report-only ones at `info`; the endpoint always answers `204` and is rate limited (ADR-0027). Reports are logged, not stored, in P2; the admin error-log view (P8) reads them from the logs.

## ADR-0030 — Process lifecycle and degraded operation

- Date: 2026-12-06 · Status: accepted
- Decision: `@formtools/shared/server/lifecycle` handles SIGTERM/SIGINT: stop accepting connections, drain HTTP for up to 8 s while sweeping idle keep-alive sockets, then close the database pool and Valkey (QUIT only when connected; otherwise just stop reconnecting). The whole shutdown must finish within 10 s or the process exits with code 1. `unhandledRejection` and `uncaughtException` log at `fatal`, flush and exit 1 so Docker restarts the container. The API boots without Valkey or PostgreSQL: Valkey commands fail fast (no offline queue, 1 s timeout), `/healthz` stays up and `/readyz` reports each dependency. Public settings and presets are cached in Valkey for 300 s and served from the cache while PostgreSQL is down. `test/main.test.ts` runs the real entry point as a child process (PostgreSQL 19 via PGlite over the wire protocol, Valkey unreachable) on every machine; `test/api.integration.test.ts` runs it against the pinned containers in CI: caching, rate limits shared by two instances, graceful SIGTERM, and Valkey and PostgreSQL outages.
- Consequences: deploys and outages degrade features instead of crashing the API; the rolling deploy (P12) can gate on `/readyz`.

## ADR-0031 — Shared database names and container test helpers

- Date: 2026-12-06 · Status: accepted
- Decision: `DATABASE_NAME` and `DATABASE_ROLES` live in `@formtools/config/env` and are used by the dev setup, migrations and tests; an infra test checks that `infra/postgres/init/10-roles.sh` and `compose.dev.yml` match them, because a shell script cannot import TypeScript. Docker-backed test services (`startPostgres`, `startValkey`) live in `@formtools/db/testing/containers`. They run the images pinned in `compose.dev.yml` with random passwords and are shared by the db, api and (P7) worker integration suites. Deprecated transitive dev dependencies (`@esbuild-kit/*` via drizzle-kit 0.31, `glob@10` via testcontainers' archiver) do not reach production; Renovate picks up their replacements when upstream ships them.

## ADR-0032 — Request locale from the root segment (`next/root-params`)

- Date: 2026-12-07 · Status: accepted
- Context: next-intl needs the locale while rendering on the server. Reading request headers makes pages dynamic, and next-intl's `setRequestLocale` has to be called in every page and layout (a missed call silently turns a page dynamic).
- Decision: `apps/web/src/i18n/request.ts` takes an explicit `locale` when the caller passes one (route handlers and metadata routes, where root params are not available) and otherwise reads the `[locale]` root segment with `next/root-params`. Server components call `getTranslations({ locale })` with the locale narrowed by `resolveLocale`. `app/[locale]/layout.tsx` is the root layout: `generateStaticParams` lists every locale and `dynamicParams = false`, so any other first segment is a 404. next-intl's `AppConfig` is typed from `en.json`, so a missing key is a type error.
- Consequences: every public page is prerendered (SSG/ISR) without per-page boilerplate.
- Amendment (2026-12-11): `dynamicParams = false` moved from the root layout to each page. Next.js 16.5 renders a route's unknown params on demand only when none of its segments forbids it (its static-path builder checks every segment), so a layout's `false` would also forbid the preset pages of ADR-0071, which render on their first visit. Every other page sets it (`app-config.test.ts` checks pages and layouts), so an unknown first segment is still a 404, including a root path that looks like a file (`/x.png`), which the proxy passes on and which would otherwise reach the home route.

## ADR-0033 — Public data cache and on-demand revalidation

- Date: 2026-12-07 · Status: accepted
- Decision: the web app reads public API data with `fetch` in the Next.js data cache (`force-cache`, `revalidate: 3600`, one tag per endpoint from `PUBLIC_DATA_TAGS`), and the `[locale]` layout revalidates hourly as a safety net (`app-config.test.ts` keeps the two values equal). After a change, the API and the post-deploy warmup POST to `/api/internal/revalidate` with an HMAC-SHA256 signature of `${timestamp}.${body}` made with `REVALIDATE_SECRET` (clock skew ≤ 5 min, body ≤ 4 KiB); the handler expires the requested tags at once (`revalidateTag(tag, { expire: 0 })`) and marks every page and root file stale. During `next build` the first failed API read switches the rest of the build to neutral defaults; at runtime a failed read throws, so ISR keeps serving the last good page. Exception (2026-12-11): under `next dev` there is no ISR page to keep, so a failed read uses the same defaults (one warning per endpoint) and the site runs without Docker; `next.config.ts` also loads the root `.env` in development, because `next dev` reads only `apps/web/.env*`.
- Consequences: admin edits show on the next visit without a rebuild; a captured request can only be replayed within the skew window and revalidating is idempotent. The optional Cloudflare purge is added in P9.

## ADR-0034 — One inline script on public pages

- Date: 2026-12-07 · Status: accepted
- Decision: the only inline script on public pages is `THEME_SCRIPT` (constant ES5, under 400 bytes) that sets `html[data-theme]` before the first paint from localStorage or `prefers-color-scheme`. `InlineScript` renders it as `text/plain` after hydration so React never re-runs it. Structured data goes through `serializeJsonLd`. `apps/web/src/security.test.ts` enforces that raw HTML comes only from these two components, that `InlineScript` only ever receives `THEME_SCRIPT`, and that public code never imports `next/headers`. Brand colours are CSS variables on `<html>` (no `<style>` injection).
- Consequences: no theme flash, public pages stay static, and the strict Report-Only CSP (P10) needs only one script hash.

## ADR-0035 — Responsibilities of `proxy.ts`

- Date: 2026-12-07 · Status: accepted (extended in P8)
- Decision: `proxy.ts` (Node.js runtime) executes the pure `decideProxy(pathname, settings)`: (1) maintenance mode answers every page and file, bots included, with a self-contained 503 page and `Retry-After`, except `/api/internal/*` and API paths; (2) `/<IndexNow key>.txt` is served from Settings; (3) files (last segment with an extension), API and internal paths pass through untouched; (4) pages go to next-intl's middleware (`as-needed` prefix, no detection, no cookie). The settings it needs live in memory and refresh in the background every 10 s; only the first request after boot waits (≤ 1.5 s). Failures keep the last known value and, before the first success, the site runs normally (fail-open). The matcher skips `/_next/static`, `/_next/image` and `/media/`. P8 adds the secret admin prefix rewrite and the nonce CSP here.
- Consequences: maintenance mode takes effect within about 10 s without a deploy, and an API outage can never take the public site down.

## ADR-0036 — License exceptions and platform-specific binaries

- Date: 2026-12-07 · Status: accepted (supersedes the exception format of ADR-0023)
- Context: the web app brings self-hosted fonts (OFL-1.1), Next.js pulls in sharp's prebuilt libvips (LGPL-3.0-or-later; the API needs sharp in P8 as well), and Browserslist reads caniuse-lite (CC-BY-4.0) during builds. Native packages are published per platform, so each machine installs different ones.
- Decision: an exception names a package or a package family (`@img/sharp-*`), the exact license strings that were reviewed, and the reason. Reviewed: the two Fontsource fonts (font files, not code; OFL permits embedding), `@img/sharp-*` (unmodified, dynamically linked server-side libvips — the case AGENTS.md §0.5 allows), and caniuse-lite (build-time data, attributed). Packages that declare `os`, `cpu` or `libc` are listed in a final "Platform-specific binaries" section of THIRD_PARTY_LICENSES.md that the staleness check ignores; the policy check still covers them on every platform it runs on, and CI (Linux) regenerates the section. The ESLint presets' plugins are devDependencies of `@formtools/config`, so lint tooling is not counted as shipped.
- Consequences: any other non-permissive production license fails CI, and a license change inside an excepted package fails until it is reviewed again.

## ADR-0037 — The Turbo cache skips `.next/standalone`

- Date: 2026-12-07 · Status: accepted
- Context: Turbo's cache writer cannot store some of the long pnpm symlinks inside the Next.js standalone output on Windows and warned on every build. The standalone folder is a deployment artifact that the Docker image builds itself (P12).
- Decision: `.next/standalone/**` is excluded from the `build` task outputs.
- Consequences: a cache hit restores `.next` without `standalone`; image builds always run `next build`.

## ADR-0038 — React and accessibility lint rules (completes ADR-0005)

- Date: 2026-12-07 · Status: accepted
- Decision: packages with React add `eslint-plugin-react-hooks` (`recommended-latest`, including the React Compiler rules), `@eslint-react/eslint-plugin` `strict-type-checked` (its hook rules are disabled because react-hooks owns them) and `eslint-plugin-jsx-a11y-x` `strict` for `.tsx` files; the web app also gets `@next/eslint-plugin-next` `core-web-vitals`. Every rule reports as an error. Interactive patterns are written so the strict rules pass: the command palette uses native buttons with `role="option"` outside the tab order (WAI-ARIA combobox with `aria-activedescendant`), and menus observe link activation and focus with document listeners instead of handlers on static elements. The only inline disables are the two reviewed `dangerouslySetInnerHTML` sites (ADR-0034), each with a description.
- Consequences: accessibility and React correctness problems fail lint before they reach the axe and Playwright suites.

## ADR-0039 — Self-hosted fonts

- Date: 2026-12-07 · Status: accepted
- Decision: `next/font/local` serves the Fontsource variable builds of Inter (Latin subset, preloaded, `adjustFontFallback: 'Arial'` to avoid layout shift) and Noto Sans Devanagari (Devanagari subset, not preloaded). The Devanagari face is part of the font stack only under `:lang(hi)`, so English pages never download it; Hindi pages get taller line heights. Font files are OFL-1.1 (ADR-0036).
- Consequences: no third-party font requests, `font-display: swap`, and minimal bytes per locale.

## ADR-0040 — Design tokens and the brand palette

- Date: 2026-12-07 · Status: accepted
- Decision: `packages/ui/src/theme.css` defines semantic colour, radius, shadow and motion tokens as CSS variables for light and dark themes and maps them into Tailwind v4 with `@theme inline` (the default palette is cleared so only tokens can be used). The owner picks one brand colour in Settings; `brand.ts` derives every accent shade in OKLCH (keeping the hue) and adjusts lightness until each pair meets WCAG 2.2 AA (text 4.5:1, UI 3:1) on both themes. The shades are set as `--brand-*` variables on `<html>`. `theme.test.ts` checks every documented text pair.
- Consequences: any brand colour the owner chooses stays accessible, and components never hardcode colours.

## ADR-0041 — The web server never binds to a loopback IP literal

- Date: 2026-12-07 · Status: accepted
- Context: a smoke test of the standalone build with `HOSTNAME=127.0.0.1` answered every unprefixed English URL with a 307 to itself. Next.js 16.5 checks whether a proxy rewrite is internal by comparing it with `http://<HOSTNAME>:<PORT>`, but the proxy's `request.nextUrl` reports loopback IPs as `localhost`. The next-intl rewrite (`/image-tools` → `/en/image-tools`) therefore looked external, was proxied back to the server, and hit the redirect that removes the default-locale prefix.
- Decision: `HOSTNAME` is part of the web env schema; a loopback IP literal (`127.0.0.0/8`, `::1`) fails boot validation with a message that says to use `0.0.0.0` (the container default) or `localhost`. Browser suites and Lighthouse run the server on `localhost`. `proxy-entry.test.ts` runs the real proxy and checks rewrites, the default-prefix redirect, maintenance and the IndexNow file. The web Vitest config inlines `next-intl` so its ESM build can import `next/server` in tests.
- Consequences: the misconfiguration cannot reach production silently, and locale routing has regression tests.

## ADR-0042 — Prerendered, server-rendered 404 pages

- Date: 2026-12-07 · Status: accepted; the browser side is amended by ADR-0046
- Context: the root layout is `app/[locale]/layout.tsx` (root params, ADR-0032), so there is no `app/not-found.tsx` and unmatched URLs got the bare built-in 404. A dynamic `[...rest]` catch-all rendered on every request and answered 500 when the API was down and the data cache empty (for example right after a deploy). A prerendered page that throws `notFound()` gets an empty error document from Next.js 16.5 (`<html id="__next_error__">`): the not-found UI appears only after JavaScript loads, so slow phones see a blank page and visitors without JavaScript see nothing.
- Decision: fallback rewrites in `next.config.ts` (Next.js applies them only after every page and dynamic route failed to match) send unknown URLs to `/[locale]/page-not-found`, prerendered for each locale. `NotFoundView` renders the 404 UI as ordinary page content and throws `notFound()` inside a Suspense boundary; Next.js then sets status 404 and keeps the prerendered HTML outside the boundary (documented in its app-render). Pages that would call `notFound()`, such as a hub with no tools, return `<NotFoundView />` and not-found metadata instead. `app/[locale]/not-found.tsx` stays as the boundary UI for client-side navigations. The experimental `global-not-found` convention is not used: it bypasses the layout and has no locale. Browser tests check the status, the server-rendered content and hydration.
- Consequences: unknown URLs cost no rendering, keep working while the API is down, and return 404 with the localized page and site layout in both locales. After hydration the boundary swaps in the same UI, which resets any form state, so the 404 page has no text field: its search entry is the link to `/search` that opens the command palette once JavaScript runs. Throwing `notFound()` from a client component during server rendering only would avoid the swap, but React then reports a recoverable hydration error (#419) in the console on every 404, so the throw stays on the server.

## ADR-0043 — Browser suites run against the production build with the API down

- Date: 2026-12-07 · Status: accepted
- Decision: Playwright runs every browser suite in six projects (Chromium, WebKit and Firefox, each on a phone and a desktop viewport; Firefox has no mobile emulation, so its phone project is a 360 px viewport) against the standalone production build, started by `e2e/serve-build.ts` the way the container starts it. The build is served on `http://localhost:3000`, the origin `next build` prerenders for without a `SITE_URL` (`app-config.test.ts` keeps the two equal), so canonical and hreflang URLs in the HTML are those of the server under test. The server listens on `::` (dual stack) because browsers may try `127.0.0.1` before `::1`. Nothing listens on `API_INTERNAL_URL`, so every run also proves that public pages work while the API is down (AGENTS.md §15). Console errors and uncaught exceptions fail a test (expected 404s excepted). axe checks WCAG 2.2 A/AA on one page per template in light and dark themes after animations settle. CI runs the suites in an `e2e` job and keeps the report and traces of a failed run for 7 days.
- Consequences: a theme, hydration or accessibility regression in any engine fails CI. The first run found two real bugs: the theme toggle applied the server snapshot (`system`) during hydration, so a stored light/dark choice flipped to the OS theme for a frame and every colour transition ran (now a deterministic test), and the brand link's accessible name did not contain its visible text (WCAG 2.5.3).
- Amendment (2026-12-07): axe runs in legacy mode (`setLegacyMode()`: `axe.run()` inside the page). The default mode finishes each run in an extra blank page, and opening it crashed Playwright's WebKit on Windows in about one run in ten. The rules are the same; only cross-origin frames go unchecked, and the pages under test have none. A test plants an unlabeled button after hydration and expects axe to report it, so a clean result always means a checked page.
- Amendment (2026-12-09): tool tests process real photos in every browser, so local runs use at most four workers (CI keeps two). Eight workers on a 16 GB workstation ran out of memory ("Zone Allocation failed", WebKit "Target crashed"). axe also checks a tool page showing a result and a setting error. In Playwright's Firefox 159 (build 1572) that page crashed the tab: once a Web Worker has finished a tool task, reading `Element.prototype.ariaLabelledByElements` kills the content process, even on a new element. Nothing else that was tried crashes it (other ARIA reflections, the accessibility snapshot, plain workers, OffscreenCanvas, blob URLs). The site never reads that property; axe does, for `aria-labelledby`, and falls back to the attribute when the property is null, as in browsers without ARIA element reflection. Before each axe run in Firefox the spec hides the getter, so every rule still runs. Remove the workaround when a Playwright Firefox update no longer crashes.
- Amendment (2026-12-10): this server still has no API. Preset tests run on a second server of the same build, started from its own copy of the standalone folder, against a stub API that publishes fixture presets (ADR-0071). The axe helper moved to `e2e/support/axe.ts` so that suite checks the open preset picker too.

## ADR-0044 — Legal pages are typed content modules filled from Settings

- Date: 2026-12-07 · Status: accepted
- Context: AGENTS.md §5 asks for about, privacy, terms, disclaimer and cookie pages as templates filled from Settings, in every locale, flagged for professional review. They must state only what is true of this system, and AdSense requires specific disclosures in the privacy policy.
- Decision: each locale has one TypeScript module (`apps/web/src/content/legal/{en,hi}.ts`) that turns `LegalFacts` (derived from the public settings in `facts.ts`) into typed documents: sections of paragraphs and lists made of text runs and links to pages, official policy URLs (`POLICY_LINKS`, verified 2026-12-07), email addresses or storage keys. Conditions are plain code: the advertising sections appear as soon as a publisher ID is set (AdSense reviews the policy before approval), the Turnstile paragraph only when the contact form uses it, the returning-visitor identifier only in anonymous-ID mode, the grievance officer and governing law only when filled in. The texts describe the real behaviour: tools run in the browser, analytics without cookies or stored IP addresses (daily salt deleted after 48 h, raw events kept for the retention days from Settings, now part of the public settings), contact messages kept for `CONTACT_RETENTION_MONTHS` (12) and then deleted by a worker job. "Last updated" shows Settings › Legal › effective date only when it is set. `legal.test.ts` checks, for all 768 combinations of the settings involved, that every locale has the same sections, blocks and links as English, that no text contains placeholders or stray spacing, and that titles and descriptions fit the search limits. One renderer (`components/legal-document.tsx`) prints the documents as server HTML with a table of contents (a disclosure on phones, a sticky list on wide screens). The pages carry no ads.
- Consequences: the owner fills Settings › Legal and the pages follow; a new locale without its legal module is a type error; wording changes are code changes that the parity test keeps in step across locales. The texts are a careful starting point, not legal advice: HANDOFF.md must flag them for professional review.

## ADR-0045 — The contact form runs without the validation library in the browser

- Date: 2026-12-07 · Status: accepted
- Decision: the contact page renders its labels on the server and hands them to a small client form. The form checks the fields against `CONTACT_LIMITS` from the dependency-free `@formtools/shared/contact` module (the API's zod schema is built from the same values), reads RFC 9457 problems without zod (`isErrorCode` and `errorCodeForStatus`, which `problemToAppError` now shares), and POSTs JSON to `/v1/contact` with a 15 s timeout. The submit button stays disabled until hydration, so a visitor without JavaScript can never send the message as a GET query string; a `<noscript>` note explains it. The honeypot is off-screen, `aria-hidden` and out of the tab order. Turnstile renders explicitly from Cloudflare's URL only when a site key is configured, and each token is reset after an attempt (tokens are single-use). Errors are linked with `aria-describedby`, focus moves to the first invalid field or to the success heading, and a repeated failure is announced again.
- Consequences: the contact page adds no validation library to the browser bundle, and messages, privacy requests included, never appear in URLs or logs. The strict report-only CSP planned for P10 must allow `https://challenges.cloudflare.com` for scripts and frames.

## ADR-0046 — The 404 status marker never reaches the browser as a failed boundary

- Date: 2026-12-07 · Status: accepted (amends ADR-0042)
- Context: in WebKit under load, a tap on "Search tools" on the 404 page sometimes did nothing. The Playwright trace showed the tap arriving while the page hydrated: the marker's `notFound()` was thrown again in the browser, the not-found boundary replaced the page content with a copy, and the tap landed on the removed link (no palette, no navigation). Catching the error above the marker stopped the swap but exposed a second problem: React reports a boundary that failed on the server as recoverable error #419, and when the client render of that boundary throws and is caught, React leaves the report queued and the next Suspense boundary to mount (the command palette's) logs it.
- Decision: `NotFoundStatus` (a client component) renders the `notFound()` signal inside its own Suspense boundary, followed by a component that reads `useSearchParams()`, all inside an outer Suspense boundary under a small error boundary. While the page is prerendered, the signal sets status 404 and the `noindex` tag; the search-params read then makes Next.js client-render the outer boundary (its documented bailout), so the HTML holds one client-rendered boundary with an empty digest, which React does not report. In the browser the signal throws again and the error boundary catches it, so the not-found boundary never swaps the page.
- Consequences: the prerendered 404 page stays in place through hydration (a browser test holds the scripts back and checks that the server-rendered heading is still in the document afterwards; it fails on the previous version in every engine), taps made during hydration are kept, and no 404 load logs an error. The page-level `not-found.tsx` remains the boundary UI for other `notFound()` calls.

## ADR-0047 — Root files and generated brand images

- Date: 2026-12-07 · Status: accepted
- Context: AGENTS.md §8 asks for `sitemap.xml`, `robots.txt`, `opensearch.xml`, `ads.txt` from Settings, an optional `llms.txt` and dynamic OG images with next/og from the brand settings. Before setup the site has no logo or favicon, only the "Site Name" placeholder with a monogram (§1).
- Decision: the root files are static route handlers outside `[locale]`, revalidated with the pages and by the Settings revalidation route (every `SITE_FILES` path); their bodies come from pure, unit-tested builders. `robots.txt` disallows `/api`, `/v1/` and both search pages and never names the admin path. `sitemap.xml` lists the home page, the visible hubs and the trust pages in both locales with hreflang alternates; `lastmod` appears only where a real date exists (the effective date of the dated policies). The search, offline and not-found pages and a passport hub without published presets are never listed. `ads.txt` is the Google line for the publisher ID plus the extra lines from Settings, and answers 404 (text/plain) until either exists. `opensearch.xml` points at `/search?q={searchTerms}` with a ShortName of at most 16 characters. `llms.txt` follows llmstxt.org and lists the hubs, trust pages and languages as text/plain. `/og.png` (1200×630), `/icon.png` (192 px) and `/apple-icon.png` (180 px) are drawn with next/og from the name, tagline and brand colour (accessible palette) and are used when no image is uploaded; `/favicon.ico` redirects (307) to the current favicon, and image URLs carry the brand version so caches refresh. Text in generated images is limited to the characters of the font next/og bundles (Geist Regular 1.800: ASCII, Latin-1 and common punctuation, ₹, €), checked by a unit test against the font's cmap. A name the font cannot draw (Devanagari, for example) falls back to the hostname, a tagline to the default description, so next/og never fetches fonts or emoji from public CDNs while rendering.
- License: next/og is @vercel/og 1.0.1 compiled into `next`, with satori 0.29.0 and @resvg/resvg-wasm 2.4.1 (all MPL-2.0), yoga (MIT), small MIT/ISC helpers and Geist (OFL-1.1). It runs only on the server and is used unmodified. MPL-2.0 is file-level copyleft, not GPL/AGPL, and §0.5 prefers but does not require permissive licenses on the server; §8 names next/og, so these are reviewed exceptions. `pnpm licenses list` cannot see compiled code, so the license check now also reads every manifest in `next/dist/compiled` (145 packages; every declared license is permissive except @vercel/og) and compares the modules and files of the next/og bundle with a reviewed list, failing when a Next.js update changes them; THIRD_PARTY_LICENSES.md lists both. Manifests without a license field (Next.js's React builds, busboy, querystring-es3, ignore-loader, constants-browserify, babel-packages) were checked by hand: their license files or upstream packages are MIT. satori's minified build may inline its own dependencies (yoga-layout, emoji-regex-xs; both MIT on npm). One bundled module is a pre-release (@shuding/opentype.js 1.4.0-beta.0) chosen by satori inside the stable Next.js release; the no-pre-release rule applies to the versions this repository pins.
- Consequences: crawlers, browsers and ad systems get correct root files from the first deploy, and a brand change reaches the images after revalidation. A site whose name is only in Devanagari shows its hostname in generated images until a Latin-script name or uploaded images are set (docs/BRANDING.md explains this). When the API is unreachable during a build, some routes render with defaults and without the `settings` cache tag (ADR-0033); the revalidation route and the post-deploy warmup refresh them by path.

## ADR-0048 — Lighthouse CI on the production build

- Date: 2026-12-07 · Status: accepted
- Context: AGENTS.md §15 sets Lighthouse budgets (mobile, ads off): Performance, Accessibility and Best Practices ≥ 95, SEO 100, lab LCP < 2.0 s, CLS < 0.05, TBT < 150 ms. Google Chrome is not installed on the build workstation, and LHCI's default aggregation (`optimistic`) asserts the best of several runs, which would hide a slow median.
- Decision: `pnpm test:lighthouse` runs `apps/web/e2e/lighthouse.ts` with tsx. It starts the standalone build with the browser suites' environment (`e2e/support/server.ts`: the API is down and no publisher ID is set, so ads are off), waits for the health route, requests each measured page once (the first request for a route loads its server code, which delayed the HTML of a cold `/hi` by about 400 ms and skewed that run; production is warmed after every deploy as well) and runs `lhci autorun` (@lhci/cli 0.16.1 with Lighthouse 13.6.0) on Playwright's Chromium (`collect.chromePath`), with Lighthouse's default mobile emulation and simulated throttling. Each URL runs five times (LHCI suggests more runs to dampen page variability; with three, one slow run could decide the result) and every assertion uses the median run (`aggregationMethod: median-run`). The budgets live in `apps/web/lighthouserc.json`; reports are written to `apps/web/.lighthouseci/` (filesystem target, never LHCI's public temporary storage). On Linux the Chromium sandbox is turned off (`--no-sandbox`), as Playwright does, because Ubuntu runners restrict unprivileged user namespaces; the only page loaded is the build under test. The home page is measured in every locale; the five key tool pages join in P11. The CI `lighthouse` job keeps the reports for 7 days. The runner stops the server's whole process tree (`taskkill /T` on Windows, where ending a parent leaves its children running).
- Consequences: a regression past any budget fails CI; local runs need only `pnpm build` and the Playwright browsers.

## ADR-0049 — V8 compile hints on the framework chunks

- Date: 2026-12-07 · Status: accepted
- Context: the first Lighthouse runs (ADR-0048) put Total Blocking Time on the English home page at 105–178 ms against the 150 ms budget. Traces with 4× CPU throttling showed one boot task of about 150–200 ms after the first paint. Instrumenting Turbopack's module instantiation found 158 ms spent instantiating 183 modules, 72 ms of it in React DOM alone and most of the rest in Next.js's router; the time is V8 compiling each module factory on the main thread when it is first called (lazy compilation). The site's own client code is about 15 % of the JavaScript, and the command palette and mobile menu already load on demand.
- Decision: after `next build`, `apps/web/scripts/compile-hints.ts` puts V8's explicit compile hint `//# allFunctionsCalledOnLoad` (Chrome 136+, documented at v8.dev/blog/explicit-compile-hints) on the first line of every chunk that Next.js lists in `.next/build-manifest.json` › `rootMainFiles`: the runtime, React DOM and the router, which every page runs while it starts. Chrome then compiles these files on a background thread while they download. Page chunks and lazily loaded chunks (the palette now, PDF and image engines later) keep lazy compilation, because most of their functions are not called on load. The step is idempotent and fails the build when the manifest no longer has a usable `rootMainFiles` list; a browser test checks that every served framework chunk starts with the hint.
- Consequences: with 4× throttling the boot task fell from about 150 ms to about 60 ms in Chromium; the users this helps most are on low-end Android phones running Chrome. Other browsers treat the line as a comment and behave as before. A Next.js upgrade that changes the build manifest stops the build instead of silently dropping the hint.

## ADR-0050 — The zlib license is allowed in browser code

- Date: 2026-12-07 · Status: accepted
- Context: UPNG.js (MIT), chosen for PNG quantization in ADR-0012, depends on pako 1.0.11, whose license is `(MIT AND Zlib)`. The license policy check (`pnpm licenses:policy`) rejected it because Zlib was not on the browser allowlist. AGENTS.md §0 allows permissive licenses only in browser code and names MIT, Apache-2.0, BSD, ISC, 0BSD and Unlicense. The zlib license is a short permissive license (OSI-approved, compatible with the GPL and with closed-source use): it asks only that the origin is not misrepresented, that altered versions are marked as altered, and that the notice stays in source distributions.
- Decision: `Zlib` joins the allowlist in `infra/scripts/lib/licenses.ts`, so an SPDX expression such as `(MIT AND Zlib)` passes. pako is used unmodified, and its notice is kept in THIRD_PARTY_LICENSES.md. Copyleft licenses stay blocked as before.
- Consequences: the PNG encoder keeps its only dependency; any other zlib-licensed package is allowed on the same terms.

## ADR-0051 — Tool engine structure and how it is tested

- Date: 2026-12-07 · Status: accepted; supersedes the date-fns part of ADR-0012
- Context: AGENTS.md §7 requires correct results on real files in every supported browser, tests with binary fixtures, property tests and at least 90 % line coverage in `packages/tool-engine`. Canvas, image decoding and pdf.js exist only in browsers, and browsers differ (Exif orientation in createImageBitmap, WebP encoding, AVIF and HEIC decoding, damaged files).
- Decision:
  - Pure modules (byte helpers, magic-byte detection, JPEG/PNG/WebP/GIF/BMP/HEIF header parsing, metadata stripping, density writing, orientation matrices, geometry and, later, search logic, page ranges and calculators) take bytes or numbers and return values or `Result`; they run in Node, in workers and on the main thread.
  - Fixtures are generated by `scripts/make-fixtures.ts` with sharp (libvips) and pdf-lib and committed. Node tests check the engine against these independent implementations: libvips decodes what the engine writes, and the fixtures themselves are checked first (`src/fixtures.test.ts`).
  - Browser modules (canvas, decoding, encoding, and later pdf.js rendering and workers) are tested with Vitest browser mode driving Playwright in Chromium, Firefox and WebKit. Every browser test runs in all three.
  - Coverage is measured over the Node and Chromium runs, because V8 coverage needs Chrome's DevTools protocol; thresholds are 90 % for lines, functions and statements and 85 % for branches. CI installs the three Playwright browsers before `pnpm test`.
  - date-fns is not used. The calculators need whole calendar dates only (years, months and days between two dates, with explicit rules for month ends and 29 February), which is a few lines of integer arithmetic with property tests; a library would add bundle weight and its own month-end rules to a result people use for eligibility.
- Consequences: engine behaviour is verified the same way in the three browser engines people use. A browser quirk found by a test is either handled in the engine or, when no browser-independent behaviour exists, written into the test with its reason.

## ADR-0052 — Image decoding, orientation and metadata

- Date: 2026-12-07 · Status: accepted
- Context: phone photos are large, often carry an Exif orientation and GPS data, and come as JPEG, PNG, WebP, HEIC or AVIF. iOS limits a canvas to about 16.7 million pixels. Portals check size, pixels, format and sometimes DPI.
- Decision:
  - The type comes from the magic bytes (ADR-0012); the header is read before decoding, so the original size and orientation are known without decoding. Images larger than the working size (longest side 4096 px and at most 16,777,216 px) are shrunk while decoding through `createImageBitmap` resize options; the returned size is checked, because a browser may ignore the options or resize before applying the orientation, and then the image is decoded again normally and shrunk on a canvas in halving steps.
  - Whether `createImageBitmap` applies the Exif orientation is measured once per thread by decoding a 2 × 1 JPEG tagged "turned 90°". When it does not, the engine turns the image itself with one canvas transform. The same orientation table produces the PDF placement matrix later, so photos are upright in every output.
  - Decode failures: HEIC gives `HEIC_UNSUPPORTED` with the "Most Compatible" help (ADR-0013); AVIF gives `FILE_TYPE_UNSUPPORTED` naming JPG, PNG and WebP; anything else gives `FILE_CORRUPT`. Firefox and WebKit show garbled image data as a blank or partial picture instead of failing, so only damage that stops every browser is reported as an error; the preview shows the rest.
  - Every output is stripped of metadata: in JPEG all APP1–APP13 and APP15 segments (Exif with GPS, XMP, IPTC), comments, JFXX thumbnails and bytes after the end marker go; JFIF, ICC profiles (APP2) and Adobe APP14, which is needed to read CMYK files correctly, stay. In PNG the tEXt, zTXt, iTXt, eXIf and tIME chunks and bytes after IEND go.
  - Density is written as JFIF APP0 in dots per inch and as PNG pHYs in pixels per metre, rounded so that reading it back gives the same whole number. When reading, an Exif resolution comes before JFIF and eXIf before pHYs, as libvips reads them; the engine's own files carry only JFIF or pHYs, so the two never disagree.
- Consequences: the downloaded file never carries the location or camera details of the original. Behaviour verified in Chromium, Firefox and WebKit is fixed by tests (ADR-0051).

## ADR-0053 — Target-size search

- Date: 2026-12-07 · Status: accepted
- Context: AGENTS.md §7 fixes the steps (quality binary search in [0.05, 0.95] with at most 10 iterations, 0.9 scaling, `TARGET_SIZE_UNREACHABLE` when dimensions are locked, then quality, upscaling and padding for minimum sizes, and a machine-checked verdict). The details decide how fast it is on low-end phones and what people get when a target cannot be met.
- Decision:
  - One search serves every lossy format: an ordered list of encoder levels and an encoder function. JPEG and WebP use qualities 0.05–0.95 in whole percentages, the precision the Chromium and Firefox encoders work in; PNG will use colour counts. At each size the lowest level is tried first, so a size that is far too large costs one encode; then the highest; then a binary search, at most 10 encodes per size. The highest level that fits is kept, which is the best-looking file under the limit.
  - When even the lowest level is too large and the dimensions are unlocked, the size shrinks by 0.9 and the search repeats, at most 40 times and never below 16 px. Every size is drawn from the working image again, so shrinking twice never blurs twice. When the dimensions are locked or the limits are reached, the result is `TARGET_SIZE_UNREACHABLE` with the smallest size reached; no file is offered, because the portal would reject it anyway.
  - When the best file is under the minimum even at the highest level, the size grows by 1/0.9 if enlarging is allowed, and only before any shrinking (shrinking already proved the larger size too large). If growing jumps past the whole range, the last file below it is used. The last resort for JPEG is comment segments that pad the file to exactly the minimum without changing a pixel. WebP and PNG have no standard filler, so such a file is returned with a failing size check, and the result card shows the amber warning with the fix.
  - The search measures finished files (metadata removed, density written), so the bytes it counts are the bytes people download. The verdict reads the downloaded file back (format, bytes, displayed pixels, DPI) instead of trusting the search's bookkeeping; the image size checker runs the same checks against a preset.
- Consequences: a photo far over the limit costs one encode per size until one fits, then about eight more. Property tests check the search's guarantees with a model encoder, Node tests with libvips, and browser tests with the canvas encoders of Chromium, Firefox and WebKit.

## ADR-0054 — Changing the DPI without re-encoding

- Date: 2026-12-07 · Status: accepted
- Context: the change-image-dpi tool exists because portals check the DPI a file states; re-encoding a JPEG only to change that number would lose quality for nothing. Stripping the Exif header (ADR-0052) also removes the orientation, so a phone photo would suddenly display sideways.
- Decision: for JPEG and PNG, `changeDensity` removes the metadata, writes the density (JFIF APP0 or pHYs) and copies the compressed image data byte for byte. A JPEG whose orientation is not 1 gets an Exif header holding only the orientation tag, so it displays as before; such a header carries nothing personal and is not reported as metadata. The new file is read back and must state exactly the requested DPI (1–65 535, the JFIF limit). Other formats (WebP, GIF, BMP, HEIC, AVIF) have no density field this engine writes; the tool converts them to JPEG through the image pipeline instead.
- Consequences: the pixels people uploaded are exactly the pixels they download, and libvips, browsers and the size checker read the new DPI.

## ADR-0055 — Image pipeline: plan, encode, verify

- Date: 2026-12-07 · Status: accepted
- Context: eleven image tools share one engine (AGENTS.md §5, §7). Their settings mix crops in the photo's own pixels, sizes in pixels, byte ranges, formats and DPI, and the browser may have reduced a huge photo to the working size (ADR-0052).
- Decision:
  - A job (crop, width, height, fit, format, byte range or quality, locked dimensions, enlarging allowed, DPI, background) is planned in pure code: the crop is given in the original's displayed pixels and mapped onto the working image; one missing side follows the crop's aspect ratio; with neither side given the output keeps the working size. Enlarging is measured against the original pixels, and without permission it is `IMAGE_TOO_SMALL` with both sizes. A crop may reach past the edges (zoomed out); that part is white for JPEG and transparent for PNG and WebP unless a white background is asked for.
  - Encoding: without a range, one encode at the chosen quality (PNG lossless). With a range, the target search (ADR-0053): JPEG and WebP over qualities, PNG over UPNG.js colour counts 2, 4, 8 … 256 and then all colours; a PNG that cannot get small enough gives `PNG_TARGET_UNREACHABLE`, whose message recommends JPG. WebP is written only where the browser's canvas encodes it (detected once per thread); elsewhere the file is a JPEG and the result says so.
  - Every result carries the verdict of its own bytes: format, byte range, the dimensions when they are fixed, and the DPI. A DPI that WebP cannot store is a failed check that the result card explains, not a silent omission. The result also lists what happened on the way: format fallback, resized, enlarged, padded.
- Consequences: tools that change the pixels first (signature cleanup, the name and date strip) reuse the same encoding and verdict. Outputs are at most the working size (4096 px on the longest side, 16.7 million pixels) because larger canvases fail on iOS; a portal that needs a larger file is not served by these tools, which HANDOFF.md lists as a known limitation.

## ADR-0056 — Signature cleanup

- Date: 2026-12-07 · Status: accepted
- Context: AGENTS.md §7 fixes the steps (grayscale, an adjustable Otsu threshold, pure white paper and dark ink, auto-trim to the ink plus padding). People photograph signatures on off-white paper with a phone (noise, uneven light, blue or black ink, dust) or upload drawn PNGs with transparent backgrounds, where paper and ink are perfectly separated. Many use low-end Android phones.
- Decision:
  - The crop (or the whole picture) is analysed at most 2048 px on its longest side (`SIGNATURE_MAX_SIDE`): portals ask for signatures a few hundred pixels wide, and the full 16.7-megapixel working size would need about 150 MB of pixel buffers. Transparent pixels count as paper. Grey levels are Rec. 601 luminance.
  - Otsu's threshold, with one refinement: every level in a gap between the classes separates them equally well, and the middle of that gap is used (the convention of MATLAB's `graythresh`). Taking the first level would put the threshold on the ink itself, and a clean drawn signature would come out half-strength grey. People can set the threshold (0–254) instead; the result returns the threshold used, so the slider starts from it.
  - A picture is refused with `SIGNATURE_NOT_FOUND` (message: sign with a dark pen on plain white paper, in good light) when there is no ink, when more than 60 % of it is ink (a dark photo), or when an automatic threshold separates less than 40 grey levels of contrast (blank or evenly lit paper).
  - Cleaning: paper becomes pure white; ink is drawn in one colour, the average of the clearly dark pixels darkened to a luminance of at most 64 with its hue kept (blue ink stays blue, pencil becomes dark grey). Over 12 grey levels on each side of the threshold the ink fades into the paper, so strokes keep smooth edges.
  - Trimming: the bounds of the ink pixels that have at least two ink neighbours (single specks of dust do not stretch the trim). The padding is in output pixels (0–200). Without a size the ink keeps its pixels; with one side the ink fills that side inside the padding and the other side follows; with both, the ink is contained and centred. A layout with no room for the ink, or a side above 10 000 px, is `INPUT_INVALID`.
  - The cleaned picture goes through `encodeImage` (ADR-0055), so byte ranges, formats, DPI and the verdict work as in every image tool. Enlarging is always allowed (line art on white scales cleanly), and the result says `upscaled` when the ink has more pixels than in the original.
- Consequences: digital and photographed signatures come out as clean ink on white in Chromium, Firefox and WebKit (browser tests with the photographed fixture and drawn canvases). A dark border in the photo (a table edge, a deep shadow) counts as ink and stops the trim; the crop step and the threshold slider of the tool page (P5) handle it, and a very small signature on a large page photo needs the crop to be found automatically.

## ADR-0057 — Name and date strip, and fonts for canvas text

- Date: 2026-12-07 · Status: accepted
- Context: AGENTS.md §7 asks for a white strip below the photo with the name and the date, auto-fitted text in Latin and Devanagari, fonts loaded before drawing, a main-thread fallback where workers cannot load fonts, and the formats DD/MM/YYYY, DD-MM-YYYY and DD.MM.YYYY.
- Decision:
  - The output size includes the strip, which takes `stripRatio` of the height (10–40 %, `NAME_DATE_STRIP`; the registry default is 18 %). The photo is cover-fitted into the area above it with the usual planning (crop, `IMAGE_TOO_SMALL` unless enlarging is allowed). Without a height, the strip is added below the photo.
  - The name is normalized (NFC, single spaces, at most 80 code points, no control characters); the date is a calendar day printed in one of `STRIP_DATE_FORMATS`. Either may be left out, not both. Text is black, weight 600, inside a box with 5 % side and 12 % top and bottom padding, and centred by its ink (`actualBoundingBox*` of TextMetrics), not by its advance width.
  - Auto-fit: a binary search finds the largest whole font size at which every line's ink fits, measured on the output canvas with the loaded fonts. The name is tried on one line and broken into two at each space; the layout with the largest text wins, fewer lines on a tie. Text that would need less than 8 px is refused with `TEXT_TOO_LONG`, whose message names the fixes.
  - Fonts: the site's own Inter (Latin) and Noto Sans Devanagari files are described once in `FONT_FILES` (`@formtools/shared/fonts`); next/font needs literals, so a web test keeps `apps/web/src/app/fonts.ts` equal to them. The engine fetches the files, loads them with the CSS Font Loading API and registers both under one family with their unicode ranges, so the browser picks the face per character as CSS does. Nothing is measured or drawn until the thread's font set (`document.fonts` or a worker's `self.fonts`) confirms the text can be drawn. A failure is `FONT_LOAD_FAILED` (retryable) and is not cached. `canLoadFonts()` tells the worker layer whether a worker can draw text; where it cannot, the tool runs on the main thread.
  - `DATE_INVALID` now means "not a real date" for every tool; the age calculator gets its own code for dates in the wrong order.
- Consequences: Browser tests in the three engines compare the strip's text widths with probe faces made from the same files, so the right faces are proven to draw Latin and Devanagari. Names in other scripts fall back to the device's fonts. When the size search may change the dimensions, the strip is scaled with the photo instead of being laid out again.

## ADR-0058 — PDF documents: opening, lossless re-save, merge and split

- Date: 2026-12-07 · Status: accepted
- Context: AGENTS.md §7 asks for mode A (re-save with object streams, metadata stripped), merge and split that keep page count and order, the errors `PDF_ENCRYPTED` and `PDF_CORRUPT`, and bounded memory. Files come from portals, scanners, phones and DigiLocker: many are digitally signed, some are PDF/A, some were edited many times.
- Decision:
  - pdf-lib reads and writes documents. Magic bytes and size come first (100 MB on desktops, 50 MB on phones; for merge, the files together). An encrypted file is refused with `PDF_ENCRYPTED` even when it opens without a password, because the engine never decrypts anything. A file pdf-lib cannot read, a document without pages, and a document that fails while its pages are copied or the file is written are `PDF_CORRUPT`. pdf-lib pauses every 1500 objects instead of every 100, which on large files saved seconds of waiting.
  - Lossless re-save: removes the Info dictionary, XMP packets, `/PieceInfo` (private application data) and page thumbnails; gives every stream a direct `/Length`; deletes every object the trailer cannot reach (old revisions, leftovers); deflates streams stored without a filter when that is smaller; writes object streams; numbers the new objects right after the last one left, so a second pass changes nothing. Page content, fonts and images keep their exact bytes. PDF/A files (`pdfaid:part` in the catalog's XMP) keep all XMP, and PDF/A-1 is written without object streams. pdf-lib always writes a PDF 1.7 header, and PDF/A conformance is not validated again.
  - Merge: 2 to 50 files (`PDF_LIMITS.maxMergeFiles`), read one at a time, pages copied in the given order into a new document; an error names the file (`fileNumber`). Split: each page, each range, or the pages of several ranges in one file (in the order given, each page once). Ranges are typed like "1-3, 5" (hyphens or dashes, at most 200 characters) and checked against the page count, which `PDF_PAGE_RANGE_INVALID` names. New documents carry no metadata and go through the same clean-up.
  - Every result is read back from its own bytes; the verdict checks the page count and, when one was asked for, the byte range. Notices: `not-smaller` (the re-save did not shrink the file) and `signature-invalidated` (the original carries a digital signature, which no rewritten file can keep valid; a portal that checks signatures needs the original).
  - Node tests read every output with pdf.js (its worker code in the same thread) as well as pdf-lib.
- Consequences: mode A never changes how a page looks and keeps text selectable. Merge and split keep each page's appearance, annotations included, but not bookmarks, the interactivity of form fields, tags or document JavaScript. A link to a page outside a part makes pdf-lib copy that page's objects too, so such a part is larger than its pages need. These are listed as known limitations for HANDOFF.md.

## ADR-0059 — Drawing PDF pages with pdf.js, and PDF to JPG

- Date: 2026-12-08 · Status: accepted
- Context: PDF to JPG and the target-size mode of Compress PDF (AGENTS.md §7) draw pages as pictures. pdf.js (legacy build, ADR-0012) normally parses in a worker of its own and draws on a DOM canvas, but the engine runs inside a Web Worker (ADR-0051), where there is no DOM. pdf.js 6.5 ships a renderer worker of its own, which shows how it is set up without one.
- Decision:
  - pdf.js loads on first use with its worker code in the same thread (`globalThis.pdfjsWorker`), so no second worker loads another copy of the parser. It is configured like pdf.js's renderer worker: canvases from OffscreenCanvas within the canvas limits (`EngineCanvasFactory`; a canvas that cannot be allocated is `CANVAS_LIMIT`), no SVG filters (`NoFilterFactory`; pdf.js then computes soft masks from pixels, and transfer functions are not applied), and in a worker the global scope as the document whose font set receives the fonts. pdf.js's own worker rendering is off. Its typings name only DOM canvases and documents, so the two values where the engine passes the worker equivalents are set with `Reflect.set`, with a comment. When pdf.js cannot load, the result is `PDF_RENDERER_UNSUPPORTED` and the next call tries again.
  - Fonts a PDF does not embed are drawn with the device's fonts: pdf.js's standard font files are not used, because the Liberation fonts among them are GPL-licensed (AGENTS.md §0.5). Its CMaps (BSD-3-Clause), image decoders (OpenJPEG BSD-2-Clause, PDFium's JBIG2 BSD-3-Clause, qcms MIT, pdf.js's wrappers Apache-2.0, BSD-2-Clause and MIT) and ICC profile (CC0-1.0) are passed as URLs (`PdfjsAssets`). The web app serves those three folders, not the QuickJS sandbox, which only PDF scripting needs and which stays disabled.
  - Pages are drawn as they print (`intent: 'print'`, form fields with their values) on white, one at a time, and each page is cleaned up after drawing. Files are checked by magic bytes and size first. A file that needs a password, or is encrypted without one (pdf.js reports the encryption filter), is `PDF_ENCRYPTED` (ADR-0058); a file pdf.js cannot read, or without pages, is `PDF_CORRUPT`.
  - Resolution: 36–600 dpi (`PDF_LIMITS`), lowered for a page too large for the working canvas size (4096 px a side, 16.7 million pixels; ADR-0055) to the highest whole dpi that fits, which the result reports as `resolution-reduced`. PDF to JPG encodes every chosen page, in the order given, as a JPEG at the chosen quality, without metadata, with its resolution in the JFIF header, and reads the file back for its verdict (format, dimensions, DPI).
- Consequences: the same code draws pages in a worker and on a page. Browser tests in Chromium, Firefox and WebKit check page sizes, where text, shapes and images land, page rotation, filled form fields and the stated DPI. The worker layer decides where PDF tools run in browsers whose workers lack OffscreenCanvas or a font set (`canLoadFonts()`). JPEG 2000 and JBIG2 images are not covered by fixtures, because no permissively licensed encoder runs in the fixture script; those decoders are pdf.js's own and covered by its tests.

## ADR-0060 — Compress PDF to a size: pages as pictures (mode B) and padding

- Date: 2026-12-08 · Status: accepted
- Context: Compress PDF takes a size limit (AGENTS.md §7). The lossless re-save (ADR-0058) keeps text, vectors and links but often cannot reach the limit, mostly for scans and photo-heavy files. Mode B draws pages with pdf.js (ADR-0059) and rebuilds the file from JPEGs. Some portals also set a minimum size.
- Decision:
  - The lossless re-save always runs first and is returned when it fits. Only then are pages drawn as pictures, which the result reports as `rasterized` so the result card can say that text can no longer be selected or searched and links no longer work. A digital signature still gives `signature-invalidated`.
  - Each page is drawn once at 200 dpi (lower for pages too large for a canvas, ADR-0059) and kept as a JPEG at quality 0.92 (its master), stored as a Blob, which browsers may keep outside the JavaScript heap. Every level is made from the masters (downscaled in halving steps), so pdf.js draws each page only once and is closed before the search.
  - Levels go from 60 dpi at quality 0.3 to 200 dpi at quality 0.9. There are 17 of them, each a tenth to a third larger than the one before when measured on a photo document and a text document. Below 60 dpi ordinary text stops being readable, so a limit that 60 dpi cannot meet is `PDF_TARGET_UNREACHABLE`. The error names the smallest file produced: the 60 dpi file or the lossless re-save, whichever is smaller. Its sizes are in the 1000-byte KB of limits, rounded up, like `TARGET_SIZE_UNREACHABLE` (both use `targetUnreachable`).
  - The search builds the smallest level first (too large: unreachable), then the largest (fits: done), then binary-searches between them: at most 6 builds. Only files that were built and measured are returned. A build stops as soon as its JPEGs alone pass the limit, which saves time and bounds memory. The 60 dpi build stops once it cannot get smaller than the lossless file. Rebuilt pages have the displayed size of the originals (rotation applied, so `/Rotate` is 0) and show one picture each. Progress counts the masters and the page pictures of up to 6 builds, and ends at its total.
  - A file under the minimum is padded with an unreferenced stream of spaces, which readers skip, sized in up to 6 corrections until the file lands in the range. PDF/A-1 files stay without object streams. When no filler size lands in the range, the file is returned unpadded and its verdict shows the miss (`padded` is reported only when padding happened).
  - `CANVAS_LIMIT` now speaks of a file, as PDF tools raise it too.
- Consequences: limits that pictures can meet are met with the sharpest pages that fit. Repeated JPEG encoding (master, then level) costs a little quality, which is invisible at the levels used. A 100-page document needs about 100 page drawings and up to 600 picture encodes, so the worker reports progress and can be cancelled. Tests in Chromium, Firefox and WebKit check that page sizes, rotation, colours and placement survive. They also check that one byte less than a result needs a coarser level, the unreachable cases and the padding cases. Node tests cover the lossless path, padding (including exact sizes and PDF/A-1) and a browser where pdf.js cannot load.

## ADR-0061 — JPG to PDF

- Date: 2026-12-08 · Status: accepted
- Context: JPG to PDF (AGENTS.md §7) asks for A4/Letter/Fit pages, margins, automatic orientation and an optional size limit. Most inputs are phone photos and scans: large JPEGs, often with Exif orientation and GPS data. The registry already sets the settings (`pageSize`, `marginMm`, `maxKb`; now typed by `PDF_PAGE_SIZES`).
- Decision:
  - One image per page, in the order given, at most `PDF_LIMITS.maxFiles` (50) images. That limit is now shared with merge and renamed from `maxMergeFiles`. Each image must fit the image limit, and all of them together the PDF limit; errors name the file (`fileNumber`; `forFile` now lives in core).
  - JPEGs with 8-bit greyscale or colour samples and Huffman-coded DCT (baseline, extended or progressive; `JpegInfo.precision` and `huffmanDct`) go into the PDF byte for byte after `stripJpegMetadata`: no quality is lost and Exif, GPS, XMP and comments are gone. The page applies their Exif orientation with the image matrix (`pdfMatrix`), so they are not decoded at all. A damaged scan inside an intact header is therefore not detected; PDF readers show such a file as they would show the JPEG.
  - Every other image is decoded by the browser upright, put on white, and stored as a JPEG at quality 0.92. This covers PNG, WebP, GIF, BMP, HEIC and AVIF where the browser decodes them, and CMYK, 12-bit, lossless and arithmetic-coded JPEGs. pdf-lib always marks CMYK JPEGs as inverted, which is wrong for some files, so the browser's reading is used instead.
  - Printed size: the image's pixels at the resolution it states (36–2400 dpi, `PDF_LIMITS.minStatedDpi`/`maxStatedDpi`; other values are mistakes), otherwise one point per pixel. A4 and Letter pages turn to landscape for wider-than-tall images. The image sits centred inside the margins (0–50 mm), made smaller to fit and never larger, so a 35 × 45 mm photo stated at 300 dpi prints at 35 × 45 mm. With `fit`, the page is the image plus the margins, within the 14,400-unit page limit of ISO 32000-1 Annex C (`PDF_LIMITS.maxPagePoints`). The arithmetic is in `pdf/geometry.ts` with unit and property tests.
  - Size limit: the file built from the images as placed is kept when it fits. When the images alone already pass the limit, that file is not built. Otherwise every image is decoded again into a master at up to 200 dpi at its placed size, and the picture search of ADR-0060 (moved to `pdf/raster.ts` and shared with Compress PDF) finds the finest level that fits. `PDF_TARGET_UNREACHABLE` names the smallest file produced. Files under the minimum are padded. Progress counts the images, and with a limit also the pictures and up to 6 builds, ending at its total.
- Consequences: photos keep their exact quality unless a size limit needs less. Browser tests in Chromium, Firefox and WebKit check, from real fixtures, the stripped bytes byte for byte, all eight orientations upright, other formats and CMYK, transparency on white, stated sizes, page sizes, order, the size limit (fit, pictures, padding, unreachable) and the input errors.

## ADR-0062 — Calculators: exact age and CGPA to percentage

- Date: 2026-12-08 · Status: accepted (completes the calculator part of ADR-0051 and the error promised in ADR-0057)
- Context: AGENTS.md §5 and §7 ask for the exact age in years, months and days between a date of birth and an "as on" date (leap years and month ends included, never a category relaxation), and for CGPA to percentage with a selectable formula and a default only when an official source names it. People use both results on application forms, so a result that is off by one day or one hundredth is a wrong answer.
- Decision (age, `calculators/age.ts`):
  - Both dates are `YYYY-MM-DD` calendar days from 1900-01-01 to 2100-12-31 (`AGE_CALCULATOR`), counted as whole days from `Date.UTC`; no time zone is involved. A date that does not exist or lies outside the range is `DATE_INVALID` with `field: 'birth' | 'asOn'`; an "as on" date before the date of birth is the new `DATE_ORDER_INVALID`. The same day gives age 0.
  - Month ends: when a month is too short for the day of birth, the anniversary in that month is its last day, the rule the report comparison already uses (`shiftYears`). Someone born on 31 January completes a month on 28 February (29 in leap years); someone born on 29 February completes a year on 28 February in common years. Every anniversary is counted from the date of birth itself, so the 31st comes back in March. The age is the last anniversary on or before the "as on" date (whole months, split into years and months) plus the days since it, so each later day adds exactly one day or completes one more month.
  - The result also gives the total months, total days, weeks and remaining days, the next birthday and the days until it (1–366).
- Decision (CGPA, `calculators/cgpa.ts`):
  - percentage = multiplier × CGPA + offset. The fixed formulas live in `CGPA_FORMULAS` (× 9.5, × 10, (CGPA − 0.75) × 10); `custom` takes a multiplier in (0, 100] and an offset within ±100 (`CGPA_LIMITS`). The engine has no default; the registry keeps `formula: null` until the page cites an official source for a formula.
  - A CGPA is 0–10 (`maxCgpa`, the largest scale in common use); a formula for a smaller scale limits itself (× 25 accepts CGPAs up to 4). `CGPA_OUT_OF_RANGE` names the CGPAs that the formula turns into 0–100 %, in hundredths rounded inwards, so both shown limits are accepted. `INPUT_INVALID` names the field (`cgpa`, `multiplier`, `offset`, or `formula` when no CGPA converts).
  - Exact decimal arithmetic: each number is read from its shortest decimal form (`String(value)`, at most 4 decimal places, otherwise `INPUT_INVALID`) as whole ten-thousandths; products stay exact in safe integers and the result is rounded half up to hundredths, with `rounded` telling the page that the shown value is rounded. With binary floating point, × 9.5 would round 28 of the 501 two-decimal CGPAs from 5.00 to 10.00 a hundredth too low (7.05 gives 66.97 instead of 66.98), and 7.1 × CGPA + 11 another 17.
- Errors from both calculators carry the form field in `details.field`, so the page can link each message to its input (AGENTS.md §6).
- Consequences: the calculators load no library and run in microseconds on the main thread, so they need no worker. Property tests check the age against an independent completed-years formula, the round trip from the date of birth and one step per day, and the CGPA results against BigInt arithmetic on the same decimals, including the limits named in the error. The page copy (P5) states the month-end rule and that the result is the calendar age without relaxations; notifications that give a range of birth dates decide eligibility.

## ADR-0063 — The engine worker: comlink, one task at a time, cancel by terminating

- Date: 2026-12-08 · Status: accepted
- Context: AGENTS.md §7 puts heavy work in Web Workers (OffscreenCanvas where available, a main-thread fallback that yields) and makes cancel terminate the worker. §15 loads engines only on their own pages, on first interaction or idle, and §2 names comlink. Phones have little memory for second copies of 100 MB PDFs, and the batch queue needs "Download all (ZIP)" (§6).
- Decision (tasks, `worker/tasks.ts` and `worker/protocol.ts`):
  - One typed table names the heavy work: `image`, `signature`, `nameDate`, `dpi`, `pdfLossless`, `pdfCompress`, `pdfToImages`, `imagesToPdf`, `pdfMerge`, `pdfSplit` and `zip`. Each task imports its engine on first use, so a tool page downloads only its own engine, and `prepare(name)` loads it ahead of time.
  - Inputs carry the size limits from Settings. URLs of fonts and pdf.js data must be absolute, because a worker resolves relative URLs against its own script.
  - Results cross threads as `TaskOutcome`: the value, or the error's code and details, which the page turns back into an `AppError`. Anything a task throws (a bug, memory) becomes `PROCESSING_FAILED`, and so does engine code that fails to download.
- Decision (worker and client, `worker/engine.worker.ts`, `worker/expose.ts`, `worker/client.ts`):
  - comlink 4.4.2 serves the table in the worker. `createEngineClient()` starts the worker on first use with `new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' })` and runs tasks one at a time, in the order given.
  - Input and result buffers are moved (transferred), not copied. The caller's input is empty afterwards, which `run` documents.
  - Progress reports travel on the worker's own channel beside comlink's messages; comlink ignores them because they carry no call id. They therefore arrive in order and before the result. A port per task was tried first and dropped: messages on different ports have no order between them, so the last steps could arrive after the result.
  - Cancelling takes an `AbortSignal` per task. A waiting task leaves the queue. A running task resolves `PROCESSING_CANCELLED` at once, its worker is terminated, which stops the work, and the next task starts a new worker. `dispose()` cancels everything.
- Decision (where tasks run):
  - The worker reports `canvas` (OffscreenCanvas with a 2D context, and createImageBitmap) and `fonts` (a FontFaceSet). Tasks that need a canvas (pictures, pdf.js pages, JPG→PDF), or a canvas and fonts (name and date), run on the page when the worker lacks them, as in Safari before 16.4.
  - Every task runs on the page when the worker cannot start, fails before answering (an `error` or `messageerror` event) or answers with an error. That client then stops trying workers.
  - On the page the engine awaits between steps, and a cancelled task stops at its next step.
  - A worker that fails during a task fails that task with `PROCESSING_FAILED`; the next task starts a new worker.
- Decision (ZIP, `zip/zip.ts`): fflate's `zipSync` with storing only (`level: 0`). JPEG, PNG and PDF files are compressed already, so storing is instant and needs no extra memory. Entry names are NFC-normalized, and characters that Windows or macOS refuse, or that would make folders, become "-". Names a batch repeats get "-2", "-3" and so on, ignoring case. An empty batch is `INPUT_INVALID`, and a failure is `ZIP_FAILED`.
- Next.js (checked with a throwaway page and reverted):
  - A production build (Next.js 16.5, Turbopack) bundled the worker from the transpiled workspace package into its own chunks. It starts through Turbopack's same-origin worker bootstrap (`/_next/static/chunks/turbopack-worker-*.js`, a classic worker). Tasks ran inside it in Chromium and Firefox, and in WebKit fell back as designed.
  - Needed in P5: the engine in `transpilePackages`.
  - Needed already: pdf.js's untyped worker module is now reached through the `#pdfjs-worker` subpath import, whose `types` condition reaches every program that compiles the engine. The ambient declaration it replaces was seen only by the engine's own program and failed the app's type check.
  - The server build copies the raw `engine.worker.ts` into static media as an asset. It is never loaded and contains nothing secret.
  - For P10: the CSP needs `worker-src 'self'` (no `blob:`).
- pdf.js's worker module, loaded inside the engine worker, also attaches a message handler to the worker scope and posts one "ready" message. It answers only pdf.js's own messages, and the client and comlink ignore that message.
- Consequences:
  - Heavy work leaves the main thread in browsers with OffscreenCanvas (Chromium, Firefox, Safari 16.4+), and older Safari still processes files on the page.
  - Node tests cover the protocol and the task table, including thrown errors and failed imports. A property test checks that the listed buffers move every view of any value, each buffer listed once.
  - Browser tests in Chromium, Firefox and WebKit run the engine on a MessageChannel on the page, so V8 coverage sees both sides. They cover results and errors, progress order, one-at-a-time order, cancelling (waiting, running, already aborted, `dispose` during start), the capability fallbacks, workers that cannot start, load or answer, a worker breaking mid-task, and inputs that cannot be sent.
  - The real engine worker is tested too: its capabilities equal what a plain worker offers in the browser, tasks go where the capabilities say, pdf.js draws inside it, and progress and cancel work.
  - Playwright's WebKit for Windows has no OffscreenCanvas, so there the canvas tasks take the page path. Chromium and Firefox cover canvas work inside the worker. `engine.worker.ts` runs only in workers, which V8 coverage cannot measure.
  - Writing these tests found that `FILE_TYPE_UNSUPPORTED` named every image format for tools that accept fewer; the input check now takes the tool's formats.

## ADR-0064 — Tool pages and the shared tool workspace

- Date: 2026-12-08 · Status: accepted
- Context: AGENTS.md §5–§8 and §15 ask for one page per tool and per size preset, in both locales, with server-rendered copy in a fixed order, a tool above the fold on phones, a shared workspace (dropzone, settings mirrored in the URL, result card with a machine-checked verdict, downloads, batch queue with a ZIP), and at most 120 KB of initial JavaScript on tool pages. The engine runs in a worker through `createEngineClient` (ADR-0063).
- Decision (pages):
  - One route, `app/[locale]/[slug]/page.tsx`, serves the tools and the size preset pages (`resolveToolPage`). `generateStaticParams` lists every tool with page copy and every preset page; `dynamicParams` is off, so other slugs fall through to the prerendered 404 (ADR-0042). A tool that is hidden (the passport photo maker before a passport or visa preset is published) is still generated and renders `NotFoundView`, as hubs do, so it appears once the page is revalidated.
  - Page copy lives in typed modules, one per page and locale (`apps/web/src/content/tools/<locale>/<slug>.ts`), checked against `toolPageContentSchema` (title ≤ 60, description ≤ 155 characters, 3–5 steps, 3–8 failure reasons, 5–8 FAQs) and for uniqueness across pages by a unit test. The page renders, in order: H1, the one-sentence answer, the workspace, How to, the preset spec table, Why uploads fail, FAQ, related tools, "Last reviewed" and sources. Admin overrides (title, description, intro, FAQs) join in P8.
- Decision (workspace):
  - The page picks one client component per engine kind (`tool.defaults.engine`) on the server, so a page loads only its own tool's interface. Every workspace is built from shared parts: dropzone (click, drag and drop, paste; the file input offers the camera on phones), settings fields, a queue of files with per-item status and progress, result cards and actions.
  - Texts come from the server: the page passes the raw `workspace` messages and the engine's error messages to the client, which fills them with a small formatter for the ICU subset the catalogs use (`{name}`, `plural`, `select`, `#`) in `@formtools/shared/i18n/format`. The browser never loads next-intl's message runtime or the catalogs.
  - The engine client is imported on first use (a file added, or a pointer on the dropzone), so it is not part of the initial JavaScript; the worker then loads only the task's engine (ADR-0063).
  - Processing starts as soon as a file is added and runs again when the settings change (debounced); a run whose settings are out of date is cancelled. Files are read again for every run, because inputs are moved to the worker. Results are kept as `Blob`s; previews and download links get object URLs that are revoked when their component unmounts.
  - Settings are mirrored in the query string with short keys and only where they differ from the page's defaults. They are read after hydration (never with `useSearchParams`, which would make the page client-rendered) and written with `history.replaceState`; invalid values are ignored. "Copy settings link" copies the address.
  - Downloads are named `{tool}-{w}x{h}-{kb}kb.{ext}` for images (KB rounded up, so the name never understates the size) and `{tool}-{kb}kb.pdf` for PDFs. "Download all (ZIP)" zips copies of the results in the worker.
  - The result card shows the exact byte count, and the verdict lists every requirement checked; each engine notice and error has its own message in every locale.
- Decision (engine assets): `apps/web/scripts/engine-assets.ts` copies pdf.js's `cmaps/`, `wasm/` (without QuickJS) and `iccs/` folders and the two text fonts into `public/engine/<package>@<version>/` before `next dev` and `next build` (git-ignored). The folder names carry the exact package versions, so the files are served with a one-year immutable cache; `src/lib/engine-assets.ts` builds the same paths from the installed `package.json` files, and the page turns them into absolute URLs before they reach the worker.
- Consequences: each tool page ships only its workspace, the shared parts and the formatter; the engine, pdf.js and fonts load when a file is added. Copy for every page and locale is type-checked and validated. A tool page keeps working while the API is down (presets and settings fall back to their defaults).
- Amendment (2026-12-09): `generateStaticParams` lists every slug of the registry (`TOOL_PAGE_SLUGS`: all tools and size presets). A slug without copy in the locale or without a workspace renders `NotFoundView`, like a hidden tool. Reason: when a client prefetches a slug that `generateStaticParams` left out, Next.js 16.5 raises its no-fallback error, strips the RSC request headers, and serves the fallback 404 page (ADR-0042). That page is an ordinary route, so the RSC cache-busting check (`validateRSCRequestHeaders`) compares the `_rsc` hash with headers that are gone and redirects. The redirect target fails the same check again, so the browser stops with "too many redirects". Next.js skips that check only for its built-in `/404`. The full browser suite caught this on the home and 404 pages, which link to tools whose pages are not built yet. The check guards CDN caches against poisoning, so it stays on.
- Amendment (2026-12-10): when a tool page goes away, its queue stops the running file and lets its runner go (`QueueStore.stop` configures it with nothing). Before, the stopped file went back to waiting and started again at once with the page's runner, whose engine had just been closed: a new worker started that nothing closed, and it went on through the rest of the batch after people had left. The page configures the store again when React mounts it again (Strict Mode), so queued work still resumes.
- Amendment (2026-12-10, size preset pages): the spec table formats its numbers with `formatNumber` and the locale's `intlLocale`, as the workspace does, so English pages also write 2,00,000 (en-IN) and the copy above the tool never disagrees with the result card; a content test holds the copy to the same grouping, and titles avoid numbers of a lakh or more.

## ADR-0065 — Image size checker: a report on the file people have

- Date: 2026-12-09 · Status: accepted
- Context: AGENTS.md §5 lists an image size checker that shows a file's KB, pixels, DPI and format and checks them against what a form asks for. People bring files they already have, often photos straight from a phone (HEIC), and need to know what to do when one fails. The result is a report, not a new file.
- Decision (engine): a `check` worker task (`checkImageFile`) runs the checks every image result is verified with (ADR-0053) on the file as it is. It reads headers only, so it needs no canvas or fonts, takes every image format the engine recognises by its magic bytes (HEIC and AVIF from their headers, without decoding them), and applies the size limit of the other image tools.
- Decision (settings):
  - Every field is optional and starts empty, so nothing is checked until people enter what the form asks for; the report says so (`noRequirements`). A minimum without a maximum is a valid range for the checker only (`readKbRange` gives `maxBytes: Infinity` when the maximum is not required); the tools that make files still require a maximum. Formats: any, JPG, PNG, JPG or PNG.
  - The KB rule of §7 decides (maximum × 1000 bytes, minimum × 1024 bytes). When a file fails only under that strictest reading, the report says that a portal counting KB the other way accepts it and gives the exact bytes that pass everywhere (`kbMax`, `kbMin`). The limits are compared as typed, because the bytes of a minimum are rounded up.
  - The hint under the KB fields ("A file passes at up to … bytes") is read from the fields as typed, not from the debounced settings (ADR-0064), in every tool. Appearing 400 ms after a keystroke, it moved the controls below it while people reached for them; the browser suite caught a WebKit click landing on the wrong place.
- Decision (report): the result card shows no preview or download, only the facts (KB, exact bytes, pixels as displayed, DPI or "No DPI", format), the verdict and notices. A photo whose Exif orientation turns it is reported, because portals that ignore the note see it stored sideways (orientations 5–8, with the stored width and height) or turned. The batch queue and status texts say "checked" instead of "ready".
- Decision (fix link): a failed file gets one "Fix it with …" link to the tool that fixes everything it failed, with the form's requirements in that tool's query string:
  - a DPI that is wrong alone → Change Image DPI (`dpi`), which keeps every pixel;
  - a wrong format with no size, pixel or DPI requirement → the image converter (`fmt`, `dpi`);
  - otherwise a tool that aims at a size and also writes the format and DPI: the photo resizer when width or height failed (pixels kept exactly, enlarging if needed), else Increase Image Size in KB for a file under the minimum and Resize Image to KB for the rest.
  - Empty requirements are written as empty parameters (`min=`), which now clear a field instead of being ignored, so the photo resizer's 20–50 KB default does not add a minimum the form never asked for. The maximum stays when the form gives none, because those tools need one; it is raised to the smallest whole KB that holds the form's minimum when the tool's own maximum is below it. A property test checks that every link opens a tool whose settings are valid and at least as strict as the form.
- Decision (fixes found on the way):
  - `useToolSettings` writes the address only once it shows the page's own query. In a client-side navigation Next.js renders the new page before it writes the new address, so the old page's settings were written over those of the link that was followed (the fix link opened the photo resizer with its own defaults instead of the form's requirements). The browser test follows the link and checks the fields.
  - `maxBytesForKb` and `minBytesForKb` multiply decimal limits exactly (up to 6 decimals): 2.01 × 1000 is 2009.9999999999998 in floating point, which gave a maximum one byte short. A property test compares them with exact integer arithmetic.
- Consequences: the checker needs nothing a phone browser lacks and answers almost at once, even for large files, because it reads headers only. Checking against a chosen exam or passport preset joins with the preset system (P5), which brings the preset picker to every image tool.

## ADR-0066 — Add name and date on photo, and workspaces that hold still

- Date: 2026-12-09 · Status: accepted
- Context: AGENTS.md §5 and §7 ask for a tool that prints the name and a date in a white strip under a photo (Latin and Devanagari, DD/MM/YYYY, DD-MM-YYYY or DD.MM.YYYY), on the engine of ADR-0057. §6 asks for zero layout shift. The browser suite showed that, on phones, where the settings sit below the result card, taps on a setting could land on another control: the card and the problem messages changed size a moment after people typed.
- Decision (the tool):
  - The name and the date are personal, so they are never written to the address, unlike every other setting (ADR-0064). They live only in the page, a copied settings link leaves them out, and the name field has autocomplete off so a shared computer (a cyber café) does not suggest earlier customers' names. The date format, strip height, size, pixels, DPI and format are mirrored as usual (`df`, `strip`, …).
  - The date uses the browser's date picker, with one button beside it: "Today" (the device's own calendar day, `localDayKey`) while empty, "Clear" once set, because some pickers cannot empty the field. Neither field has a default, so nothing is printed that people did not choose.
  - A name, a date or both are required. Having neither is shown only once a photo is added, so an empty page does not greet people with an error. The name is limited to 80 characters counted as the engine counts them (code points, after NFC), and pasted control characters become spaces. An impossible date has its own message.
  - Width and height are those of the whole image, strip included, as forms state them. They are kept exactly and small photos may be enlarged (both under "More settings", as in the photo resizer). The strip height is a whole percentage from 10 to 40, starting at the registry's 18. The page passes the site paths of the text fonts, which become absolute URLs before the task starts.
- Decision (workspaces that hold still, in every tool):
  - Problems appear once typing pauses, with the settings the files are processed with, and go with the keystroke that fixes them (`visibleProblems` over the settled and the typed plan, `usePlan`). The "fix the settings" line follows the same rule, as does the bytes hint (ADR-0065).
  - The result card keeps its layout while a file is processed. Until the first result, placeholders hold the place of the facts, the verdict and the download button. When new settings are applied, the last result stays, dimmed, with its downloads disabled, and the progress sits over its picture until the new result replaces it. "Process another file" stays visible throughout. The report card (ADR-0065) keeps its fix link (disabled while busy) and "Check another file" in place.
- Consequences: the page load is unchanged (the card appears only with a file). What remains is the growth from the first result's notices and from wrapped facts on narrow screens. Notes for tests: this WebKit build has no `OffscreenCanvas` in workers, so canvas tasks run on the main thread there (ADR-0063). Once, under load, a Playwright text fill that landed while a photo was processing lost its text; 20 instrumented runs never repeated it, and focus and the field stayed in place throughout. The browser test therefore types while the page is idle; people type key by key, which this does not affect.

## ADR-0067 — Crop image, and results that always match the page

- Date: 2026-12-10 · Status: accepted
- Context: AGENTS.md §5 lists a crop tool with rotate, flip and aspect presets. Phone photos often arrive sideways (an Exif orientation some portals ignore) or mirrored (selfies). §6 asks for 44 px touch targets, keyboard access and WCAG 2.2 AA, which includes an alternative to dragging (2.5.7). Until now a result stayed downloadable for the 400 ms debounce after a setting changed (ADR-0064), so people could download a file that no longer matched the page.
- Decision (engine):
  - `decodeImage` takes `turn`, an orientation applied after the Exif orientation. `combineOrientations` folds both into one draw, so turning costs no extra canvas. `original` is reported turned, and crops are measured in it (ADR-0055 is otherwise unchanged). The `image` task passes `turn` through.
  - `stepOrientation` applies the four buttons (turn left, turn right, mirror, flip) to the picture as shown. `turnMatrix` gives the CSS transform the editor draws the photo with. Canvas, PDF and CSS matrices therefore all come from the one orientation table. `orientationForTransform`, which only tests used, is replaced.
- Decision (shapes): `CROP_ASPECTS` are free, square, 3:4, 4:3, 3.5 × 4.5 cm (35:45) and 16:9. They are plain shapes, not any authority's photo rules. The registry's `2:2`, a duplicate of the square, is gone. Exam and passport rules come with the preset system, and only for published presets.
- Decision (the box):
  - The box is in whole pixels of the photo as turned. These are the original's displayed pixels, which is also what an `<img>` reports after applying the Exif orientation. The box always stays inside the photo, with at least 1 px a side.
  - It starts as the whole photo (free) or as the largest box of the shape, centred.
  - Dragging the middle moves the box. Eight handles, each a 44 px target, resize it. A free box moves only the sides that are held. A shaped box keeps its opposite corner when a corner is dragged (following the larger pointer movement), or grows evenly about its middle when a side is dragged. Both stop at the edges, and a drag never makes a side smaller than 48 CSS px on screen.
  - Turning takes a free box along with the photo, so it shows the same part. A shaped box would change shape, so it becomes the largest box again. Mirroring and flipping keep the box over the same part. A new shape gives the largest box of that shape; "free" keeps the box. "Start over" turns the photo upright and restores the starting box.
  - "Type exact pixels" offers width, height, left and top as whole numbers in range. A shaped box changes its other side with the one typed, and a box that would reach past an edge moves back inside. These fields are the alternative to dragging (2.5.7) and keyboard access (2.1.1), so the drawn box is hidden from assistive technology.
  - The photo is an `<img>` from the file's object URL, turned with a CSS transform about its centre, and at most 60 % of the screen height so the box stays in view.
- Decision (processing):
  - The output is the box at its own pixels, without resizing or enlarging. It is written as JPG (the default, quality 90), PNG or WebP, as in the converter, with metadata removed. There is no DPI field: Change Image DPI and the photo resizer set it.
  - One photo at a time (`batch: false`), because each photo needs its own box. The queue waits until the browser shows the photo, so the box exists before processing. A photo the browser cannot show (HEIC outside Safari, a damaged file) gets no editor and is processed whole, so the engine's error says what is wrong.
  - The shape, format and quality are kept in the address. The box and the turns belong to one photo, so they are not. A changed box is processed once dragging or typing pauses, with the settings' debounce.
  - `useToolQueue` is now `useQueueStore` plus `useQueueRunner`, for a tool whose settings depend on the files in its queue.
- Decision (every workspace: results that match the page):
  - Each workspace passes `liveKey`: the queue key of the settings as typed, or null while a setting has a problem. A result made with other settings is out of date from the first keystroke, drag or turn. It stays, with its downloads and fix link disabled, until the new result replaces it.
  - An out-of-date result keeps WCAG AA contrast. Only its picture is dimmed (opacity on the image, never on its caption). Its facts turn `fg-subtle`, and its verdict turns grey (`fg-muted` on `surface-sunken`, with a history icon instead of the tick or warning sign). Lowering the text's opacity, as ADR-0066 did while a file was processed, fails contrast: axe caught it once a setting with a problem kept a result out of date indefinitely.
  - In a batch, out-of-date rows are dimmed with their downloads disabled, and "Download all (ZIP)" includes only files finished with the settings on the page.
  - The status line asks for the settings to be fixed whenever files wait for that, not only while a file is still waiting.
  - `FormatField` and `QualityField` are shared by every image tool. `ChoiceField` can wrap its options onto several rows.
- Consequences:
  - What people download always matches the page.
  - Unit and property tests cover the box arithmetic. They keep any box inside the photo and of its shape under any drag, typed value or sequence of turns.
  - Orientation tests compose all 64 pairs against the Exif reference and check the CSS matrix.
  - Engine tests turn every tagged fixture in Chromium, Firefox and WebKit, including huge photos, and the worker turns a photo before cropping it.
  - Browser tests cover a shape, a turn, typed pixels, resizing and moving by drag, mirroring, the Hindi page, and the first-keystroke rule. axe checks the page with the box and the exact fields open.
  - Photos larger than the working size are reduced first (ADR-0055), so the box's pixels are scaled down and the result says so.

## ADR-0068 — The PDF tools, and tools that make one file from several

- Date: 2026-12-10 · Status: accepted
- Context: AGENTS.md §5 and §7 list five PDF tools: Compress PDF (lossless, or to a size), JPG to PDF, PDF to JPG, Merge PDF and Split PDF. The engine tasks exist (ADR-0058 to ADR-0061). The queue of ADR-0064 makes one result per file. Merge and JPG to PDF make one result from several files, in an order people choose. PDF to JPG and Split make several files from one. §7 limits PDFs to 100 MB on computers and 50 MB on phones.
- Decision (one file from several):
  - `CombineStore` holds the files in order and the one result, outside React like the queue. Its key is the settings key plus the files' ids in order (`combineKey`). A change of files, order or settings stops a run made for the old key, and the result is made again. When a change is undone before the new result is ready (a move and its opposite), the last result is current again and is not made twice. Cancel and failure clear the result, because it belonged to other files or settings; too few files clear it too. `stop()` lets the runner go when the page goes away, as the queue does (ADR-0064, amendment).
  - The workspace (`CombineWorkspace`) lists the files numbered, with a thumbnail (a document icon for PDFs), their KB, buttons to move each up or down and to remove it, and "Remove all". The order is what the PDF gets. At either end of the list the move button stays focusable but unavailable (`aria-disabled`): a disabled button would drop the keyboard focus of someone who has just moved a file there. The result card keeps its layout while a result is made, and an out-of-date result stays, greyed and without its download, as in ADR-0067.
  - Merge needs at least two PDFs and has no settings, so it has no "Copy settings link" and says when one more PDF is needed. JPG to PDF needs one photo; each photo must fit the image limit.
  - All the files together must fit the PDF limit. Over it, the engine reports `FILES_TOO_LARGE`, which gives the total and the limit in MB and says to use fewer or smaller files. Before, the same case reported `FILE_TOO_LARGE`, whose message speaks of one file.
- Decision (several files from one):
  - The result card lists the files of a result with a label ("Page 3", "Part 2"), their facts and a download each, then "Download all (ZIP)". It shows the first 8 files and a "Show all" button for the rest, so a 100-page PDF does not push the page down by default.
  - Download names say which page or part a file holds: `{tool}-page-3-{w}x{h}-{kb}kb.jpg`, `{tool}-part-2-{kb}kb.pdf`. A part of one page is named after its page. A result of one file keeps the usual name.
- Decision (settings):
  - Compress PDF: "Without losing quality" (the default, the lossless re-save) or "Under a size limit" (a maximum KB, with an optional minimum). The size preset pages (compress PDF to 100 KB, …) open with their limit. One PDF at a time.
  - PDF to JPG: the pages (empty for every page), the resolution (36–600 dpi, default 150) and the JPEG quality (default 85). One PDF at a time.
  - Split PDF: each range typed becomes a PDF (the default), every page becomes one, or the pages typed are kept together in one PDF.
  - JPG to PDF: the page size (A4, Letter, or the size of each photo), the margin (0–50 mm, default 10) and an optional maximum KB.
  - Page numbers are a new kind of field, `text`, mirrored in the address up to its length limit (200 characters). They are read as typed ("1-3, 5", with hyphens or dashes). Only the document knows its last page, so the engine checks the numbers against it, and `PDF_PAGE_RANGE_INVALID` now says which page the PDF ends at.
- Decision (the PDF limit on each device): a phone is a device whose main pointer is coarse and which cannot hover (`(hover: none) and (pointer: coarse)`). The static page states the phone limit, which most visitors see, and a computer raises it once the page runs (`usePdfMaxBytes`). Both limits come from Settings.
- Decision (originals): a PDF shows as a document tile with its KB, beside the result. Drawing a thumbnail of a PDF would load pdf.js on every PDF page even when it is not needed.
- Consequences: unit tests cover the store (order, undo, cancel, failure, stop), the plans, names, labels and facts of every PDF tool, and the page-number field in the address. The browser suite runs each tool on real fixtures in three browsers and checks the downloads' size and page count.

## ADR-0069 — The calculator pages: age and CGPA to percentage

- Date: 2026-12-10 · Status: accepted (the pages for the engines of ADR-0062)
- Context: AGENTS.md §5 and §7 ask for an exact age "as on" a date, for eligibility, without claiming category relaxations, and for CGPA to percentage with a selectable formula and a default only when an official source names it. The calculators take no files. The engines are pure functions that run in microseconds (ADR-0062).
- Decision (layout, `calculator-shell.tsx`): what people enter sits beside the result on wide screens and above it on phones. The result box keeps its height (`min-h-56`) whether it shows a prompt or a result, so typing does not move the page. A visually hidden status line reads the new result to screen readers. "Copy settings link" sits under the result. The result is worked out as people type, on the main thread, with no worker and no Process button. Problems appear and go as in the other tools (`usePlan`, `visibleProblems`, ADR-0066).
- Decision (age):
  - The date of birth is personal, so it stays in the page and never reaches the address. Its field has no "Today" button and browsers do not suggest a date. The "as on" date is a setting a link can carry (`on`), because a notification gives one date to everyone who applies. Empty means today.
  - "Today" is the device's calendar day (`useToday`). The static page is the same on every day, so it shows the prompt until the page runs.
  - Both dates are a new field kind, `date`: a `YYYY-MM-DD` day from 1900-01-01 to 2100-12-31 (`AGE_CALCULATOR`). The date picker offers only that range; a link with another value is ignored.
  - The engine's errors appear at the date they are about. A date of birth after today (the "as on" date empty) appears at the date of birth. A date of birth after an "as on" date people entered appears at the date changed last, where they are looking: people who open a link with the "as on" date change the date of birth last.
  - The result is the age in years, months and days, captioned with its date ("Age on 1 August 2026", or "Age today, …"). Under it are the same age in months, in weeks and in days, and the next birthday with the days until it. A note says that category relaxations are not added and must be checked in the notification.
- Decision (CGPA):
  - No formula is chosen at first (the registry has `formula: null`), and the page asks for one. The three listed formulas show their sums ("CGPA × 9.5"). "Another formula" takes a multiplier (0.01–100) and a number added afterwards (−100 to 100), each with at most 4 decimal places. Both numbers and the formula are settings in the address (`f`, `m`, `o`). The CGPA (0–10, at most 4 decimal places) stays in the page.
  - The number added may be negative. Its field uses the full keyboard, because the decimal keypad of iPhones has no minus sign. A hyphen or the "−" sign both count. Number fields now take `decimals`, and a field whose minimum is below 0 takes a minus sign.
  - The result is the percentage, with the sum that gave it ("7.05 × 9.5 = 66.98 %"). When the exact value had more than two decimals, a line says it was rounded. `CGPA_OUT_OF_RANGE` appears at the CGPA. A formula of one's own that turns no CGPA into 0–100 % marks both of its numbers (`cgpaFormula`).
- Decision (numbers in messages): limits and engine details print exactly, up to 4 decimals (`exactNumber`). Measured sizes keep one decimal (`number`), and the engine already rounds the sizes it reports. Before, one decimal for everything turned 0.75 into "0.8", and the size fields' minimum of 0.01 cm into "from 0", a value the field refuses.
- Decision (copy): on calculator pages the "Why uploads fail" section is titled "Common mistakes, and how to avoid them". The copy quotes the calculators' labels from the catalog (`ToolContentContext.calculator`). It names no university, board or exam, and cites no source, because it states no official rule. Its examples (15 March 2000 → 26 years, 4 months and 17 days on 1 August 2026; 29 February; 31 January; 7.05 × 9.5 = 66.98 %; (8 − 0.75) × 10 = 72.5 %) are checked by unit tests.
- Consequences: unit tests cover the field kinds (signed numbers, decimal places, days in the address), both plans, every message the views write in EN and HI, and exact limits. The browser suite runs both calculators in six projects, checks that the address holds neither the date of birth nor the CGPA, and runs axe on the error states.

## ADR-0070 — A quality floor while the picture can still get smaller

- Date: 2026-12-10 · Status: accepted (amends ADR-0053)
- Context: ADR-0053 lowers the JPEG or WebP quality all the way to 0.05 before it makes the picture smaller. With free dimensions and a tight limit, that keeps every pixel at a quality where colours shift and edges break into blocks: libvips fits the 1200 × 900 test photo under 20 KB at quality 0.3 without losing a pixel. A reviewer looks at a form photo at a few hundred pixels, where fewer pixels at a decent quality look clearly better. Writing the size preset pages, whose copy says how the tool trades quality against pixels, exposed this.
- Decision: the target search takes `shrinkFloor`, the lowest level it uses at a size that may still shrink. JPEG and WebP use quality 0.6 (`TARGET_SEARCH.shrinkFloorQuality`, one of `QUALITY_LEVELS`). At each size the search starts at the floor; when the floor's file is too large, the size shrinks by 0.9 as before. Levels under the floor, down to 0.05, are used only at the last size the search can reach: fixed dimensions (`lockDimensions`, on by default in the photo resizer and whenever a signature size is typed), the 40th shrink step, or the 16 px minimum. Fixed dimensions therefore behave exactly as before, and no limit that was reachable becomes unreachable. PNG has no floor (`null`), because fewer colours lose little on the signatures, scans and screenshots people save as PNG. Growing and padding towards a minimum are unchanged.
- Why 0.6: a judgment, recorded with its reason in `constants.ts`. Below it the browser encoders and libvips visibly blur colours and show block edges on faces; above it, extra quality buys less than extra pixels.
- Consequences: tight limits give smaller, clearer pictures, and the page copy says so ("lowers the quality only as far as the picture stays clear, then the number of pixels"). The pages of Resize Image to KB and the image compressor (EN + HI) were corrected to match. Property tests check that the search goes under the floor only at a size it cannot shrink further, shrinks only when the floor's file is too large, and still picks the highest level that fits at the size it chose; a libvips test and a browser test in Chromium, Firefox and WebKit compare free and fixed dimensions under a tight limit. Each shrink step still costs one encode, and the quality search runs once, at the size that fits.
- Also (review dates): every tool's `lastReviewed` is now the day its page copy last changed, taken from the history of its EN and HI copy. Before, all tools showed 6 December 2026, the day the registry was written, although their copy was written on 9 and 10 December.

## ADR-0071 — Exam, passport and visa presets on the public site

- Date: 2026-12-10 · Status: accepted
- Context: AGENTS.md §5 asks for `/exams/{slug}` pages (the verified spec table with its source and "verified on" date, tools set up for the exam, common rejection reasons, FAQ), for a passport photo maker hidden until a country preset is verified, and for only PUBLISHED presets to be routable and indexable; §6 asks for a searchable preset combobox, Hinglish included, in the tool settings. Presets are data the admin publishes (ADR-0009: the web app reads them from `GET /v1/public/presets`), long after the site is built. ADR-0042 keeps unknown addresses from rendering; ADR-0043 runs the browser suites with the API down.
- Decision (pages):
  - `/exams/[slug]` and `/passport-visa-photo/[slug]` (one page component) show a PUBLISHED preset of the matching kind. `generateStaticParams` lists the presets published when the site is built; the others render on their first visit and are then cached like every page (`dynamicParams`).
  - Only published slugs may render, or random addresses would each be rendered and cached. The public settings list every published preset (`publishedPresets`: kind and slug; the passport tools' visibility is derived from it and replaces `hasPublishedPassportPresets`, which counted passports but not visas). The proxy keeps that list with the settings it already refreshes in the background and rewrites any other preset address to the prerendered 404 page. Before it has ever loaded the settings it lets requests through: the page renders if the API answers, and a failed render is not cached. The API must drop its cached public settings whenever a preset is published or archived (P8).
  - Everything people read is server HTML: an H1 from the preset's name; a one-line answer with each file's format, size range and dimensions; the official source with its "verified on" date and a reminder to confirm with the official notice; one section per file with its spec table (format, size with exact bytes, pixels, size in mm, DPI, background, notes) and the tool that makes it, set up with the spec (photos in the photo resizer; signatures, thumb impressions and handwritten declarations in the signature resizer; PDFs in compress PDF; passport and visa photos in the passport photo maker); then rejection reasons, questions and related tools. JSON-LD: BreadcrumbList, and FAQPage when there are questions. Text missing in Hindi falls back to English (`pickLocalized`). Tools on these pages do not mirror their settings in the address (one page holds several), so the page address itself is the link that opens them set up.
- Decision (preset choices in the tools):
  - Tools whose registry entry has `examPresets` receive the published specs they can make, chosen on the server and embedded in the static page, so the picker costs no request and works offline; new presets reach the pages through the `presets` revalidation tag. Resize image to KB and the photo resizer take image specs with a maximum (the photo resizer only photos), increase image size takes specs with a minimum, the signature resizer takes signatures, thumb impressions and handwritten declarations, compress PDF takes PDF specs with a maximum, the size checker takes every image spec, and the passport photo maker passport and visa photos.
  - The picker is a searchable combobox above the other settings (the command palette's ARIA pattern and `normalizeSearchText`), shown only when there are choices. It searches the preset's name in every locale, the body that conducts it, its country, and the kind of preset and of file with the English, Hinglish and Hindi words people use for them (pariksha, hastakshar, anguthe, दस्तावेज़). The palette's Hinglish filler words (ka, ki, kaise) are left out, and a single letter already narrows the list. So any of these words finds choices on pages in either language.
  - Choosing one sets the fields from the spec: exact pixels when the spec gives them (enlarging allowed); otherwise its size in mm at the spec's DPI, or at 300 DPI when it states none (`PRESET_DPI_FALLBACK`; the DPI field shows it and the file records it); the first image format it allows, JPG first; a spec without a maximum keeps the tool's own. The choice is kept in the address (`preset=`), so a shared link opens with it, and is dropped as soon as a field no longer matches it, so the picker never names a preset the settings no longer follow.
- Decision (tests): ADR-0043's server keeps the API down. A second instance of the same build runs from its own copy of the standalone folder (Next.js writes regenerated pages into it) against a stub API that serves fixture presets and settings (fictional names, example.org sources). Preset tests use that instance and revalidate it with its own secret, so presets reach its static pages as they do after a publish.
- Consequences: no preset text is invented; every number on a preset page or in a picker comes from a PUBLISHED preset with its official source. A tool page carries a few hundred bytes per choice. Until an API runs (L1), there are no presets: the exam hub says so and the passport tools stay hidden.
- Amendment (2026-12-11, the pages as built):
  - The proxy checks every path that reaches a preset page's route (`presetPageTarget`): `/exams/{slug}`, `/hi/exams/{slug}`, and `/{segment}/exams/{segment}`, which it would otherwise pass on unchanged when it looks like a file. A first segment that names no locale, or a slug no preset can have (capitals, a dot), is a 404 even before the settings are loaded; any other slug is a 404 once the loaded settings do not list it. The 404 is a rewrite to the locale's prerendered 404 page on the request's own origin with its query, so a client navigation keeps its RSC headers and `_rsc` parameter and gets the 404 page without the redirect loop of ADR-0064 (a browser test navigates the app to an archived preset).
  - A file goes to the first tool that can make it, by the pickers' filters: the passport photo maker, the photo resizer, the signature resizer, resize image to KB, increase image size, compress PDF. A file that no tool can make (one without a limit the tools need) gets its table and a sentence saying so, never a tool with a limit the source does not state. Downloads keep the tool's name (AGENTS.md §6). The size checker is linked whenever the preset asks for pictures.
  - Title `{name} {files} size`, naming fewer kinds of file until it fits 60 characters, or the name alone; description: the one-line answer with the day of the check, or the answer alone, or a short sentence, whichever fits 155 first. Lists come from the catalog, because CLDR's Hindi list puts a comma before और.
  - A question and its answer are shown in the page's language only when both have it, otherwise both in English; English text on a Hindi page carries `lang="en"` (WCAG 3.1.2). Names are proper names and stay unmarked. Exam, passport and visa pages share the page type `exam`.
- Amendment (2026-12-11, the seed): `packages/db/src/seed-presets.ts` holds IBPS PO/MT, IBPS Clerk (CSA) and IBPS RRB, each read from its own official notice PDF (CRP PO/MT-XVI Annexure III, CRP CSA-XVI Annexure IV, CRP RRBs XV Annexure III, which give the same upload rules), with English and Hindi copy. The seed stores them VERIFIED with a first revision and never PUBLISHED, and the verifier it records says the reading was AI-assisted and needs review, so nothing reaches the site until a person publishes it in the admin. The pixels are the notices' preferred sizes, which the notes say. A DPI is set only where a notice gives one for the file. The photo's 4.5 cm × 3.5 cm is stored as 35 mm wide by 45 mm high, the portrait shape its 200 × 230 pixels have. The seed inserts only free slugs, so presets are archived, never deleted: a deleted seeded preset would come back. No passport or visa preset is seeded, because the official pages could not be read automatically (travel.state.gov answers HTTP 403); the passport photo maker stays hidden until one is published.

## ADR-0072 — The passport photo maker, and tools embedded in a page

- Date: 2026-12-11 · Status: accepted (builds on ADR-0067 and ADR-0071)
- Context: AGENTS.md §5 lists a passport photo maker that offers published country presets only and is hidden while none is verified; ADR-0071 makes it the tool for passport and visa photos on their preset pages. Those pages hold one tool per file, which the workspaces of ADR-0064 were not built for: each mirrors its settings in the address and takes pictures pasted anywhere on the page.
- Decision (the tool):
  - The chosen preset is the tool's only setting (`preset=` in the address, as in every picker). Its photo spec decides the photo: the crop box's shape, the exact pixels (its pixels, or its millimetres at its DPI, or at 300 DPI when it states none, as the picker sets other tools, ADR-0071), the byte range (a minimum alone has no upper bound; with neither, one encode at the registry's quality 0.9), the format (JPG whenever the spec takes it) and the DPI. The size is locked and a smaller box is enlarged to it.
  - The picker offers only passport and visa photo specs whose size can be made: 1 to 10,000 pixels a side (`presetPixels`).
  - The crop editor of ADR-0067 serves both tools. It now takes a ratio (any width ÷ height, not only the six named shapes) and shows the shape chooser only in the crop tool. The passport photo maker draws the box in the photo's shape; another preset turns it into the largest box of the new shape at once, and the line under the photo says which pixels the photo will have.
  - A photo waiting for a preset makes the picker ask for one (`aria-invalid`, the message linked to it), only once a photo is added (the rule of ADR-0066).
  - The tool crops and resizes; it does not replace backgrounds, clothes or light, which would need a person-segmentation model downloaded to the phone. Its copy says so and asks for a photo against a plain background, as official rules do. Its page states no country's rules: those live on the preset pages, with their sources.
  - The registry default `background: white | off-white`, which nothing read, is replaced by `quality`.
- Decision (tools embedded in a page that holds several): a workspace takes `embedded`. Its settings stay out of the address, which belongs to the page, so the page address is the link that opens its tools set up (ADR-0071). It shows no picker, because the page names its preset; the page passes defaults already set from the spec, and the passport photo maker takes the spec as `fixed`. A pasted picture reaches it only while the focus is inside it; before, one paste would have filled every tool on the page. Its headings become h3s under the page's h2 for its file (`NestedWorkspaceHeadings`).
- Decision (the sticky header): `html` keeps `scroll-padding-top: 5rem`, so a control that receives focus, a heading a link points to or a field with an error is never scrolled under the 4rem sticky header (WCAG 2.2 2.4.11, Focus Not Obscured); it replaces the `scroll-margin-top` the prose headings had. axe's target-size rule found it when a click left the turn buttons under the header on a phone. The axe helper now scrolls to the top before each run, because the header's links lying over content at an arbitrary scroll position are not targets that overlap.
- Consequences: unit tests cover the plan (pixels, millimetres at a stated or fallback DPI, ranges, PNG, a free box), the picker's filter and the queue keys; the crop tests pass ratios. Browser tests make the fixture passport's photo (exact pixels, at most its bytes, no metadata, the box keeping its shape), open the tool from a `preset=` link in Hindi, and run axe with a photo and the exact fields open.

## ADR-0073 — Guides, and Markdown drawn from an allowlist

- Date: 2026-12-11 · Status: accepted
- Context: AGENTS.md §5 asks for up to six evergreen guides in v1, in every locale, as server HTML (§8) with Article JSON-LD and the `content_3` ad slot between paragraphs (§9). §12 gives the admin a guide editor (Markdown with a preview, sanitized), and §14 allows `dangerouslySetInnerHTML` only for escaped JSON-LD and sanitized Markdown. Guides quote official rules, which must carry their source and the day it was read (§0.5).
- Decision (Markdown):
  - Guides are CommonMark with GFM tables. `mdast-util-from-markdown` 2.1.0 with the table extension (`micromark-extension-gfm-table` 2.1.2, `mdast-util-gfm-table` 2.0.1; all MIT, the parser remark uses) reads them into an mdast syntax tree (`lib/markdown.ts`).
  - React server components draw the tree from an allowlist of node types (`components/markdown.tsx`): paragraphs, H2–H4, emphasis, strong, inline code, line breaks, lists, links, block quotes, rules and tables. Raw HTML, images, code blocks, footnotes, references and front matter are left out. No HTML string is ever made, so there is nothing to sanitize and no `dangerouslySetInnerHTML`; React escapes every text. This is stricter than the sanitized HTML that §14 allows, and needs no HTML parser on the server.
  - Links: a site path of lowercase slugs becomes a link in the page's locale (`localizePath`, with an optional `#heading`); `#heading` stays on the page; an `https` address without credentials opens in a new tab and says so. Anything else (other schemes, `//host`, queries, odd paths) is shown as text without a link.
  - A heading takes the id written after it (`## Sizes {#sizes}`), the same in every locale, so a link to a heading works from every translation. The H2s make the "On this page" list.
  - `markdownProblems` lists what the page would leave out or get wrong: left-out nodes, heading levels outside H2–H4 or skipping one, links that cannot be followed or reach no heading, a repeated id. The content tests allow none; the guide editor (P8) shows them in its preview and refuses to publish while any remain.
- Decision (content):
  - Five guides in v1 (`content/guides/catalog.ts`, at most six): why uploads get rejected, KB, pixels and DPI, scanning a signature with a phone, a passport-size photo at home, and reducing a PDF's size. The copy is typed per guide and locale in the shape of `guideSchema`, so guides edited in the admin (P8) keep the same fields. It quotes the workspace's field labels from the catalog (`GuideContentContext`), so a renamed field cannot leave a guide naming a label that no longer exists.
  - Each guide names the tools it explains. Its page shows them as cards, its text links each of them, and each tool's page lists the guides that explain it (internal links from the registry, §8).
  - Facts quoted from notices come from `OFFICIAL_SOURCES` (`@formtools/shared/official-sources`): the document's address, its printed title and the day it was read. The seeded presets (ADR-0071) cite the same entries, so a newer notice changes in one place; `SEED_VERIFIED_ON` is gone. Guides quote one exam only as an example ("The IBPS PO/MT-XVI notice, for example, asks for …") and send people to their own notice.
  - Tests (`content/guides/content.test.ts`): every guide in every locale; the schema's limits; titles, descriptions and headings unique among guides and tool pages; no Markdown problems; the answer first; written heading ids, equal in every locale and apart from the page's own ids; links only to pages that exist in every locale and never hide (so no link to the passport photo maker); anchors that exist in the linked guide; every carded tool linked from the text; no placeholders; Hindi in Devanagari; sources from `OFFICIAL_SOURCES` with their day; and the cm-to-pixels table worked out with `toPixels`, the tools' own rounding.
- Decision (pages): `/guides` lists the guides. `/guides/{slug}` shows the H1, the first paragraph as the lead (the answer), "On this page", the text, the tools it explains, the other guides, then `PageReview`: "Last reviewed" and the sources with the day each was read, now shared with tool pages. Every guide is prerendered in every locale; any other slug is the prerendered 404 (`dynamicParams = false`). The footer lists the guides with the categories. The "On this page" label moved from `legal.contents` to `common.contents`, shared by legal pages and guides. The seeded presets' Hindi copy now uses the words the rest of the site uses (नोटिफ़िकेशन, पिक्सेल, काग़ज़).
- Consequences: guides are plain server HTML in every locale, readable without JavaScript. `MarkdownBlocks` draws any slice of top-level blocks, so P6 can place `content_3` between paragraphs. The sitemap, llms.txt and Article JSON-LD come with the next task. The parser runs only on the server: it adds 43 MIT packages to the production inventory and nothing to the browser chunks (checked in the build output). Browser tests in Chromium cover the server HTML of an English and a Hindi guide, the contents list, links that keep the language and reach headings of other guides, sources, the guide cards on a tool page, the footer link and 404s; axe checks a guide and the Hindi guides page.

## ADR-0074 — Every page in the sitemap and llms.txt, and structured data for tools and guides

- Date: 2026-12-11 · Status: accepted
- Context: AGENTS.md §8 asks for a sitemap of indexable URLs only, with a real lastmod and hreflang alternates, an optional llms.txt, and JSON-LD only for visible content: WebApplication (free, operatingSystem "Web"), FAQPage and Article, never ratings or reviews the site does not have. Until now `indexablePages` listed only the home page, hubs and legal pages.
- Decision (which pages):
  - One rule says whether a tool or size preset page exists: `publicToolPage` (`lib/tool-pages.ts`), the slug names a tool or size preset, its tool is visible and it has copy in the locale. The page renders the 404 view otherwise, and the sitemap lists a page only when the rule holds in every locale. The workspace table now has an entry for every engine (a new engine is a type error until it has one), so the old "has a workspace" check is gone, and the unused `staticToolPaths` with it.
  - Exam, passport and visa pages are listed when both the settings' `publishedPresets` (what the proxy routes, ADR-0071) and the published presets (what the page renders) name them. The guides page and every guide are listed.
  - `loadSiteIndex` reads the settings, the published presets and the guides' review days with the pages' cache tags, so a publish in the admin reaches the sitemap and llms.txt with the same revalidation as the pages (ADR-0033).
- Decision (lastmod): a tool page carries its tool's `lastReviewed`, a size preset page its own, a guide its `lastReviewed` (a content test keeps it the same in every locale, which CONTENT_GUIDE.md already asks for), and a preset page the instant the admin last saved it (`updatedAt`, now validated as an ISO 8601 instant). The home page, hubs and the guides page change with whatever they list, so they carry no date rather than a guessed one; legal pages keep the effective date.
- Decision (llms.txt): sections for the hubs, all tools, ready-made sizes, exam forms, passport and visa photos (the H1 of each preset page with its one-line requirements), the guides, the company and legal pages, and the languages. A section with nothing published is left out.
- Decision (structured data):
  - Tool and size preset pages: the Organization, a WebApplication named as the last breadcrumb and described by the answer under the H1 (`applicationCategory` by tool category, `operatingSystem` "Web", `isAccessibleForFree`, an Offer of price 0 in INR), and a FAQPage of the questions on the page. No rating or review: Google's software app rich result requires one, so these pages get no app rich result and Search Console may list the WebApplication as not eligible. Inventing ratings is forbidden (§8), so that is accepted.
  - Guides: the Organization and an Article with the H1 as headline, the opening answer as plain text as description, the review day as `dateModified`, and the Organization as author and publisher. No `datePublished` or image: the site has no first-publication date to state, and no picture in the guides.
- Consequences: crawlers and AI tools see every tool, size, guide and published preset in both languages, dated only where the date is real. Unit tests cover the page list, dates, the preset rule and the JSON-LD builders; browser tests check the built sitemap and llms.txt on both servers (with the API down and with published fixture presets), fetch every sitemap URL for its canonical, title and description, and compare each page's JSON-LD with what the browser shows on English and Hindi tool, size preset and guide pages.
