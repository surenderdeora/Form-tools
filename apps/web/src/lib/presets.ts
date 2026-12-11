import { getTranslations } from 'next-intl/server';
import { cache } from 'react';
import { formatDisplayDay } from '@formtools/shared/dates';
import type { Locale } from '@formtools/shared/i18n';
import { API_ROUTES, localizePath, presetPath } from '@formtools/shared/routes';
import {
  publicPresetsResponseSchema,
  SPEC_KINDS,
  type PresetKind,
  type PublicPreset,
  type SpecKind,
} from '@formtools/shared/schemas/presets';
import type { ToolDefinition } from '@formtools/shared/tools';
import { fetchPublic } from './api';
import { presetChoices, type PresetChoice, type PresetChoiceText } from './tool/preset-choices';

/** PUBLISHED exam, passport and visa presets (only verified specs are ever public). */
export const getPublishedPresets = cache(
  async (): Promise<readonly PublicPreset[]> =>
    (
      await fetchPublic(API_ROUTES.publicPresets, 'presets', publicPresetsResponseSchema, () => ({
        presets: [],
      }))
    ).presets,
);

export async function publishedPresetsOf(
  kinds: readonly PresetKind[],
): Promise<readonly PublicPreset[]> {
  return (await getPublishedPresets()).filter((preset) => kinds.includes(preset.kind));
}

/** The names of the kinds of files presets ask for, in `locale`. */
export async function specKindNames(locale: Locale): Promise<Readonly<Record<SpecKind, string>>> {
  const t = await getTranslations({ locale });
  // Every kind is set in the loop, so the record is complete when it is returned.
  const names = {} as Record<SpecKind, string>;
  for (const kind of SPEC_KINDS) names[kind] = t(`presets.specKinds.${kind}`);
  return names;
}

/** How presets are named as choices and files on pages in `locale`. */
export async function presetChoiceText(locale: Locale): Promise<PresetChoiceText> {
  const [specKinds, t] = await Promise.all([specKindNames(locale), getTranslations({ locale })]);
  return {
    locale,
    specKinds,
    label: (name, kind) => t('presets.choiceLabel', { name, kind }),
    numbered: (kind, number) => t('presets.numberedKind', { kind, number }),
    href: (preset) => localizePath(locale, presetPath(preset.kind, preset.slug)),
    day: (day) => formatDisplayDay(day, locale) ?? day,
  };
}

/** The published specs a tool's picker offers on a page in `locale` (ADR-0071). */
export async function presetChoicesFor(
  locale: Locale,
  tool: ToolDefinition,
): Promise<readonly PresetChoice[]> {
  if (!tool.examPresets) return [];
  const [presets, text] = await Promise.all([getPublishedPresets(), presetChoiceText(locale)]);
  return presetChoices(tool.slug, presets, text);
}
