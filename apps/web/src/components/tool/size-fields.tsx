'use client';

/**
 * Settings fields several image tools share (ADR-0064): the file size between a minimum and a
 * maximum, with the exact bytes they allow, and dimensions in a unit with the DPI that turns
 * physical sizes into pixels. The image size checker (ADR-0065) uses them to say what a file is
 * checked against, so every field is optional there and the hints say so.
 */
import { LENGTH_UNITS, type ByteRange } from '@formtools/shared/units';
import type { FieldProblem } from '@/lib/tool/fields';
import type { WorkspaceText } from '@/lib/tool/text';
import {
  readKbRange,
  type DimensionProblems,
  type DimensionSettings,
  type KbProblems,
  type KbSettings,
} from '@/lib/tool/size-settings';
import { NumberField, SelectField } from './controls';
import { useWorkspaceText } from './workspace-text';

/** Changes one of the settings `S`: its name and a value of its type. */
type Setter<S> = (...change: { [K in keyof S]-?: [name: K, value: S[K]] }[keyof S]) => void;

/** The exact bytes the KB fields allow: what the file will have, or what passes a check. */
function bytesHint(text: WorkspaceText, range: ByteRange, check: boolean): string {
  const copy = text.messages.settings;
  const min = text.number(range.minBytes);
  // Only a check has a minimum without a maximum.
  if (!Number.isFinite(range.maxBytes)) return text.format(copy.checkBytesMin, { min });
  const max = text.number(range.maxBytes);
  if (range.minBytes > 0) {
    return text.format(check ? copy.checkBytesRange : copy.bytesRange, { min, max });
  }
  return text.format(check ? copy.checkBytesMax : copy.bytesMax, { max });
}

/**
 * Maximum and minimum KB, and the bytes the file will have once they are valid. The bytes follow
 * the fields as people type, not the settings the tool processes with a moment later, so the
 * hint appears with the keystroke instead of moving the controls below it while people reach
 * for them.
 */
export function FileSizeFields({
  id,
  values,
  set,
  problems,
  minOptional,
  check = false,
}: {
  readonly id: string;
  readonly values: KbSettings;
  readonly set: Setter<KbSettings>;
  /** Problems of the settings the tool processes with. */
  readonly problems: KbProblems;
  readonly minOptional: boolean;
  /** The fields say what a file is checked against: the maximum is optional too. */
  readonly check?: boolean;
}) {
  const text = useWorkspaceText();
  const copy = text.messages.settings;
  // Problems are shown once typing pauses, so this reading keeps its own.
  const range = readKbRange(values, {}, { max: !check, min: !minOptional });
  const hint = range === null ? null : bytesHint(text, range, check);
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
          optional={check}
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
      {hint === null ? null : <p className="mt-2 text-xs text-fg-muted">{hint}</p>}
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
  check = false,
  hint,
}: {
  readonly id: string;
  readonly values: DimensionSettings;
  readonly set: Setter<DimensionSettings>;
  readonly problems: DimensionProblems;
  /** The fields say what a file is checked against, rather than the size to make. */
  readonly check?: boolean;
  /** What the size covers, for tools that add to the picture. */
  readonly hint?: string;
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
              hint={check ? copy.checkDpiHint : copy.dpiHint}
            />
          </div>
        )}
      </div>
      <p className="mt-2 text-xs text-fg-muted">
        {hint ?? (check ? copy.checkDimensionsHint : copy.dimensionsHint)}
      </p>
    </fieldset>
  );
}
