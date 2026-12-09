'use client';

/**
 * Settings fields several image tools share (ADR-0064): the file size between a minimum and a
 * maximum, with the exact bytes they allow, and dimensions in a unit with the DPI that turns
 * physical sizes into pixels.
 */
import { LENGTH_UNITS, type ByteRange } from '@formtools/shared/units';
import type { FieldProblem } from '@/lib/tool/fields';
import type {
  DimensionProblems,
  DimensionSettings,
  KbProblems,
  KbSettings,
} from '@/lib/tool/size-settings';
import { NumberField, SelectField } from './controls';
import { useWorkspaceText } from './workspace-text';

/** Changes one of the settings `S`: its name and a value of its type. */
type Setter<S> = (...change: { [K in keyof S]-?: [name: K, value: S[K]] }[keyof S]) => void;

/** Maximum and minimum KB, and the bytes the file will have once they are valid. */
export function FileSizeFields({
  id,
  values,
  set,
  problems,
  range,
  minOptional,
}: {
  readonly id: string;
  readonly values: KbSettings;
  readonly set: Setter<KbSettings>;
  readonly problems: KbProblems;
  /** The bytes the settings allow, or null while they have a problem. */
  readonly range: ByteRange | null;
  readonly minOptional: boolean;
}) {
  const text = useWorkspaceText();
  const copy = text.messages.settings;
  let bytesHint: string | null = null;
  if (range !== null) {
    bytesHint =
      range.minBytes > 0
        ? text.format(copy.bytesRange, {
            min: text.number(range.minBytes),
            max: text.number(range.maxBytes),
          })
        : text.format(copy.bytesMax, { max: text.number(range.maxBytes) });
  }
  return (
    <fieldset>
      <legend className="text-sm font-semibold text-fg">{copy.fileSize}</legend>
      <div className="mt-2 grid grid-cols-2 gap-3">
        <NumberField
          id={`${id}-max`}
          label={copy.maxKb}
          value={values.maxKb}
          onChange={(value) => {
            set('maxKb', value);
          }}
          problem={problems.maxKb}
        />
        <NumberField
          id={`${id}-min`}
          label={copy.minKb}
          value={values.minKb}
          onChange={(value) => {
            set('minKb', value);
          }}
          problem={problems.minKb}
          optional={minOptional}
        />
      </div>
      {bytesHint === null ? null : <p className="mt-2 text-xs text-fg-muted">{bytesHint}</p>}
    </fieldset>
  );
}

/**
 * The DPI field; sizes in cm, mm or inches need it, so it is required then. Tools without
 * dimensions give it a hint of their own.
 */
export function DpiField({
  id,
  value,
  onChange,
  problem,
  optional,
  hint,
}: {
  readonly id: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly problem: FieldProblem | undefined;
  readonly optional: boolean;
  readonly hint?: string;
}) {
  const copy = useWorkspaceText().messages.settings;
  return (
    <NumberField
      id={id}
      label={copy.dpi}
      value={value}
      onChange={onChange}
      problem={problem}
      hint={hint ?? copy.dpiHint}
      optional={optional}
    />
  );
}

/**
 * Width, height and their unit. With cm, mm or inches the DPI field joins them, because it is
 * needed then; with pixels the tool shows it with its other settings.
 */
export function DimensionFields({
  id,
  values,
  set,
  problems,
}: {
  readonly id: string;
  readonly values: DimensionSettings;
  readonly set: Setter<DimensionSettings>;
  readonly problems: DimensionProblems;
}) {
  const copy = useWorkspaceText().messages.settings;
  return (
    <fieldset>
      <legend className="text-sm font-semibold text-fg">{copy.dimensions}</legend>
      <div className="mt-2 grid grid-cols-2 gap-3">
        <NumberField
          id={`${id}-width`}
          label={copy.width}
          value={values.width}
          onChange={(value) => {
            set('width', value);
          }}
          problem={problems.width}
          optional
        />
        <NumberField
          id={`${id}-height`}
          label={copy.height}
          value={values.height}
          onChange={(value) => {
            set('height', value);
          }}
          problem={problems.height}
          optional
        />
        <SelectField
          id={`${id}-unit`}
          label={copy.unit}
          value={values.unit}
          options={LENGTH_UNITS.map((unit) => ({ value: unit, label: copy.units[unit] }))}
          onChange={(value) => {
            set('unit', value);
          }}
          className="col-span-2"
        />
        {values.unit === 'px' ? null : (
          <div className="col-span-2">
            <DpiField
              id={`${id}-dpi`}
              value={values.dpi}
              onChange={(value) => {
                set('dpi', value);
              }}
              problem={problems.dpi}
              optional={false}
            />
          </div>
        )}
      </div>
      <p className="mt-2 text-xs text-fg-muted">{copy.dimensionsHint}</p>
    </fieldset>
  );
}
