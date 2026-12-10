# MASTER PROMPT — Form-Ready File Tools Website (end-to-end build)

You are the principal engineer, product designer, SEO lead and security engineer for this project. Build the complete production system described below, end to end, autonomously. The owner is non-technical and will deploy what you produce, so correctness, safety and verification are your responsibility.

## 0. Operating rules (read first, follow always)
1. First action: save this entire prompt verbatim as `AGENTS.md` in the repo root and create `CLAUDE.md` containing only the line `@AGENTS.md`. Create `PROGRESS.md` (checklist of every phase/task in §17) and `DECISIONS.md` (ADR log). These files are the source of truth.
2. Work autonomously. Ask the owner only for things only they can provide (domain, accounts, API keys, installing system software). For everything else pick the safest sensible default, record it in DECISIONS.md and continue. Prefer boring, well-documented solutions over clever ones.
3. Execute phases in §17 in order. After each phase run the global checks (§16), fix every failure at its root cause, update PROGRESS.md, and commit (Conventional Commits). If your context resets, re-read AGENTS.md, PROGRESS.md and DECISIONS.md and continue from the first unchecked item. Never cut scope silently; anything deferred goes into HANDOFF.md "Known limitations" with the reason. Also update PROGRESS.md and commit after every completed task inside a phase (not only at the end of the phase), so work can resume safely if the session ends suddenly.
4. Verify, never assume. Before using a library, read the official docs/changelog for the exact installed version (use docs/web tools if available) and run `npm view <pkg> dist-tags`. Facts at time of writing (Dec 2026), re-verify them: Next.js 16.x is the latest stable line (16.5.x) and `middleware.ts` is renamed `proxy.ts` (Node.js runtime by default); Express 5.x forwards rejected promises from async handlers to error middleware and changed path syntax; Drizzle ORM stable is 0.45.x (1.0 is RC — never use rc/beta/canary of anything); Tailwind CSS v4 uses CSS-first config; Node.js 26 is Active LTS.
5. Quality bar (non-negotiable):
   - TypeScript strict everywhere (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`). No `any` (use `unknown` + narrowing), no `@ts-ignore`/`@ts-expect-error`, no unexplained non-null assertions.
   - No TODO/FIXME, placeholders, lorem ipsum, mock data in production paths, dead code or commented-out code.
   - Never skip, delete or weaken a test, lint rule or budget to get green.
   - Pin exact versions (no ^ or ~); commit the lockfile. Browser-bundled code: permissive licenses only (MIT, Apache-2.0, BSD, ISC, 0BSD, Unlicense). Server: permissive preferred; LGPL only for unmodified dynamically linked native libs (e.g., libvips via sharp); never GPL/AGPL runtime dependencies (e.g., do not use ua-parser-js v2+). Record everything in THIRD_PARTY_LICENSES.md.
   - Never invent facts (exam/passport specs, laws, statistics, ratings). Publish facts only from official sources with source URL + verification date; otherwise keep them DRAFT (not public).
   - Never implement anything that violates Google Search spam policies or Google publisher/AdSense policies, even if it would raise traffic or revenue.
   - Everything centralized (§4). No duplicated constants, strings or URLs.
6. If something can't be done in this environment (e.g., Docker missing), tell the owner the exact one-step fix, continue with everything else, and never fake a passing check.

## 1. Product
- What: a very fast, privacy-first website of free online tools that make photos, signatures and documents "form-ready" (exact KB, pixels, DPI, format) for exam, job, admission, passport and visa applications, plus related calculators.
- Audience: Indian students and job applicants (mostly mobile, low-end Android, slow networks), cyber-café operators who process many forms a day, and global users (passport/visa photos, upload size limits).
- Promise: "Upload → choose exam or size → download a file the portal accepts. Files never leave your device."
- Languages: English (default, no URL prefix) and Hindi (`/hi/...`). Adding locales later (es, pt-BR, id) must need only message + content files.
- Brand: nothing hardcoded. Name, tagline, logo, favicon, colors and social links come from admin Settings. Before setup show the neutral placeholder "Site Name" with an auto-generated monogram. Never imitate a government portal or competitor in name, look or wording. Write docs/BRANDING.md (how to choose a unique, trademark-safe name and domain).
- Revenue: Google AdSense with UX-first, policy-safe placements (§9); revenue tracked in admin (§12).

## 2. Tech stack (decided; change only via ADR)
- Node.js 26 LTS (`engines: >=26 <27`, `.nvmrc`), pnpm workspaces + Turborepo; dependency lifecycle scripts allowlisted (pnpm `onlyBuiltDependencies` or current equivalent).
- Web: Next.js 16 latest stable (App Router, React 19.x, Turbopack, `output: 'standalone'`), Tailwind CSS v4, Radix UI + shadcn/ui, lucide-react, next-intl (version supporting the installed Next.js), zod, web-vitals, comlink.
- Tool engines (browser): Canvas/OffscreenCanvas in Web Workers, pdf-lib, pdfjs-dist, UPNG.js, a small MIT zip library, date-fns. HEIC: native decode where supported; otherwise a lazy-loaded decoder only if license-compatible, else a friendly "convert to JPG" help message.
- API: Express 5 latest 5.x + TypeScript, zod, pino/pino-http, helmet, cors, express-rate-limit + Redis-compatible store, argon2 (argon2id), otplib, bowser, isbot, Google APIs client (AdSense Management API v2, Search Console API), sharp + file-type, nodemailer (optional).
- Jobs: BullMQ in a separate `worker` app.
- Data: PostgreSQL (newest stable major available as an official Docker image, ≥18, pinned) with Drizzle ORM 0.45.x + drizzle-kit (generated SQL migrations committed; never `push` in production). Valkey (BSD, Redis-compatible) for cache, rate limits, queues and live presence (verify BullMQ compatibility; if there is any issue use Redis and record an ADR).
- Infra: Docker Compose on one Linux VPS; Caddy as internal reverse proxy + media file server; Cloudflare in front (DNS, CDN, WAF, DDoS) through Cloudflare Tunnel (`cloudflared`, zero open inbound ports), with a documented alternative (proxied DNS + origin firewall allowing only Cloudflare IP ranges).
- Tests: Vitest + fast-check, Supertest, Playwright (Chromium, WebKit, Firefox; mobile + desktop), @axe-core/playwright, Lighthouse CI, autocannon, ZAP baseline scan (docker), gitleaks.
- CI: GitHub Actions (runs when the owner pushes the repo; not required for deploying).

## 3. Repository layout
- /apps/web (public site + admin UI) · /apps/api (Express) · /apps/worker (BullMQ processors and schedules)
- /packages/shared (zod schemas, types, ERROR_CODES, ROUTES, EVENTS, AD_SLOTS, constants, i18n messages, tool registry)
- /packages/db (Drizzle schema, migrations, seed, client factory)
- /packages/config (env schemas per app; tsconfig/eslint/prettier presets)
- /packages/tool-engine (pure image/PDF/calculator algorithms + worker entrypoints)
- /packages/ui (design tokens, public primitives, admin components)
- /infra (Dockerfiles, compose.dev.yml, compose.prod.yml, Caddyfile, cloudflared config, scripts/: bootstrap-server.sh, setup.ts, cloudflare-setup.ts, deploy.sh, rollback.sh, warmup.ts, backup.sh, restore.sh)
- /docs (DEPLOY.md, RUNBOOK.md, SECURITY.md, HANDOFF.md, CONTENT_GUIDE.md, ADDING_A_TOOL.md, BRANDING.md)

## 4. Centralization
- `packages/config`: every env var defined once with zod; each app validates at boot and exits with a clear message if invalid. `.env.example` documents all variables.
- `packages/shared/errors.ts`: `ERROR_CODES` → { httpStatus, i18nKey, retryable, logLevel }. All failures are `AppError(code, details?)`; UI messages come from i18n keys (EN + HI) and always say what happened and how to fix it.
- `routes.ts` (locale-aware path builders), `events.ts` (analytics events + zod payloads), `ads.ts` (ad slot registry), `tools/registry.ts` (one typed entry per tool: slug, category, engine, defaults, presets, SEO keys, related tools, ad eligibility, lastReviewed). Pages, navigation, sitemap, search index and analytics are generated from the registry.
- One module each for logging, HTTP client (timeouts, retries, typed errors), cache keys, feature flags, dates/time zones.
- Time: store UTC; an admin timezone setting (default Asia/Kolkata) defines report day boundaries.

## 5. Public site
- `/` home: search (Ctrl/Cmd+K command palette with Hinglish synonyms such as "photo ka size kam karna"), popular-for-exams chips, categories, top tools, trust strip (files stay on your device · free · works on mobile), short FAQ.
- Hubs: `/image-tools`, `/pdf-tools`, `/calculators`, `/exams`, `/passport-visa-photo`.
- Tools (v1):
  - Image: resize-image-to-kb, photo-resizer (exam presets), signature-resizer (auto-trim, background whitening, presets), image-compressor (batch), increase-image-size-kb, image-converter (JPG/PNG/WebP; HEIC per §2), crop-image (rotate/flip/aspect presets), change-image-dpi, add-name-date-on-photo, passport-photo-maker (published country presets only; hide the tool if none are verified), image-size-checker (KB, px, DPI, format; validates against a preset).
  - PDF: compress-pdf (target KB), jpg-to-pdf, pdf-to-jpg, merge-pdf, split-pdf.
  - Calculators: age-calculator (exact age "as on" a date, for eligibility), cgpa-to-percentage (formula selectable; show a default only if cited from an official source).
- Preset pages (real preconfigured tools with unique, helpful copy; ≤ 25 in v1): `/resize-image-to-{10,20,30,50,100,200,500}kb`, `/resize-image-to-1mb`, `/compress-pdf-to-{100,200,500}kb`, `/compress-pdf-to-1mb`, plus at most 3 pixel presets with clear demand (e.g., `/resize-image-to-200x230-pixels`). No other auto-generated pages.
- `/exams/{slug}`: verified photo/signature/thumb/document spec table (source link + "verified on" date), embedded preconfigured tools, common rejection reasons, FAQ. Only PUBLISHED presets are routable and indexable.
- `/guides/{slug}`: up to 6 excellent evergreen guides in v1 (why uploads get rejected; KB vs pixels vs DPI; scanning a signature with a phone; etc.).
- Trust/legal: `/about` (who runs the site, editorial and verification policy), `/contact` (form; categories incl. "Privacy request"), `/privacy`, `/terms`, `/disclaimer` (not affiliated with any government body; always confirm with the official notification), `/cookies`. Legal pages are templates filled from Settings; flag them in HANDOFF.md for professional review.
- System: 404 (search + popular tools; logged), error pages, `/search` (noindex), offline page, maintenance mode (503 + Retry-After for everyone including bots).
- Every public route exists in both locales.

## 6. UI/UX and design system
- Quality bar: original design with Linear/Vercel/Stripe-level polish — calm, trustworthy, fast. Do not copy any site's look.
- Mobile-first (360px baseline), touch targets ≥ 44px, perfect on low-end Android and iOS Safari; desktop uses the width well (content + optional right rail).
- Tokens as CSS variables via Tailwind v4 `@theme`: neutral scale, one brand accent from Settings (validate WCAG contrast; auto-derive accessible shades), radius, shadows, spacing, motion. Light/dark/system theme without flash using a tiny inline head script + localStorage (never read cookies on the server for public pages — keep them static).
- Fonts via next/font (self-hosted, subset, swap): a modern Latin sans + Noto Sans Devanagari; tuned Hindi line-height.
- Shared tool workspace (used by every tool):
  1. Dropzone: drag-drop, click, paste, mobile camera via file input; accepted formats and max size shown; keyboard accessible.
  2. Settings: searchable preset/exam combobox (incl. Hinglish synonyms), min/max KB, dimensions (px/cm/mm/in) with aspect lock, DPI, format; "Advanced" collapsible; settings mirrored in the URL for shareable links.
  3. Result card: before/after preview, badges (KB, px, DPI), green ✓ "Meets 20–50 KB · 200×230 px" or an amber warning with the exact fix; progress + cancel.
  4. Actions: Download (`{tool}-{w}x{h}-{kb}kb.jpg`), Process another, Copy settings link; batch queue with reorder/remove/per-item progress/"Download all (ZIP)".
- Global: slim sticky header (logo, search, language, theme), mega-menu (desktop), bottom sheet (mobile), breadcrumbs, footer (top tools, categories, legal, language). Subtle micro-interactions honoring prefers-reduced-motion. Skeletons; zero layout shift. Toasts for transient messages; offline banner.
- Accessibility WCAG 2.2 AA: landmarks, labels, visible focus, aria-live status, dialog focus management, errors linked via aria-describedby.
- Copy: simple and friendly. Hindi must be natural everyday Devanagari Hindi (keep common terms like KB, PDF, upload in English).

## 7. Tool engine (correctness is critical)
- All processing in the browser; files are never uploaded or logged. Heavy work in Web Workers (OffscreenCanvas when available; main-thread fallback that yields). Cancel = terminate worker. Revoke object URLs; downscale huge inputs early; respect iOS canvas limits (~16.7 MP).
- Limits (configurable): images 30 MB; PDFs 100 MB desktop / 50 MB mobile. Detect type by magic bytes. Apply EXIF orientation, then strip EXIF/GPS by default. Transparent images converted to JPEG are composited on white.
- KB rule (portals use 1000 or 1024): `maxBytes = maxKB × 1000`, `minBytes = minKB × 1024`; always display exact bytes.
- Target-size JPEG: crop/resize → binary-search quality in [0.05, 0.95] (≤ 10 iterations) → if still too big and dimensions unlocked, scale by 0.9 and repeat → if locked and unreachable, return `TARGET_SIZE_UNREACHABLE` with the smallest achievable size → if below minBytes: raise quality, then upscale if allowed, then (last resort) pad with a valid JPEG COM segment. Return the best candidate plus a machine-checked verdict.
- DPI: write JFIF APP0 density (dpi) into JPEG bytes and pHYs into PNG; parse back to verify.
- PNG targets via UPNG.js quantization; if unreachable, recommend JPG. WebP: feature-detect the encoder; fall back with a notice.
- Signature cleanup: grayscale → Otsu threshold (adjustable) → pure white background, dark ink → auto-trim to ink bounds + padding.
- Name/date on photo: white strip below the photo, auto-fit text (Latin + Devanagari; fonts loaded before drawing; render on the main thread if worker font loading is unsupported), formats DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY.
- PDF: Mode A lossless (re-save with object streams, strip metadata). Mode B target size (render pages with pdfjs-dist → JPEG at searched scale/quality → rebuild with pdf-lib at original page sizes; warn that text becomes non-selectable). Preserve page count/order; errors `PDF_ENCRYPTED`, `PDF_CORRUPT`. Process page by page to bound memory.
- JPG→PDF: A4/Letter/Fit, margins, auto orientation, optional target KB.
- Age: exact Y/M/D between DOB and the "as on" date (leap years, month ends); never claim category relaxations.
- Engine API: pure, typed, deterministic where possible, returns `Result<T, AppError>`; unit tests with real binary fixtures (rotated EXIF, CMYK JPEG, transparent PNG, HEIC, tiny/huge images, 0-byte, corrupt, encrypted and multi-page PDFs) + fast-check property tests for the search algorithms.

## 8. SEO, content and AI search
Goal: be the most useful, accurate and fastest page for each intent, strictly within Google Search Essentials and spam policies.
- All content (headings, steps, tables, FAQs) is server-rendered HTML via SSG/ISR; tools hydrate progressively; nothing important requires JavaScript to read (many AI crawlers do not run JS). With next-intl use the static-rendering setup (setRequestLocale + generateStaticParams).
- Tool page order: H1 matching intent → one-sentence answer → tool (above the fold on mobile) → How to (3–5 steps) → spec table (when preset) → "Why uploads fail & fixes" → FAQ (5–8 real questions) → related tools → "Last reviewed {date}" + official sources. Unique copy per page and locale. Follow docs/CONTENT_GUIDE.md (answer-first, specific, class 8–10 reading level, no fluff, cite sources, change "last reviewed" only when content really changes).
- Metadata API: title template `%s | {siteName}`; unique titles ≤ 60 chars and descriptions ≤ 155; canonical; `alternates.languages` en/hi/x-default; Open Graph/Twitter; dynamic OG images (next/og) using brand settings.
- URLs lowercase-hyphenated, no trailing slash; redirects managed in admin (301).
- `sitemap.xml` (indexable URLs only, real lastmod, hreflang alternates), `robots.txt` (allow public; disallow `/api` and `/search`; never list the admin path — protect it with auth and `X-Robots-Tag: noindex`), `opensearch.xml` (browser site search).
- AI crawler policy (admin-configurable; default allow all): search/user agents OAI-SearchBot, ChatGPT-User, Claude-SearchBot, Claude-User, PerplexityBot, Perplexity-User, Googlebot, Bingbot, Applebot; training agents GPTBot, ClaudeBot, Google-Extended, Applebot-Extended, CCBot (toggle). The Cloudflare setup must not block allowed bots (no "block AI bots" rule for allowed agents).
- JSON-LD (only for visible content; `<` escaped): Organization, WebSite, BreadcrumbList, WebApplication (free, operatingSystem "Web"), FAQPage, Article (guides). Never add ratings or reviews you don't have.
- Internal links generated from the registry (related tools, hubs, breadcrumbs).
- IndexNow on publish/update (key file at root). Google via sitemap + Search Console (never misuse the Indexing API). Verification meta tags (Google, Bing, Yandex) from Settings.
- `llms.txt`: optional, low priority (Google Search ignores it).
- Forbidden: doorway/thin/scaled pages, hidden text, cloaking (bots must see exactly what users see), keyword stuffing, fake dates or reviews, link schemes, locale/IP auto-redirects (show a dismissible language suggestion instead).

## 9. Ads (Google AdSense): revenue without hurting UX or policy
- Site verification: when a publisher ID is set, render `<meta name="google-adsense-account" content="ca-pub-…">` (for AdSense review), independent of ad serving.
- Load the AdSense script (next/script, afterInteractive, once) only if: ads enabled AND publisher ID set AND page type eligible AND not admin.
- Slots (packages/shared/ads.ts):
  - `content_1`: after the How-to section (separated from the tool by that section).
  - `content_2`: after the spec table / "Why uploads fail" text and before the FAQ heading, only on pages with enough content.
  - `content_3`: guides only, between paragraphs.
  - `rail_sticky`: desktop ≥ 1280px right rail, starting below the tool section, never overlapping content.
  - Auto ads, anchor ads and vignettes: OFF by default (admin toggles; if Auto ads are enabled, exclude the tool area).
- Hard rules (enforced in code and by automated tests):
  - No ads above the tool on mobile; the tool stays above the fold.
  - ≥ 150px between any ad and tool controls (upload, dropzone, process, download, next, presets); never inside the tool workspace, result cards, modals, drawers or menus, or during processing/waiting.
  - Elsewhere: ≥ 48px plus a non-interactive heading/paragraph between any ad and buttons, link lists, accordions, menus or pagination.
  - No ads on admin, setup, auth, 404/500/error, contact, search, offline, legal pages, maintenance, or pages with insufficient content.
  - Mobile: max 3 display units per page and ad density ≤ 25% of main-content height (stricter than the Better Ads 30% limit).
  - Label every unit "Advertisement" / "विज्ञापन". No misleading headings near ads (e.g., "Resources"), no click encouragement, no fake countdowns or "download starts in…" ad gates.
  - Reserve min-height per slot (CLS ≈ 0), lazy-load slots below the first viewport, collapse cleanly when unfilled or blocked.
- `ads.txt` from Settings (`google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0`) with correct content type and caching.
- Consent: AdSense "Privacy & messaging" (Google-certified CMP) for EEA/UK/Switzerland; DEPLOY.md explains setup. No non-essential storage before consent where required.
- Admin "AdSense readiness" checklist (automated): about/contact/privacy/terms present, ads.txt valid, sitemap reachable, no broken links, every indexable page has sufficient unique content, no ads on ineligible pages.

## 10. Internationalization
next-intl with locales `en` (default, `localePrefix: 'as-needed'`) and `hi`. All UI strings live in catalogs (no hardcoded text). Correct `<html lang>`; hreflang in metadata and sitemap; the language switcher keeps the same page; CI fails on missing keys.

## 11. Analytics (first-party, privacy-first)
- Tracker < 3 KB gz, no cookies by default: pageviews (incl. client navigation), engagement time (sent on visibilitychange/pagehide via sendBeacon), scroll depth 25/50/75/100, tool events (tool_open, file_added {type, size bucket}, process_success {ms, size buckets, preset}, process_error {code}, download), outbound clicks, internal searches (sanitized, truncated), Web Vitals (LCP, INP, CLS, TTFB, FCP), JS errors (message, fingerprint, url). Never file names, file contents or personal data.
- Transport: same-origin `POST /e` (batch ≤ 20 events, ≤ 8 KB) and `POST /e/ping` every 30 s while visible (live presence only; not stored in Postgres).
- Ingest: zod validation → bot filtering (isbot + heuristics) → rate limits tuned for CGNAT (Indian mobile networks share IPs; combine per-IP and per-visitor limits and never block aggressively per IP on public endpoints) → enrichment (country/region/city from Cloudflare headers, device/browser/OS via bowser, referrer → source category, UTM) → Valkey stream → worker batch insert every ≤ 2 s. If Valkey/DB is down, drop events silently; the site must never fail because of analytics.
- Identity: `visitorHash = sha256(dailySalt ‖ ip ‖ userAgent)`; salt rotated daily and deleted after 48 h; raw IPs never stored. Session = same visitorHash with gaps < 30 min. Optional persistent anonymous-ID mode (Settings) for returning-visitor metrics, disabled for EEA/UK/CH visitors and when GPC is set.
- Source categories: Search, AI assistants (chatgpt.com, chat.openai.com, utm_source=chatgpt.com, perplexity.ai, gemini.google.com, copilot.microsoft.com, claude.ai, …), Social (facebook, instagram, x/t.co, linkedin, reddit, youtube, whatsapp, telegram, …), Email, Referral, Direct. The mapping is editable in admin.
- Storage: `events` natively partitioned by month (BRIN on ts + btree on common filters); hourly/daily rollups for totals, pages, sources, geo, tech, tools/funnels, vitals (p75) and error groups. Raw retention 180 days (configurable), rollups forever. Partition creation and retention run as scheduled jobs.
- Live: Valkey sorted sets (last 5 min) → authenticated admin SSE stream every 3 s (keep-alive comment every 15 s): visitors now, top pages, sources, countries, recent events.

## 12. Admin panel
- Path: `/{ADMIN_PATH}` (env, random by default). Implement the admin in an internal route group; `proxy.ts` rewrites the secret prefix to it and returns 404 for direct internal access.
- Auth: email + password (argon2id), mandatory TOTP 2FA + hashed recovery codes. First run: `/setup` works only with the one-time SETUP_TOKEN printed by the setup script. `__Host-` session cookie (HttpOnly, Secure, SameSite=Strict), server-side sessions (idle 30 min, absolute 12 h, rotation on login), CSRF (Origin check + token), login rate limit + lockout backoff + optional Turnstile, no user enumeration. RBAC: OWNER, ADMIN, EDITOR, VIEWER. Audit log of every mutation; session list and revoke. noindex; no ads; admins excluded from analytics. Optional: a Cloudflare Access policy on the admin path (documented).
- Sections:
  1. Overview: visitors, pageviews, sessions, engagement, tool success rate, revenue, RPM, with period comparison, trend charts and a live widget.
  2. Realtime: visitors now, pages, sources, countries, event feed.
  3. Traffic: pages, landing/exit, sources/referrers (AI assistants as a first-class source), UTM, geo (map + table), devices/browsers/OS/screens, languages, new vs returning (if enabled), internal search terms, 404 report (one-click redirect), tool funnels (open → file → success → download) and error codes, Core Web Vitals p75 per page (pass/fail), JS error groups.
  4. Revenue: AdSense Management API v2 (read-only scope; daily sync + manual refresh; CSV import fallback): earnings by day/country/platform/page (where the API provides it), RPM, page RPM, impressions, clicks, CTR, revenue per tool page (joined with own pageviews), monthly goal tracker, AdSense policy issues and alerts. Money stored as integer micros + currency.
  5. SEO: Search Console (queries, pages, countries, devices; clicks, impressions, CTR, position; opportunity lists for positions 4–15 and high-impression/low-CTR queries), sitemap + IndexNow logs, content freshness (> 90 days since review), internal broken-link checker.
  6. Content: per-tool per-locale overrides (title, description, intro, FAQs) with preview; exam/passport presets with workflow DRAFT → VERIFIED (source URL, date, verifier) → PUBLISHED → ARCHIVED, plus history; guides editor (Markdown + preview, sanitized); contact inbox (incl. privacy requests: export/delete).
  7. Ads: enable switch, publisher ID, per-slot toggles and slot IDs, auto/anchor/vignette toggles, ads.txt editor with validation, readiness checklist, mobile density preview.
  8. Branding: name, tagline, logo (light/dark), favicon, default OG image, brand color (contrast-checked), social links, footer text, contact email.
  9. Settings: analytics mode and retention, AI crawler policy, verification tags, IndexNow key, timezone, maintenance mode, feature flags, alerts (email/Telegram), optional Cloudflare purge token.
  10. Redirects.
  11. Users & security: users, roles, 2FA reset, sessions, audit log, login history.
  12. System: health of web/api/worker/db/valkey, queues, cron runs, backups + "backup now", disk, version, error logs.
  13. Growth export: one-click ZIP of the last 28 days of key reports for monthly growth planning.
- Report UX: a global filter bar on every report with date presets (today, yesterday, 7/30/90 days, 12 months, custom), compare (previous period/year) and filters (path contains/equals, tool, preset, locale, country, region, city, device, browser, OS, source category, referrer, UTM source/medium/campaign, landing page, new/returning). Filters live in the URL (shareable) and can be saved as named views. Tables have sort, column toggle, pagination and CSV export. Charts read rollups so 12 months stays fast.
- Media uploads (logo/favicon/OG): ≤ 2 MB, PNG/JPEG/WebP only (no SVG), magic-byte check, re-encode with sharp, strip metadata, content-hash filenames, served by Caddy from a volume with immutable caching.
- Any settings/content change → invalidate caches → HMAC-signed on-demand revalidation in Next.js → optional Cloudflare purge.

## 13. API (Express 5)
- Modules: auth, users, settings, media, content, presets, guides, redirects, analytics, live, revenue, seo, ads, contact, system. Each one: routes → controller → service → repository (Drizzle), with zod schemas from packages/shared.
- Middleware order: requestId → pino-http (redact cookie, authorization, password, token, secret) → helmet → CORS (same-origin only) → body limits (JSON 100 KB; `/e` 8 KB) → per-route rate limits → auth/CSRF/RBAC (admin) → zod validation → handler → 404 → central 4-arg error handler returning RFC 9457 `application/problem+json` {type, title, status, code, detail, requestId, errors?}. No stack traces or internals in production.
- Client IP only from `CF-Connecting-IP` arriving through the trusted proxy chain (configure `trust proxy` precisely); never trust arbitrary X-Forwarded-For.
- Public endpoints: `POST /e`, `POST /e/ping`, `GET /v1/public/settings` (safe subset, cached), `GET /v1/public/presets`, `POST /v1/contact` (Turnstile when configured + honeypot + rate limit), `POST /v1/csp-report` (rate-limited), `GET /healthz`, `GET /readyz`. Admin endpoints under `/v1/admin/*`. OpenAPI generated from the zod schemas; docs only outside production.
- Reliability: graceful shutdown on SIGTERM (stop accepting, drain ≤ 10 s, close pools/workers); `unhandledRejection`/`uncaughtException` → log fatal → exit so the container restarts. Outbound calls (Google, IndexNow, Cloudflare) with timeouts, exponential backoff + jitter and a circuit breaker. Never fetch user-supplied URLs.
- OAuth refresh tokens encrypted at rest (AES-256-GCM, key from env, rotation supported).

## 14. Security (defense in depth; target OWASP ASVS Level 2 — nothing is unhackable, so layer controls)
- Edge: Cloudflare Tunnel (no open inbound ports), WAF managed rules, rate-limit rules for `/e`, `/v1/contact` and admin login (CGNAT-aware thresholds), Turnstile, SSL Full (strict), Always Use HTTPS, HTTP/3.
- Headers: HSTS (2 years, includeSubDomains), nosniff, Referrer-Policy strict-origin-when-cross-origin, `frame-ancestors 'none'` + X-Frame-Options DENY, Permissions-Policy (camera=(self), microphone=(), geolocation=(), payment=(), usb=()), COOP same-origin-allow-popups.
- CSP (deliberate trade-off): AdSense supports only a strict nonce-based CSP, and nonces force Next.js pages to render dynamically (no static/ISR/CDN caching). Therefore:
  - Public pages (static, no user-generated content): enforce `object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests`, plus a Report-Only strict policy reporting to `/v1/csp-report` for monitoring.
  - Admin and setup (dynamic, no ads): enforce a strict nonce-based CSP from `proxy.ts` (`script-src 'nonce-…' 'strict-dynamic'; object-src 'none'; base-uri 'none'`).
  - `dangerouslySetInnerHTML` only for escaped JSON-LD and sanitized Markdown (allowlist sanitizer).
- Data: parameterized queries only; separate DB roles (app role without DDL; migrator role); DB/Valkey only on an internal Docker network; Valkey password; least privilege everywhere.
- Supply chain: `pnpm audit --prod` fails CI on high/critical; gitleaks; Renovate (weekly, grouped); images pinned by digest; containers non-root, read-only root FS where possible, `no-new-privileges`, dropped capabilities, healthchecks, memory/CPU limits, log rotation.
- Server bootstrap script: unattended security upgrades, UFW default-deny inbound (SSH only), fail2ban, swap, time sync. SSH hardening steps documented with lock-out warnings.
- Backups: nightly `pg_dump` compressed + encrypted (age) to S3-compatible storage (R2/B2) with 7 daily / 4 weekly / 6 monthly retention; `restore.sh` tested in CI against an ephemeral DB.
- SECURITY.md: threat model, controls, incident response, key rotation.

## 15. Performance and reliability (enforced in CI)
- Public pages SSG/ISR. A post-deploy `warmup.ts` revalidates all pages so branding/settings appear immediately. Static assets immutable for 1 year. Edge caching for public HTML configured so cached pages keep serving during short origin outages (verify Cloudflare's current behavior and document it).
- Initial JS ≤ 120 KB gzip on tool pages (excluding ads). Engines and heavy libs (pdf.js, pdf-lib, zip, HEIC) load only on their own pages, on first interaction or idle.
- Lighthouse CI (mobile, ads off): Performance ≥ 95, Accessibility ≥ 95, Best Practices ≥ 95, SEO 100 on home + 5 key tools; lab LCP < 2.0 s, CLS < 0.05, TBT < 150 ms.
- Load test: `/e` sustains 500 req/s on 2 vCPU / 4 GB with p95 < 50 ms and zero 5xx.
- If API/DB/Valkey is down, public pages and all tools keep working; admin shows a clear degraded state.
- PWA: manifest, installable, minimal service worker that caches static assets and engine chunks only (never HTML, ads or analytics), offline page.

## 16. Global checks (run after every phase)
`pnpm lint && pnpm typecheck && pnpm test && pnpm build`, plus the phase's e2e/performance/security checks. All green, no ignored warnings.

## 17. Phases and Definition of Done
- P0 Recon: verify toolchain (Node 26, pnpm, git, Docker); resolve latest stable versions; read migration notes (Next 16 proxy, Express 5, Drizzle 0.45, Tailwind v4, next-intl); write DECISIONS.md.
- P1 Foundation: monorepo, presets, shared/config/db packages, env validation, error catalog, registry types, compose.dev (Postgres, Valkey), CI. DoD: green on a clean clone.
- P2 API core: app, middlewares, problem+json, logging, health, settings/public/contact endpoints, rate limits, OpenAPI; integration tests against real Postgres/Valkey containers.
- P3 Public shell: tokens, themes, fonts, layout, navigation, command palette, i18n, home, hubs, trust/legal pages, error pages, SEO infra (metadata, sitemap, robots, opensearch, JSON-LD, OG images, ads.txt, IndexNow key). DoD: Lighthouse budgets on home; axe 0 violations.
- P4 Tool engine: all algorithms + workers + fixtures; unit + property tests; ≥ 90% line coverage in packages/tool-engine.
- P5 Tools and content: all v1 tools, preset pages, exam/passport preset system (seed only officially verified presets; the rest DRAFT), guides, EN + HI content. E2E in 3 browsers × mobile/desktop: upload fixture → process → download → assert size, dimensions, DPI, page count.
- P6 Ads: slot system, guards, lazy loading + reservations, eligibility, readiness checklist. Playwright geometry tests: ad-to-control distances (§9), mobile density ≤ 25%, no ads on ineligible pages, CLS unchanged with slots on.
- P7 Analytics: tracker, ingest, enrichment, partitions, rollups, retention, live + SSE, bot filtering; load test; privacy test (no PII persisted).
- P8 Admin: setup wizard, auth + 2FA, RBAC, all sections, filters, saved views, exports, media, revalidation; E2E for login/2FA/lockout and settings → public site update.
- P9 Integrations (all optional, safe when unconfigured, each with an in-admin step-by-step "Connect" guide): AdSense API, Search Console API, IndexNow, Turnstile, email/Telegram alerts, Cloudflare purge.
- P10 Security hardening: headers and CSP split, CSRF, rate limits, secret encryption, container hardening; ZAP baseline 0 high; audit 0 high/critical; gitleaks clean; SECURITY.md.
- P11 Performance + accessibility pass: `next build --analyze`, fix regressions, Lighthouse CI green, axe 0 violations on every template, PWA.
- P12 Production kit: multi-stage Dockerfiles (Next standalone), compose.prod.yml (web, api, worker, postgres, valkey, caddy, cloudflared, backup scheduler), Caddyfile (`/e*` and `/v1/*` → api, `/media/*` → volume, everything else → web), scripts (bootstrap; setup that generates every secret, ADMIN_PATH and SETUP_TOKEN; cloudflare-setup with idempotent zone config via an owner-provided scoped API token that never touches unrelated records; deploy that builds on the server by default with a health-gated rollout and automatic rollback; warmup; backup/restore), optional GitHub Actions deploy. DEPLOY.md and RUNBOOK.md in very simple English + Hindi, with exact clicks for Cloudflare, AdSense (incl. Privacy & messaging), Search Console, Bing Webmaster Tools and Google Cloud OAuth. Note in DEPLOY.md that OAuth apps left in "Testing" get refresh tokens that expire after 7 days, and explain how to avoid it.
- P13 Final verification: fresh clone → setup → `docker compose -f infra/compose.prod.yml up -d` locally → smoke + e2e against the production build → backup/restore and deploy/rollback rehearsals → every item in §18 ✓ → write HANDOFF.md (what's done, the owner's ordered to-do list, a 10-minute smoke test, how to add a tool, known limitations).

## 18. Release checklist (all ✓ in HANDOFF.md)
Reproducible builds · all tests green · Lighthouse budgets green · axe 0 · ZAP 0 high · audit 0 high/critical · gitleaks clean · unique title/description/canonical/hreflang on every page · sitemap/robots valid and the admin path absent from both · structured data valid and matching visible content · ad eligibility, distance and density tests green · tools verified on real fixtures in 3 browsers · tools keep working while the API is down · backups and restore tested · rollback tested · admin 2FA enforced · analytics excludes admins and bots · no PII stored · legal pages filled from Settings · DEPLOY.md complete and rehearsed.

## 19. Owner-only steps (prepare exact instructions; never fake these)
Buy a domain → Cloudflare account + add the domain → VPS (≥ 2 vCPU, 4 GB RAM, Ubuntu LTS) → run bootstrap → create a Tunnel token (and optional scoped API token) → run setup → deploy → open `/{ADMIN_PATH}/setup` with SETUP_TOKEN → set name, logo and colors → submit the sitemap in Google Search Console and Bing Webmaster Tools → apply for AdSense when the readiness checklist is fully green → after approval add publisher ID + slot IDs and enable Privacy & messaging for EEA/UK/CH → optional: connect AdSense/Search Console APIs, Turnstile, alerts, backup bucket.

Begin now with P0. Do not stop until P13 is complete, unless blocked by an owner-only step — in that case finish everything else first, then list exactly what you need.

## 20. Speed and launch-first rules (owner request — these override earlier cadence and phase-order rules, never the quality bar)
1. Verification cadence: after each task run only lint, typecheck, the tests related to the changed code, and Chromium e2e for touched pages. Run the full suite (all browsers × devices × themes, axe, Lighthouse) only at the end of each phase. Never delete or weaken a test.
1a. If a task changes shared code (anything in packages/, the shared tool workspace, layout, i18n, registry or routing), run the e2e suite for ALL tool pages in Chromium, not only touched pages.
1b. Before going live in L1, run the full suite (all browsers × devices, axe, Lighthouse on home + 5 key tools) and fix every failure; L1 is not done until it is green.
2. Test proportionally: cover real risks and edge cases; avoid combinatorial suites unless the risk justifies it. Prefer one representative test per class of behaviour.
3. ADRs only for real trade-offs or deviations from this spec; small choices go as one line in an existing ADR or a code comment.
4. Launch-first order from now: finish P5 → P6 → L1 Early launch → P7 → P8 → P9 → P10 → P11 → P12 → P13.
5. L1 Early launch = everything needed to put the public site live safely without the admin panel:
   - web Dockerfile (standalone) and a minimal compose (web + caddy + cloudflared);
   - the public-page security headers from §14 (the P10 items that apply to public pages);
   - branding (name, tagline, logo, colors, contact email, AdSense publisher ID) from env until the admin exists;
   - sitemap, robots, ads.txt and legal pages working from that config;
   - public tools fully working with the API absent;
   - docs/EARLY_LAUNCH.md with exact owner steps in simple English + Hindi (domain, Cloudflare, VPS, deploy, Search Console, Bing Webmaster Tools, AdSense apply).
   Later phases must reuse and extend L1's files, not replace them.
6. Restructure PROGRESS.md to this order now (add an L1 section with its tasks) and continue.