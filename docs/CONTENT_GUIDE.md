# Content guide

How to write and change the words on this site: tool pages, size preset pages, guides, exam and passport presets, and the interface texts. It applies to English and Hindi alike. Tests check many of these rules (see [What the tests check](#what-the-tests-check)); the rest depend on you.

## The rules in short

1. **Answer first.** The first sentence under the heading answers the question the page's title asks. Details come after.
2. **Be specific.** Give the number, the exact name of the button or field, the exact message people see. "Type 50 in “Maximum (KB)”" beats "set the size you need".
3. **Write simply.** Aim for a class 8–10 reading level: short sentences, everyday words, one idea per sentence. Explain a technical word (KB, pixels, DPI) the first time you use it.
4. **No fluff.** No "In today's digital world", no "ultimate guide", no exclamation marks, no praise of the site. Every sentence must help someone finish their form.
5. **Never invent facts.** Exam rules, passport rules, laws and numbers come only from official sources, with the address and the day you read them ([Facts and sources](#facts-and-sources)). If you cannot read the source, the fact is not published.
6. **Never promise acceptance.** The portal and the people checking the application decide. Say what the file meets ("Meets 20–50 KB · 200 × 230 px"), never "guaranteed to be accepted".
7. **Every page is its own.** Its title, description, heading, answer and questions are written for that page and that language. Do not copy a page and change one number.
8. **Follow Google's rules.** No keyword stuffing (repeating "resize image to 20kb" in every sentence), no hidden text, no fake dates, no ratings or reviews we do not have. Search engines and people see the same page.

## Where the words live

| What                                   | Where                                                                                                            |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Buttons, labels, messages, errors      | `packages/shared/src/i18n/messages/en.json` and `hi.json`                                                        |
| Tool and size preset pages             | `apps/web/src/content/tools/en/<slug>.ts` and `hi/<slug>.ts`                                                     |
| Guides                                 | `apps/web/src/content/guides/en/<slug>.ts` and `hi/<slug>.ts`; the list is in `catalog.ts`                       |
| Legal pages (about, privacy, terms, …) | `apps/web/src/content/legal/en.ts` and `hi.ts`, filled from Settings (ADR-0044)                                  |
| Exam, passport and visa presets        | Data: edited and published in the admin; the first presets are in `packages/db/src/seed-presets.ts`              |
| Official documents the site quotes     | `packages/shared/src/official-sources.ts`                                                                        |
| The date a tool page was last reviewed | `lastReviewed` in `packages/shared/src/tools/registry.ts` (size presets: `packages/shared/src/tools/presets.ts`) |

Change English and Hindi together, in the same commit. A page in one language must never say something the other does not.

## Tool and size preset pages

The page shows the copy in this order: the H1, the answer, the tool, "How to use", the table of what a size preset sets, "Why uploads fail", the questions, related tools, the guides that explain the tool, and "Last reviewed" with the sources. The tool must stay near the top on phones, so the answer is one or two sentences.

| Field         | Limit                         | Write                                                                                                                        |
| ------------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `title`       | 10–60 characters              | What people search for, then one specific benefit: "Change Image DPI to 300 or 200 Without Resizing". Title Case in English. |
| `description` | 50–155 characters             | What the page does and the one fact that matters most. It appears under the title in search results.                         |
| `h1`          | 5–90 characters               | The task in plain words, in sentence case: "Change image DPI".                                                               |
| `answer`      | 20–320 characters             | One sentence that answers the question completely.                                                                           |
| `howTo`       | 3–5 steps                     | One action per step, naming the control exactly as the page shows it.                                                        |
| `whyFail`     | 3–8 problems, each with a fix | The problem as people meet it ("The portal still says the DPI is wrong."), then what to do.                                  |
| `faqs`        | 5–8 questions                 | Questions people really ask. The first sentence of each answer is the answer.                                                |
| `sources`     | up to 8                       | Only when the page states an official rule ([Facts and sources](#facts-and-sources)).                                        |

Characters are counted as people see them, so a Hindi letter with its vowel sign counts once (ADR-0018).

Quote the tool's own labels from the context instead of typing them: write `“${settings.dpi}”`, not `“DPI”`. When someone renames a field, the copy follows, and the steps always name what people see. In the same way, use the constants the code defines (`${String(TOOL_QUEUE_MAX_FILES)}`) instead of typing their numbers.

Write numbers as the tools show them: Indian grouping in both languages (2,00,000), "×" between width and height (200 × 230), and KB as the site counts it. A form's maximum is counted with 1000 bytes to the KB and its minimum with 1024 (AGENTS.md §7), so files pass either way; say "under the limit counted the strict way", not that one counting is wrong.

A size preset page (`/resize-image-to-20kb`, `/compress-pdf-to-500kb`, …) is a real tool with its settings already chosen. Its copy explains that size: what the tool does to reach it, the exact bytes, and what to do when the picture cannot get that small. Do not claim which exams ask for a size unless an official source says so.

Calculators state no official rule. The age calculator gives the calendar age and never claims a category relaxation; the CGPA page chooses no formula for people (ADR-0062, ADR-0069).

## Guides

There are at most six guides in v1. A guide is evergreen: it explains something that stays true from one exam season to the next. A rule from a notice is an example ("The IBPS PO/MT-XVI notice, for example, asks for …"), cited in the guide's sources, and the guide sends people to their own notice.

A guide is written in Markdown with these parts:

- **The answer first.** The first paragraph answers the guide's question; the page shows it as the lead.
- **Sections** start with `##`, and may have `###` and `####` inside them, never skipping a level. Each heading ends with its id, `## Sizes in KB {#kb}`: lowercase words joined by hyphens, the same in every language, so a link to a heading works from every translation. The `##` headings make the "On this page" list.
- **What can be used:** paragraphs, `*emphasis*`, `**strong**`, `` `code` ``, lists, links, `> quotes`, `---` and tables. Raw HTML, images, code blocks, footnotes and reference-style links are not shown, and the tests reject them.
- **Links to the site** are paths without the language: `/resize-image-to-kb`, `/guides/kb-pixels-and-dpi#cm-to-pixels`. The Hindi page adds `/hi` itself. Never link to a tool that can be hidden (the passport photo maker is hidden until a passport preset is published).
- **Links elsewhere** must be `https` addresses. They open in a new tab, and the page says so.
- **The tools a guide explains** are listed in `catalog.ts`, most useful first. The guide's text links each of them, the guide page shows them as cards, and each tool's page lists the guide.

Quote the tools' labels with `${settings.…}`, as on tool pages.

## Facts and sources

Facts about exams, passports, visas and the law come only from the body that sets them: the official notification PDF or the official website. Never from coaching sites, blogs, news stories, other tool sites or memory.

For every source, record:

- its `https` address;
- its title as printed on the document;
- the day you read it (`checkedOn`, `verifiedOn`).

A source that several pages quote goes into `OFFICIAL_SOURCES` once, so a newer notice is changed in one place.

Quote the source exactly. Where it says "preferably 200 × 230 pixels", say "preferably". Do not round its numbers or fill its gaps: if a notice gives no DPI, the preset has none. If the source cannot be read (the site refuses automated reading, the scan is illegible), the fact is not published.

Exam, passport and visa presets move through DRAFT → VERIFIED → PUBLISHED → ARCHIVED. VERIFIED needs the source address, its date and who checked it. Only a person publishes a preset, in the admin. An old preset is archived, never deleted.

Every page with official rules reminds people to confirm them in the official notification, and the disclaimer says the site is not connected to any government body.

## "Last reviewed"

Change the date only when the content really changes: a fact, a step, an answer, a new section. A typo fix or a new layout is not a review. The date lives in the registry for tool pages, in `presets.ts` for size preset pages, in the guide's copy for guides (the same day in every language), and in `verifiedOn` for presets.

The sitemap gives search engines the same date as the page's last change, so a date moved without a real change misleads them. An exam, passport or visa page is dated by the last change the admin saved.

## Hindi

Write natural, everyday Hindi in Devanagari, the way people say it, not the Hindi of government circulars. Write the same facts and structure as the English page, but not word for word: say it the way a Hindi speaker would.

- **English words people use every day are written in Devanagari:** फ़ोटो, फ़ाइल, साइज़, फ़ॉर्म, फ़ॉर्मेट, अपलोड, डाउनलोड, पेज, टूल, पिक्सेल, सिग्नेचर, इमेज, ब्राउज़र, डिवाइस, क्वालिटी, बैकग्राउंड, क्रॉप, पोर्टल, रिजेक्ट, नोटिफ़िकेशन, सेटिंग, लिंक.
- **Abbreviations, file formats, units and names stay in Latin letters:** KB, MB, PDF, JPG, JPEG, PNG, WebP, HEIC, DPI, ZIP, ID, cm, mm, px, IBPS, iPhone, Android, Safari, and keys such as Ctrl and Enter.
- **Prefer the everyday word to the formal one:** सिग्नेचर (not हस्ताक्षर), नोटिफ़िकेशन (not अधिसूचना), क्वालिटी (not गुणवत्ता), रिजेक्ट (not अस्वीकार). Hindi words people use are fine: तस्वीर, काग़ज़, स्याही, परीक्षा, आधिकारिक, जाँचें.
- **Use the nukta where the word has it:** फ़ (फ़ोटो, फ़ाइल, फ़ॉर्म), ज़ (साइज़, ब्राउज़र, ज़्यादा), ग़ (काग़ज़, ग़लत), ख़ (आख़िरी, ख़ुद).
- **Speak to people politely:** चुनें, लिखें, डाउनलोड करें, देखें.
- **End sentences with ।**, questions with ?, and use the same digits and grouping as English (2,00,000; 200 × 230).
- **Never mix Latin-script words into a Hindi sentence** ("इस photo में signature नहीं मिला" is wrong; "इस फ़ोटो में सिग्नेचर नहीं मिला" is right). Hinglish in Latin letters belongs only in search terms (`searchTerms` in the registry), because people type that way.

A Hindi page may quote an English-only source; name it in Hindi and add "(अंग्रेज़ी में)".

## Ads and copy

Ads appear only where AGENTS.md §9 allows. The copy must never invite clicks on ads, never put a heading next to an ad that could pass for part of the page ("Resources", "Download here"), and never fake a wait ("Your download starts in 5 seconds").

## What the tests check

`pnpm --filter @formtools/web test` and `pnpm i18n:check` fail when:

- a page or guide is missing in a language, or a catalog key is missing or has different placeholders;
- a title, description, heading, answer, list of steps, failures or questions is outside its limits;
- two tool pages or guides share a title, description or heading;
- text shows a placeholder (`undefined`, `${…}`, `{name}`), double spaces or a space before punctuation;
- a Hindi text has no Devanagari; a Hindi catalog message uses a Latin word other than the abbreviations, formats, units and names above, or spells a word without its nukta (`hindi.test.ts`);
- a long number is grouped differently from the tools;
- a source is not `https`, or a guide cites a source that is not in `OFFICIAL_SOURCES` with its day;
- a guide uses Markdown the page cannot show, skips a heading level, misses a heading id, links to a page or heading that does not exist, or does not link a tool it lists;
- the legal pages differ in sections or links between languages (`legal.test.ts`).

The tests cannot check that a fact is true, that a sentence is clear, or that the Hindi sounds natural. Read the page in both languages before you commit.
