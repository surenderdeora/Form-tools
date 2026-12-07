'use client';

import { Button } from '@formtools/ui/components/button';

/** Loads the current address again (the offline page shows it in place of the page asked for). */
export function ReloadButton({ label }: { readonly label: string }) {
  return (
    <Button
      onClick={() => {
        window.location.reload();
      }}
    >
      {label}
    </Button>
  );
}
