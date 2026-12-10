'use client';

/**
 * Age calculator (AGENTS.md §5, ADR-0069): the date of birth (kept in the page, never in the
 * address) and the "as on" date (empty for today, mirrored in the address), with the exact age
 * worked out as people type.
 */
import { useId, useMemo, useState } from 'react';
import { AGE_CALCULATOR } from '@formtools/shared/constants';
import { localDayKey } from '@formtools/shared/dates';
import { AGE_FIELDS, ageView, planAge, type AgeField, type AgeSettings } from '@/lib/tool/age';
import { visibleProblems } from '@/lib/tool/fields';
import {
  CalculatorFacts,
  CalculatorFixPrompt,
  CalculatorLayout,
  CalculatorPrompt,
  CalculatorResult,
} from './calculator-shell';
import { DateField, DayField } from './controls';
import { usePlan, useToday, useToolSettings } from './hooks';
import { useWorkspaceText } from './workspace-text';

export function AgeWorkspace({ defaults }: { readonly defaults: AgeSettings }) {
  const text = useWorkspaceText();
  const copy = text.messages.calculator.age;
  const id = useId();
  const { values, set } = useToolSettings(AGE_FIELDS, defaults);
  const [birth, setBirth] = useState('');
  // Nothing is shown before a date of birth is entered, so it counts as the first change.
  const [changedLast, setChangedLast] = useState<AgeField>('birth');
  const today = useToday();
  const draft = useMemo(
    () => ({ birth, settings: values, today, changedLast }),
    [birth, values, today, changedLast],
  );
  const { plan, live } = usePlan(draft, planAge);
  const problems = visibleProblems(plan, live);
  const shown = live.ok && live.result !== null ? ageView(text, live.result) : null;

  return (
    <CalculatorLayout
      inputs={
        <>
          <DayField
            id={`${id}-birth`}
            label={copy.birth}
            value={birth}
            onChange={(value) => {
              setBirth(value);
              setChangedLast('birth');
            }}
            problem={problems.birth}
            min={AGE_CALCULATOR.minDay}
            max={AGE_CALCULATOR.maxDay}
          />
          <DateField
            id={`${id}-on`}
            label={copy.asOn}
            value={values.asOn}
            onChange={(value) => {
              set('asOn', value);
              setChangedLast('asOn');
            }}
            problem={problems.asOn}
            hint={copy.asOnHint}
            today={() => localDayKey()}
            min={AGE_CALCULATOR.minDay}
            max={AGE_CALCULATOR.maxDay}
          />
        </>
      }
      result={
        shown === null ? (
          live.ok ? (
            <CalculatorPrompt>{copy.enterBirth}</CalculatorPrompt>
          ) : (
            <CalculatorFixPrompt />
          )
        ) : (
          <CalculatorResult caption={shown.caption} headline={shown.headline}>
            <CalculatorFacts items={shown.facts} />
            <p className="mt-4 text-sm text-fg-muted">{copy.note}</p>
          </CalculatorResult>
        )
      }
      status={shown === null ? '' : `${shown.caption}: ${shown.headline}`}
    />
  );
}
