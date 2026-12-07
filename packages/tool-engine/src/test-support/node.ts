/** Fixture access and independent checks (sharp/libvips) for the Node test suites. */
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { fixtureUrl } from './fixtures';

export function readFixture(name: string): Uint8Array {
  return new Uint8Array(readFileSync(fixtureUrl(name)));
}

export interface DecodedRaw {
  readonly width: number;
  readonly height: number;
  readonly channels: number;
  readonly data: Uint8Array;
}

export interface Region {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** Decodes with libvips, keeping the stored orientation; only `region` when one is given. */
export async function decodeWithSharp(bytes: Uint8Array, region?: Region): Promise<DecodedRaw> {
  const image = region === undefined ? sharp(bytes) : sharp(bytes).extract(region);
  const { data, info } = await image.raw().toBuffer({ resolveWithObject: true });
  return {
    width: info.width,
    height: info.height,
    channels: info.channels,
    data: new Uint8Array(data),
  };
}

export type SharpMetadata = Awaited<ReturnType<ReturnType<typeof sharp>['metadata']>>;

export async function sharpMetadata(bytes: Uint8Array): Promise<SharpMetadata> {
  return sharp(bytes).metadata();
}
