import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DESKTOP_MEDIA_QUERY, useMediaQuery } from './useMediaQuery';

describe('useMediaQuery', () => {
  const originalDescriptor = Object.getOwnPropertyDescriptor(window, 'matchMedia');

  afterEach(() => {
    if (originalDescriptor !== undefined) {
      Object.defineProperty(window, 'matchMedia', originalDescriptor);
    } else {
      Reflect.deleteProperty(window, 'matchMedia');
    }
  });

  it('defaults to false (mobile-first) when matchMedia is unavailable', () => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: undefined,
    });

    const { result } = renderHook(() => useMediaQuery(DESKTOP_MEDIA_QUERY));
    expect(result.current).toBe(false);
  });

  it('tracks matchMedia changes and cleans up listener on unmount', () => {
    let matches = false;
    let changeHandler: EventListener | null = null;
    const removeEventListener = vi.fn();

    const addEventListener = vi.fn(
      (event: string, listener: EventListenerOrEventListenerObject) => {
        if (event === 'change' && typeof listener === 'function') {
          changeHandler = listener;
        }
      },
    );

    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        get matches() {
          return matches;
        },
        media: query,
        addEventListener,
        removeEventListener,
      })),
    });

    const { result, unmount } = renderHook(() => useMediaQuery(DESKTOP_MEDIA_QUERY));
    expect(result.current).toBe(false);
    expect(addEventListener).toHaveBeenCalledWith('change', expect.any(Function));

    act(() => {
      matches = true;
      changeHandler?.(new Event('change'));
    });
    expect(result.current).toBe(true);

    unmount();
    expect(removeEventListener).toHaveBeenCalledWith('change', expect.any(Function));
  });
});
