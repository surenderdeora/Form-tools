'use client';

import { notFound, useSearchParams } from 'next/navigation';
import { Component, Suspense, type ReactNode } from 'react';

interface StatusBoundaryState {
  readonly caught: boolean;
}

/**
 * Catches the 404 signal in the browser. Without it the not-found boundary would replace the 404
 * page that is already on screen, and a tap made while the page hydrates would land on a removed
 * link and be lost. The signal renders nothing, so catching it hides nothing.
 */
class StatusBoundary extends Component<{ readonly children: ReactNode }, StatusBoundaryState> {
  override state: StatusBoundaryState = { caught: false };

  static getDerivedStateFromError(): StatusBoundaryState {
    return { caught: true };
  }

  override render(): ReactNode {
    return this.state.caught ? null : this.props.children;
  }
}

/** On the server, Next.js turns this error into the response status (and adds noindex). */
function NotFoundSignal(): never {
  notFound();
}

/**
 * Reading the search params while a page is prerendered makes Next.js render the nearest Suspense
 * boundary in the browser only: a documented bailout that it never reports as an error.
 */
function ClientRenderBailout(): null {
  useSearchParams();
  return null;
}

/**
 * Status 404 for a page that shows its own not-found UI (ADR-0042, ADR-0046). The server renders
 * the signal first, inside its own boundary, so the status is set; the bailout after it then
 * makes the outer boundary client-rendered. The browser therefore never receives a boundary that
 * failed with the 404 error: React would report one as error #419 and, once the error is caught,
 * keep that report queued for the next Suspense boundary to mount (the command palette's).
 */
export function NotFoundStatus() {
  return (
    <StatusBoundary>
      <Suspense fallback={null}>
        <Suspense fallback={null}>
          <NotFoundSignal />
        </Suspense>
        <ClientRenderBailout />
      </Suspense>
    </StatusBoundary>
  );
}
