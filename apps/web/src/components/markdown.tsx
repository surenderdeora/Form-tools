/**
 * A guide's Markdown (`lib/markdown.ts`) as plain server HTML, drawn from an allowlist of
 * elements: React escapes every text and the nodes outside the allowlist are left out, so no
 * HTML from the text reaches the page (AGENTS.md §14). Site links take the page's locale;
 * links to other sites open in a new tab and say so.
 */
import { ExternalLink } from 'lucide-react';
import type { AlignType, Link as LinkNode, Nodes, Table } from 'mdast';
import Link from 'next/link';
import { Fragment, type ReactNode } from 'react';
import type { Locale } from '@formtools/shared/i18n';
import { localizePath } from '@formtools/shared/routes';
import { cx } from '@formtools/ui/cx';
import { classifyLink, type MarkdownDocument } from '@/lib/markdown';

interface MarkdownContext {
  readonly document: MarkdownDocument;
  readonly locale: Locale;
  /** "(opens in a new tab)" in the page's locale, read by screen readers after outside links. */
  readonly newTab: string;
}

const LINK_CLASS = 'font-medium text-accent-text underline underline-offset-2';

/** Siblings never start at the same place in the text, so their start is a stable key. */
function keyOf(node: Nodes): string {
  const start = node.position?.start;
  return `${node.type}:${String(start?.line)}:${String(start?.column)}`;
}

function Children({
  nodes,
  context,
}: {
  readonly nodes: readonly Nodes[];
  readonly context: MarkdownContext;
}) {
  return nodes.map((node) => <MarkdownNode key={keyOf(node)} node={node} context={context} />);
}

function alignClass(align: AlignType | undefined): string | undefined {
  if (align === 'center') return 'text-center';
  if (align === 'right') return 'text-right';
  return undefined;
}

function MarkdownTable({
  node,
  context,
}: {
  readonly node: Table;
  readonly context: MarkdownContext;
}) {
  const [head, ...body] = node.children;
  const align = node.align ?? [];
  return (
    <table className="mt-6 w-full overflow-hidden rounded-lg border border-border text-left">
      {head === undefined ? null : (
        <thead className="bg-surface-sunken text-sm text-fg-muted">
          <tr>
            {head.children.map((cell, column) => (
              <th
                key={keyOf(cell)}
                scope="col"
                className={cx('px-3 py-2 font-medium', alignClass(align[column]))}
              >
                <Children nodes={cell.children} context={context} />
              </th>
            ))}
          </tr>
        </thead>
      )}
      <tbody className="divide-y divide-border bg-surface-raised">
        {body.map((row) => (
          <tr key={keyOf(row)}>
            {row.children.map((cell, column) => (
              <td
                key={keyOf(cell)}
                className={cx('px-3 py-3 align-top', alignClass(align[column]))}
              >
                <Children nodes={cell.children} context={context} />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function MarkdownLink({
  node,
  context,
}: {
  readonly node: LinkNode;
  readonly context: MarkdownContext;
}) {
  const link = classifyLink(node.url);
  const text = <Children nodes={node.children} context={context} />;
  switch (link.kind) {
    case 'site':
      return (
        <Link
          href={`${localizePath(context.locale, link.path)}${link.hash}`}
          className={LINK_CLASS}
        >
          {text}
        </Link>
      );
    case 'anchor':
      return (
        <a href={link.hash} className={LINK_CLASS}>
          {text}
        </a>
      );
    case 'external':
      return (
        <a href={link.url} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
          {text}
          <ExternalLink aria-hidden="true" className="ml-1 inline size-4 align-[-0.125em]" />
          <span className="sr-only"> {context.newTab}</span>
        </a>
      );
    case 'none':
      return text;
  }
}

function MarkdownNode({
  node,
  context,
}: {
  readonly node: Nodes;
  readonly context: MarkdownContext;
}): ReactNode {
  switch (node.type) {
    case 'root':
    case 'tableRow':
    case 'tableCell':
      return <Children nodes={node.children} context={context} />;
    case 'paragraph':
      return (
        <p className="mt-4 text-pretty">
          <Children nodes={node.children} context={context} />
        </p>
      );
    case 'heading': {
      const id = context.document.ids.get(node);
      const children = <Children nodes={node.children} context={context} />;
      if (node.depth <= 2) {
        return (
          <h2 id={id} className="mt-12 text-xl font-semibold tracking-tight sm:text-2xl">
            {children}
          </h2>
        );
      }
      if (node.depth === 3) {
        return (
          <h3 id={id} className="mt-8 text-lg font-semibold">
            {children}
          </h3>
        );
      }
      return (
        <h4 id={id} className="mt-6 font-semibold">
          {children}
        </h4>
      );
    }
    case 'text':
      return node.value;
    case 'emphasis':
      return (
        <em>
          <Children nodes={node.children} context={context} />
        </em>
      );
    case 'strong':
      return (
        <strong className="font-semibold text-fg">
          <Children nodes={node.children} context={context} />
        </strong>
      );
    case 'inlineCode':
      return (
        <code className="rounded-sm bg-surface-sunken px-1 py-0.5 text-[0.9em]">{node.value}</code>
      );
    case 'break':
      return <br />;
    case 'list': {
      const items = <Children nodes={node.children} context={context} />;
      return node.ordered === true ? (
        <ol
          start={node.start ?? undefined}
          className="mt-4 list-decimal space-y-2 pl-6 marker:font-semibold marker:text-fg-muted"
        >
          {items}
        </ol>
      ) : (
        <ul className="mt-4 list-disc space-y-2 pl-6 marker:text-fg-subtle">{items}</ul>
      );
    }
    case 'listItem':
      // A tight item's paragraphs are its text, without the gaps between paragraphs.
      return (
        <li className="pl-1">
          {node.spread === true ? (
            <Children nodes={node.children} context={context} />
          ) : (
            node.children.map((child) =>
              child.type === 'paragraph' ? (
                <Fragment key={keyOf(child)}>
                  <Children nodes={child.children} context={context} />
                </Fragment>
              ) : (
                <MarkdownNode key={keyOf(child)} node={child} context={context} />
              ),
            )
          )}
        </li>
      );
    case 'link':
      return <MarkdownLink node={node} context={context} />;
    case 'blockquote':
      return (
        <blockquote className="mt-6 border-l-4 border-accent pl-4 text-fg-muted">
          <Children nodes={node.children} context={context} />
        </blockquote>
      );
    case 'thematicBreak':
      return <hr className="my-10 border-border" />;
    case 'table':
      return <MarkdownTable node={node} context={context} />;
    // Left out: raw HTML, pictures, code blocks, footnotes, references and front matter.
    case 'html':
    case 'image':
    case 'imageReference':
    case 'linkReference':
    case 'definition':
    case 'footnoteDefinition':
    case 'footnoteReference':
    case 'code':
    case 'delete':
    case 'yaml':
      return null;
  }
}

/** Some of a document's top-level blocks, so a page can put its own parts between them. */
export function MarkdownBlocks({
  document,
  blocks,
  locale,
  newTab,
}: {
  readonly document: MarkdownDocument;
  readonly blocks: readonly Nodes[];
  readonly locale: Locale;
  readonly newTab: string;
}) {
  return <Children nodes={blocks} context={{ document, locale, newTab }} />;
}
