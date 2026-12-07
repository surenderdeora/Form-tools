'use client';

/**
 * An inline script that runs while the HTML is parsed (before the first paint) and is ignored
 * by React on the client, which avoids the development warning about rendering <script> and
 * any re-execution on hydration (Next.js "Preventing flash before hydration" guide).
 * Only for vetted constant code: THEME_SCRIPT (ADR-0034; enforced by security.test.ts).
 */
export function InlineScript({ code }: { readonly code: string }) {
  return (
    <script
      type={typeof window === 'undefined' ? 'text/javascript' : 'text/plain'}
      suppressHydrationWarning
      // eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml -- reviewed (ADR-0034): constant THEME_SCRIPT only, enforced by security.test.ts
      dangerouslySetInnerHTML={{ __html: code }}
    />
  );
}
