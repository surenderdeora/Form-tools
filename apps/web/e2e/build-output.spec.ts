import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { COMPILE_HINT, rootMainFiles } from '../src/lib/compile-hints';
import { expect, test } from './support/fixtures';

const manifestPath = fileURLToPath(new URL('../.next/build-manifest.json', import.meta.url));

test('the framework chunks every page loads carry the V8 compile hint (ADR-0049)', async ({
  request,
}) => {
  const files = rootMainFiles(JSON.parse(readFileSync(manifestPath, 'utf8')));
  const html = await (await request.get('/')).text();
  for (const file of files) {
    expect(html).toContain(`/_next/${file}`);
    const chunk = await (await request.get(`/_next/${file}`)).text();
    expect(chunk.startsWith(`${COMPILE_HINT}\n`), file).toBe(true);
  }
});
