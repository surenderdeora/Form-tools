import type { Locale } from '@formtools/shared/i18n';
import type messages from '@formtools/shared/i18n/messages/en.json';

/** Typed locales and message keys: a missing or misspelled key is a type error. */
declare module 'next-intl' {
  interface AppConfig {
    Locale: Locale;
    Messages: typeof messages;
  }
}
