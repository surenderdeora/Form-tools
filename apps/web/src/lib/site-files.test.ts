import { describe, expect, it } from 'vitest';
import {
  buildLlmsTxt,
  buildOpenSearchXml,
  escapeXml,
  OPENSEARCH_CONTENT_TYPE,
  openSearchResponse,
  plainTextResponse,
} from './site-files';

describe('site file responses', () => {
  it('declare UTF-8 and the status', async () => {
    const response = plainTextResponse('Not found\n', 404);
    expect(response.status).toBe(404);
    expect(response.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    expect(await response.text()).toBe('Not found\n');
    const search = openSearchResponse('<x/>');
    expect(search.status).toBe(200);
    expect(search.headers.get('content-type')).toBe(OPENSEARCH_CONTENT_TYPE);
  });
});

describe('opensearch.xml', () => {
  const input = {
    siteUrl: 'https://forms.example',
    siteName: 'Site Name',
    description: 'Free tools for online forms.',
    iconUrl: 'https://forms.example/icon.png?v=abc',
  };

  it('points the browser at the search page', () => {
    expect(buildOpenSearchXml(input)).toBe(
      [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<OpenSearchDescription xmlns="http://a9.com/-/spec/opensearch/1.1/" xmlns:moz="http://www.mozilla.org/2006/browser/search/">',
        '  <ShortName>Site Name</ShortName>',
        '  <Description>Free tools for online forms.</Description>',
        '  <InputEncoding>UTF-8</InputEncoding>',
        '  <Image>https://forms.example/icon.png?v=abc</Image>',
        '  <Url type="text/html" method="get" template="https://forms.example/search?q={searchTerms}"/>',
        '  <moz:SearchForm>https://forms.example/search</moz:SearchForm>',
        '</OpenSearchDescription>',
        '',
      ].join('\n'),
    );
  });

  it('escapes text and keeps the short name within 16 characters', () => {
    const xml = buildOpenSearchXml({
      ...input,
      siteName: 'Tom & Jerry’s Form <Tools>',
      iconUrl: 'https://forms.example/media/a.png?x=1&y=2',
    });
    expect(xml).toContain('<ShortName>Tom &amp; Jerry’s F…</ShortName>');
    expect(xml).toContain('<Image>https://forms.example/media/a.png?x=1&amp;y=2</Image>');
    const hindiName = 'फॉर्म टूल्स ऑनलाइन';
    const hindi = buildOpenSearchXml({ ...input, siteName: hindiName });
    const shortName = /<ShortName>(.*)<\/ShortName>/u.exec(hindi)?.[1] ?? '';
    expect(Array.from(shortName).length).toBeLessThanOrEqual(16);
    expect(shortName).toBe('फॉर्म टूल्स ऑन…');
    expect(escapeXml(`a<b>&"c"'d'`)).toBe('a&lt;b&gt;&amp;&quot;c&quot;&apos;d&apos;');
  });
});

describe('llms.txt', () => {
  it('lists the pages under their sections in llmstxt.org form', () => {
    expect(
      buildLlmsTxt({
        siteName: 'Site Name',
        summary: 'Free tools\nfor online forms.',
        details: ['Site Name is independent.'],
        sections: [
          {
            title: 'Categories',
            links: [
              {
                title: 'Image [tools]',
                url: 'https://forms.example/image-tools',
                note: 'Resize photos.',
              },
            ],
          },
          { title: 'Empty', links: [] },
          {
            title: 'Language',
            links: [{ title: 'हिन्दी', url: 'https://forms.example/hi' }],
          },
        ],
      }),
    ).toBe(
      [
        '# Site Name',
        '',
        '> Free tools for online forms.',
        '',
        'Site Name is independent.',
        '',
        '## Categories',
        '',
        '- [Image \\[tools\\]](https://forms.example/image-tools): Resize photos.',
        '',
        '## Language',
        '',
        '- [हिन्दी](https://forms.example/hi)',
        '',
      ].join('\n'),
    );
  });
});
