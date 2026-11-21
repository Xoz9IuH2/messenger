import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { colors, darkColors, type ThemeColors } from './colors';

/**
 * Тема приложения: светлая, тёмная или «как в системе».
 *
 * Значение хранится в AsyncStorage и переживает перезапуск. Компоненты не
 * импортируют палитру напрямую — они берут её через `useThemeColors()` или
 * `useStyles()`, поэтому смена темы применяется мгновенно, без перезагрузки.
 */
export type ThemeMode = 'system' | 'light' | 'dark';
export type ColorScheme = 'light' | 'dark';

interface ThemeContextValue {
  colors: ThemeColors;
  /** Выбор пользователя: system | light | dark. */
  mode: ThemeMode;
  /** Итоговая схема после учёта системной. */
  scheme: ColorScheme;
  setMode: (mode: ThemeMode) => void;
  /** Переключает светлую/тёмную (для быстрой кнопки в шапке). */
  toggle: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const STORAGE_KEY = 'messenger.theme.mode';

function isMode(value: string | null): value is ThemeMode {
  return value === 'system' || value === 'light' || value === 'dark';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('system');

  useEffect(() => {
    let mounted = true;
    void AsyncStorage.getItem(STORAGE_KEY).then((value) => {
      if (mounted && isMode(value)) setModeState(value);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    void AsyncStorage.setItem(STORAGE_KEY, next);
  }, []);

  const scheme: ColorScheme =
    mode === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : mode;

  const value = useMemo<ThemeContextValue>(
    () => ({
      colors: scheme === 'dark' ? darkColors : colors,
      mode,
      scheme,
      setMode,
      toggle: () => setMode(scheme === 'dark' ? 'light' : 'dark'),
    }),
    [mode, scheme, setMode],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme нужно вызывать внутри <ThemeProvider>');
  }
  return ctx;
}

/** Актуальная палитра — перерисовывает компонент при смене темы. */
export function useThemeColors(): ThemeColors {
  return useTheme().colors;
}

/**
 * Собирает стили под текущую тему.
 *
 * `factory` должен быть объявлен на уровне модуля (стабильная ссылка), а внутри
 * компонента вызывается так: `const styles = useStyles(stylesFor);`
 */
export function useStyles<T>(factory: (colors: ThemeColors) => T): T {
  const themeColors = useThemeColors();
  return useMemo(() => factory(themeColors), [factory, themeColors]);
}
