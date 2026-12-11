# PROGRESS

Source of truth for build status. Legend: `[x]` done and verified · `[ ]` not done · `[!]` blocked by an owner-only step (see notes; everything else continues).

If a session resets: re-read `AGENTS.md`, this file and `DECISIONS.md`, then continue from the first unchecked item.

Order (AGENTS.md §20, from 2026-12-10): P5 → P6 → L1 Early launch → P7 → P8 → P9 → P10 → P11 → P12 → P13. After each task: lint, typecheck, the tests of the changed code and Chromium e2e for the touched pages, or for every tool page when shared code changed (`packages/`, the shared tool workspace, layout, i18n, registry, routing). At the end of each phase: the full suite (three browsers × phone and desktop × themes, axe, Lighthouse). Commit after every task.

## P0 Recon

- [x] Verify toolchain (Node 26, pnpm, git, Docker) and record findings (Docker missing → see Notes)
- [x] Resolve latest stable versions (`npm view <pkg> dist-tags`) for every dependency (table in DECISIONS.md)
- [x] Read migration notes: Next.js 16 (`proxy.ts`), Express 5, Drizzle 0.45, Tailwind CSS v4, next-intl
- [x] Write DECISIONS.md (ADRs for stack, versions, deviations)

## P1 Foundation

- [x] Monorepo: pnpm workspace, Turborepo, root scripts, `.nvmrc`, `engines`, lifecycle-script allowlist, exact pins
- [x] packages/config: tsconfig / ESLint / Prettier presets
- [x] packages/config: zod env schemas per app + `.env.example` (a test keeps them in sync)
- [x] packages/shared: errors (ERROR_CODES, AppError, Result), routes, events, ads, constants, cache keys, feature flags, dates
- [x] packages/shared: i18n message catalogs (en, hi) + missing-key check
- [x] packages/shared: tool registry types + registry
- [x] packages/db: Drizzle schema, generated SQL migrations, seed, client factory (PGlite unit tests; container suite in CI)
- [x] infra/compose.dev.yml (Postgres, Valkey) — exercised by the CI integration job (setup → up → migrate); not run locally (no Docker)
- [x] CI workflow (GitHub Actions) + Renovate
- [x] DoD: lint, typecheck, test, build green on a clean clone (verified 2026-12-06)

## P2 API core

- [x] Express app with the §13 middleware order; problem+json error handler
- [x] Logging (pino + redaction), requestId, trust proxy + CF-Connecting-IP
- [x] Health: `/healthz`, `/readyz`
- [x] Settings service + `GET /v1/public/settings` (safe subset, cached)
- [x] `GET /v1/public/presets`
- [x] `POST /v1/contact` (honeypot, Turnstile when configured, rate limit)
- [x] `POST /v1/csp-report`
- [x] Rate limits on Valkey store (CGNAT-aware)
- [x] OpenAPI from zod (non-production only)
- [x] Graceful shutdown + fatal handlers; HTTP client module (timeouts, retries, circuit breaker)
- [x] Integration tests against real Postgres/Valkey — `apps/api/test/api.integration.test.ts` (real process + pinned containers) runs in the CI integration job; not run locally (no Docker). The same entry point runs locally in `test/main.test.ts` (PGlite over the wire protocol, Valkey unreachable)

## P3 Public shell

- [x] Design tokens, themes (no-flash), fonts (Latin + Devanagari)
- [x] Layout: header, mega-menu, mobile bottom sheet, breadcrumbs, footer, toasts, offline banner
- [x] Command palette (Ctrl/Cmd+K) with Hinglish synonyms
- [x] i18n routing (en default unprefixed, hi), language switcher, language suggestion banner
- [x] Home page, hubs (image, pdf, calculators, exams, passport-visa-photo) — SSG in both locales; passport hub 404s until a passport/visa preset is published
- [x] Trust/legal pages from Settings templates (about, contact, privacy, terms, disclaimer, cookies) — typed EN/HI content modules with a parity test over all 768 settings combinations (ADR-0044); contact form with honeypot, optional Turnstile and no zod in the browser (ADR-0045); browser + axe tests for both templates
- [x] System pages: 404 (logged), error, search (noindex), offline, maintenance (503) — 404s prerendered with status 404 (ADR-0042) and kept in place through hydration, so taps made meanwhile are not lost (ADR-0046); the tracker reports `data-page-type="not-found"` in P7; the service worker serves /offline in P11
- [x] SEO infra: metadata, canonical/hreflang, sitemap, robots, opensearch, JSON-LD, OG images, ads.txt, IndexNow key, llms.txt — root files are static route handlers filled from Settings and revalidated with the pages; OG image and icons drawn with next/og (ADR-0047); the license check also reads code compiled into `next`; browser tests open every sitemap URL and check its status, canonical, hreflang, title and description
- [x] Browser suites (ADR-0043): Playwright in Chromium, WebKit and Firefox × phone and desktop against the production build with the API down; axe 0 violations on every P3 template in light and dark themes (516 tests green, 2026-12-07; axe in legacy mode, see the ADR-0043 amendment); CI `e2e` job
- [x] DoD: Lighthouse budgets on home; axe 0 violations — `pnpm test:lighthouse` (ADR-0048): home in both locales, five runs each, median run asserted: Performance 98–100, Accessibility, Best Practices and SEO 100, LCP ≈ 0.95 s, CLS ≤ 0.007, TBT 0–52 ms after V8 compile hints on the framework chunks (ADR-0049; 105–178 ms before); CI `lighthouse` job; axe 0 violations on every P3 template

## P4 Tool engine

- [x] Image decode/encode core, magic-byte detection, EXIF orientation + stripping
- [x] Target-size JPEG search (quality binary search, scaling, padding, verdict)
- [x] DPI writers/readers (JFIF APP0, PNG pHYs)
- [x] PNG quantization targets (UPNG.js), WebP feature detection
- [x] Signature cleanup (Otsu, whitening, auto-trim) — ADR-0056: Otsu in the middle of a clean gap, `SIGNATURE_NOT_FOUND` for blank or dark pictures, analysis capped at 2048 px; browser tests in three engines
- [x] Name/date strip rendering — ADR-0057: auto-fitted Latin and Devanagari text with the site fonts loaded first (`FONT_FILES` shared with next/font), `TEXT_TOO_LONG` below 8 px; browser tests in three engines
- [x] PDF: lossless re-save, target-size raster mode, merge, split, JPG→PDF, PDF→JPG
  - [x] Open and validate, lossless re-save, merge, split, page ranges, verdict, signature notice (ADR-0058)
  - [x] pdf.js rendering and PDF→JPG (ADR-0059)
  - [x] Target-size raster mode (mode B), padding to a minimum (ADR-0060)
  - [x] JPG→PDF: JPEGs kept byte for byte without metadata, other images decoded on white, A4/Letter/Fit, margins, auto orientation, size limit (ADR-0061)
- [x] Calculators: age, CGPA→percentage — ADR-0062: exact Y/M/D with the month-end rule (short months end on their last day, 29 February birthdays on 28 February), `DATE_ORDER_INVALID`; CGPA in exact decimal arithmetic rounded half up, no default formula, `CGPA_OUT_OF_RANGE` with the convertible range; property tests
- [x] Web Worker entrypoints (comlink), cancellation — ADR-0063: one typed task table loaded per task, tasks one at a time with bytes moved both ways, progress ahead of the result, cancel = terminate, page fallback by capability (canvas, fonts) and when a worker cannot start; ZIP for "Download all"; a production Turbopack build ran the worker in three browsers
- [x] Binary fixtures + unit tests + fast-check property tests; ≥ 90% line coverage — every fixture kind §7 lists (Exif orientations 1–8, CMYK, transparent PNG, HEIC header, tiny and huge, empty, damaged, encrypted and multi-page PDFs); property tests for the JPEG target search, PNG quantization, the PDF level search (`highestFit`, checked against injected off-by-one bugs), the worker protocol and the calculators; 98 % line coverage over Node and Chromium

## P5 Tools and content

- [x] Shared tool workspace UI (dropzone, settings, result card, actions, batch queue + ZIP); the result card explains every engine notice (`ImageNotice`, `PdfNotice` such as `rasterized`, `PageImageNotice`) with EN + HI messages; the web app adds `@formtools/tool-engine` to its dependencies and `transpilePackages`, runs engine work through `createEngineClient` (ADR-0063) and passes absolute font and pdf.js data URLs — ADR-0064: one `[slug]` route generating every registry slug (a page without copy or workspace renders the 404 view; Next.js 16.5 loops on prefetches of slugs left out), a workspace per engine chosen on the server, settings mirrored in the address, an ICU-subset formatter instead of next-intl in the browser, engine files under `/engine/<package>@<version>/` made absolute by `absoluteEngineAssets`; first page: Resize Image to KB (EN + HI); browser tests in six projects (process → download → assert bytes, name and metadata; settings link; invalid settings; unsupported file) and axe on a result with a setting error; ADR-0043 amendment (local runs use four workers; Firefox 159 crashes when `ariaLabelledByElements` is read after a worker task, so axe falls back to the attribute there)
- [x] All v1 image tools
  - [x] Photo resizer, image compressor, increase image size in KB (the size workspace)
  - [x] Signature resizer
  - [x] Image converter
  - [x] Change image DPI
  - [x] Image size checker — ADR-0065: a header-only `check` task (HEIC and AVIF without decoding), every requirement optional, KB-reading and orientation notices, one "Fix it with …" link per failed file opening the fixing tool with the form's requirements (property-tested to be valid and at least as strict); fixes: the address is written only once it shows the page's own query (client navigation), exact decimal KB limits, the bytes hint follows the fields as typed; browser tests in six projects and axe on a failed check
  - [x] Add name and date on photo — ADR-0066: name and date kept out of the address (autocomplete off), date picker with Today/Clear, three date formats, strip height 10–40 %, pixels of the whole image strip included, EN + HI; every workspace now shows problems late and hides them early, and the result card holds its layout while processing (placeholders before the first result, the last result dimmed while new settings apply); browser tests in six projects (exact pixels, address without the name, Hindi name with today’s date, date cleared) and axe on the empty-text state
  - [x] Crop image (rotate, flip, aspect presets) — ADR-0067: quarter turns and mirroring as Exif orientations combined in one draw (`turn` in the image task), shapes free/1:1/3:4/4:3/3.5×4.5 cm/16:9, a box in whole pixels of the turned photo with 44 px handles and exact pixel fields as the alternative to dragging, JPG/PNG/WebP out; every workspace now keeps downloads disabled while a result no longer matches the settings typed (`liveKey`), and an out-of-date result greys its text instead of fading it (axe caught the contrast); browser tests in six projects (shape, turn and exact pixels; dragging, moving and mirroring) and axe with the box open
  - [x] Passport photo maker — ADR-0072: the chosen passport or visa preset is its only setting (`preset=`; the picker asks for one once a photo waits); a crop box in the photo's shape, made at the spec's exact pixels (or millimetres at its DPI, 300 when none), byte range, format and DPI, enlarged when smaller; only specs whose size can be made are offered; the crop editor takes any ratio; hidden until a passport or visa preset is published; EN + HI copy that states no country's rules. Also: workspaces take `embedded` (no address, no picker, paste only with the focus inside, h3 headings) for the preset pages; `html` keeps `scroll-padding-top` clear of the sticky header (WCAG 2.4.11) and axe runs at the top of the page. Unit tests; browser tests in Chromium (exact photo, `preset=` link in Hindi, axe)
- [x] All v1 PDF tools (the web app serves pdf.js's `cmaps/`, `wasm/` without QuickJS, and `iccs/` folders, never `standard_fonts/`, and the license inventory lists their components; ADR-0059) — ADR-0068: Compress PDF (without loss, or under a size limit; the size preset pages open with their limit), PDF to JPG (the pages typed, 36–600 DPI, quality; a list of pages, each with its download, and a ZIP), Split PDF (each range, each page, or the pages kept; a part of one page is named after it), and Merge PDF and JPG to PDF on a new `CombineStore` (files in order with move and remove buttons, one result made again on every change, an undone change brings the last result back); `FILES_TOO_LARGE` for files over the PDF limit together, page numbers as a `text` field mirrored in the address, the PDF limit chosen per device (the static page states the phone limit); the generated license inventory lists pdf.js's served CMaps, decoders and ICC profile and checks them against the installed package; browser tests in six projects (size, page count and page sizes of every download, pixels and DPI of pages, ZIP names, a new order, errors, the Hindi page) and axe on merge and on out-of-date pages
- [x] Calculators — ADR-0069: Age calculator (exact years, months and days on an "as on" date a link can carry, empty for today; the date of birth never reaches the address; a birth after the "as on" date is marked at the date changed last, or at the date of birth when the "as on" date is today) and CGPA to percentage (no formula chosen for people; × 9.5, × 10, (CGPA − 0.75) × 10 or one's own with a signed offset; the working shown and rounding noted), both worked out on the page as people type; a `date` field kind, signed numbers and decimal places in number fields, limits printed exactly (`exactNumber`); EN + HI copy with the examples checked by unit tests; browser tests in Chromium on phone and desktop (§20.1; the other browsers run at the end of P5) and axe on both error states
- [x] Preset pages (≤ 25) — 15 pages (`SIZE_PRESET_PAGES`): images up to 10, 20, 30, 50, 100, 200, 500 KB and 1 MB; PDFs up to 100, 200, 500 KB and 1 MB; photos of 200 × 230 and 600 × 600 pixels and signatures of 140 × 60 pixels. Each opens its tool with the preset's limits, has its own EN + HI copy and a table of what it sets with the exact bytes. Unit tests: every preset page has copy in every locale, and long numbers in the copy are grouped as the tools group them (en-IN, 2,00,000; ADR-0064 amendment). While writing the copy: ADR-0070 (JPEG and WebP stay at quality 0.6 or above while the picture can still get smaller), and each tool's review date taken from its copy's history. Browser tests in Chromium on phone and desktop (a KB page, a PDF page, a pixel page and the Hindi signature page; the other browsers run at the end of P5)
- [x] Exam/passport preset system (DRAFT → VERIFIED → PUBLISHED → ARCHIVED); seed only verified presets; the preset picker in every image tool, and checking against a preset in the image size checker
  - [x] Preset choices in the tools (ADR-0071): the picker in resize image to KB, the photo and signature resizers, increase image size, compress PDF and the size checker; the browser suites' second server with a stub API — searchable combobox (keyboard, screen-reader count; names in every locale plus English, Hinglish and Hindi words for each kind, Hinglish fillers ignored), `preset=` links, the public settings list the published slugs; `e2e/preset-choices.spec.ts` green in Chromium (desktop + mobile), full Chromium suite 306/306
  - [x] Preset pages `/exams/{slug}` and `/passport-visa-photo/{slug}` (ADR-0071 amendment): server HTML with the H1, a one-line answer per file, who sets the requirements and the official source with its check date, one section per file with its table (exact bytes, pixels, mm, DPI, background, notes) and the tool that makes it set up from it (passport photo maker, photo or signature resizer, size tools, compress PDF; none when the source lacks a limit the tools need), then rejection reasons, questions (FAQPage JSON-LD), related tools and other presets; titles and descriptions fitted to the limits, lists from the catalog, English fallbacks marked `lang="en"`; rendered on first visit, so `dynamicParams = false` moved from the root layout to every other page (ADR-0032 amendment, checked by a test); the proxy turns every preset address that is not a published preset's page into the locale's 404 page, including file-like and wrongly prefixed paths, keeping RSC navigations intact; unit tests, and browser tests in Chromium on phone and desktop (requirements and source in the server HTML, photo and signature made to the exam, paste reaching only the focused tool, the Hindi page and its JSON-LD, the passport page, 404s, client navigation to an archived preset, no caching while the API has never answered, axe)
  - [x] Seed only officially verified presets (source, date, verifier); the rest DRAFT — ADR-0071 amendment: IBPS PO/MT, IBPS Clerk (CSA) and IBPS RRB, read from the official notice PDFs (CRP PO/MT-XVI, CSA-XVI, RRBs XV), seeded VERIFIED with a first revision and never PUBLISHED, so a person publishes them in the admin; the seed inserts free slugs only and keeps every admin change. No passport or visa preset, because the official pages refused automated reading. Tests on PGlite: valid, cited, written in every locale, stored VERIFIED with their revision, re-seeding keeps admin changes
- [x] Guides (≤ 6) EN + HI — ADR-0073: five guides (why uploads get rejected; KB, pixels and DPI; a signature with a phone; a passport-size photo at home; a smaller PDF) in EN + HI, Markdown read with mdast and drawn from an allowlist of elements (no HTML string, so nothing to sanitize), site links in the page's language, written heading ids shared by every locale; facts from `OFFICIAL_SOURCES`, shared with the seeded presets; guide pages show the tools they explain and tool pages their guides; `PageReview` shared with tool pages; content tests (schema, uniqueness against tool pages, links and anchors that exist, the cm table against `toPixels`); browser tests in Chromium and axe on a guide and the Hindi guides page
- [x] docs/CONTENT_GUIDE.md and docs/ADDING_A_TOOL.md — the content rules (answer first, the fields and their limits, guides' Markdown, facts and sources, "last reviewed", Hindi with its word list) and the steps to add a tool in one commit; writing them found the Hindi error messages mixing Latin-script words into Hindi ("इस photo में signature"): all rewritten in Devanagari, nukta spellings unified across the Hindi copy, `PDF_RENDERER_UNSUPPORTED` now names Compress PDF's option in both languages, and `hindi.test.ts` keeps Latin letters in the Hindi catalog to abbreviations, formats, units and names
- [x] Tool, guide and preset pages in the sitemap and llms.txt; WebApplication, FAQPage and Article JSON-LD for their visible content — ADR-0074: one rule for which tool pages exist (`publicToolPage`), published presets listed when the settings and the presets both name them, real lastmod only (review days, the preset's last save), llms.txt sections for tools, sizes, presets and guides; JSON-LD compared with the visible page in browser tests
- [x] E2E: 3 browsers × mobile/desktop, upload → process → download → assert output — end of P5 (2026-12-11): 1110 browser tests in Chromium, WebKit and Firefox × phone and desktop against the production build (every tool processes a real fixture, downloads it and checks bytes, pixels, DPI and pages; axe 0 violations on every template); two Firefox-only failures fixed at the root in the tests: Firefox's `ClipboardEvent` constructor drops `clipboardData` (the paste test now sets the files on the event), and the crop test's "out of date at once" check raced the 400 ms settings pause on a loaded machine (now counted in the page in the click's own task); Lighthouse on home in both locales green (Performance 98–100, other categories 100, LCP ≈ 0.95 s, CLS ≤ 0.007)

## P6 Ads

- [ ] Slot registry + AdSlot component (label, reservation, lazy load, collapse)
- [ ] Eligibility + placement guards; AdSense script loading rules; publisher meta
- [ ] ads.txt from Settings
- [ ] Readiness checklist
- [ ] Playwright geometry tests (distances, density, ineligible pages, CLS)

## L1 Early launch

The public site live without the admin panel (AGENTS.md §20.5). Later phases reuse and extend these files.

- [ ] Settings from the environment until the admin exists: branding (name, tagline, logo, colors, contact email), the facts the legal pages need, and the AdSense publisher ID; one module whose values the API's Settings replace once P8 exists; `.env.example` documents every variable
- [ ] Sitemap, robots, ads.txt, the AdSense site-verification meta tag and the legal pages filled from that configuration (tests)
- [ ] Public-page security headers from §14 (HSTS, nosniff, Referrer-Policy, `frame-ancestors 'none'` + X-Frame-Options, Permissions-Policy, COOP; the enforced public CSP and the report-only strict policy, which allows `https://challenges.cloudflare.com` scripts and frames for Turnstile, ADR-0045, and `worker-src 'self'` for the engine worker, ADR-0063); the P10 items that apply to public pages
- [ ] Public tools and pages fully working with no API container (every page, the contact page, 404s and runtime revalidation)
- [ ] Web Dockerfile (multi-stage, Next.js standalone, non-root, read-only root file system, healthcheck)
- [ ] Minimal `infra/compose.prod.yml` (web + caddy + cloudflared) and `infra/Caddyfile`
- [ ] `infra/scripts/bootstrap-server.sh` (unattended security upgrades, UFW default-deny inbound with SSH only, fail2ban, swap, time sync, Docker) and the deploy and update steps
- [ ] docs/EARLY_LAUNCH.md in simple English + Hindi: domain, Cloudflare, VPS, deploy, Search Console, Bing Webmaster Tools, AdSense application
- [ ] Lighthouse budgets (§15) on home + 5 key tools
- [ ] Full suite green before going live: three browsers × phone and desktop, axe, Lighthouse on home + 5 key tools (§20.1b)

## P7 Analytics

- [ ] Tracker (< 3 KB gz), events, pings, vitals, errors (including the errors caught by `app/[locale]/error.tsx` and `app/global-error.tsx`)
- [ ] Ingest: validation, bot filter, CGNAT-aware limits, enrichment, Valkey stream
- [ ] Worker batch insert, partitions, rollups, retention, salt rotation; scheduled deletion of contact messages older than `CONTACT_RETENTION_MONTHS` (the privacy policy promises it, ADR-0044)
- [ ] Live presence + admin SSE
- [ ] Load test (`/e` 500 req/s) + privacy test (no PII persisted)

## P8 Admin

- [ ] Admin route group + secret prefix rewrite in `proxy.ts`
- [ ] Setup wizard (SETUP_TOKEN), auth (argon2id), TOTP 2FA, recovery codes, sessions, CSRF, lockout
- [ ] RBAC + audit log
- [ ] Sections 1–13
- [ ] Report filter bar, saved views, CSV export
- [ ] Media uploads (sharp re-encode, content-hash names)
- [ ] Revalidation pipeline (HMAC) + optional Cloudflare purge
- [ ] E2E: login / 2FA / lockout; settings → public site update

## P9 Integrations

- [ ] AdSense Management API v2 (read-only) + CSV import
- [ ] Search Console API
- [ ] IndexNow
- [ ] Turnstile (the contact form widget and server check exist, ADR-0045; P9 adds the admin connect guide and key storage)
- [ ] Email / Telegram alerts
- [ ] Cloudflare purge
- [ ] In-admin "Connect" guides

## P10 Security hardening

- [ ] CSP split: the strict nonce-based policy for admin and setup from `proxy.ts` (the public headers and policies are done in L1)
- [ ] CSRF, rate limits review, secret encryption (AES-256-GCM, rotation)
- [ ] Container hardening
- [ ] ZAP baseline 0 high; `pnpm audit --prod` 0 high/critical; gitleaks clean
- [ ] docs/SECURITY.md

## P11 Performance + accessibility

- [ ] Bundle analysis; initial JS ≤ 120 KB gz on tool pages
- [ ] Lighthouse CI green (home + 5 key tools; first met in L1, checked again after the bundle pass)
- [ ] axe 0 violations on every template
- [ ] PWA (manifest, service worker for static assets/engine chunks only, offline page)

## P12 Production kit

- [ ] Multi-stage Dockerfiles for api and worker, alongside L1's web Dockerfile
- [ ] Extend L1's compose.prod.yml with api, worker, postgres, valkey and the backup scheduler
- [ ] Extend L1's Caddyfile: `/e*` and `/v1/*` → api, `/media/*` → volume
- [ ] Scripts: setup.ts (every secret, ADMIN_PATH, SETUP_TOKEN), cloudflare-setup.ts, deploy.sh, rollback.sh, warmup.ts, backup.sh, restore.sh; extend L1's bootstrap-server.sh
- [ ] Optional GitHub Actions deploy
- [ ] docs/DEPLOY.md + docs/RUNBOOK.md (simple English + Hindi), grown from docs/EARLY_LAUNCH.md
- [ ] docs/BRANDING.md (unique, trademark-safe name and domain; generated images draw Latin-script names only, ADR-0047)

## P13 Final verification

- [ ] Fresh clone → setup → prod compose up locally
- [ ] Smoke + e2e against production build
- [ ] Backup/restore rehearsal; deploy/rollback rehearsal
- [ ] §18 release checklist all ✓
- [ ] docs/HANDOFF.md (flags the legal pages for professional review, ADR-0044; known limitations include outputs capped at the 4096 px working size, ADR-0055; merge/split drop bookmarks, form-field interactivity, tags and document JavaScript, a link to a page outside a split part copies that page's objects, PDF/A conformance is not re-validated after a lossless re-save, and any rewrite invalidates digital signatures (the result says so), ADR-0058; Compress PDF's size mode turns pages into pictures whose text cannot be selected (the result says so), ADR-0060; JPG to PDF does not decode the JPEGs it keeps as they are, so damaged image data inside intact headers goes into the PDF unchanged, ADR-0061; the HEIC fixture is a header without a decodable picture, as no permissively licensed HEVC encoder exists, so Safari's native HEIC decoding is not covered by automated tests, ADR-0013; Playwright's WebKit for Windows has no OffscreenCanvas, so canvas work inside the worker is tested in Chromium and Firefox and WebKit is tested on the page path, ADR-0063; no passport or visa preset is seeded, because the official pages refused automated reading, so the passport photo maker stays hidden until the owner publishes one, ADR-0071; the seeded IBPS presets need the owner's review before publishing, ADR-0071)

## Notes / blockers

- [!] Docker is not installed on the build workstation (WSL 2 is also missing). Docker-based checks — `pnpm test:integration`, the ZAP baseline scan, compose rehearsals and the restore test — cannot run locally until the owner installs Docker Desktop (one step: install Docker Desktop for Windows with the WSL 2 backend, then restart). CI runs them once the repo is pushed. These checks are reported as "not run", never as passing.
