import Image from 'next/image';
import Link from 'next/link';
import { monogramOf } from '@formtools/ui/monogram';

export interface BrandLinkProps {
  readonly href: string;
  readonly siteName: string;
  /** Accessible name of the link, e.g. "Site Name home" (it contains the visible name). */
  readonly label: string;
  readonly logoLight: string | null;
  readonly logoDark: string | null;
}

/**
 * Uploaded logo (light/dark variants) or, before setup, the site name with a generated
 * monogram (AGENTS.md §1). The logo box has a fixed size so loading it never shifts layout.
 * The accessible name comes from screen-reader text that includes the visible name, so speech
 * users can say what they see (WCAG 2.5.3) and the monogram is not read out.
 */
export function BrandLink({ href, siteName, label, logoLight, logoDark }: BrandLinkProps) {
  const logo = logoLight ?? logoDark;
  return (
    <Link
      href={href}
      className="-ml-1 flex min-h-11 shrink-0 items-center gap-2 rounded-md px-1 font-semibold tracking-tight text-fg"
    >
      <span className="sr-only">{label}</span>
      {logo === null ? (
        <>
          <span
            aria-hidden="true"
            className="grid size-8 place-items-center rounded-md bg-accent text-sm font-bold text-on-accent"
          >
            {monogramOf(siteName)}
          </span>
          <span aria-hidden="true" className="max-w-[11rem] truncate text-[1.0625rem]">
            {siteName}
          </span>
        </>
      ) : (
        <>
          <Image
            src={logoLight ?? logo}
            alt=""
            width={136}
            height={32}
            unoptimized
            loading="eager"
            className={`h-8 w-[8.5rem] object-contain object-left ${logoDark === null ? '' : 'dark:hidden'}`}
          />
          {logoDark === null ? null : (
            <Image
              src={logoDark}
              alt=""
              width={136}
              height={32}
              unoptimized
              loading="eager"
              className="hidden h-8 w-[8.5rem] object-contain object-left dark:block"
            />
          )}
        </>
      )}
    </Link>
  );
}
