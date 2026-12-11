import { Capacitor } from '@capacitor/core';

/** Native Capacitor APK/iOS OR phone/tablet viewport (<= 1024px / coarse touch) → mobile UI. Desktop browser → web UI. */
export function getAppSurface() {
  try {
    if (typeof Capacitor !== 'undefined' && Capacitor.isNativePlatform?.()) {
      return 'mobile';
    }
    if (typeof window !== 'undefined') {
      if (window.innerWidth <= 1024) return 'mobile';
      if (window.matchMedia?.('(hover: none) and (pointer: coarse)')?.matches) return 'mobile';
    }
  } catch (_) {}
  return 'web';
}

export function applyAppSurface() {
  if (typeof document === 'undefined') return getAppSurface();
  const surface = getAppSurface();
  document.documentElement.setAttribute('data-surface', surface);
  document.body?.setAttribute('data-surface', surface);
  return surface;
}

export function isWebSurface() {
  return getAppSurface() === 'web';
}
