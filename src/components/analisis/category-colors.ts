import type { TrendCategory } from '@/types/api';

export const TREND_CATEGORIES: TrendCategory[] = ['VIDA', 'OCIO', 'INVERSION'];

export const CATEGORY_COLORS: Record<TrendCategory, string> = {
  VIDA: '#10b981',
  OCIO: '#f59e0b',
  INVERSION: '#6366f1',
};

export const CATEGORY_LABELS: Record<TrendCategory, string> = {
  VIDA: 'Vida',
  OCIO: 'Ocio',
  INVERSION: 'Inversión',
};

export const BUDGET_COLOR = '#64748b';
export const OVER_BUDGET_COLOR = 'var(--destructive)';

export const formatCurrency = (val: number) => {
  return `$${Math.round(val).toLocaleString('es-AR')}`;
};
