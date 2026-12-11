import { describe, expect, it } from 'vitest';
import {
  classifyLink,
  markdownProblems,
  plainText,
  readMarkdown,
  siteLinksOf,
  type MarkdownDocument,
} from './markdown';

function problemsOf(source: string): string[] {
  return markdownProblems(readMarkdown(source));
}

function headingIds(document: MarkdownDocument): string[] {
  return [...document.ids.values()];
}

describe('classifyLink', () => {
  it('keeps site paths, with a heading on the page, for the page to localize', () => {
    expect(classifyLink('/resize-image-to-kb')).toEqual({
      kind: 'site',
      path: '/resize-image-to-kb',
      hash: '',
    });
    expect(classifyLink('/guides/kb-pixels-and-dpi#cm-to-pixels')).toEqual({
      kind: 'site',
      path: '/guides/kb-pixels-and-dpi',
      hash: '#cm-to-pixels',
    });
    expect(classifyLink('/')).toEqual({ kind: 'site', path: '/', hash: '' });
  });

  it('keeps headings of the same page and https pages', () => {
    expect(classifyLink('#too-big')).toEqual({ kind: 'anchor', hash: '#too-big' });
    expect(classifyLink('https://www.example.org/a b?q=1#x')).toEqual({
      kind: 'external',
      url: 'https://www.example.org/a%20b?q=1#x',
    });
    expect(classifyLink('HTTPS://EXAMPLE.ORG')).toEqual({
      kind: 'external',
      url: 'https://example.org/',
    });
  });

  it('follows nothing else: other schemes, credentials, other hosts, odd paths and anchors', () => {
    for (const url of [
      'http://example.org/',
      'javascript:alert(1)',
      'JavaScript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'mailto:someone@example.org',
      'https://user:secret@example.org/',
      '//example.org/path',
      '/Upper-Case',
      '/a/../b',
      '/a//b',
      '/a/',
      '/path?query=1',
      '/a#Not An Id',
      '#',
      '#Has Spaces',
      'relative/path',
      '',
    ]) {
      expect(classifyLink(url), url).toEqual({ kind: 'none' });
    }
  });
});

describe('readMarkdown', () => {
  it('takes the id written after a heading and removes it from the text', () => {
    const document = readMarkdown('Intro.\n\n## Sizes in **KB** {#sizes}\n\nText.\n');
    const [heading] = document.ids.keys();
    expect(heading === undefined ? '' : plainText(heading)).toBe('Sizes in KB');
    expect(document.outline).toEqual([{ id: 'sizes', text: 'Sizes in KB' }]);
  });

  it('numbers headings without an id, and lists only level-2 headings in the outline', () => {
    const document = readMarkdown('## One\n\n### Inner {#inner}\n\n## Two {#two}\n\n## Three\n');
    expect(headingIds(document)).toEqual(['section-1', 'inner', 'two', 'section-4']);
    expect(document.outline.map((heading) => heading.id)).toEqual([
      'section-1',
      'two',
      'section-4',
    ]);
  });

  it('leaves an id that is not a slug in the heading text', () => {
    const document = readMarkdown('## Odd {#Not_A_Slug}\n');
    expect(document.outline).toEqual([{ id: 'section-1', text: 'Odd {#Not_A_Slug}' }]);
  });

  it('reads GFM tables', () => {
    const document = readMarkdown('| A | B |\n| --- | :-: |\n| 1 | [x](/crop-image) |\n');
    const [table] = document.root.children;
    expect(table?.type).toBe('table');
    expect(table?.type === 'table' ? table.align : null).toEqual([null, 'center']);
    expect(siteLinksOf(document)).toEqual([{ kind: 'site', path: '/crop-image', hash: '' }]);
  });
});

describe('plainText', () => {
  it('joins the text of every child, with breaks as spaces', () => {
    const document = readMarkdown('A *b* `c`  \nd [e](/x)\n');
    expect(plainText(document.root)).toBe('A b c d e');
  });
});

describe('markdownProblems', () => {
  it('finds nothing in a guide that is ready to publish', () => {
    expect(
      problemsOf(
        [
          'The answer, with a [tool](/resize-image-to-kb) and a [heading](#b).',
          '',
          '## A {#a}',
          '',
          '### A detail',
          '',
          '- One',
          '- **Two** and *three*',
          '',
          '> A note.',
          '',
          '---',
          '',
          '## B {#b}',
          '',
          '1. [Source](https://www.example.org/)',
          '',
          '| x | y |',
          '| - | - |',
          '| 1 | 2 |',
        ].join('\n'),
      ),
    ).toEqual([]);
  });

  it('reports what the page would leave out', () => {
    expect(problemsOf('<script>alert(1)</script>\n')).toEqual(['html is not shown on the page']);
    expect(problemsOf('Text <b>bold</b>.\n')).toEqual([
      'html is not shown on the page',
      'html is not shown on the page',
    ]);
    expect(problemsOf('![A photo](https://example.org/a.png)\n')).toEqual([
      'image is not shown on the page',
    ]);
    expect(problemsOf('```\ncode\n```\n')).toEqual(['code is not shown on the page']);
    expect(problemsOf('[a][x]\n\n[x]: https://example.org/\n')).toEqual([
      'linkReference is not shown on the page',
      'definition is not shown on the page',
    ]);
  });

  it('reports headings outside H2–H4 or skipping a level', () => {
    expect(problemsOf('# Title\n')).toEqual(['heading level 1 in “Title”']);
    expect(problemsOf('##### Deep\n')).toEqual(['heading level 5 in “Deep”']);
    expect(problemsOf('### Too early\n')).toEqual(['heading “Too early” skips a level']);
    expect(problemsOf('## A\n\n#### Skipped\n')).toEqual(['heading “Skipped” skips a level']);
  });

  it('reports links that cannot be followed or reach no heading, and repeated ids', () => {
    expect(problemsOf('[a](http://example.org/)\n')).toEqual([
      'link to http://example.org/ cannot be followed',
    ]);
    expect(problemsOf('[a](#missing)\n')).toEqual(['link to #missing has no heading']);
    expect(problemsOf('## A {#same}\n\n## B {#same}\n')).toEqual([
      'heading id #same is used twice',
    ]);
  });
});

describe('siteLinksOf', () => {
  it('lists every link to a site page in the order of the text, with the heading it names', () => {
    const document = readMarkdown(
      '[a](/crop-image) [b](#x) [c](https://example.org/) [d](/guides/kb-pixels-and-dpi#dpi)\n\n## X {#x}\n',
    );
    expect(siteLinksOf(document)).toEqual([
      { kind: 'site', path: '/crop-image', hash: '' },
      { kind: 'site', path: '/guides/kb-pixels-and-dpi', hash: '#dpi' },
    ]);
  });
});
