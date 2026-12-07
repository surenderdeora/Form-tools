/**
 * Writes the binary test fixtures to fixtures/ (AGENTS.md §7: rotated Exif, CMYK, transparent
 * PNG, HEIC, tiny and huge images, empty and damaged files, encrypted and multi-page PDFs).
 * Run `pnpm --filter @formtools/tool-engine fixtures`; the output is committed, so tests never
 * depend on the exact bytes another sharp or pdf-lib version would write.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { degrees, PDFDocument, PDFName, rgb, StandardFonts } from 'pdf-lib';
import sharp from 'sharp';
import { ORIENTATIONS, type Orientation } from '../src/image/orientation';
import {
  FIXTURES,
  HEIC_DISPLAYED,
  HUGE_SIZE,
  PATTERN_SIZE,
  PDF_USER_PASSWORD,
  PHOTO_SIZE,
  QUADRANTS,
  SIGNATURE_INK,
  SIGNATURE_PAPER,
  SIGNATURE_SIZE,
  SINGLE_PAGE_TEXT,
  type Rgb,
} from '../src/test-support/fixtures';
import { encryptPdf } from './pdf-encrypt';

const outputDirectory = new URL('../fixtures/', import.meta.url);

/** Deterministic pseudo-random numbers in [0, 1) (mulberry32). */
function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

interface Raw {
  readonly data: Buffer;
  readonly width: number;
  readonly height: number;
  readonly channels: 3 | 4;
}

function raw(
  width: number,
  height: number,
  channels: 3 | 4,
  pixel: (x: number, y: number) => readonly number[],
): Raw {
  const data = Buffer.alloc(width * height * channels);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      data.set(pixel(x, y).slice(0, channels), (y * width + x) * channels);
    }
  }
  return { data, width, height, channels };
}

function image(source: Raw): ReturnType<typeof sharp> {
  return sharp(source.data, {
    raw: { width: source.width, height: source.height, channels: source.channels },
  });
}

/** The quadrant pattern as displayed. */
function patternColor(x: number, y: number, width: number, height: number): Rgb {
  const left = x < width / 2;
  const top = y < height / 2;
  if (top) return left ? QUADRANTS.topLeft : QUADRANTS.topRight;
  return left ? QUADRANTS.bottomLeft : QUADRANTS.bottomRight;
}

/**
 * Stored pixels for an orientation: each stored pixel takes the colour of the displayed pixel it
 * becomes, using the Exif definitions of where row 0 and column 0 go.
 */
function storedPattern(orientation: Orientation): Raw {
  const { width, height } = PATTERN_SIZE;
  const swapped = orientation >= 5;
  const storedWidth = swapped ? height : width;
  const storedHeight = swapped ? width : height;
  const displayed = (sx: number, sy: number): readonly [number, number] => {
    switch (orientation) {
      case 1:
        return [sx, sy];
      case 2:
        return [width - 1 - sx, sy];
      case 3:
        return [width - 1 - sx, height - 1 - sy];
      case 4:
        return [sx, height - 1 - sy];
      case 5:
        return [sy, sx];
      case 6:
        return [width - 1 - sy, sx];
      case 7:
        return [width - 1 - sy, height - 1 - sx];
      case 8:
        return [sy, height - 1 - sx];
    }
  };
  return raw(storedWidth, storedHeight, 3, (sx, sy) => {
    const [dx, dy] = displayed(sx, sy);
    return patternColor(dx, dy, width, height);
  });
}

function pattern(channels: 3 | 4 = 3): Raw {
  const { width, height } = PATTERN_SIZE;
  return raw(width, height, channels, (x, y) => [...patternColor(x, y, width, height), 255]);
}

function photo(): Raw {
  const next = random(1);
  const { width, height } = PHOTO_SIZE;
  return raw(width, height, 3, (x, y) => {
    const noise = (next() - 0.5) * 20;
    const sky = y < height * 0.45;
    const base: Rgb = sky
      ? [120 + (y / height) * 80, 160 + (y / height) * 60, 230]
      : [90 + (x / width) * 60, 130 - (y / height) * 40, 70];
    const inFace = (x - 600) ** 2 / 200 ** 2 + (y - 430) ** 2 / 260 ** 2 <= 1;
    const color: Rgb = inFace ? [222, 180, 150] : base;
    return color.map((channel) => Math.max(0, Math.min(255, Math.round(channel + noise))));
  });
}

function signature(): Raw {
  const next = random(2);
  const { width, height } = SIGNATURE_SIZE;
  const ink = new Uint8Array(width * height);
  const stamp = (cx: number, cy: number): void => {
    for (let dy = -3; dy <= 3; dy += 1) {
      for (let dx = -3; dx <= 3; dx += 1) {
        if (dx * dx + dy * dy <= 9) ink[(cy + dy) * width + cx + dx] = 1;
      }
    }
  };
  // A looping stroke whose brush centres span x 83–517 and y 63–177, so the ink spans 80–520
  // and 60–180 (SIGNATURE_INK_BOUNDS); the samples include the exact peaks at t = k/12.
  const samples = 4800;
  for (let step = 0; step <= samples; step += 1) {
    const t = step / samples;
    stamp(Math.round(83 + 434 * t), Math.round(120 + 57 * Math.sin(2 * Math.PI * 3 * t)));
  }
  for (let x = 120; x <= 480; x += 1) stamp(x, 170);
  stamp(300, 75);
  return raw(width, height, 3, (x, y) => {
    if (ink[y * width + x] === 1) return SIGNATURE_INK;
    const noise = Math.round((next() - 0.5) * 12);
    return SIGNATURE_PAPER.map((channel) => channel + noise);
  });
}

function bmp(source: Raw): Buffer {
  const rowSize = Math.ceil((source.width * 3) / 4) * 4;
  const pixels = rowSize * source.height;
  const out = Buffer.alloc(54 + pixels);
  out.write('BM', 0, 'latin1');
  out.writeUInt32LE(54 + pixels, 2);
  out.writeUInt32LE(54, 10);
  out.writeUInt32LE(40, 14);
  out.writeInt32LE(source.width, 18);
  out.writeInt32LE(source.height, 22);
  out.writeUInt16LE(1, 26);
  out.writeUInt16LE(24, 28);
  out.writeUInt32LE(pixels, 34);
  // 96 dpi.
  out.writeInt32LE(3780, 38);
  out.writeInt32LE(3780, 42);
  for (let y = 0; y < source.height; y += 1) {
    // Rows are stored bottom-up, pixels as blue, green, red.
    const row = 54 + (source.height - 1 - y) * rowSize;
    for (let x = 0; x < source.width; x += 1) {
      const at = (y * source.width + x) * source.channels;
      out[row + x * 3] = source.data[at + 2] ?? 0;
      out[row + x * 3 + 1] = source.data[at + 1] ?? 0;
      out[row + x * 3 + 2] = source.data[at] ?? 0;
    }
  }
  return out;
}

function box(type: string, ...payload: Buffer[]): Buffer {
  const body = Buffer.concat(payload);
  const header = Buffer.alloc(8);
  header.writeUInt32BE(8 + body.length, 0);
  header.write(type, 4, 'latin1');
  return Buffer.concat([header, body]);
}

/** HEIC header with the facts the parser reads, but no decodable image (no HEVC encoder here). */
function syntheticHeic(): Buffer {
  const extent = Buffer.alloc(12);
  extent.writeUInt32BE(HEIC_DISPLAYED.height, 4);
  extent.writeUInt32BE(HEIC_DISPLAYED.width, 8);
  const ftyp = box(
    'ftyp',
    Buffer.from('heic', 'latin1'),
    Buffer.alloc(4),
    Buffer.from('mif1heic', 'latin1'),
  );
  const properties = box('ipco', box('ispe', extent), box('irot', Buffer.of(1)));
  const meta = box('meta', Buffer.alloc(4), box('iprp', properties));
  return Buffer.concat([ftyp, meta, box('mdat', Buffer.alloc(32, 0x5a))]);
}

async function pdfs(patternJpeg: Uint8Array): Promise<Record<string, Uint8Array>> {
  const fixedDate = new Date('2026-01-01T00:00:00Z');
  const document = await PDFDocument.create({ updateMetadata: false });
  const font = await document.embedFont(StandardFonts.Helvetica);
  const first = document.addPage([595.28, 841.89]);
  first.drawText('Page one', { x: 72, y: 760, size: 24, font });
  first.drawRectangle({ x: 72, y: 600, width: 200, height: 100, color: rgb(0.2, 0.4, 0.8) });
  const second = document.addPage([792, 612]);
  second.drawText('Page two', { x: 72, y: 540, size: 24, font });
  second.drawImage(await document.embedJpg(patternJpeg), {
    x: 72,
    y: 200,
    width: 300,
    height: 200,
  });
  const third = document.addPage([595.28, 841.89]);
  third.setRotation(degrees(90));
  third.drawText('Page three', { x: 72, y: 760, size: 24, font });
  document.setTitle('Fixture document');
  document.setAuthor('Tool engine tests');
  document.setCreator('make-fixtures');
  document.setProducer('make-fixtures');
  document.setCreationDate(fixedDate);
  document.setModificationDate(fixedDate);
  const xmp =
    '<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:creator><rdf:Seq><rdf:li>Tool engine tests</rdf:li></rdf:Seq></dc:creator></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>';
  document.catalog.set(
    PDFName.of('Metadata'),
    document.context.register(document.context.stream(xmp, { Type: 'Metadata', Subtype: 'XML' })),
  );
  // Left behind by an earlier edit: nothing refers to it, so a lossless re-save can drop it.
  const next = random(3);
  document.context.register(
    document.context.stream(Uint8Array.from({ length: 8192 }, () => Math.floor(next() * 256))),
  );
  const multipage = await document.save({ useObjectStreams: false });

  const single = await PDFDocument.create({ updateMetadata: false });
  const singleFont = await single.embedFont(StandardFonts.Helvetica);
  single
    .addPage([595.28, 841.89])
    .drawText(SINGLE_PAGE_TEXT, { x: 72, y: 760, size: 24, font: singleFont });
  const singleBytes = await single.save({ useObjectStreams: false });

  const corruptNext = random(4);
  const corrupt = new Uint8Array(2048);
  corrupt.set(new TextEncoder().encode('%PDF-1.7\n'));
  for (let index = 9; index < corrupt.length; index += 1)
    corrupt[index] = Math.floor(corruptNext() * 256);

  return {
    [FIXTURES.pdfMultipage]: multipage,
    [FIXTURES.pdfSingle]: singleBytes,
    [FIXTURES.pdfEncrypted]: await encryptPdf(singleBytes, { user: '', owner: 'owner-password' }),
    [FIXTURES.pdfPassword]: await encryptPdf(singleBytes, {
      user: PDF_USER_PASSWORD,
      owner: 'owner-password',
    }),
    [FIXTURES.pdfCorrupt]: corrupt,
    [FIXTURES.pdfEmpty]: new Uint8Array(0),
  };
}

async function main(): Promise<void> {
  mkdirSync(fileURLToPath(outputDirectory), { recursive: true });
  const files: Record<string, Uint8Array> = {};
  const jpeg = { quality: 95, chromaSubsampling: '4:4:4' } as const;

  for (const orientation of ORIENTATIONS) {
    files[FIXTURES.orientation(orientation)] = await image(storedPattern(orientation))
      .jpeg(jpeg)
      .withMetadata({ orientation })
      .toBuffer();
  }
  files[FIXTURES.cmyk] = await image(pattern()).toColourspace('cmyk').jpeg(jpeg).toBuffer();
  files[FIXTURES.grayscale] = await image(pattern()).toColourspace('b-w').jpeg(jpeg).toBuffer();
  const photoBytes = await image(photo())
    .jpeg({ quality: 90 })
    .withExif({
      IFD0: { Make: 'FixtureCam', Model: 'F1' },
      IFD3: {
        GPSLatitudeRef: 'N',
        GPSLatitude: '12/1 58/1 0/1',
        GPSLongitudeRef: 'E',
        GPSLongitude: '77/1 35/1 0/1',
      },
    })
    .withIccProfile('srgb')
    .withXmp(
      '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"/></x:xmpmeta>',
    )
    .toBuffer();
  files[FIXTURES.photo] = photoBytes;
  files[FIXTURES.progressive] = await image(photo())
    .jpeg({ quality: 90, progressive: true })
    .toBuffer();
  files[FIXTURES.density] = await image(pattern())
    .jpeg(jpeg)
    .withMetadata({ density: 300 })
    .toBuffer();
  files[FIXTURES.signature] = await image(signature()).jpeg({ quality: 92 }).toBuffer();
  const { width, height } = PATTERN_SIZE;
  files[FIXTURES.transparent] = await image(
    raw(width, height, 4, (x) => (x < width / 2 ? [0, 0, 0, 0] : [30, 30, 220, 255])),
  )
    .png()
    .toBuffer();
  files[FIXTURES.pngDensity] = await image(pattern())
    .png()
    .withMetadata({ density: 300 })
    .toBuffer();
  files[FIXTURES.tinyPng] = await image(raw(1, 1, 3, () => QUADRANTS.topLeft))
    .png()
    .toBuffer();
  files[FIXTURES.tinyJpeg] = await image(raw(1, 1, 3, () => QUADRANTS.topLeft))
    .jpeg(jpeg)
    .toBuffer();
  files[FIXTURES.huge] = await sharp({
    create: { ...HUGE_SIZE, channels: 3, background: { r: 200, g: 200, b: 200 } },
  })
    .composite([
      {
        input: {
          create: { width: 600, height: 400, channels: 3, background: { r: 20, g: 20, b: 20 } },
        },
        left: 0,
        top: 0,
      },
    ])
    .jpeg({ quality: 80 })
    .toBuffer();
  files[FIXTURES.heic] = syntheticHeic();
  files[FIXTURES.avif] = await image(pattern())
    .avif({ quality: 80, chromaSubsampling: '4:4:4' })
    .toBuffer();
  files[FIXTURES.webpLossy] = await image(pattern()).webp({ quality: 90 }).toBuffer();
  files[FIXTURES.webpLossless] = await image(pattern()).webp({ lossless: true }).toBuffer();
  files[FIXTURES.webpAlpha] = await image(
    raw(width, height, 4, (x, y) => [
      ...patternColor(x, y, width, height),
      x < width / 2 ? 0 : 255,
    ]),
  )
    .webp({ quality: 90 })
    .toBuffer();
  files[FIXTURES.gif] = await image(pattern()).gif().toBuffer();
  files[FIXTURES.bmp] = bmp(pattern());
  files[FIXTURES.empty] = new Uint8Array(0);
  files[FIXTURES.truncated] = photoBytes.subarray(0, 400);
  const next = random(5);
  // Starts with a byte no detected format begins with.
  files[FIXTURES.random] = Uint8Array.from({ length: 1024 }, (_, index) =>
    index === 0 ? 0x00 : Math.floor(next() * 256),
  );
  const patternJpeg = await image(pattern()).jpeg(jpeg).toBuffer();
  Object.assign(files, await pdfs(patternJpeg));

  for (const [name, bytes] of Object.entries(files)) {
    writeFileSync(new URL(name, outputDirectory), bytes);
    console.log(`${name.padEnd(28)} ${String(bytes.length).padStart(9)} bytes`);
  }
}

await main();
