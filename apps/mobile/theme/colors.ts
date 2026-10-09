export const colors = {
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