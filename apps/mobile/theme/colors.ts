export const colors = {
  primary: '#7c3aed',
  primaryDark: '#6d28d9',
  primaryLight: '#8b5cf6',
  primaryBg: '#f5f0ff',

  textPrimary: '#0b0a0e',
  textSecondary: '#323136',
  textMuted: '#54525e',

  bgWhite: '#ffffff',
  bgLight: '#f9f8fc',
  bgCard: '#ffffff',

  borderColor: '#e8e4f0',

  success: '#22c55e',
  danger: '#ef4444',
  warning: '#f59e0b',

  // для аватарок (разные фиолетовые оттенки из макета)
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
    shadowOpacity: 0.35,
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