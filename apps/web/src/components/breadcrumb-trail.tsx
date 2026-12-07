import { absoluteUrl } from '@formtools/shared/routes';
import { breadcrumbNode, jsonLdGraph } from '@/lib/structured-data';
import { JsonLd } from './json-ld';
import { Breadcrumbs, type BreadcrumbItem } from './page-parts';

/**
 * The visible breadcrumb trail and its BreadcrumbList structured data, built from the same items
 * so the two can never disagree (AGENTS.md §8: structured data only for visible content).
 */
export function BreadcrumbTrail({
  label,
  items,
  siteUrl,
}: {
  readonly label: string;
  readonly items: readonly BreadcrumbItem[];
  readonly siteUrl: string;
}) {
  return (
    <>
      <JsonLd
        data={jsonLdGraph([
          breadcrumbNode(
            items.map((item) => ({ name: item.name, url: absoluteUrl(siteUrl, item.href) })),
          ),
        ])}
      />
      <Breadcrumbs label={label} items={items} />
    </>
  );
}
