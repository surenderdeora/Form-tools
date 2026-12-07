/**
 * Generated brand images (AGENTS.md §8, ADR-0047): the default share card and the monogram
 * icons used until the owner uploads a favicon. They are drawn from Settings with next/og.
 */
import { ImageResponse } from 'next/og';
import { graphemeLength } from '@formtools/shared/seo';
import { deriveBrandPalette, INK, SURFACES } from '@formtools/ui/brand';
import { cardText, imageMonogram, type CardTextInput } from './image-text';
import { OG_IMAGE_SIZE } from './site';

export interface BrandImageInput extends CardTextInput {
  readonly brandColor: string;
}

/** 1200 × 630 card: monogram, site name, tagline (or description) and hostname. */
export function brandCardImage(input: BrandImageInput): ImageResponse {
  const accent = deriveBrandPalette(input.brandColor).light;
  const text = cardText(input);
  return new ImageResponse(
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        width: '100%',
        height: '100%',
        padding: '72px 80px 60px',
        backgroundColor: SURFACES.light,
        borderBottom: `14px solid ${accent.accent}`,
        color: INK.fg,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 112,
          height: 112,
          borderRadius: 28,
          backgroundColor: accent.accent,
          color: accent.onAccent,
          fontSize: 46,
        }}
      >
        {text.monogram}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ fontSize: text.nameSize, lineHeight: 1.1, letterSpacing: '-0.02em' }}>
          {text.name}
        </div>
        {text.description === '' ? null : (
          <div style={{ marginTop: 24, fontSize: 34, lineHeight: 1.35, color: INK.fgMuted }}>
            {text.description}
          </div>
        )}
      </div>
      <div style={{ display: 'flex', fontSize: 28, color: accent.accentText }}>{text.host}</div>
    </div>,
    OG_IMAGE_SIZE,
  );
}

export interface MonogramIconInput {
  readonly siteName: string;
  readonly siteUrl: string;
  readonly brandColor: string;
  readonly size: number;
  /** Browsers show the rounded icon as is; iOS masks home-screen icons itself, so square. */
  readonly shape: 'rounded' | 'square';
}

export function monogramIconImage(input: MonogramIconInput): ImageResponse {
  const accent = deriveBrandPalette(input.brandColor).light;
  const monogram = imageMonogram(input.siteName, input.siteUrl);
  const scale = graphemeLength(monogram) > 1 ? 0.42 : 0.55;
  return new ImageResponse(
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '100%',
        height: '100%',
        backgroundColor: accent.accent,
        color: accent.onAccent,
        fontSize: Math.round(input.size * scale),
        letterSpacing: '-0.02em',
        borderRadius: input.shape === 'rounded' ? Math.round(input.size * 0.22) : 0,
      }}
    >
      {monogram}
    </div>,
    { width: input.size, height: input.size },
  );
}
