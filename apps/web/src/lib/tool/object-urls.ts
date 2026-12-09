/**
 * Object URLs for previews and downloads (AGENTS.md §7: revoke object URLs). One URL per Blob,
 * made when first needed and revoked when the queue lets the Blob go (ADR-0064).
 */
const urls = new WeakMap<Blob, string>();

export function objectUrl(blob: Blob): string {
  let url = urls.get(blob);
  if (url === undefined) {
    url = URL.createObjectURL(blob);
    urls.set(blob, url);
  }
  return url;
}

export function revokeObjectUrl(blob: Blob): void {
  const url = urls.get(blob);
  if (url === undefined) return;
  URL.revokeObjectURL(url);
  urls.delete(blob);
}

/** Holds one Blob at a time, such as the latest ZIP: holding the next one frees the last. */
export class BlobSlot {
  #blob: Blob | null = null;

  hold(blob: Blob): void {
    if (this.#blob !== null && this.#blob !== blob) revokeObjectUrl(this.#blob);
    this.#blob = blob;
  }

  release(): void {
    if (this.#blob !== null) revokeObjectUrl(this.#blob);
    this.#blob = null;
  }
}
