/**
 * The texts a tool page hands its workspace (ADR-0064): the raw `workspace` messages and the
 * tool error messages of the page's locale, which the browser fills in with lib/tool/text.ts.
 * Server code: it reads the catalogs through next-intl.
 */
import { getMessages } from 'next-intl/server';
import { TOOL_ERROR_CODES, type ToolErrorCode } from '@formtools/shared/errors';
import { LOCALE_META, type Locale } from '@formtools/shared/i18n';
import type { ToolErrorMessages, WorkspaceTextValue } from './text';

/** Only the tools' own error messages, not the whole `errors` catalog. */
export function pickToolErrors(errors: Readonly<Record<ToolErrorCode, string>>): ToolErrorMessages {
  // Every code is copied in the loop, so the object is complete when it is returned.
  const picked = {} as Record<ToolErrorCode, string>;
  for (const code of TOOL_ERROR_CODES) picked[code] = errors[code];
  return picked;
}

export async function workspaceText(locale: Locale): Promise<WorkspaceTextValue> {
  const messages = await getMessages({ locale });
  return {
    messages: messages.workspace,
    errors: pickToolErrors(messages.errors),
    locale: LOCALE_META[locale].intlLocale,
  };
}
