'use client';

/**
 * The layout of the calculators (ADR-0069): what people enter, beside the result on wide
 * screens and above it on phones. The result box keeps its height while a value is typed, and a
 * status line tells screen readers the new result.
 */
import { useId, type ReactNode } from 'react';
import { CopyLinkButton } from './shell-parts';
import { useWorkspaceText } from './workspace-text';

export function CalculatorLayout({
  inputs,
  result,
  status,
}: {
  readonly inputs: ReactNode;
  readonly result: ReactNode;
  /** What the status line reads out: the result, or nothing while there is none. */
  readonly status: string;
}) {
  const copy = useWorkspaceText().messages.calculator;
  const inputsId = useId();
  const resultId = useId();
  return (
    <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
      <section
        aria-labelledby={inputsId}
        className="rounded-xl border border-border bg-surface-raised p-4 shadow-xs sm:p-5"
      >
        <h2 id={inputsId} className="text-base font-semibold">
          {copy.inputTitle}
        </h2>
        <div className="mt-4 space-y-5">{inputs}</div>
      </section>
      <section
        aria-labelledby={resultId}
        className="flex min-h-56 flex-col rounded-xl border border-border bg-surface-raised p-4 shadow-xs sm:p-5"
      >
        <h2 id={resultId} className="text-base font-semibold">
          {copy.resultTitle}
        </h2>
        <div className="mt-4 flex-1">{result}</div>
        <div className="mt-4">
          <CopyLinkButton />
        </div>
      </section>
      <p role="status" className="sr-only">
        {status}
      </p>
    </div>
  );
}

/** The figure people came for, its caption, and details below. */
export function CalculatorResult({
  caption,
  headline,
  children,
}: {
  readonly caption: string;
  readonly headline: string;
  readonly children?: ReactNode;
}) {
  return (
    <div>
      <p className="text-sm text-fg-muted">{caption}</p>
      <p className="mt-1 text-2xl font-semibold text-pretty tabular-nums">{headline}</p>
      {children}
    </div>
  );
}

/** Label and value pairs under a result. */
export function CalculatorFacts({
  items,
}: {
  readonly items: readonly { readonly label: string; readonly value: string }[];
}) {
  return (
    <dl className="mt-4 divide-y divide-border rounded-lg border border-border">
      {items.map((item) => (
        <div
          key={item.label}
          className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-3 py-2.5"
        >
          <dt className="text-sm text-fg-muted">{item.label}</dt>
          <dd className="text-sm font-medium tabular-nums">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Said in the result box while there is no result yet. */
export function CalculatorPrompt({ children }: { readonly children: ReactNode }) {
  return <p className="text-fg-muted">{children}</p>;
}

/**
 * Said in the result box while something entered cannot be used. It names the section of the
 * inputs, which is beside the result on wide screens and above it on phones.
 */
export function CalculatorFixPrompt() {
  const text = useWorkspaceText();
  const copy = text.messages.calculator;
  return <CalculatorPrompt>{text.format(copy.fix, { section: copy.inputTitle })}</CalculatorPrompt>;
}
