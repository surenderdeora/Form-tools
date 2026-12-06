/**
 * Traffic source classification (AGENTS.md §11). AI assistants are a first-class category.
 * The default rules below are editable in admin Settings (stored as JSON with the same shape).
 */
import { z } from 'zod';

export const SOURCE_CATEGORIES = ['search', 'ai', 'social', 'email', 'referral', 'direct'] as const;
export type SourceCategory = (typeof SOURCE_CATEGORIES)[number];

export const sourceRuleSchema = z.object({
  category: z.enum(['search', 'ai', 'social', 'email']),
  /** Host patterns: `example.com` matches the host and its subdomains; `google.*` any TLD. */
  hosts: z.array(z.string().min(1).max(253)).max(500),
  /** utm_source values (case-insensitive) that imply this category. */
  utmSources: z.array(z.string().min(1).max(100)).max(200).default([]),
  /** utm_medium values (case-insensitive) that imply this category. */
  utmMediums: z.array(z.string().min(1).max(100)).max(50).default([]),
});
export type SourceRule = z.infer<typeof sourceRuleSchema>;

export const sourceRulesSchema = z.array(sourceRuleSchema).max(20);

export const DEFAULT_SOURCE_RULES: readonly SourceRule[] = [
  {
    category: 'ai',
    hosts: [
      'chatgpt.com',
      'chat.openai.com',
      'perplexity.ai',
      'gemini.google.com',
      'copilot.microsoft.com',
      'copilot.cloud.microsoft',
      'claude.ai',
      'chat.deepseek.com',
      'meta.ai',
      'grok.com',
      'chat.mistral.ai',
      'you.com',
      'poe.com',
    ],
    utmSources: [
      'chatgpt.com',
      'chatgpt',
      'perplexity',
      'perplexity.ai',
      'copilot',
      'claude.ai',
      'gemini',
    ],
    utmMediums: [],
  },
  {
    category: 'search',
    hosts: [
      'google.*',
      'bing.com',
      'duckduckgo.com',
      'search.yahoo.com',
      'yandex.*',
      'baidu.com',
      'ecosia.org',
      'search.brave.com',
      'startpage.com',
      'naver.com',
      'yahoo.co.jp',
    ],
    utmSources: [],
    utmMediums: ['organic'],
  },
  {
    category: 'social',
    hosts: [
      'facebook.com',
      'fb.me',
      'instagram.com',
      'x.com',
      't.co',
      'twitter.com',
      'linkedin.com',
      'lnkd.in',
      'reddit.com',
      'youtube.com',
      'youtu.be',
      'whatsapp.com',
      'wa.me',
      't.me',
      'telegram.org',
      'pinterest.com',
      'quora.com',
      'threads.net',
      'threads.com',
      'sharechat.com',
      'snapchat.com',
      'koo.in',
    ],
    utmSources: [
      'facebook',
      'instagram',
      'twitter',
      'x',
      'linkedin',
      'whatsapp',
      'telegram',
      'youtube',
    ],
    utmMediums: ['social', 'social-media', 'social_media'],
  },
  {
    category: 'email',
    hosts: [
      'mail.google.com',
      'outlook.live.com',
      'outlook.office.com',
      'mail.yahoo.com',
      'mail.zoho.com',
      'mail.zoho.in',
      'mail.rediffmail.com',
      'mail.proton.me',
    ],
    utmSources: ['newsletter'],
    utmMediums: ['email', 'e-mail', 'newsletter'],
  },
];

/**
 * How specific a host pattern is, so overlapping rules resolve predictably: exact patterns beat
 * `label.*` wildcards and longer patterns beat shorter ones (`mail.google.com` → email wins over
 * `google.*` → search). Equal specificity keeps rule order.
 */
export function hostPatternSpecificity(pattern: string): number {
  const normalized = pattern.toLowerCase().replace(/^www\./, '');
  const labels = normalized.split('.').length;
  return normalized.endsWith('.*') ? labels - 1 : labels;
}

export function hostMatches(host: string, pattern: string): boolean {
  const normalizedHost = host
    .toLowerCase()
    .replace(/^www\./, '')
    .replace(/\.$/, '');
  const normalizedPattern = pattern.toLowerCase().replace(/^www\./, '');
  if (normalizedPattern.endsWith('.*')) {
    const label = normalizedPattern.slice(0, -2);
    const labels = normalizedHost.split('.');
    const index = labels.indexOf(label);
    // `google.*` matches google.com, google.co.in, news.google.com — the label must be followed
    // by a public suffix of at most two labels (com, co.in, com.au).
    return index >= 0 && labels.length - index - 1 >= 1 && labels.length - index - 1 <= 2;
  }
  return normalizedHost === normalizedPattern || normalizedHost.endsWith(`.${normalizedPattern}`);
}

export interface SourceInput {
  readonly referrer: string | null | undefined;
  readonly utmSource?: string | null | undefined;
  readonly utmMedium?: string | null | undefined;
  /** The site's own host; same-site referrers count as direct navigation. */
  readonly siteHost: string;
}

export interface SourceResult {
  readonly category: SourceCategory;
  /** Referrer host only (never the full URL: query strings may contain personal data). */
  readonly referrerHost: string | null;
}

function referrerHostOf(referrer: string | null | undefined): string | null {
  if (!referrer) return null;
  try {
    const url = new URL(referrer);
    if (url.protocol !== 'http:' && url.protocol !== 'https:' && url.protocol !== 'android-app:')
      return null;
    return url.hostname.toLowerCase().replace(/^www\./, '') || null;
  } catch {
    return null;
  }
}

export function classifySource(
  input: SourceInput,
  rules: readonly SourceRule[] = DEFAULT_SOURCE_RULES,
): SourceResult {
  const host = referrerHostOf(input.referrer);
  const ownHost = input.siteHost.toLowerCase().replace(/^www\./, '');
  const utmSource = input.utmSource?.trim().toLowerCase() ?? '';
  const utmMedium = input.utmMedium?.trim().toLowerCase() ?? '';
  const external = host !== null && !hostMatches(host, ownHost) ? host : null;

  if (utmSource !== '' || utmMedium !== '') {
    for (const rule of rules) {
      if (utmSource !== '' && rule.utmSources.some((value) => value.toLowerCase() === utmSource))
        return { category: rule.category, referrerHost: external };
      if (utmMedium !== '' && rule.utmMediums.some((value) => value.toLowerCase() === utmMedium))
        return { category: rule.category, referrerHost: external };
    }
  }
  if (external === null) {
    return { category: utmSource !== '' ? 'referral' : 'direct', referrerHost: null };
  }
  let best: { readonly category: SourceRule['category']; readonly specificity: number } | null =
    null;
  for (const rule of rules) {
    for (const pattern of rule.hosts) {
      if (!hostMatches(external, pattern)) continue;
      const specificity = hostPatternSpecificity(pattern);
      if (best === null || specificity > best.specificity) {
        best = { category: rule.category, specificity };
      }
    }
  }
  return { category: best?.category ?? 'referral', referrerHost: external };
}
