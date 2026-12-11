import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import {
  CONTACT_CATEGORIES,
  CONTACT_LIMITS,
  PRIVACY_REQUEST_TYPES,
} from '@formtools/shared/contact';
import { resolveFeatureFlags } from '@formtools/shared/feature-flags';
import { LOCALE_META } from '@formtools/shared/i18n';
import { pageTypeAttribute } from '@formtools/shared/page-types';
import { localizePath, ROUTES } from '@formtools/shared/routes';
import { Container } from '@formtools/ui/components/container';
import { BreadcrumbTrail } from '@/components/breadcrumb-trail';
import { ContactForm } from '@/components/contact-form';
import { PageHeader } from '@/components/page-parts';
import { CONTACT_FORM_ERRORS, type ContactFormLabels } from '@/lib/contact';
import { pageMetadata } from '@/lib/metadata';
import { getPageContext, resolveLocale } from '@/lib/page';

/** Only the locales the root layout generates (ADR-0032). */
export const dynamicParams = false;

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/contact'>): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const [{ settings, siteUrl }, t] = await Promise.all([
    getPageContext(),
    getTranslations({ locale }),
  ]);
  return pageMetadata({
    locale,
    path: ROUTES.legal('contact'),
    title: t('contact.metaTitle'),
    description: t('contact.metaDescription'),
    siteUrl,
    settings,
  });
}

/** Contact page (AGENTS.md §5): the form, including privacy requests, and the owner's email. */
export default async function ContactPage({ params }: PageProps<'/[locale]/contact'>) {
  const locale = await resolveLocale(params);
  const [{ settings, siteUrl }, t] = await Promise.all([
    getPageContext(),
    getTranslations({ locale }),
  ]);
  const formEnabled = resolveFeatureFlags(settings.features).contactForm;
  const { contactEmail } = settings.branding;
  const linkClass = 'text-accent-text underline underline-offset-[0.2em]';
  const labels: ContactFormLabels = {
    allRequired: t('contact.form.allRequired'),
    name: t('contact.form.name'),
    email: t('contact.form.email'),
    emailHint: t('contact.form.emailHint'),
    category: t('contact.form.category'),
    privacyType: t('contact.form.privacyType'),
    choose: t('contact.form.choose'),
    message: t('contact.form.message'),
    messageHint: t('contact.form.messageHint', { min: CONTACT_LIMITS.messageMin }),
    honeypot: t('contact.form.honeypot'),
    submit: t('contact.form.submit'),
    sending: t('contact.form.sending'),
    successTitle: t('contact.form.successTitle'),
    successBody: t('contact.form.successBody'),
    sendAnother: t('contact.form.sendAnother'),
    errorTitle: t('contact.form.errorTitle'),
    securityCheck: t('contact.form.securityCheck'),
    unavailable: t('contact.unavailable'),
    categories: CONTACT_CATEGORIES.map((value) => ({
      value,
      label: t(`contact.categories.${value}`),
    })),
    privacyTypes: PRIVACY_REQUEST_TYPES.map((value) => ({
      value,
      label: t(`contact.privacyTypes.${value}`),
    })),
    validation: {
      name: t('contact.validation.name'),
      email: t('contact.validation.email'),
      privacyRequestType: t('contact.validation.privacyType'),
      message: t('contact.validation.message', { min: CONTACT_LIMITS.messageMin }),
    },
    errors: CONTACT_FORM_ERRORS.map((code) => ({ code, message: t(`errors.${code}`) })),
  };

  return (
    <Container {...pageTypeAttribute('contact')} className="pb-16">
      <BreadcrumbTrail
        label={t('common.breadcrumb')}
        siteUrl={siteUrl}
        items={[
          { name: t('common.home'), href: localizePath(locale, ROUTES.home()) },
          { name: t('pages.contact'), href: localizePath(locale, ROUTES.legal('contact')) },
        ]}
      />
      <PageHeader title={t('contact.title')} lead={t('contact.lead')} />
      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,36rem)_minmax(0,1fr)] lg:gap-16">
        <div>
          {formEnabled ? (
            <>
              <noscript>
                <p className="mb-6 rounded-md border border-border bg-surface-sunken p-4">
                  {t('contact.noscript')}
                </p>
              </noscript>
              <ContactForm
                locale={locale}
                language={LOCALE_META[locale].htmlLang}
                labels={labels}
                turnstileSiteKey={settings.turnstileSiteKey}
              />
            </>
          ) : (
            <p className="rounded-md border border-border bg-surface-sunken p-4">
              {t('contact.unavailable')}
            </p>
          )}
        </div>
        <div className="space-y-4 text-fg-muted lg:pt-1">
          {contactEmail === null ? null : (
            <p>
              {t.rich('contact.emailAlternative', {
                email: contactEmail,
                link: (chunks) => (
                  <a href={`mailto:${contactEmail}`} className={linkClass}>
                    {chunks}
                  </a>
                ),
              })}
            </p>
          )}
          <p>
            {t.rich('contact.privacyNote', {
              link: (chunks) => (
                <Link href={localizePath(locale, ROUTES.legal('privacy'))} className={linkClass}>
                  {chunks}
                </Link>
              ),
            })}
          </p>
        </div>
      </div>
    </Container>
  );
}
