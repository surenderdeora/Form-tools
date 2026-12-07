/**
 * Maintenance mode (AGENTS.md §5): every visitor, bots included, gets 503 with Retry-After, so
 * search engines keep the indexed pages and come back later. The page is self-contained HTML
 * (no scripts, no external assets) because the app may be mid-deploy.
 */
import { LOCALE_META, type Locale } from '@formtools/shared/i18n';
import { FALLBACK_MESSAGES } from '@formtools/shared/i18n/fallback';

export interface MaintenanceCopy {
  readonly title: string;
  readonly body: string;
}

const HTML_ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char] ?? char);
}

export function maintenanceCopy(locale: Locale): MaintenanceCopy {
  const messages = FALLBACK_MESSAGES[locale];
  return { title: messages['maintenance.title'], body: messages['maintenance.body'] };
}

export function maintenanceHtml(locale: Locale, copy: MaintenanceCopy): string {
  const { htmlLang, dir } = LOCALE_META[locale];
  return [
    '<!doctype html>',
    `<html lang="${htmlLang}" dir="${dir}">`,
    '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="color-scheme" content="light dark">',
    `<title>${escapeHtml(copy.title)}</title>`,
    '<style>body{margin:0;min-height:100vh;display:grid;place-items:center;padding:1.5rem;',
    'box-sizing:border-box;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;',
    'line-height:1.6;background:#fff;color:#0b0f14}main{max-width:32rem;text-align:center}',
    'h1{font-size:1.5rem;line-height:1.3}p{color:#4b5563}@media (prefers-color-scheme:dark)',
    '{body{background:#0b0f14;color:#e8ecf1}p{color:#b0b8c4}}</style></head>',
    `<body><main><h1>${escapeHtml(copy.title)}</h1><p>${escapeHtml(copy.body)}</p></main></body>`,
    '</html>',
  ].join('');
}
