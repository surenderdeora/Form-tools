'use client';

/**
 * The file an image tool writes (AGENTS.md §6): its format and, for JPG and WebP, its quality.
 * PNG is saved without loss, so a note takes the quality field's place.
 */
import { IMAGE_OUTPUT_FORMATS, type ImageOutputFormat } from '@formtools/shared/tools';
import { KIND_LABELS } from '@formtools/tool-engine/core/detect';
import { usesQuality } from '@/lib/tool/convert';
import type { FieldProblem } from '@/lib/tool/fields';
import { ChoiceField, NumberField } from './controls';
import { useWorkspaceText } from './workspace-text';

const FORMAT_OPTIONS = IMAGE_OUTPUT_FORMATS.map((format) => ({
  value: format,
  label: KIND_LABELS[format],
}));

export function FormatField({
  name,
  value,
  onChange,
}: {
  readonly name: string;
  readonly value: ImageOutputFormat;
  readonly onChange: (value: ImageOutputFormat) => void;
}) {
  const copy = useWorkspaceText().messages.settings;
  return (
    <ChoiceField
      name={name}
      legend={copy.format}
      value={value}
      options={FORMAT_OPTIONS}
      onChange={onChange}
    />
  );
}

export function QualityField({
  id,
  format,
  value,
  onChange,
  problem,
}: {
  readonly id: string;
  readonly format: ImageOutputFormat;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly problem: FieldProblem | undefined;
}) {
  const copy = useWorkspaceText().messages.settings;
  return usesQuality(format) ? (
    <NumberField
      id={id}
      label={copy.quality}
      value={value}
      onChange={onChange}
      problem={problem}
      hint={copy.qualityHint}
    />
  ) : (
    <p className="text-sm text-fg-muted">{copy.pngLossless}</p>
  );
}
