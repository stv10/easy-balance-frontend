import React from 'react';
import { BarChart, Bar, Cell, ResponsiveContainer } from 'recharts';
import type { MonthlyTrend, TrendCategory } from '@/types/api';
import { Card, CardContent } from '@/components/ui/card';
import {
  CATEGORY_COLORS,
  CATEGORY_LABELS,
  OVER_BUDGET_COLOR,
  TREND_CATEGORIES,
  formatCurrency,
} from './category-colors';

interface CategoryTrendsGridProps {
  series: MonthlyTrend[];
  selectedCategory: TrendCategory | null;
  onSelectCategory: (category: TrendCategory) => void;
}

export const CategoryTrendsGrid: React.FC<CategoryTrendsGridProps> = ({
  series,
  selectedCategory,
  onSelectCategory,
}) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      {TREND_CATEGORIES.map((category) => {
        const totalSpent = series.reduce((sum, m) => sum + m.categories[category].spent, 0);
        const totalBudgeted = series.reduce((sum, m) => sum + m.categories[category].budgeted, 0);
        const isSelected = selectedCategory === category;
        const isOver = totalSpent > totalBudgeted;
        const data = series.map((m) => ({
          label: m.label,
          spent: m.categories[category].spent,
          over: m.categories[category].spent > m.categories[category].budgeted,
        }));

        return (
          <button
            key={category}
            type="button"
            onClick={() => onSelectCategory(category)}
            aria-pressed={isSelected}
            className="text-left cursor-pointer rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Card
              className={`border-border shadow-xs transition-colors h-full ${
                isSelected ? '' : 'hover:bg-muted/40'
              }`}
              style={isSelected ? { boxShadow: `0 0 0 2px ${CATEGORY_COLORS[category]}` } : undefined}
            >
              <CardContent className="p-4 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-sm font-bold">
                    <span
                      className="size-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: CATEGORY_COLORS[category] }}
                    />
                    {CATEGORY_LABELS[category]}
                  </span>
                  <span
                    className={`text-[11px] font-semibold ${isOver ? 'text-destructive' : 'text-muted-foreground'}`}
                  >
                    {formatCurrency(totalSpent)} / {formatCurrency(totalBudgeted)}
                  </span>
                </div>
                <div className="h-16 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data} margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
                      <Bar dataKey="spent" radius={[3, 3, 0, 0]} isAnimationActive={false}>
                        {data.map((entry, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={entry.over ? OVER_BUDGET_COLOR : CATEGORY_COLORS[category]}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </button>
        );
      })}
    </div>
  );
};
