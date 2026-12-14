import { useColorScheme } from 'react-native';
import { useAppSelector } from './store';

const light = {
  bg: '#f5f6fa',
  card: '#ffffff',
  text: '#0f172a',
  muted: '#64748b',
  border: '#e2e8f0',
  primary: '#4f46e5',
  onPrimary: '#ffffff',
  income: '#16a34a',
  expense: '#dc2626',
  warn: '#f59e0b',
  dark: false,
};

const dark: typeof light = {
  bg: '#0b1120',
  card: '#111827',
  text: '#e5e7eb',
  muted: '#94a3b8',
  border: '#1f2937',
  primary: '#6366f1',
  onPrimary: '#ffffff',
  income: '#22c55e',
  expense: '#f87171',
  warn: '#fbbf24',
  dark: true,
};

export type Theme = typeof light;

/** Theme follows the phone setting unless the user picked one in Settings. */
export function useTheme(): Theme {
  const system = useColorScheme();
  const pref = useAppSelector((s) => s.settings.theme);
  const mode = pref === 'system' ? system : pref;
  return mode === 'dark' ? dark : light;
}
