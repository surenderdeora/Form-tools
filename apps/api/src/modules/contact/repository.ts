/** Contact inbox. Only what the visitor typed is stored — never an IP address. */
import type { Database } from '@formtools/db';
import { contactMessages } from '@formtools/db/schema';
import { AppError } from '@formtools/shared/errors';
import type { Locale } from '@formtools/shared/i18n';
import type { ContactCategory, PrivacyRequestType } from '@formtools/shared/schemas/contact';

export interface NewContactMessage {
  readonly category: ContactCategory;
  readonly privacyRequestType: PrivacyRequestType | null;
  readonly name: string;
  readonly email: string;
  readonly message: string;
  readonly locale: Locale;
  readonly country: string | null;
}

export interface ContactRepository {
  insert(message: NewContactMessage): Promise<{ id: string }>;
}

export function createContactRepository(db: Database): ContactRepository {
  return {
    async insert(message) {
      const [row] = await db
        .insert(contactMessages)
        .values(message)
        .returning({ id: contactMessages.id });
      if (row === undefined) throw new AppError('INTERNAL', { reason: 'insert-returned-no-row' });
      return row;
    },
  };
}
