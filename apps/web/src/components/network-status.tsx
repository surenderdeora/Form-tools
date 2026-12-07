'use client';

import { WifiOff } from 'lucide-react';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { showToast } from '@/lib/toast';

function subscribe(onChange: () => void): () => void {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
}

/** Offline banner (AGENTS.md §6); tools keep working offline because they run on the device. */
export function NetworkStatus({
  offline,
  backOnline,
}: {
  readonly offline: string;
  readonly backOnline: string;
}) {
  const online = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
  const wasOfflineRef = useRef(false);

  useEffect(() => {
    if (!online) {
      wasOfflineRef.current = true;
    } else if (wasOfflineRef.current) {
      wasOfflineRef.current = false;
      showToast(backOnline, 'success');
    }
  }, [online, backOnline]);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-16 z-40 flex justify-center px-4"
    >
      {online ? null : (
        <p className="pointer-events-auto flex max-w-md items-center gap-2 rounded-lg border border-warning/30 bg-warning-subtle px-4 py-2.5 text-sm font-medium text-warning shadow-md">
          <WifiOff aria-hidden="true" className="size-4 shrink-0" />
          {offline}
        </p>
      )}
    </div>
  );
}
