'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { DEFAULT_LOCALE, isLocale } from '@formtools/shared/i18n';
import { FALLBACK_MESSAGES } from '@formtools/shared/i18n/fallback';
import { pageTypeAttribute } from '@formtools/shared/page-types';
import { localizePath, ROUTES } from '@formtools/shared/routes';
import { Button, buttonClassName } from '@formtools/ui/components/button';
import { Container } from '@formtools/ui/components/container';
import { errorDigest, fillPlaceholders } from '@/lib/placeholders';

/**
 * Error boundary for every page (inside the site layout). It ships with every route, so it uses
 * the generated fallback messages and no heavy components. Server errors arrive without their
 * message in production; the digest matches the server log entry, so it is shown as a reference.
 */
export default function PageError({
  error,
  retry,
}: {
  readonly error: unknown;
  readonly retry: () => void;
}) {
  const params = useParams<{ locale?: string }>();
  const locale = isLocale(params.locale) ? params.locale : DEFAULT_LOCALE;
  const copy = FALLBACK_MESSAGES[locale];
  const digest = errorDigest(error);

  return (
    <Container {...pageTypeAttribute('error')} className="pb-16">
      <div className="pt-6 pb-2 sm:pt-10">
        <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
          {copy['errorPage.title']}
        </h1>
        <p className="mt-3 max-w-2xl text-lg text-pretty text-fg-muted">{copy['errorPage.body']}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button onClick={retry}>{copy['errorPage.retry']}</Button>
          <Link
            href={localizePath(locale, ROUTES.home())}
            className={buttonClassName({ variant: 'secondary' })}
          >
            {copy['errorPage.homeLink']}
          </Link>
        </div>
        {digest === null ? null : (
          <p className="mt-6 text-sm text-fg-subtle">
            {fillPlaceholders(copy['errorPage.reference'], { digest })}
          </p>
        )}
      </div>
    </Container>
  );
}
