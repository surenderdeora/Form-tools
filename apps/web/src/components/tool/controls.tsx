'use client';

/**
 * Settings controls of the tool workspaces (AGENTS.md §6): visible labels, hints and errors
 * linked with `aria-describedby`, 44 px touch targets, native inputs throughout.
 */
import { ChevronRight } from 'lucide-react';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { Button } from '@formtools/ui/components/button';
import {
  FieldError,
  FieldHint,
  FieldLabel,
  fieldControlClassName,
} from '@formtools/ui/components/field';
import type { FieldProblem } from '@/lib/tool/fields';
import { problemText } from '@/lib/tool/text';
import { useWorkspaceText } from './workspace-text';

function describedBy(...ids: (string | null)[]): string | undefined {
  const present = ids.filter((id): id is string => id !== null);
  return present.length === 0 ? undefined : present.join(' ');
}

interface InputFieldProps {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly problem: FieldProblem | undefined;
  readonly hint?: string;
  readonly optional?: boolean;
  readonly className?: string;
}

/** A labelled input with its hint and error; `addon` sits beside it, such as a button. */
function InputField({
  id,
  label,
  value,
  onChange,
  problem,
  hint,
  optional = false,
  className,
  input,
  addon,
}: InputFieldProps & {
  readonly input: Pick<
    ComponentProps<'input'>,
    'type' | 'inputMode' | 'autoCapitalize' | 'autoComplete' | 'spellCheck' | 'min' | 'max'
  >;
  readonly addon?: ReactNode;
}) {
  const text = useWorkspaceText();
  const hintId = hint === undefined ? null : `${id}-hint`;
  const errorId = problem === undefined ? null : `${id}-error`;
  const control = (
    <input
      id={id}
      {...input}
      value={value}
      onChange={(event) => {
        onChange(event.target.value);
      }}
      aria-invalid={problem === undefined ? undefined : true}
      aria-describedby={describedBy(errorId, hintId)}
      className={fieldControlClassName({
        invalid: problem !== undefined,
        className: addon === undefined ? 'mt-1.5 h-12' : 'h-12 min-w-0 flex-1',
      })}
    />
  );
  return (
    <div className={className}>
      <FieldLabel htmlFor={id} className="text-sm">
        {label}
        {optional ? (
          <span className="font-normal text-fg-subtle"> ({text.messages.settings.optional})</span>
        ) : null}
      </FieldLabel>
      {addon === undefined ? (
        control
      ) : (
        <div className="mt-1.5 flex gap-2">
          {control}
          {addon}
        </div>
      )}
      {hint === undefined ? null : <FieldHint id={hintId ?? undefined}>{hint}</FieldHint>}
      {problem === undefined ? null : (
        <FieldError id={errorId ?? undefined}>{problemText(text, problem)}</FieldError>
      )}
    </div>
  );
}

const NUMBER_INPUT = {
  type: 'text',
  inputMode: 'decimal',
  autoComplete: 'off',
  spellCheck: false,
} as const;

export function NumberField(props: InputFieldProps) {
  return <InputField {...props} input={NUMBER_INPUT} />;
}

/**
 * A number that may be negative. The full keyboard: the decimal keypad of iPhones has no minus
 * sign.
 */
const SIGNED_NUMBER_INPUT = { type: 'text', autoComplete: 'off', spellCheck: false } as const;

export function SignedNumberField(props: InputFieldProps) {
  return <InputField {...props} input={SIGNED_NUMBER_INPUT} />;
}

/**
 * A name or other words. Browsers do not suggest or remember what was typed, because on a shared
 * computer (a cyber café) the suggestions would be other people's names.
 */
const TEXT_INPUT = {
  type: 'text',
  autoCapitalize: 'words',
  autoComplete: 'off',
  spellCheck: false,
} as const;

export function TextField(props: InputFieldProps) {
  return <InputField {...props} input={TEXT_INPUT} />;
}

/** Page numbers and ranges, such as 1-3, 5: the full keyboard, which has the comma and the dash. */
const PAGES_INPUT = {
  type: 'text',
  autoCapitalize: 'off',
  autoComplete: 'off',
  spellCheck: false,
} as const;

export function PagesField(props: InputFieldProps) {
  return <InputField {...props} input={PAGES_INPUT} />;
}

const DATE_INPUT = { type: 'date', autoComplete: 'off' } as const;

/** The first and last days the date picker offers (`YYYY-MM-DD`). */
interface DayRange {
  readonly min?: string;
  readonly max?: string;
}

/**
 * A calendar day in the browser's own date picker, without a button, such as a date of birth.
 * Browsers do not suggest one: on a shared computer it would be someone else's.
 */
export function DayField({ min, max, ...props }: InputFieldProps & DayRange) {
  return <InputField {...props} input={{ ...DATE_INPUT, min, max }} />;
}

/**
 * A calendar day (`YYYY-MM-DD`) in the browser's own date picker, with one button beside it:
 * "Today" while the field is empty and "Clear" once it holds a date, because some pickers have
 * no way to empty the field.
 */
export function DateField({
  today,
  min,
  max,
  ...props
}: InputFieldProps &
  DayRange & {
    /** Today's day key, read when the button is pressed. */
    readonly today: () => string;
  }) {
  const copy = useWorkspaceText().messages.settings;
  const { value, onChange } = props;
  return (
    <InputField
      {...props}
      input={{ ...DATE_INPUT, min, max }}
      addon={
        <Button
          type="button"
          variant="secondary"
          size="lg"
          className="px-4"
          onClick={() => {
            onChange(value === '' ? today() : '');
          }}
        >
          {value === '' ? copy.today : copy.clearDate}
        </Button>
      }
    />
  );
}

export function SelectField<T extends string>({
  id,
  label,
  value,
  options,
  onChange,
  className,
}: {
  readonly id: string;
  readonly label: string;
  readonly value: T;
  readonly options: readonly { readonly value: T; readonly label: string }[];
  readonly onChange: (value: T) => void;
  readonly className?: string;
}) {
  return (
    <div className={className}>
      <FieldLabel htmlFor={id} className="text-sm">
        {label}
      </FieldLabel>
      <select
        id={id}
        value={value}
        onChange={(event) => {
          const chosen = options.find((option) => option.value === event.target.value);
          if (chosen !== undefined) onChange(chosen.value);
        }}
        className={fieldControlClassName({ className: 'mt-1.5 h-12 pr-8' })}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/**
 * Radio buttons drawn as a segmented control. Options share one row; with `wrap`, each keeps
 * its label on one line and the options take as many rows as they need.
 */
export function ChoiceField<T extends string>({
  name,
  legend,
  value,
  options,
  onChange,
  wrap = false,
  hint,
}: {
  readonly name: string;
  readonly legend: string;
  /** The chosen option; a value outside `options` leaves every option unchosen. */
  readonly value: T;
  readonly options: readonly { readonly value: T; readonly label: string }[];
  readonly onChange: (value: T) => void;
  readonly wrap?: boolean;
  readonly hint?: string;
}) {
  const hintId = `${name}-hint`;
  return (
    <fieldset aria-describedby={hint === undefined ? undefined : hintId}>
      <legend className="text-sm font-medium text-fg">{legend}</legend>
      <div className="mt-1.5 flex flex-wrap gap-1 rounded-md border border-border-strong bg-surface-sunken p-1">
        {options.map((option) => (
          <label
            key={option.value}
            className={wrap ? 'relative flex-auto whitespace-nowrap' : 'relative min-w-0 flex-1'}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => {
                onChange(option.value);
              }}
              className="peer sr-only"
            />
            <span className="flex min-h-11 cursor-pointer items-center justify-center rounded-sm px-3 text-center text-sm font-medium text-fg-muted transition-colors peer-checked:bg-surface-raised peer-checked:text-fg peer-checked:shadow-xs peer-focus-visible:outline-2 peer-focus-visible:outline-offset-1 peer-focus-visible:outline-ring hover:text-fg">
              {option.label}
            </span>
          </label>
        ))}
      </div>
      {hint === undefined ? null : <FieldHint id={hintId}>{hint}</FieldHint>}
    </fieldset>
  );
}

export function CheckField({
  id,
  label,
  checked,
  onChange,
  hint,
}: {
  readonly id: string;
  readonly label: string;
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
  readonly hint?: string;
}) {
  const hintId = hint === undefined ? undefined : `${id}-hint`;
  return (
    <div>
      <div className="flex min-h-11 items-center gap-3">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(event) => {
            onChange(event.target.checked);
          }}
          aria-describedby={hintId}
          className="size-5 shrink-0 accent-accent"
        />
        <label htmlFor={id} className="text-sm font-medium text-fg">
          {label}
        </label>
      </div>
      {hint === undefined ? null : (
        <FieldHint id={hintId} className="mt-0 pl-8">
          {hint}
        </FieldHint>
      )}
    </div>
  );
}

/**
 * Settings most people never need, behind a native disclosure. It opens by itself when a setting
 * inside has a problem (`reveal`), and then stays open until closed.
 */
export function MoreSettings({
  summary,
  reveal,
  children,
}: {
  readonly summary: string;
  readonly reveal: boolean;
  readonly children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <details
      open={open || reveal}
      onToggle={(event) => {
        setOpen(event.currentTarget.open);
      }}
      className="group rounded-md border border-border"
    >
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
        <ChevronRight
          aria-hidden="true"
          className="size-4 text-fg-subtle transition-transform group-open:rotate-90"
        />
        {summary}
      </summary>
      <div className="space-y-4 border-t border-border px-3 pt-3 pb-4">{children}</div>
    </details>
  );
}
