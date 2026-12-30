import { act, fireEvent, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useWakeLock } from './useWakeLock.js';

describe('useWakeLock', () => {
  afterEach(() => {
    delete navigator.wakeLock;
    vi.restoreAllMocks();
  });

  it('recovers after permission denial without preventing the hook from remaining active', async () => {
    const lock = { released: false, release: vi.fn().mockResolvedValue(undefined) };
    const request = vi
      .fn()
      .mockRejectedValueOnce(new DOMException('Denied', 'NotAllowedError'))
      .mockResolvedValue(lock);
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } });
    const { unmount } = renderHook(() => useWakeLock(true));
    await act(async () => {});
    expect(request).toHaveBeenCalledOnce();
    fireEvent(document, new Event('visibilitychange'));
    await act(async () => {});
    expect(request).toHaveBeenCalledTimes(2);
    unmount();
    expect(lock.release).toHaveBeenCalledOnce();
  });

  it('releases a pending lock returned after unmount and does not start overlapping requests', async () => {
    let resolve;
    const request = vi.fn(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } });
    const { unmount } = renderHook(() => useWakeLock(true));
    fireEvent(document, new Event('visibilitychange'));
    expect(request).toHaveBeenCalledOnce();
    unmount();
    const lock = { released: false, release: vi.fn().mockResolvedValue(undefined) };
    await act(async () => resolve(lock));
    expect(lock.release).toHaveBeenCalledOnce();
    fireEvent(document, new Event('visibilitychange'));
    expect(request).toHaveBeenCalledOnce();
  });

  it('waits while hidden and keeps an existing live lock when visibility events repeat', async () => {
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    const lock = { released: false, release: vi.fn().mockResolvedValue(undefined) };
    const request = vi.fn().mockResolvedValue(lock);
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } });
    const { unmount } = renderHook(() => useWakeLock(true));
    expect(request).not.toHaveBeenCalled();
    visibility.mockReturnValue('visible');
    fireEvent(document, new Event('visibilitychange'));
    await act(async () => {});
    fireEvent(document, new Event('visibilitychange'));
    expect(request).toHaveBeenCalledOnce();
    unmount();
  });

  it('reacquires a lock the browser released and releases it when deactivated', async () => {
    const locks = [];
    const request = vi.fn(async () => {
      const lock = { released: false, release: vi.fn(async () => {}) };
      locks.push(lock);
      return lock;
    });
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } });
    const { rerender } = renderHook(({ active }) => useWakeLock(active), { initialProps: { active: true } });
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));

    locks[0].released = true;
    document.dispatchEvent(new Event('visibilitychange'));
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));

    rerender({ active: false });
    expect(locks[1].release).toHaveBeenCalled();
  });
});
