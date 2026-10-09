import { useEffect, useState } from 'react';

const DESKTOP_BREAKPOINT = 1024;
const STORAGE_KEY = 'layoutPreference';

export type LayoutMode = 'desktop' | 'mobile';
export type LayoutPreference = LayoutMode | 'auto';

function applyViewport(pref: LayoutPreference) {
  const meta = document.getElementById(
    'viewport-meta',
  ) as HTMLMetaElement | null;
  if (!meta) return;

  if (pref === 'desktop') {
    meta.setAttribute(
      'content',
      'width=1280, initial-scale=0.25, user-scalable=yes',
    );
  } else {
    meta.setAttribute(
      'content',
      'width=device-width, initial-scale=1.0, user-scalable=yes',
    );
  }
}

function detectDevice(): LayoutMode {
  // Если viewport уже "широкий" (1280 от desktop-pref) — это desktop
  const wideEnough = window.innerWidth >= DESKTOP_BREAKPOINT;
  const hasFinePointer = window.matchMedia('(pointer: fine)').matches;
  const hasHover = window.matchMedia('(hover: hover)').matches;

  const isTablet = /iPad|Android(?!.*Mobile)/i.test(navigator.userAgent);
  if (isTablet) return 'mobile';

  return wideEnough && (hasFinePointer || hasHover) ? 'desktop' : 'mobile';
}

function readPreference(): LayoutPreference {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw === 'desktop' || raw === 'mobile') return raw;
  return 'auto';
}

export function useIsDesktop(): {
  isDesktop: boolean;
  preference: LayoutPreference;
  setPreference: (p: LayoutPreference) => void;
} {
  const [preference, setPreferenceState] = useState<LayoutPreference>(
    readPreference,
  );
  const [detected, setDetected] = useState<LayoutMode>(detectDevice);

  // При смене preference — обновляем viewport
  useEffect(() => {
    applyViewport(preference);
    if (preference !== 'auto') {
      setDetected(preference);
    } else {
      setDetected(detectDevice());
    }
  }, [preference]);

  useEffect(() => {
    function onResize() {
      if (readPreference() === 'auto') {
        setDetected(detectDevice());
      }
    }
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  function setPreference(p: LayoutPreference) {
    if (p === 'auto') {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, p);
    }
    setPreferenceState(p);
  }

  const isDesktop =
    preference === 'auto' ? detected === 'desktop' : preference === 'desktop';

  return { isDesktop, preference, setPreference };
}