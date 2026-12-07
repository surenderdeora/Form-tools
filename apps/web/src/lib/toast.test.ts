import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  dismissToast,
  getServerToasts,
  getToasts,
  showToast,
  subscribeToasts,
  TOAST_DURATION_MS,
} from './toast';

describe('toast store', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    for (const toast of getToasts()) dismissToast(toast.id);
    vi.useRealTimers();
  });

  it('notifies subscribers and removes toasts after their duration', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeToasts(listener);
    const id = showToast('Saved', 'success');
    expect(getToasts()).toEqual([{ id, message: 'Saved', tone: 'success' }]);
    expect(listener).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(TOAST_DURATION_MS);
    expect(getToasts()).toEqual([]);
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    showToast('Ignored');
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('keeps at most three toasts, newest last', () => {
    for (const message of ['a', 'b', 'c', 'd']) showToast(message);
    expect(getToasts().map((toast) => toast.message)).toEqual(['b', 'c', 'd']);
  });

  it('ignores dismissing an unknown toast and renders nothing on the server', () => {
    const listener = vi.fn();
    subscribeToasts(listener);
    dismissToast(999_999);
    expect(listener).not.toHaveBeenCalled();
    expect(getServerToasts()).toEqual([]);
  });
});
