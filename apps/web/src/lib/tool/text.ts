/**
 * Texts of a tool workspace (ADR-0064): the page passes the raw `workspace` messages and the
 * tool error messages of its locale, and these helpers fill them in the browser without the
 * message catalogs or next-intl's runtime.
 */
import { isToolErrorCode, type AppError, type ToolErrorCode } from '@formtools/shared/errors';
import { formatMessage, type MessageValues } from '@formtools/shared/i18n/format';
import type catalog from '@formtools/shared/i18n/messages/en.json';
import type { FieldProblem } from './fields';

export type WorkspaceMessages = (typeof catalog)['workspace'];
export type ToolErrorMessages = Readonly<Record<ToolErrorCode, string>>;

export interface WorkspaceTextValue {
  readonly messages: WorkspaceMessages;
  readonly errors: ToolErrorMessages;
  /** BCP 47 locale for numbers and plurals (`LOCALE_META[locale].intlLocale`). */
  readonly locale: string;
}

export interface WorkspaceText extends WorkspaceTextValue {
  /** A message filled with values. */
  format(message: string, values?: MessageValues): string;
  /** A number as people in the locale write it, with at most one decimal. */
  number(value: number): string;
  /** What went wrong and how to fix it, for any error a tool reports. */
  error(error: AppError): string;
}

export function createWorkspaceText(value: WorkspaceTextValue): WorkspaceText {
  const numbers = new Intl.NumberFormat(value.locale, { maximumFractionDigits: 1 });
  const format = (message: string, values: MessageValues = {}): string =>
    formatMessage(message, values, value.locale);
  const number = (amount: number): string => numbers.format(amount);
  return {
    ...value,
    format,
    number,
    error: (error) => {
      // Codes outside the tools' own (a bug, or a failed import) read as "couldn't process".
      const code = isToolErrorCode(error.code) ? error.code : 'PROCESSING_FAILED';
      const values: Record<string, string> = {};
      for (const [name, detail] of Object.entries(error.details ?? {})) {
        values[name] = typeof detail === 'number' ? number(detail) : String(detail);
      }
      const message = format(value.errors[code], values);
      const fileNumber = error.details?.fileNumber;
      return typeof fileNumber === 'number'
        ? format(value.messages.queue.fileError, { number: number(fileNumber), message })
        : message;
    },
  };
}

/** What is wrong with a setting and the values that fix it. */
export function problemText(text: WorkspaceText, problem: FieldProblem): string {
  const { problems } = text.messages;
  switch (problem.kind) {
    case 'required':
      return problems.required;
    case 'range':
      return text.format(problem.whole ? problems.wholeRange : problems.range, {
        min: text.number(problem.min),
        max: text.number(problem.max),
      });
    case 'minAboveMax':
      return text.format(problems.minAboveMax, {
        minBytes: text.number(problem.minBytes),
        maxBytes: text.number(problem.maxBytes),
      });
    case 'dpiForUnit':
      return problems.dpiForUnit;
    case 'pixels':
      return text.format(problems.pixels, {
        pixels: text.number(problem.pixels),
        max: text.number(problem.max),
      });
    case 'nameOrDate':
      return problems.nameOrDate;
    case 'tooLong':
      return text.format(problems.tooLong, { max: text.number(problem.max) });
    case 'date':
      return problems.date;
    case 'pageRanges':
      return problems.pageRanges;
  }
}
