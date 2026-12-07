/**
 * English legal and trust pages. Every statement describes how this system actually works
 * (AGENTS.md §7, §11, §14) or comes from the owner's Settings; the advertising wording follows
 * the disclosures AdSense requires (verified 2026-12-07). Flagged for professional review in
 * docs/HANDOFF.md. Keep hi.ts structurally identical (legal.test.ts checks it).
 */
import { STORAGE_KEYS } from '@/lib/storage-keys';
import {
  code,
  email,
  external,
  list,
  page,
  paragraph,
  section,
  sections,
  type Inline,
  type LegalContent,
  type LegalFacts,
} from './types';

/** "use the contact page or email x@y." */
function reachUs(f: LegalFacts): Inline[] {
  return f.contactEmail === null
    ? ['use the ', page('contact', 'contact page'), '.']
    : ['use the ', page('contact', 'contact page'), ' or email ', email(f.contactEmail), '.'];
}

const EEA_UK_CH = 'the European Economic Area, the United Kingdom or Switzerland';

export const LEGAL_EN: LegalContent = {
  privacy: (f) => ({
    metaTitle: 'Privacy policy',
    metaDescription:
      'Your files never leave your device. What little data this site collects, why, how long it is kept and how to see or delete it.',
    title: 'Privacy policy',
    lead: 'Your files never leave your device. This page explains the little data we do collect, why we need it and how you stay in control.',
    dated: true,
    sections: sections(
      section(
        'summary',
        'The short version',
        list(
          'The photos, signatures and PDF files you use with our tools are processed in your browser. They are never uploaded to our servers.',
          f.anonymousId
            ? 'We count visits with our own analytics, which never stores your IP address.'
            : 'We count visits with our own analytics, which uses no cookies and never stores your IP address.',
          'We learn your name and email address only if you send them to us.',
          ...(f.advertising
            ? [
                'Ads on this site come from Google, which uses cookies. The Advertising section explains your choices.',
              ]
            : []),
          'We do not sell your personal data.',
        ),
      ),
      section(
        'who-we-are',
        'Who we are',
        paragraph(
          f.operator === null
            ? `This policy covers the website ${f.siteName}. In this policy, “we” and “us” mean the owner of ${f.siteName}.`
            : `${f.siteName} is run by ${f.operator}${f.location === null ? '' : ` (${f.location})`}. In this policy, “we” and “us” mean ${f.operator}.`,
        ),
        paragraph('For any privacy question, ', ...reachUs(f)),
      ),
      section(
        'files',
        'Your files stay on your device',
        paragraph(
          `Every tool on ${f.siteName} runs inside your web browser: resizing, compressing, converting and cropping images, the PDF tools and the calculators. The files you choose are processed on your own phone or computer. They are never uploaded to our servers, and we cannot see them.`,
        ),
        paragraph(
          'The images our tools create leave out hidden photo data (EXIF), such as the place where a photo was taken.',
        ),
        paragraph('Nothing is kept after you close the page, except the files you download.'),
      ),
      section(
        'analytics',
        'Visit statistics',
        paragraph(
          'To learn which tools help people and where problems happen, we keep statistics about visits. They are collected and stored by our own server; no analytics company receives them.',
        ),
        paragraph('For each visit we record:'),
        list(
          'the pages you open, how long they stay open and how far you scroll;',
          'what happens in a tool: opening it, the type and rough size of a file (for example “image, 1–5 MB”), whether processing worked, how long it took and whether you downloaded the result. File names and file contents are never recorded;',
          'the website that sent you here, such as a search engine, and campaign tags in the link;',
          'your approximate location (country, region and city), which our network provider works out from your IP address;',
          'your type of device, browser, operating system, screen size and language;',
          'page speed measurements and error messages, so we can fix bugs;',
          'what you type into the search box of this site.',
        ),
        paragraph(
          `We never store your IP address. To count visitors without cookies, your IP address and browser details are combined with a random value and turned into a one-way code. The random value changes every day and is deleted after 48 hours, so after two days nobody, including us, can connect the code to you${f.anonymousId ? '.' : ', and visits on different days cannot be linked.'}`,
        ),
        ...(f.anonymousId
          ? [
              paragraph(
                `We also keep a random identifier in your browser's storage, so we can tell new and returning visitors apart. It contains nothing about you. We do not use it for visitors in ${EEA_UK_CH}, or when your browser sends a Global Privacy Control signal.`,
              ),
            ]
          : []),
        paragraph(
          `Detailed records are deleted after ${String(f.analyticsRetentionDays)} days. After that we keep only totals, such as the number of visits to a page on one day, which cannot identify anyone.`,
        ),
        paragraph('Visits by known bots and by our own administrators are not counted.'),
      ),
      section(
        'messages',
        'Messages you send us',
        paragraph(
          f.contactForm
            ? 'If you use the contact form, we receive your name, your email address, the topic you choose and your message. We also note the country the message came from, to spot spam. We do not store your IP address with it.'
            : 'If you email us, we receive your email address, your name if you include it and your message.',
        ),
        ...(f.contactForm && f.turnstile
          ? [
              paragraph(
                'To block spam, the form uses Cloudflare Turnstile, a check that runs in your browser. It processes your IP address and technical details of your browser to tell people from bots. Read the ',
                external('turnstilePrivacy', 'Turnstile privacy addendum'),
                '.',
              ),
            ]
          : []),
        paragraph(
          `We use messages only to answer you and to improve the site. We keep them for up to ${String(f.contactRetentionMonths)} months and then delete them.`,
        ),
      ),
      section(
        'browser-storage',
        'Cookies and browser storage',
        paragraph(
          `${f.siteName} sets no cookies for visitors. Your browser's storage keeps your theme (light or dark) and, if you closed it, the language suggestion${f.anonymousId ? ', as well as the analytics identifier described above' : ''}, so the site remembers them on your next visit. The `,
          page('cookies', 'cookie policy'),
          ' lists everything, including the security cookies that Cloudflare may set.',
        ),
      ),
      f.advertising &&
        section(
          'advertising',
          'Advertising',
          paragraph(`Ads on ${f.siteName} are served by Google AdSense.`),
          list(
            'Third-party vendors, including Google, use cookies to serve ads based on your prior visits to this website or other websites.',
            "Google's use of advertising cookies enables it and its partners to serve ads to you based on your visits to this site and/or other sites on the Internet.",
            [
              'You may opt out of personalised advertising by visiting ',
              external('googleAdsSettings', 'Google Ads Settings'),
              ". You can also opt out of some third-party vendors' use of cookies for personalised advertising at ",
              external('aboutAdsOptOut', 'aboutads.info'),
              '.',
            ],
          ),
          paragraph(
            'Other ad companies certified by Google may also show ads here and use cookies in the same way; the aboutads.info page above lets you opt out of many of them.',
          ),
          paragraph(
            `Where the law requires it, for example in ${EEA_UK_CH}, you are asked for consent before cookies are used for ads. Google explains its use of data in `,
            external(
              'googlePartnerSites',
              'How Google uses information from sites or apps that use its services',
            ),
            '.',
          ),
          paragraph('Our analytics data is not shared with Google or any other advertiser.'),
        ),
      section(
        'service-providers',
        'Service providers',
        paragraph('We use a small number of service providers to run the site:'),
        list(
          'a hosting company, whose servers run our website and store its data;',
          [
            'Cloudflare, which delivers the site quickly and protects it from attacks. To do this, it handles your IP address and browser details (',
            external('cloudflarePrivacy', 'Cloudflare privacy policy'),
            ');',
          ],
          ...(f.advertising ? ['Google, which serves the ads described above.'] : []),
        ),
        paragraph(
          'We do not sell or rent personal data. We share it with others only when the law requires it.',
        ),
      ),
      section(
        'security',
        'How we protect data',
        paragraph(
          `Every connection to ${f.siteName} is encrypted (HTTPS). Our servers accept no direct connections from the internet; visitors reach them only through Cloudflare. The admin area needs a password and a second sign-in step (2FA), and every change made there is logged. Backups of our database are encrypted.`,
        ),
      ),
      section(
        'your-rights',
        'Your rights and choices',
        paragraph(
          'You can ask to see the personal data we hold about you, to get a copy of it, to correct it or to delete it. The personal data we hold is what you sent us; our visit statistics contain no names, email addresses or IP addresses, so we cannot find a person in them.',
        ),
        paragraph(
          ...(f.contactForm
            ? [
                'To make a request, use the ',
                page('contact', 'contact form'),
                ' and choose “Privacy request”',
                ...(f.contactEmail === null ? [] : [', or email ', email(f.contactEmail)]),
                '. We answer as soon as we can and may ask you to confirm that the data is yours.',
              ]
            : ['To make a request, ', ...reachUs(f)]),
        ),
        paragraph(
          "You can also clear this site's data in your browser at any time. The tools keep working without it.",
        ),
      ),
      section(
        'children',
        'Children',
        paragraph(
          `Many people who use ${f.siteName} are students. The tools need no account and no personal details. If you are under 18, please ask a parent or guardian before you send us a message.`,
        ),
      ),
      f.grievanceOfficer !== null &&
        section(
          'grievance-officer',
          'Grievance officer',
          paragraph(
            `For complaints about how we handle personal data, contact our grievance officer, ${f.grievanceOfficer.name}`,
            ...(f.grievanceOfficer.email === null
              ? []
              : [', at ', email(f.grievanceOfficer.email)]),
            '.',
          ),
        ),
      section(
        'changes',
        'Changes to this policy',
        paragraph(
          'When we change how we handle data, we update this page before the change takes effect.',
        ),
      ),
    ),
  }),

  cookies: (f) => ({
    metaTitle: 'Cookie policy',
    metaDescription:
      'Which cookies and browser storage this site uses, what each one is for and how to remove them. Our analytics work without cookies.',
    title: 'Cookie policy',
    lead: 'What this site stores in your browser and why. The short answer: very little.',
    dated: true,
    sections: sections(
      section(
        'summary',
        'In short',
        paragraph(
          `${f.siteName} sets no cookies for visitors, and our visit statistics work without cookies.${f.advertising ? ' Google sets cookies for the ads on this site, as explained below.' : ''} Cloudflare, which protects the site, may set security cookies.`,
        ),
      ),
      section(
        'browser-storage',
        'What we keep in your browser',
        paragraph(
          "We use your browser's local storage, which stays on your device, for these settings:",
        ),
        list(
          [code(STORAGE_KEYS.theme), ': your light or dark theme choice.'],
          [
            code(STORAGE_KEYS.languageSuggestionDismissed),
            ': remembers that you closed the language suggestion.',
          ],
          ...(f.anonymousId
            ? [
                [
                  code(STORAGE_KEYS.analyticsVisitorId),
                  `: a random identifier that tells new and returning visitors apart in our statistics. It is not used for visitors in ${EEA_UK_CH}, or when your browser sends a Global Privacy Control signal.`,
                ],
              ]
            : []),
        ),
        paragraph(
          f.anonymousId
            ? 'These entries stay until you clear them. Only the analytics identifier is sent to our server, together with visit statistics.'
            : 'These entries stay until you clear them, and they are never sent to our server.',
        ),
      ),
      section(
        'security-cookies',
        'Security cookies',
        paragraph(
          'Cloudflare, which delivers and protects this site, may set cookies that are strictly necessary for security, for example to remember that your browser passed a security check. Cloudflare lists them on its ',
          external('cloudflareCookies', 'cookies page'),
          '.',
        ),
      ),
      f.advertising &&
        section(
          'advertising-cookies',
          'Advertising cookies',
          paragraph(
            `Google and its partners use cookies to show ads on this site and to measure them. These can include personalised ads based on your visits to this and other websites. Where the law requires it, for example in ${EEA_UK_CH}, you are asked for consent first.`,
          ),
          paragraph(
            'You can turn off personalised ads in ',
            external('googleAdsSettings', 'Google Ads Settings'),
            '. Read ',
            external(
              'googlePartnerSites',
              'how Google uses information from sites that use its services',
            ),
            '.',
          ),
        ),
      section(
        'control',
        'Removing cookies and stored data',
        paragraph(
          'You can delete cookies and site data at any time in your browser settings. The tools keep working without them; you may only need to choose your theme again. If you block all cookies, some security checks may not work.',
        ),
      ),
      section(
        'changes',
        'Changes to this policy',
        paragraph('We update this page whenever what we store in your browser changes.'),
      ),
    ),
  }),

  terms: (f) => ({
    metaTitle: 'Terms of use',
    metaDescription:
      "The rules for using this site's free tools: what we offer, what you are responsible for and the limits of our liability.",
    title: 'Terms of use',
    lead: `The rules for using ${f.siteName}. By using the site, you agree to them.`,
    dated: true,
    sections: sections(
      section(
        'service',
        'What we offer',
        paragraph(
          `${f.siteName} offers free online tools that resize, compress, convert and check photos, signatures and PDF files, and simple calculators. The tools run in your browser, and your files are not uploaded to us (see the `,
          page('privacy', 'privacy policy'),
          ').',
        ),
      ),
      section(
        'agreement',
        'Agreeing to these terms',
        paragraph(
          `By using ${f.siteName}, you agree to these terms. If you do not agree, please do not use the site.`,
        ),
      ),
      section(
        'fair-use',
        'Fair use',
        paragraph('When you use the site, please:'),
        list(
          'use only files that you have the right to use;',
          'not use the tools to make false or forged documents, or to pretend to be someone else;',
          'not break the law, harm other people or infringe their rights;',
          'not try to overload, disrupt or break into the site, or copy it with automated tools in a way that harms it.',
        ),
      ),
      section(
        'your-responsibility',
        'Check before you submit',
        paragraph(
          'You are responsible for the files you create and for what you submit to other websites. Requirements change, and only the organisation that runs a form decides what it accepts. Before you submit, compare your file with the official notification or instructions.',
        ),
      ),
      section(
        'information',
        'Information on this site',
        paragraph(
          'We check exam and document requirements against official sources and show the source and the date we checked it. Even so, we cannot promise that every detail is complete and up to date. The ',
          page('disclaimer', 'disclaimer'),
          ' explains this in more detail.',
        ),
      ),
      section(
        'no-guarantee',
        'No guarantee',
        paragraph(
          'The site and the tools are provided “as is” and “as available”. As far as the law allows, we give no guarantees of any kind, including that the site will always be available or free of errors, or that a form will accept a file.',
        ),
      ),
      section(
        'liability',
        'Limitation of liability',
        paragraph(
          'As far as the law allows, we are not liable for any loss or damage caused by using the site or by not being able to use it, including a rejected application or a missed deadline. Nothing in these terms limits any liability that the law does not allow us to limit.',
        ),
      ),
      section(
        'our-content',
        'Our content',
        paragraph(
          `The text, design and software of ${f.siteName} belong to ${f.operator ?? 'its owner'}, unless stated otherwise. You are welcome to link to any page. Please do not copy our pages to another website without permission.`,
        ),
      ),
      section(
        'other-websites',
        'Links to other websites',
        paragraph(
          'We link to official notifications and other websites to help you. We do not control those websites and are not responsible for their content.',
        ),
      ),
      f.advertising &&
        section(
          'advertising',
          'Advertising',
          paragraph(
            'Ads on the site are provided by Google and its partners. We do not endorse the products or services they show.',
          ),
        ),
      section(
        'changes',
        'Changes to these terms',
        paragraph(
          'We may update these terms. The updated terms apply from the time they are published on this page.',
        ),
      ),
      f.country !== null &&
        section(
          'governing-law',
          'Governing law',
          paragraph(
            `These terms are governed by the laws of ${f.country}.${f.city === null ? '' : ` The courts of ${f.city} have jurisdiction over any dispute about them.`}`,
          ),
        ),
      section(
        'questions',
        'Questions',
        paragraph('Questions about these terms? Please ', ...reachUs(f)),
      ),
    ),
  }),

  disclaimer: (f) => ({
    metaTitle: 'Disclaimer',
    metaDescription:
      'This site is independent and not linked to any government body or exam board. Always confirm requirements in the official notification.',
    title: 'Disclaimer',
    lead: `${f.siteName} is an independent website. It is not part of any government, exam board or recruiter.`,
    dated: true,
    sections: sections(
      section(
        'independent',
        'Not an official website',
        paragraph(
          `${f.siteName} is not affiliated with, endorsed by or acting for any government body, exam conducting body, university, recruiter, embassy or passport office. Names of exams and organisations appear only to describe the requirements of their forms.`,
        ),
      ),
      section(
        'official-notification',
        'Always check the official notification',
        paragraph(
          'Photo, signature and document requirements come from official notifications. We link to each source and show the date we checked it, but organisations can change their rules at any time. Before you submit, compare your file with the latest official notification. If the two disagree, follow the official notification.',
        ),
      ),
      section(
        'tool-results',
        'What the tools can and cannot promise',
        paragraph(
          'The tools give your file the size in KB, the dimensions, the DPI and the format you choose, and show whether the result meets them. A portal can still reject a file for other reasons, such as a blurred photo, the wrong background or the position of your face. We cannot guarantee that any file will be accepted.',
        ),
      ),
      section(
        'calculators',
        'Calculators',
        paragraph(
          'The age calculator gives your exact age on the date you choose. It does not apply age relaxations for any category; check those in the notification. Universities convert CGPA to percentage in different ways, so use the formula that your university or the notification gives.',
        ),
      ),
      section(
        'general-information',
        'General information only',
        paragraph(
          'Everything on this site is general information to help you prepare files. It is not legal or professional advice.',
        ),
      ),
      section(
        'other-websites',
        'Other websites',
        paragraph(
          'We link to official and other websites for your convenience. We are not responsible for their content or for whether they are available.',
        ),
      ),
      section(
        'mistakes',
        'Spotted a mistake?',
        paragraph(
          'If any information here is wrong or out of date, please tell us on the ',
          page('contact', 'contact page'),
          ' and choose “Correction to exam or size information”. We check every report.',
        ),
      ),
    ),
  }),

  about: (f) => ({
    metaTitle: 'About us',
    metaDescription:
      'Who runs this site, how our free tools keep your files private, and how we check exam requirements against official sources.',
    title: `About ${f.siteName}`,
    lead: 'Free, private tools that make photos, signatures and documents ready for online forms.',
    dated: false,
    sections: sections(
      section(
        'who-we-are',
        'Who we are',
        paragraph(
          `${
            f.operator === null
              ? `${f.siteName} is an independent website${f.location === null ? '' : ` based in ${f.location}`}.`
              : `${f.siteName} is run by ${f.operator}${f.location === null ? '' : ` (${f.location})`}.`
          } We are not connected to any government body, exam board or recruiter.`,
        ),
      ),
      section(
        'what-we-do',
        'What the site does',
        paragraph(
          `Online application forms often reject a photo or signature because it is a few kilobytes too big, has the wrong size in pixels or the wrong format. ${f.siteName} fixes that in a few steps: choose your file, pick the exam or the size, and download a file that meets the requirement.`,
        ),
      ),
      section(
        'privacy',
        'Your files stay on your device',
        paragraph(
          'Every tool runs inside your browser, so your photos and documents are never uploaded to us. The ',
          page('privacy', 'privacy policy'),
          ' explains the little data we do collect.',
        ),
      ),
      section(
        'how-we-check',
        'How we check information',
        list(
          "Exam and document requirements are published only after we check them against the official notification or the organisation's own website.",
          'Every requirement page names its source and shows the date we checked it.',
          'Requirements go through fixed steps: a draft is checked against the source, marked as verified with the source and the date, and only then published. When the source changes, we update the page or take it down.',
          'We write in simple language and answer your question first.',
          'The “last reviewed” date changes only when we actually review and update a page.',
        ),
      ),
      section(
        'corrections',
        'Corrections',
        paragraph(
          'If something is wrong or out of date, tell us on the ',
          page('contact', 'contact page'),
          '. We check every report and correct confirmed mistakes.',
        ),
      ),
      section(
        'free',
        'How the site stays free',
        paragraph(
          f.advertising
            ? 'The tools are free and need no sign-up. The site is paid for by advertising: ads are always labelled and are never placed inside the tools.'
            : 'The tools are free and need no sign-up.',
        ),
      ),
      section(
        'contact',
        'Contact us',
        paragraph('Questions, ideas or corrections? Please ', ...reachUs(f)),
      ),
    ),
  }),
};
