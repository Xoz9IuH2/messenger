import { useCallback, useEffect, useMemo, useState } from 'react';
import { APPS, DEFAULT_ORDER, type AppId } from '../apps';

export type ThemeMode = 'light' | 'dark';

export interface HubSettings {
  order: AppId[];
  hidden: AppId[];
  theme: ThemeMode;
}

const STORAGE_KEY = 'aurora.hub.settings.v1';

const DEFAULT_SETTINGS: HubSettings = {
  order: [...DEFAULT_ORDER],
  hidden: [],
  theme: 'light',
};

function isAppId(value: unknown): value is AppId {
  return typeof value === 'string' && APPS.some((app) => app.id === value);
}

function normalize(raw: unknown): HubSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SETTINGS };
  const source = raw as Partial<HubSettings>;
  const order: AppId[] = [];
  if (Array.isArray(source.order)) {
    for (const id of source.order) {
      if (isAppId(id) && !order.includes(id)) order.push(id);
    }
  }
  for (const id of DEFAULT_ORDER) {
    if (!order.includes(id)) order.push(id);
  }
  const hidden = Array.isArray(source.hidden)
    ? source.hidden.filter(isAppId)
    : [];
  const visible = order.filter((id) => !hidden.includes(id));
  return {
    order,
    hidden: visible.length > 0 ? hidden : [],
    theme: source.theme === 'dark' ? 'dark' : 'light',
  };
}

function loadSettings(): HubSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return normalize(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function useHubSettings() {
  const [settings, setSettings] = useState<HubSettings>(loadSettings);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      /* localStorage может быть недоступен — приложение продолжает работать */
    }
    document.documentElement.dataset.theme = settings.theme;
  }, [settings]);

  const visibleApps = useMemo(
    () => settings.order.filter((id) => !settings.hidden.includes(id)),
    [settings],
  );

  const toggleApp = useCallback((id: AppId) => {
    setSettings((prev) => {
      const hidden = prev.hidden.includes(id)
        ? prev.hidden.filter((item) => item !== id)
        : [...prev.hidden, id];
      const visibleCount = prev.order.filter(
        (item) => !hidden.includes(item),
      ).length;
      if (visibleCount === 0) return prev;
      return { ...prev, hidden };
    });
  }, []);

  const moveApp = useCallback((id: AppId, direction: -1 | 1) => {
    setSettings((prev) => {
      const index = prev.order.indexOf(id);
      const nextIndex = index + direction;
      if (index < 0 || nextIndex < 0 || nextIndex >= prev.order.length) {
        return prev;
      }
      const order = [...prev.order];
      [order[index], order[nextIndex]] = [order[nextIndex], order[index]];
      return { ...prev, order };
    });
  }, []);

  const reset = useCallback(() => {
    setSettings({ ...DEFAULT_SETTINGS, order: [...DEFAULT_SETTINGS.order] });
  }, []);

  const setTheme = useCallback((theme: ThemeMode) => {
    setSettings((prev) => ({ ...prev, theme }));
  }, []);

  return {
    settings,
    visibleApps,
    toggleApp,
    moveApp,
    reset,
    setTheme,
  };
}
