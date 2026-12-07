import Image from 'next/image';
import Link from 'next/link';
import { monogramOf } from '@formtools/ui/monogram';

export interface BrandLinkProps {
  readonly href: string;
  readonly siteName: string;
  /** Accessible name of the link, e.g. "Site Name home". */
  readonly label: string;
  readonly logoLight: string | null;
  readonly logoDark: string | null;
}

/**
 * Uploaded logo (light/dark variants) or, before setup, the site name with a generated
 * monogram (AGENTS.md §1). The logo box has a fixed size so loading it never shifts layout.
 */
export function BrandLink({ href, siteName, label, logoLight, logoDark }: BrandLinkProps) {
  const logo = logoLight ?? logoDark;
  return (
    <Link
      href={href}
      aria-label={label}
      className="-ml-1 flex min-h-11 shrink-0 items-center gap-2 rounded-md px-1 font-semibold tracking-tight text-fg"
    >
      {logo === null ? (
        <>
          <span
            aria-hidden="true"
            className="grid size-8 place-items-center rounded-md bg-accent text-sm font-bold text-on-accent"
          >
            {monogramOf(siteName)}
          </span>
          <span className="max-w-[11rem] truncate text-[1.0625rem]">{siteName}</span>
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
