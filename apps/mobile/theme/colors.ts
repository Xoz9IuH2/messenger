/**
 * Палитра мобильного приложения.
 *
 * `colors` — светлая тема (совпадает с web по значениям). `darkColors` — тёмная,
 * повторяет переменные `html[data-theme='dark']` из веба, чтобы обе платформы
 * выглядели одинаково. Компоненты не берут эти константы напрямую — они
 * получают актуальную палитру через `useThemeColors()` / `useStyles()` из
 * `theme/theme.tsx`, поэтому переключение темы применяется сразу.
 */
export interface ThemeColors {
  primary: string;
  primaryHover: string;
  primaryLight: string;
  primaryBg: string;

  textPrimary: string;
  textSecondary: string;
  textMuted: string;

  bgWhite: string;
  bgLight: string;
  bgGray: string;
  bgCard: string;

  borderColor: string;
  borderLight: string;

  success: string;
  danger: string;
  warning: string;

  avatar1: string;
  avatar2: string;
  avatar3: string;
  avatar4: string;
}

export const colors: ThemeColors = {
  // Основная палитра (совпадает с web --primary)
  primary: '#7c3aed',
  primaryHover: '#6d28d9',
  primaryLight: '#8b5cf6',
  primaryBg: '#f3e8ff', // --primary-light в вебе

  // Текст (совпадает с web --text, --muted)
  textPrimary: '#1a1625', // --text
  textSecondary: '#323136',
  textMuted: '#8a8a99', // --muted

  // Фоны (совпадает с web --bg, --bg-soft)
  bgWhite: '#ffffff', // --bg, --panel
  bgLight: '#faf9ff', // --bg-soft
  bgGray: '#f9fafb', // --bg-gray
  bgCard: '#ffffff',

  // Границы (совпадает с web --line, --border)
  borderColor: '#e8e5f3', // --line
  borderLight: '#e5e7eb', // --border

  // Семантика (совпадает с web --danger, --up, --down)
  success: '#16a34a', // --up
  danger: '#dc2626', // --danger
  warning: '#f59e0b',

  // Аватары (те же оттенки фиолетового, что в web)
  avatar1: '#7c3aed',
  avatar2: '#8b5cf6',
  avatar3: '#6d28d9',
  avatar4: '#a78bfa',
};

export const darkColors: ThemeColors = {
  primary: '#8b5cf6',
  primaryHover: '#7c3aed',
  primaryLight: '#a78bfa',
  primaryBg: '#2a1f4a',

  textPrimary: '#f0ecfa',
  textSecondary: '#c9c3e0',
  textMuted: '#9b95b8',

  bgWhite: '#1c1533',
  bgLight: '#16102a',
  bgGray: '#1a1330',
  bgCard: '#241a3d',

  borderColor: '#2a2044',
  borderLight: '#2a2044',

  success: '#22c55e',
  danger: '#ef4444',
  warning: '#f59e0b',

  avatar1: '#7c3aed',
  avatar2: '#8b5cf6',
  avatar3: '#6d28d9',
  avatar4: '#a78bfa',
};

export const gradients = {
  primary: ['#7c3aed', '#6d28d9'] as const,
  wallet: ['#8b5cf6', '#6d28d9'] as const,
};

export const shadows = {
  primary: {
    shadowColor: colors.primary,
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  card: {
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
};
