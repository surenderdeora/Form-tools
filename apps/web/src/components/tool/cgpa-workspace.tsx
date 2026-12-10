'use client';

/**
 * CGPA to percentage (AGENTS.md §5, ADR-0069): the CGPA (kept in the page), the formula people
 * choose (none at first) and, for a formula of their own, its multiplier and offset, with the
 * percentage worked out as people type.
 */
import { useId, useMemo, useState } from 'react';
import { CGPA_FORMULA_IDS } from '@formtools/shared/tools';
import { CGPA_FIELDS, cgpaView, planCgpa, type CgpaSettings } from '@/lib/tool/cgpa';
import { visibleProblems } from '@/lib/tool/fields';
import {
  CalculatorFixPrompt,
  CalculatorLayout,
  CalculatorPrompt,
  CalculatorResult,
} from './calculator-shell';
import { ChoiceField, NumberField, SignedNumberField } from './controls';
import { usePlan, useToolSettings } from './hooks';
import { useWorkspaceText } from './workspace-text';

export function CgpaWorkspace({ defaults }: { readonly defaults: CgpaSettings }) {
  const text = useWorkspaceText();
  const copy = text.messages.calculator.cgpa;
  const id = useId();
  const { values, set } = useToolSettings(CGPA_FIELDS, defaults);
  const [cgpa, setCgpa] = useState('');
  const draft = useMemo(() => ({ cgpa, settings: values }), [cgpa, values]);
  const { plan, live } = usePlan(draft, planCgpa);
  const problems = visibleProblems(plan, live);
  const outcome = live.ok ? live.outcome : null;
  const shown = outcome?.kind === 'result' ? cgpaView(text, outcome.result) : null;

  return (
    <CalculatorLayout
      inputs={
        <>
          <NumberField
            id={`${id}-cgpa`}
            label={copy.cgpa}
            value={cgpa}
            onChange={setCgpa}
            problem={problems.cgpa}
            hint={copy.cgpaHint}
          />
          <ChoiceField
            name={`${id}-formula`}
            legend={copy.formula}
            value={values.formula}
            options={CGPA_FORMULA_IDS.map((formula) => ({
              value: formula,
              label: copy.formulas[formula],
            }))}
            onChange={(formula) => {
              set('formula', formula);
            }}
            wrap
            hint={copy.formulaHint}
          />
          {values.formula === 'custom' ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <NumberField
                id={`${id}-multiplier`}
                label={copy.multiplier}
                value={values.multiplier}
                onChange={(value) => {
                  set('multiplier', value);
                }}
                problem={problems.multiplier}
              />
              <SignedNumberField
                id={`${id}-offset`}
                label={copy.offset}
                value={values.offset}
                onChange={(value) => {
                  set('offset', value);
                }}
                problem={problems.offset}
                hint={copy.offsetHint}
              />
            </div>
          ) : null}
        </>
      }
      result={
        shown === null ? (
          outcome === null ? (
            <CalculatorFixPrompt />
          ) : (
            <CalculatorPrompt>
              {outcome.kind === 'choose-formula' ? copy.chooseFormula : copy.enterCgpa}
            </CalculatorPrompt>
          )
        ) : (
          <CalculatorResult caption={shown.caption} headline={shown.headline}>
            <p className="mt-3 text-sm tabular-nums">{shown.working}</p>
            {shown.rounded ? <p className="mt-1 text-sm text-fg-muted">{copy.rounded}</p> : null}
            <p className="mt-4 text-sm text-fg-muted">{copy.note}</p>
          </CalculatorResult>
        )
      }
      status={shown === null ? '' : shown.working}
    />
  );
}
