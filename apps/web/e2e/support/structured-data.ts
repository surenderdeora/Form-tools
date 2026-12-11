/** Reading the structured data of a page's server HTML, as crawlers read it. */

export type JsonLdNode = Readonly<Record<string, unknown>>;

/** The JSON-LD nodes of a page's server HTML: every node of every script's graph. */
export function structuredData(html: string): JsonLdNode[] {
  const scripts = html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gsu);
  return [...scripts].flatMap((match) => {
    const graph = (JSON.parse(match[1] ?? '{}') as { '@graph'?: JsonLdNode[] })['@graph'];
    return graph ?? [];
  });
}

/** The one node of a type; fails when the page has none or several. */
export function nodeOfType(nodes: readonly JsonLdNode[], type: string): JsonLdNode {
  const [node, ...others] = nodes.filter((candidate) => candidate['@type'] === type);
  if (node === undefined || others.length > 0) {
    throw new Error(`Expected one ${type} node, found ${String(others.length + (node ? 1 : 0))}`);
  }
  return node;
}
