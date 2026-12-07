'use client';

/**
 * Contact form (AGENTS.md §5, §13): native fields with visible labels, errors linked through
 * `aria-describedby`, a honeypot, Turnstile when configured, and a JSON POST to the API. Sending
 * needs JavaScript, so the button stays disabled until the page has hydrated (the page shows a
 * <noscript> note); a form that cannot submit never puts a message into a URL.
 */
import { useEffect, useId, useRef, useState, type InputEvent, type SubmitEvent } from 'react';
import {
  CONTACT_CATEGORIES,
  CONTACT_LIMITS,
  PRIVACY_REQUEST_CATEGORY,
  PRIVACY_REQUEST_TYPES,
  type ContactCategory,
  type PrivacyRequestType,
} from '@formtools/shared/contact';
import { errorCodeForStatus, isErrorCode, type ErrorCode } from '@formtools/shared/errors';
import type { Locale } from '@formtools/shared/i18n';
import { API_ROUTES } from '@formtools/shared/routes';
import type { ContactRequest } from '@formtools/shared/schemas/contact';
import { Button } from '@formtools/ui/components/button';
import {
  FieldError,
  FieldHint,
  FieldLabel,
  fieldControlClassName,
} from '@formtools/ui/components/field';
import {
  CONTACT_FORM_FIELDS,
  CONTACT_REQUEST_TIMEOUT_MS,
  type ContactFormField,
  type ContactFormLabels,
} from '@/lib/contact';
import { TurnstileWidget, type TurnstileHandle } from './turnstile-widget';
import { useHydrated } from './use-hydrated';

type Status =
  | { readonly kind: 'idle' }
  | { readonly kind: 'sending' }
  | { readonly kind: 'sent' }
  /** `attempt` remounts the alert, so a repeated failure is announced again. */
  | { readonly kind: 'failed'; readonly message: string; readonly attempt: number };

type SendResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly code: ErrorCode; readonly fields: ContactFormField[] };

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null;
}

function isCategory(value: string): value is ContactCategory {
  return (CONTACT_CATEGORIES as readonly string[]).includes(value);
}

function isPrivacyType(value: unknown): value is PrivacyRequestType {
  return typeof value === 'string' && (PRIVACY_REQUEST_TYPES as readonly string[]).includes(value);
}

function textOf(data: FormData, name: string): string {
  const value = data.get(name);
  return typeof value === 'string' ? value : '';
}

/** The form field an API field error belongs to (`body.email` → `email`). */
function fieldsOf(entry: unknown): ContactFormField[] {
  if (!isRecord(entry) || typeof entry.path !== 'string') return [];
  const name = entry.path.replace(/^body\./, '');
  return CONTACT_FORM_FIELDS.filter((field) => field === name);
}

/** Reads an RFC 9457 problem document without the validation library (keeps the page light). */
async function readProblem(response: Response): Promise<Exclude<SendResult, { ok: true }>> {
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  const code =
    isRecord(body) && isErrorCode(body.code) ? body.code : errorCodeForStatus(response.status);
  const fields = isRecord(body) && Array.isArray(body.errors) ? body.errors.flatMap(fieldsOf) : [];
  return { ok: false, code, fields };
}

async function send(payload: ContactRequest): Promise<SendResult> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => {
    controller.abort();
  }, CONTACT_REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(API_ROUTES.contact, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(payload),
      credentials: 'same-origin',
      signal: controller.signal,
    });
    return response.ok ? { ok: true } : await readProblem(response);
  } catch {
    // Offline, timed out or the API is down: the rest of the site keeps working.
    return { ok: false, code: 'DEPENDENCY_UNAVAILABLE', fields: [] };
  } finally {
    window.clearTimeout(timer);
  }
}

export function ContactForm({
  locale,
  language,
  labels,
  turnstileSiteKey,
}: {
  readonly locale: Locale;
  /** `<html lang>` of the page, passed to Turnstile. */
  readonly language: string;
  readonly labels: ContactFormLabels;
  readonly turnstileSiteKey: string | null;
}) {
  const id = useId();
  const hydrated = useHydrated();
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [category, setCategory] = useState<ContactCategory>('general');
  const [invalid, setInvalid] = useState<ReadonlySet<ContactFormField>>(() => new Set());
  const [formKey, setFormKey] = useState(0);
  const [token, setToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileHandle>(null);
  const successHeadingRef = useRef<HTMLHeadingElement>(null);
  const attemptsRef = useRef(0);

  useEffect(() => {
    if (status.kind === 'sent') successHeadingRef.current?.focus();
  }, [status.kind]);

  const fieldId = (field: ContactFormField | 'category' | 'honeypot') => `${id}-${field}`;
  const errorId = (field: ContactFormField) => `${id}-${field}-error`;
  const hintId = (field: 'email' | 'message') => `${id}-${field}-hint`;
  const describedBy = (field: ContactFormField, hint?: 'email' | 'message') =>
    [hint === undefined ? null : hintId(hint), invalid.has(field) ? errorId(field) : null]
      .filter((value) => value !== null)
      .join(' ') || undefined;

  const messageFor = (code: ErrorCode): string => {
    if (code === 'NOT_FOUND') return labels.unavailable;
    const known =
      labels.errors.find((entry) => entry.code === code) ??
      labels.errors.find((entry) => entry.code === 'INTERNAL');
    return known?.message ?? labels.unavailable;
  };

  const fail = (code: ErrorCode) => {
    attemptsRef.current += 1;
    setStatus({ kind: 'failed', message: messageFor(code), attempt: attemptsRef.current });
  };

  const focusField = (form: HTMLFormElement, field: ContactFormField) => {
    const element = form.elements.namedItem(field);
    if (element instanceof HTMLElement) element.focus();
  };

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status.kind === 'sending') return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const name = textOf(data, 'name').trim();
    const email = textOf(data, 'email').trim();
    const message = textOf(data, 'message').trim();
    const privacyType = data.get('privacyRequestType');
    const emailInput = form.elements.namedItem('email');

    const problems = new Set<ContactFormField>();
    if (name === '') problems.add('name');
    if (email === '' || (emailInput instanceof HTMLInputElement && !emailInput.validity.valid)) {
      problems.add('email');
    }
    if (category === PRIVACY_REQUEST_CATEGORY && !isPrivacyType(privacyType)) {
      problems.add('privacyRequestType');
    }
    if (message.length < CONTACT_LIMITS.messageMin) problems.add('message');
    setInvalid(problems);
    const first = CONTACT_FORM_FIELDS.find((field) => problems.has(field));
    if (first !== undefined) {
      setStatus({ kind: 'idle' });
      focusField(form, first);
      return;
    }
    if (turnstileSiteKey !== null && token === null) {
      fail('TURNSTILE_FAILED');
      return;
    }

    const website = textOf(data, 'website');
    const payload: ContactRequest = {
      name,
      email,
      category,
      message,
      locale,
      ...(category === PRIVACY_REQUEST_CATEGORY && isPrivacyType(privacyType)
        ? { privacyRequestType: privacyType }
        : {}),
      ...(website === '' ? {} : { website }),
      ...(token === null ? {} : { turnstileToken: token }),
    };
    setStatus({ kind: 'sending' });
    const result = await send(payload);
    // Every token is single-use, whatever the answer was.
    turnstileRef.current?.reset();
    if (result.ok) {
      setStatus({ kind: 'sent' });
      return;
    }
    const serverInvalid = new Set(result.fields);
    setInvalid(serverInvalid);
    fail(result.code);
    const firstInvalid = CONTACT_FORM_FIELDS.find((field) => serverInvalid.has(field));
    if (firstInvalid !== undefined) focusField(form, firstInvalid);
  }

  function clearError(event: InputEvent<HTMLFormElement>) {
    const target = event.target;
    if (
      !(target instanceof HTMLInputElement) &&
      !(target instanceof HTMLTextAreaElement) &&
      !(target instanceof HTMLSelectElement)
    ) {
      return;
    }
    const field = CONTACT_FORM_FIELDS.find((candidate) => candidate === target.name);
    if (field === undefined || !invalid.has(field)) return;
    const next = new Set(invalid);
    next.delete(field);
    setInvalid(next);
  }

  function sendAnother() {
    setStatus({ kind: 'idle' });
    setCategory('general');
    setInvalid(new Set());
    setFormKey((key) => key + 1);
  }

  if (status.kind === 'sent') {
    return (
      <div className="rounded-lg border border-border bg-success-subtle p-6">
        <h2
          ref={successHeadingRef}
          tabIndex={-1}
          className="text-xl font-semibold text-fg focus:outline-none"
        >
          {labels.successTitle}
        </h2>
        <p className="mt-2 text-fg-muted">{labels.successBody}</p>
        <Button variant="secondary" className="mt-5" onClick={sendAnother}>
          {labels.sendAnother}
        </Button>
      </div>
    );
  }

  const sending = status.kind === 'sending';
  const privacy = category === PRIVACY_REQUEST_CATEGORY;

  return (
    <form
      key={formKey}
      noValidate
      onSubmit={(event) => {
        void submit(event);
      }}
      onInput={clearError}
      className="grid gap-6"
    >
      <p className="text-sm text-fg-muted">{labels.allRequired}</p>

      <div>
        <FieldLabel htmlFor={fieldId('name')}>{labels.name}</FieldLabel>
        <input
          id={fieldId('name')}
          name="name"
          type="text"
          required
          maxLength={CONTACT_LIMITS.nameMax}
          autoComplete="name"
          aria-invalid={invalid.has('name') || undefined}
          aria-describedby={describedBy('name')}
          className={fieldControlClassName({
            invalid: invalid.has('name'),
            className: 'mt-2 h-12',
          })}
        />
        {invalid.has('name') ? (
          <FieldError id={errorId('name')}>{labels.validation.name}</FieldError>
        ) : null}
      </div>

      <div>
        <FieldLabel htmlFor={fieldId('email')}>{labels.email}</FieldLabel>
        <FieldHint id={hintId('email')}>{labels.emailHint}</FieldHint>
        <input
          id={fieldId('email')}
          name="email"
          type="email"
          required
          maxLength={CONTACT_LIMITS.emailMax}
          autoComplete="email"
          inputMode="email"
          spellCheck={false}
          aria-invalid={invalid.has('email') || undefined}
          aria-describedby={describedBy('email', 'email')}
          className={fieldControlClassName({
            invalid: invalid.has('email'),
            className: 'mt-2 h-12',
          })}
        />
        {invalid.has('email') ? (
          <FieldError id={errorId('email')}>{labels.validation.email}</FieldError>
        ) : null}
      </div>

      <div>
        <FieldLabel htmlFor={fieldId('category')}>{labels.category}</FieldLabel>
        <select
          id={fieldId('category')}
          name="category"
          required
          value={category}
          onChange={(event) => {
            const { value } = event.currentTarget;
            if (isCategory(value)) setCategory(value);
          }}
          className={fieldControlClassName({ className: 'mt-2 h-12' })}
        >
          {labels.categories.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      {privacy ? (
        <div>
          <FieldLabel htmlFor={fieldId('privacyRequestType')}>{labels.privacyType}</FieldLabel>
          <select
            id={fieldId('privacyRequestType')}
            name="privacyRequestType"
            required
            defaultValue=""
            aria-invalid={invalid.has('privacyRequestType') || undefined}
            aria-describedby={describedBy('privacyRequestType')}
            className={fieldControlClassName({
              invalid: invalid.has('privacyRequestType'),
              className: 'mt-2 h-12',
            })}
          >
            <option value="" disabled>
              {labels.choose}
            </option>
            {labels.privacyTypes.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          {invalid.has('privacyRequestType') ? (
            <FieldError id={errorId('privacyRequestType')}>
              {labels.validation.privacyRequestType}
            </FieldError>
          ) : null}
        </div>
      ) : null}

      <div>
        <FieldLabel htmlFor={fieldId('message')}>{labels.message}</FieldLabel>
        <FieldHint id={hintId('message')}>{labels.messageHint}</FieldHint>
        <textarea
          id={fieldId('message')}
          name="message"
          required
          rows={6}
          minLength={CONTACT_LIMITS.messageMin}
          maxLength={CONTACT_LIMITS.messageMax}
          aria-invalid={invalid.has('message') || undefined}
          aria-describedby={describedBy('message', 'message')}
          className={fieldControlClassName({
            invalid: invalid.has('message'),
            className: 'mt-2 min-h-40 py-3',
          })}
        />
        {invalid.has('message') ? (
          <FieldError id={errorId('message')}>{labels.validation.message}</FieldError>
        ) : null}
      </div>

      {/* Honeypot: hidden from people and assistive technology; bots fill it in. */}
      <div aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden">
        <label htmlFor={fieldId('honeypot')}>{labels.honeypot}</label>
        <input
          id={fieldId('honeypot')}
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          maxLength={CONTACT_LIMITS.honeypotMax}
        />
      </div>

      {turnstileSiteKey === null ? null : (
        <TurnstileWidget
          ref={turnstileRef}
          siteKey={turnstileSiteKey}
          language={language}
          label={labels.securityCheck}
          onToken={setToken}
        />
      )}

      {status.kind === 'failed' ? (
        <div
          key={status.attempt}
          role="alert"
          className="rounded-md border border-danger bg-danger-subtle p-4"
        >
          <p className="font-medium text-fg">{labels.errorTitle}</p>
          <p className="mt-1 text-fg-muted">{status.message}</p>
        </div>
      ) : null}

      <div>
        <Button type="submit" size="lg" disabled={!hydrated} aria-disabled={sending || undefined}>
          {sending ? labels.sending : labels.submit}
        </Button>
      </div>
    </form>
  );
}
