import type { PublicPreset } from '@formtools/shared/schemas/presets';

/**
 * Presets the stub API publishes to the data server (ADR-0071). Every name, number and address
 * is made up for the tests (example.org, the user-assigned country code ZZ): they say nothing
 * about any real exam, passport or visa.
 */
export const FIXTURE_EXAM: PublicPreset = {
  slug: 'example-recruitment-exam',
  kind: 'exam',
  country: null,
  name: { en: 'Example Recruitment Exam', hi: 'उदाहरण भर्ती परीक्षा' },
  conductingBody: { en: 'Example Recruitment Board', hi: 'उदाहरण भर्ती बोर्ड' },
  specs: [
    {
      kind: 'photo',
      formats: ['jpeg'],
      minKb: 15,
      maxKb: 40,
      widthPx: 240,
      heightPx: 320,
      widthMm: null,
      heightMm: null,
      dpi: null,
      background: 'white',
      notes: { en: 'A recent colour photo.', hi: 'हाल की रंगीन फ़ोटो।' },
    },
    {
      kind: 'signature',
      formats: ['jpeg'],
      minKb: 5,
      maxKb: 15,
      widthPx: 160,
      heightPx: 80,
      widthMm: null,
      heightMm: null,
      dpi: null,
      background: 'white',
      notes: null,
    },
    {
      kind: 'document',
      formats: ['pdf'],
      minKb: null,
      maxKb: 300,
      widthPx: null,
      heightPx: null,
      widthMm: null,
      heightMm: null,
      dpi: null,
      background: null,
      notes: null,
    },
  ],
  rejectionReasons: [
    { en: 'The photo is larger than 40 KB.', hi: 'फ़ोटो 40 KB से बड़ी है।' },
    { en: 'The signature is in pencil.', hi: 'सिग्नेचर पेंसिल से किया है।' },
  ],
  faqs: [
    {
      question: { en: 'Can the photo be black and white?', hi: 'क्या फ़ोटो ब्लैक एंड व्हाइट हो सकती है?' },
      answer: {
        en: 'No. The example notice asks for colour.',
        hi: 'नहीं। उदाहरण नोटिस रंगीन फ़ोटो माँगता है।',
      },
    },
  ],
  sourceUrl: 'https://example.org/notices/recruitment',
  sourceTitle: 'Example recruitment notice',
  verifiedOn: '2026-12-01',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

export const FIXTURE_PASSPORT: PublicPreset = {
  slug: 'example-passport',
  kind: 'passport',
  country: 'ZZ',
  name: { en: 'Example passport', hi: 'उदाहरण पासपोर्ट' },
  conductingBody: { en: 'Example Passport Office', hi: 'उदाहरण पासपोर्ट कार्यालय' },
  specs: [
    {
      kind: 'photo',
      formats: ['jpeg'],
      minKb: null,
      maxKb: 240,
      widthPx: 600,
      heightPx: 600,
      widthMm: null,
      heightMm: null,
      dpi: null,
      background: 'white',
      notes: null,
    },
  ],
  rejectionReasons: [],
  faqs: [],
  sourceUrl: 'https://example.org/passport-photos',
  sourceTitle: 'Example passport photo rules',
  verifiedOn: '2026-12-02',
  updatedAt: '2026-12-02T00:00:00.000Z',
};

export const FIXTURE_PRESETS: readonly PublicPreset[] = [FIXTURE_EXAM, FIXTURE_PASSPORT];
