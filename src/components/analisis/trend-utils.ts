import type { MonthlyTrend, TrendCategory } from '@/types/api';

/** Budgeted and spent amounts of a month, for one category or for all of them (null). */
export const getMonthValues = (month: MonthlyTrend, category: TrendCategory | null) => {
  if (category) {
    const c = month.categories[category];
    return { budgeted: c.budgeted, spent: c.spent };
  }
  return { budgeted: month.totalBudget, spent: month.totalSpent };
};
