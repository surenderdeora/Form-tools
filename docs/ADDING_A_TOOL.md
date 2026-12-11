# Adding a tool

The steps to add a tool page, in the order that keeps the build green. A tool is one entry in the registry, a workspace that runs it, and its page copy in every language. The registry generates the rest: the page in every language, hub listings, related tools, the command palette, the footer, the sitemap, llms.txt and the page's structured data.

Before you start, check that the tool belongs here: it makes a file or a number that an application form asks for, and it runs entirely in the browser. Files never leave the device (AGENTS.md §1, §7).

## 1. Choose the slug

The slug is the page's address: lowercase words joined by hyphens, the words people search for (`change-image-dpi`, not `dpi-tool`). It must not be a reserved segment (`RESERVED_SEGMENTS` in `packages/shared/src/routes.ts`: hubs, legal pages, `guides`, `search`, …).

Add it to `TOOL_SLUGS` in `packages/shared/src/tools/types.ts`. TypeScript now points at everything that needs the new tool.

## 2. Reuse an engine, or add one

`ToolDefaults` in `types.ts` lists the engines (`image-target-size`, `signature`, `pdf-compress`, `age`, …). Each engine has its own settings and its own workspace. When a new tool is an existing engine with other defaults (as the photo resizer is `image-target-size` with fixed pixels), reuse it and skip to step 3.

A new engine needs:

- **A `ToolDefaults` variant** with its settings, in `types.ts`.
- **The algorithm** in `packages/tool-engine`. Pure code (bytes and numbers in, values or a `Result` out) has Node unit tests and fast-check property tests. Code that needs a canvas or pdf.js has browser tests that run in Chromium, Firefox and WebKit (ADR-0051). Use real fixtures from `scripts/make-fixtures.ts`. The package keeps at least 90 % line coverage.
- **A worker task** in `packages/tool-engine/src/worker/tasks.ts` when the work is heavy. Each task imports its engine on first use, so a page downloads only its own engine (ADR-0063).
- **Error codes** for what can go wrong, in `ERROR_CODES` (`packages/shared/src/errors.ts`), each with a message in every catalog (`errors.<CODE>`). A message says what happened and how to fix it.

## 3. Add the registry entry

Add the entry to `TOOLS` in `packages/shared/src/tools/registry.ts`:

| Field          | What to put                                                                                                     |
| -------------- | --------------------------------------------------------------------------------------------------------------- |
| `category`     | `image`, `pdf` or `calculator`                                                                                  |
| `hubs`         | The hubs that list it; the first one is used in the breadcrumbs                                                 |
| `icon`         | A name from `TOOL_ICONS`; a new icon also goes into the map in `packages/ui/src/components/tool-icon.tsx`       |
| `input`        | `image`, `images`, `pdf`, `pdfs` or `none`                                                                      |
| `batch`        | `true` when several files can be queued and downloaded together as a ZIP                                        |
| `defaults`     | The engine and its starting settings. Start from values that work, never from an official rule without a source |
| `examPresets`  | `true` to offer published exam presets in the tool (the picker filters the specs the tool can make, ADR-0071)   |
| `related`      | At least two other tools, most useful first                                                                     |
| `adEligible`   | `true` only when the page has enough of its own content (AGENTS.md §9)                                          |
| `lastReviewed` | The day the page copy was written (`YYYY-MM-DD`); change it only when the copy changes                          |
| `popularity`   | Its place on the home page and hubs (lower comes first)                                                         |
| `searchTerms`  | At least four phrases people type, in English and in Hinglish (Latin script): "photo ka size kam karna"         |
| `visibility`   | `always`, unless the tool depends on published presets (the passport photo maker)                               |

## 4. Add its names to the catalogs

Add `tools.<slug>.name` and `tools.<slug>.summary` to `packages/shared/src/i18n/messages/en.json` and `hi.json`. New labels of the workspace go under `workspace.*`. `pnpm i18n:check` fails until every catalog has every key with the same placeholders.

## 5. Build the workspace

A workspace is a client component in `apps/web/src/components/tool/<name>-workspace.tsx`, built from the shared parts: `ToolWorkspace` (`workspace-shell.tsx`) with the dropzone, the queue, the result cards and the downloads, and the fields in `controls.tsx`, `size-fields.tsx` and `output-fields.tsx`. Calculators use `calculator-shell.tsx`; tools that make one file from several use `combine-shell.tsx`.

Keep the logic out of the component, in `apps/web/src/lib/tool/<name>.ts`, with unit tests: the fields, the plan that turns settings into an engine task, the result's facts and its download name. Follow the rules every workspace keeps:

- Settings are mirrored in the address with short keys (`useToolSettings`), but nothing personal: a name, a date of birth or a CGPA stays in the page (ADR-0066, ADR-0069).
- The engine client is imported on first use, never by the page itself, so the tool adds little to the page's first load (ADR-0064).
- A result that no longer matches the settings typed stays greyed out, with its downloads disabled, until the new one replaces it (`liveKey`, ADR-0067).
- Problems appear once typing pauses and go with the keystroke that fixes them (`usePlan`, ADR-0066).

Register the workspace under its engine in the `WORKSPACES` table of `apps/web/src/components/tool-workspace.tsx`: a new engine is a type error there until it has one. The page renders only its own tool's workspace.

## 6. Write the page copy

Write `apps/web/src/content/tools/en/<slug>.ts` and `hi/<slug>.ts` and add each to its locale's `index.ts`. Follow [CONTENT_GUIDE.md](CONTENT_GUIDE.md): the answer first, 3–5 steps that name the controls exactly (quote them with `${settings.…}`), 3–8 reasons uploads fail with their fixes, 5–8 real questions, and sources only for official rules.

The page `/<slug>` and `/hi/<slug>` exists as soon as its copy does (`publicToolPage` in `apps/web/src/lib/tool-pages.ts`); until then the slug renders the 404 page and the sitemap leaves it out. Hubs, related tools and the command palette list a tool as soon as its registry entry exists, so steps 3 to 6 go into one commit: never commit a registry entry without its workspace and its copy in every language.

The sitemap and llms.txt list the page in every language, dated by the tool's `lastReviewed`, and the page describes its tool and its questions as structured data (WebApplication and FAQPage) from the same copy people read. Nothing to add for either.

## 7. Optional: size presets and guides

- **Size preset pages** (`/resize-image-to-20kb`, …) are entries in `SIZE_PRESET_PAGES` (`packages/shared/src/tools/presets.ts`), at most 25 in all, each with its own copy in every language.
- **Guides**: when a guide explains the tool, add the tool to the guide's `tools` in `apps/web/src/content/guides/catalog.ts` and link it from the guide's text in every language. The tool's page then lists the guide.

## 8. Test it

- Unit tests for the engine and the workspace logic, next to the code.
- The content tests check the copy in every language automatically.
- A browser test in `apps/web/e2e/tools.spec.ts` (or `pdf-tools.spec.ts`, `calculators.spec.ts`): add a real fixture, wait for the result, download it, and check its bytes, pixels, DPI or page count. `e2e/support/tool-files.ts` has the helpers (`fixture`, `downloadFile`, `RESULT_TIMEOUT`).
- An axe check of the tool with a result and with a setting error, in `apps/web/e2e/accessibility.spec.ts`.

Run, from the repository root:

```sh
pnpm lint && pnpm typecheck && pnpm test && pnpm build
pnpm --filter @formtools/web exec playwright test --project=chromium-desktop --project=chromium-mobile
```

A change to shared code (`packages/`, the shared workspace parts, the layout, the catalogs, the registry) runs the browser tests of every tool page, not only the new one (AGENTS.md §20). Before a release the full suite runs in Chromium, Firefox and WebKit on phone and desktop.

## Checklist

- [ ] Slug in `TOOL_SLUGS`, not reserved
- [ ] Engine reused, or added with tests in three browsers and its error codes
- [ ] Registry entry with related tools, search terms and `lastReviewed`
- [ ] `tools.<slug>.name` and `.summary` in every catalog
- [ ] Workspace registered under its engine; logic in `lib/tool` with unit tests
- [ ] Page copy in every language, following the content guide
- [ ] Browser test that downloads and checks a real result; axe on its states
- [ ] `pnpm lint && pnpm typecheck && pnpm test && pnpm build` green
