'use client';

/**
 * Cloudflare Turnstile with explicit rendering (AGENTS.md §13: the contact form uses it when the
 * owner configures a site key). The script loads only on pages that show the widget, straight
 * from Cloudflare (proxying or caching it breaks the widget).
 */
import Script from 'next/script';
import { useCallback, useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { TURNSTILE } from '@formtools/shared/constants';

/** The parts of the Turnstile API this widget uses (developers.cloudflare.com/turnstile). */
interface TurnstileRenderOptions {
  readonly sitekey: string;
  readonly language: string;
  readonly theme: 'light' | 'dark';
  readonly size: 'flexible';
  /** No hidden input: the form sends the token itself. */
  readonly 'response-field': false;
  readonly callback: (token: string) => void;
  readonly 'expired-callback': () => void;
  readonly 'error-callback': () => void;
  readonly 'timeout-callback': () => void;
}

interface TurnstileApi {
  render(container: HTMLElement, options: TurnstileRenderOptions): string | null | undefined;
  reset(widgetId: string): void;
  remove(widgetId: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

export interface TurnstileHandle {
  /** Clears the used token and asks for a new one (tokens are single-use). */
  reset(): void;
}

export function TurnstileWidget({
  siteKey,
  language,
  label,
  onToken,
  ref,
}: {
  readonly siteKey: string;
  /** Language of the page (Turnstile falls back to English when it lacks one). */
  readonly language: string;
  readonly label: string;
  /** A fresh token, or null when the token expired or the check failed. */
  readonly onToken: (token: string | null) => void;
  readonly ref?: Ref<TurnstileHandle>;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const tokenListenerRef = useRef(onToken);

  useEffect(() => {
    tokenListenerRef.current = onToken;
  }, [onToken]);

  const render = useCallback(() => {
    const api = window.turnstile;
    const element = containerRef.current;
    if (api === undefined || element === null || widgetIdRef.current !== null) return;
    const clear = () => {
      tokenListenerRef.current(null);
    };
    widgetIdRef.current =
      api.render(element, {
        sitekey: siteKey,
        language,
        theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
        size: 'flexible',
        'response-field': false,
        callback: (token) => {
          tokenListenerRef.current(token);
        },
        'expired-callback': clear,
        'error-callback': clear,
        'timeout-callback': clear,
      }) ?? null;
  }, [siteKey, language]);

  // The script may already be loaded (the visitor came back to the page).
  useEffect(() => {
    render();
    return () => {
      if (widgetIdRef.current !== null) window.turnstile?.remove(widgetIdRef.current);
      widgetIdRef.current = null;
    };
  }, [render]);

  useImperativeHandle(
    ref,
    () => ({
      reset() {
        tokenListenerRef.current(null);
        if (widgetIdRef.current !== null) window.turnstile?.reset(widgetIdRef.current);
      },
    }),
    [],
  );

  return (
    <div role="group" aria-label={label}>
      <Script src={TURNSTILE.scriptUrl} strategy="afterInteractive" onReady={render} />
      {/* Reserves the widget's height, so nothing moves when it appears. */}
      <div ref={containerRef} className="min-h-[65px]" />
    </div>
  );
}
