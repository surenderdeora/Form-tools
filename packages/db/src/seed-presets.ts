/**
 * Exam presets seeded from official notices (AGENTS.md §0.5, ADR-0071). Each one was read from its
 * notice's own PDF; the three IBPS notices give the same upload rules word for word. They are seeded
 * VERIFIED, never PUBLISHED: nothing reaches the public site until a person checks the preset in
 * the admin and publishes it. A preset whose official source could not be read is not seeded.
 */
import type { LocalizedText } from '@formtools/shared/schemas/common';
import type { PresetInput, PresetSpec } from '@formtools/shared/schemas/presets';

/** A seeded preset: its official source, the day it was checked and by whom are always known. */
export interface SeedPreset extends PresetInput {
  readonly sourceUrl: string;
  readonly sourceTitle: string;
  readonly verifiedOn: string;
  readonly verifiedBy: string;
}

/** Who checked the seeded presets, as the admin shows it (the public site never shows it). */
export const SEED_VERIFIER =
  'Initial seed: read from the official notice with AI assistance; review before publishing';

/** The day the seeded presets were checked against their notices. */
export const SEED_VERIFIED_ON = '2026-12-11';

const IBPS: LocalizedText = {
  en: 'Institute of Banking Personnel Selection (IBPS)',
  hi: 'इंस्टीट्यूट ऑफ़ बैंकिंग पर्सनल सिलेक्शन (IBPS)',
};

/**
 * The photo, signature, left thumb impression and handwritten declaration of the IBPS notices'
 * "Guidelines for Scanning and Upload of Documents", then their certificates (`documents`).
 * Pixels are the notices' preferred sizes; the photo's 4.5 cm × 3.5 cm is a portrait photo, as its
 * 200 × 230 pixels are. A DPI is set only where the notice gives one for the file.
 */
function ibpsSpecs(documents: LocalizedText): PresetSpec[] {
  return [
    {
      kind: 'photo',
      formats: ['jpeg'],
      minKb: 20,
      maxKb: 50,
      widthPx: 200,
      heightPx: 230,
      widthMm: 35,
      heightMm: 45,
      dpi: null,
      background: 'light',
      notes: {
        en: 'A recent passport-style colour photo against a light-coloured, preferably white, background. Caps, hats and dark glasses are not accepted; religious headwear is allowed if it does not cover the face. The notice gives 200 × 230 pixels as the preferred size.',
        hi: 'हाल की पासपोर्ट स्टाइल रंगीन फ़ोटो, हल्के रंग के (बेहतर हो तो सफ़ेद) बैकग्राउंड पर। टोपी, हैट और काला चश्मा नहीं चलेगा; धार्मिक कारण से सिर ढक सकते हैं, पर चेहरा नहीं ढकना चाहिए। नोटिस में 200 × 230 पिक्सल को पसंदीदा साइज़ बताया गया है।',
      },
    },
    {
      kind: 'signature',
      formats: ['jpeg'],
      minKb: 10,
      maxKb: 20,
      widthPx: 140,
      heightPx: 60,
      widthMm: null,
      heightMm: null,
      dpi: null,
      background: 'white',
      notes: {
        en: 'Sign on white paper with a black ink pen. A signature in capital letters is not accepted. The notice gives 140 × 60 pixels as the preferred size.',
        hi: 'सफ़ेद कागज़ पर काले पेन से सिग्नेचर करें। कैपिटल लेटर्स में किया सिग्नेचर नहीं चलेगा। नोटिस में 140 × 60 पिक्सल को पसंदीदा साइज़ बताया गया है।',
      },
    },
    {
      kind: 'thumb-impression',
      formats: ['jpeg'],
      minKb: 20,
      maxKb: 50,
      widthPx: 240,
      heightPx: 240,
      widthMm: 30,
      heightMm: 30,
      dpi: 200,
      background: 'white',
      notes: {
        en: 'Your left thumb impression on white paper, in black or blue ink. If you have no left thumb, the notice says which finger to use instead.',
        hi: 'सफ़ेद कागज़ पर काली या नीली स्याही से बाएँ अंगूठे का निशान। बायाँ अंगूठा न हो तो कौन-सी उंगली लगानी है, यह नोटिस में बताया गया है।',
      },
    },
    {
      kind: 'handwritten-declaration',
      formats: ['jpeg'],
      minKb: 50,
      maxKb: 100,
      widthPx: 800,
      heightPx: 400,
      widthMm: 100,
      heightMm: 50,
      dpi: 200,
      background: 'white',
      notes: {
        en: 'The declaration text from the notice, in English, in your own handwriting, with black ink on white paper. It must not be in capital letters.',
        hi: 'नोटिस में दी गई घोषणा, अंग्रेज़ी में और अपनी हैंडराइटिंग में, सफ़ेद कागज़ पर काली स्याही से। यह कैपिटल लेटर्स में नहीं होनी चाहिए।',
      },
    },
    {
      kind: 'document',
      formats: ['pdf'],
      minKb: null,
      maxKb: 500,
      widthPx: null,
      heightPx: null,
      widthMm: null,
      heightMm: null,
      dpi: null,
      background: null,
      notes: documents,
    },
  ];
}

/** What the IBPS notices say leads to rejection, invalidity or disqualification. */
const IBPS_REJECTION_REASONS: LocalizedText[] = [
  {
    en: 'The photo, signature, thumb impression or declaration is unclear or smudged.',
    hi: 'फ़ोटो, सिग्नेचर, अंगूठे का निशान या घोषणा साफ़ नहीं है या फैली हुई है।',
  },
  {
    en: 'The signature or the handwritten declaration is in capital letters.',
    hi: 'सिग्नेचर या हाथ से लिखी घोषणा कैपिटल लेटर्स में है।',
  },
  {
    en: 'The declaration is written by someone else, or in a language other than English.',
    hi: 'घोषणा किसी और ने लिखी है, या अंग्रेज़ी के बजाय किसी दूसरी भाषा में है।',
  },
  {
    en: 'The photo and the signature are uploaded in each other’s place.',
    hi: 'फ़ोटो और सिग्नेचर एक-दूसरे की जगह अपलोड हो गए हैं।',
  },
  {
    en: 'The signature made at the exam does not match the uploaded signature.',
    hi: 'परीक्षा में किया गया सिग्नेचर अपलोड किए गए सिग्नेचर से मेल नहीं खाता।',
  },
];

/** Questions the IBPS notices answer; `declaration` is the notice's declaration text. */
function ibpsFaqs(declaration: string): PresetInput['faqs'] {
  return [
    {
      question: {
        en: 'What do I write in the handwritten declaration?',
        hi: 'हाथ से लिखी घोषणा में क्या लिखना है?',
      },
      answer: {
        en: `Copy the text given in the notice in your own handwriting, in English and not in capital letters: “${declaration}”`,
        hi: `नोटिस में दिया यह पाठ अपनी हैंडराइटिंग में, अंग्रेज़ी में और कैपिटल लेटर्स के बिना लिखें: “${declaration}”`,
      },
    },
    {
      question: {
        en: 'What if I do not have a left thumb?',
        hi: 'बायाँ अंगूठा न हो तो क्या करें?',
      },
      answer: {
        en: 'Use your right thumb. Without both thumbs, use a finger of the left hand, starting from the forefinger; without those, a finger of the right hand, starting from the forefinger; and without any fingers, the left toe. Write on the uploaded document which finger or toe it is, and of which hand or foot.',
        hi: 'दाएँ अंगूठे का निशान लगाएँ। दोनों अंगूठे न हों तो बाएँ हाथ की कोई उंगली, तर्जनी (पहली उंगली) से शुरू करके; वे भी न हों तो दाएँ हाथ की कोई उंगली, तर्जनी से शुरू करके; और कोई उंगली न हो तो बाएँ पैर का अंगूठा। अपलोड किए दस्तावेज़ पर लिखें कि यह किस हाथ या पैर की कौन-सी उंगली या अंगूठा है।',
      },
    },
    {
      question: {
        en: 'Is the uploaded photo the only photo I need?',
        hi: 'क्या अपलोड की गई फ़ोटो ही काफ़ी है?',
      },
      answer: {
        en: 'No. The form also asks you to capture a live photo with a webcam or your phone, against a light-coloured background, without a cap or coloured glasses.',
        hi: 'नहीं। फ़ॉर्म में वेबकैम या फ़ोन से एक लाइव फ़ोटो भी खींचनी होती है, हल्के रंग के बैकग्राउंड पर, बिना टोपी या रंगीन चश्मे के।',
      },
    },
    {
      question: {
        en: 'My scanned file is too big. What should I do?',
        hi: 'स्कैन की गई फ़ाइल बहुत बड़ी है, क्या करें?',
      },
      answer: {
        en: 'Use the tool beside that file on this page. It reduces the file to the allowed KB range and, for images, makes the preferred size in pixels; the result shows whether the file meets the rules. The notice also suggests scanning at a lower DPI or with fewer colours.',
        hi: 'इस पेज पर उस फ़ाइल के साथ दिया टूल इस्तेमाल करें। यह फ़ाइल को तय KB के अंदर लाता है और इमेज को पसंदीदा पिक्सल साइज़ में बनाता है; नतीजे में दिखता है कि फ़ाइल नियमों पर खरी है या नहीं। नोटिस भी कम DPI या कम रंगों में स्कैन करने की सलाह देता है।',
      },
    },
  ];
}

/** The notices' declaration text: RRBs XV says "submit" where PO/MT-XVI and CSA-XVI say "present". */
function ibpsDeclaration(verb: 'present' | 'submit'): string {
  return `I, __________ (Name of the candidate), hereby declare that all the information submitted by me in the application form is correct, true and valid. I will ${verb} the supporting documents as and when required.`;
}

/** The 10th certificate and, where it applies, the scribe certificate (PO/MT-XVI and CSA-XVI). */
const IBPS_DOCUMENTS: LocalizedText = {
  en: 'Your 10th (SSC/SSLC) or equivalent certificate and, if it applies to you, the certificate that you need a scribe: each a PDF with A4 pages.',
  hi: '10वीं (SSC/SSLC) या उसके बराबर का सर्टिफ़िकेट, और अगर आप पर लागू हो तो स्क्राइब की ज़रूरत वाला सर्टिफ़िकेट: हर एक A4 पेज वाली PDF में।',
};

export const SEED_PRESETS: readonly SeedPreset[] = [
  {
    slug: 'ibps-po',
    kind: 'exam',
    country: null,
    name: { en: 'IBPS PO/MT', hi: 'IBPS PO/MT' },
    conductingBody: IBPS,
    specs: ibpsSpecs(IBPS_DOCUMENTS),
    rejectionReasons: IBPS_REJECTION_REASONS,
    faqs: ibpsFaqs(ibpsDeclaration('present')),
    sourceUrl:
      'https://www.ibps.in/wp-content/uploads/Detailed-Notification_CRP-PO-XVI_Final_V1_30.06.2026.pdf',
    sourceTitle: 'IBPS notification CRP PO/MT-XVI, Annexure III',
    verifiedOn: SEED_VERIFIED_ON,
    verifiedBy: SEED_VERIFIER,
  },
  {
    slug: 'ibps-clerk',
    kind: 'exam',
    country: null,
    name: { en: 'IBPS Clerk (CSA)', hi: 'IBPS क्लर्क (CSA)' },
    conductingBody: IBPS,
    specs: ibpsSpecs(IBPS_DOCUMENTS),
    rejectionReasons: IBPS_REJECTION_REASONS,
    faqs: ibpsFaqs(ibpsDeclaration('present')),
    sourceUrl: 'https://www.ibps.in/wp-content/uploads/Notification_CRP_CSA_XVI-Final.pdf',
    sourceTitle: 'IBPS notification CRP CSA-XVI, Annexure IV',
    verifiedOn: SEED_VERIFIED_ON,
    verifiedBy: SEED_VERIFIER,
  },
  {
    slug: 'ibps-rrb',
    kind: 'exam',
    country: null,
    name: { en: 'IBPS RRB', hi: 'IBPS RRB' },
    conductingBody: IBPS,
    specs: ibpsSpecs({
      en: 'Your 10th (SSC/SSLC) or equivalent certificate and, if they apply to you, your disability certificate or UDID card and the certificate that you need a scribe: each a PDF with A4 pages.',
      hi: '10वीं (SSC/SSLC) या उसके बराबर का सर्टिफ़िकेट, और अगर आप पर लागू हों तो दिव्यांगता सर्टिफ़िकेट या UDID कार्ड और स्क्राइब की ज़रूरत वाला सर्टिफ़िकेट: हर एक A4 पेज वाली PDF में।',
    }),
    rejectionReasons: IBPS_REJECTION_REASONS,
    faqs: ibpsFaqs(ibpsDeclaration('submit')),
    sourceUrl: 'https://www.ibps.in/wp-content/uploads/CRP-RRBs-XV-notification.pdf',
    sourceTitle: 'IBPS notification CRP RRBs XV, Annexure III',
    verifiedOn: SEED_VERIFIED_ON,
    verifiedBy: SEED_VERIFIER,
  },
];
