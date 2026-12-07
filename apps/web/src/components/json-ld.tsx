import { serializeJsonLd } from '@formtools/shared/seo';
import type { JsonLdNode } from '@/lib/structured-data';

/** Structured data for visible content; `<` and friends are escaped by serializeJsonLd. */
export function JsonLd({ data }: { readonly data: JsonLdNode }) {
  return (
    <script
      type="application/ld+json"
      // eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml -- reviewed (AGENTS.md §14): serializeJsonLd escapes <, > and &; allowlisted in security.test.ts
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
