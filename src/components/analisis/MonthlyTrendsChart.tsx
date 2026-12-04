import React from 'react';
import {
  ComposedChart,
  BarChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  CartesianGrid,
  Legend,
} from 'recharts';
import type { MonthlyTrend, TrendCategory } from '@/types/api';
import {
  BUDGET_COLOR,
  CATEGORY_COLORS,
  CATEGORY_LABELS,
  OVER_BUDGET_COLOR,
  TREND_CATEGORIES,
  formatCurrency,
} from './category-colors';

interface MonthlyTrendsChartProps {
  series: MonthlyTrend[];
  selectedCategory: TrendCategory | null;
  className?: string;
}

interface TooltipRow {
  name: string;
  value: number;
  color: string;
}

interface ChartTooltipProps {
  active?: boolean;
  label: string;
  hasBudgetSnapshot: boolean;
  rows: TooltipRow[];
}

const ChartTooltip: React.FC<ChartTooltipProps> = ({ active, label, hasBudgetSnapshot, rows }) => {
  if (!active) return null;
  return (
    <div className="bg-popover border border-border shadow-md rounded-lg p-2 text-xs min-w-40">
      <div className="flex items-center justify-between gap-3 mb-1">
        <span className="font-semibold text-foreground">{label}</span>
        {!hasBudgetSnapshot && (
          <span className="bg-muted text-muted-foreground text-[10px] font-semibold px-1.5 py-0.5 rounded-full">
            Presupuesto global
          </span>
        )}
      </div>
      {rows.map((row) => (
        <div key={row.name} className="text-muted-foreground flex justify-between gap-3">
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full shrink-0" style={{ backgroundColor: row.color }} />
            {row.name}:
          </span>
          <span className="font-bold text-foreground font-mono">{formatCurrency(row.value)}</span>
        </div>
      ))}
    </div>
  );
};

const axisProps = {
  xAxis: {
    tickLine: false,
    axisLine: false,
    tick: { fontSize: 11, fill: 'var(--muted-foreground)' },
  },
  yAxis: {
    tickLine: false,
    axisLine: false,
    tick: { fontSize: 10, fill: 'var(--muted-foreground)' },
    tickFormatter: (val: number) => `$${val >= 1000 ? `${Math.round(val / 1000)}k` : val}`,
  },
};

const chartMargin = { top: 12, right: 12, left: -14, bottom: 4 };

export const MonthlyTrendsChart: React.FC<MonthlyTrendsChartProps> = ({
  series,
  selectedCategory,
  className,
}) => {
  if (selectedCategory) {
    const data = series.map((m) => ({
      label: m.label,
      hasBudgetSnapshot: m.hasBudgetSnapshot,
      budgeted: m.categories[selectedCategory].budgeted,
      spent: m.categories[selectedCategory].spent,
    }));

    return (
      <div className={`w-full h-56 sm:h-64 md:h-72 ${className || ''}`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={chartMargin}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.15} />
            <XAxis dataKey="label" {...axisProps.xAxis} />
            <YAxis {...axisProps.yAxis} />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload || !payload.length) return null;
                const item = payload[0].payload as (typeof data)[number];
                return (
                  <ChartTooltip
                    active={active}
                    label={item.label}
                    hasBudgetSnapshot={item.hasBudgetSnapshot}
                    rows={[
                      { name: 'Presupuestado', value: item.budgeted, color: BUDGET_COLOR },
                      {
                        name: 'Gastado',
                        value: item.spent,
                        color: item.spent > item.budgeted ? OVER_BUDGET_COLOR : CATEGORY_COLORS[selectedCategory],
                      },
                    ]}
                  />
                );
              }}
            />
            <Legend
              iconType="circle"
              iconSize={8}
              wrapperStyle={{ fontSize: 11, color: 'var(--muted-foreground)' }}
            />
            <Bar dataKey="budgeted" name="Presupuestado" fill={BUDGET_COLOR} fillOpacity={0.45} radius={[5, 5, 0, 0]} maxBarSize={36} />
            <Bar dataKey="spent" name="Gastado" radius={[5, 5, 0, 0]} maxBarSize={36}>
              {data.map((entry, index) => (
                <Cell
                  key={`cell-${index}`}
                  fill={entry.spent > entry.budgeted ? OVER_BUDGET_COLOR : CATEGORY_COLORS[selectedCategory]}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }

  const data = series.map((m) => ({
    label: m.label,
    hasBudgetSnapshot: m.hasBudgetSnapshot,
    totalBudget: m.totalBudget,
    VIDA: m.categories.VIDA.spent,
    OCIO: m.categories.OCIO.spent,
    INVERSION: m.categories.INVERSION.spent,
  }));

  return (
    <div className={`w-full h-56 sm:h-64 md:h-72 ${className || ''}`}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={chartMargin}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.15} />
          <XAxis dataKey="label" {...axisProps.xAxis} />
          <YAxis {...axisProps.yAxis} />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload || !payload.length) return null;
              const item = payload[0].payload as (typeof data)[number];
              return (
                <ChartTooltip
                  active={active}
                  label={item.label}
                  hasBudgetSnapshot={item.hasBudgetSnapshot}
                  rows={[
                    ...TREND_CATEGORIES.map((c) => ({
                      name: CATEGORY_LABELS[c],
                      value: item[c],
                      color: CATEGORY_COLORS[c],
                    })),
                    { name: 'Presupuestado', value: item.totalBudget, color: BUDGET_COLOR },
                  ]}
                />
              );
            }}
          />
          <Legend
            iconType="circle"
            iconSize={8}
            wrapperStyle={{ fontSize: 11, color: 'var(--muted-foreground)' }}
          />
          {TREND_CATEGORIES.map((c, i) => (
            <Bar
              key={c}
              dataKey={c}
              name={CATEGORY_LABELS[c]}
              stackId="spent"
              fill={CATEGORY_COLORS[c]}
              maxBarSize={48}
              radius={i === TREND_CATEGORIES.length - 1 ? [5, 5, 0, 0] : 0}
            />
          ))}
          <Line
            type="monotone"
            dataKey="totalBudget"
            name="Presupuestado"
            stroke={BUDGET_COLOR}
            strokeWidth={2}
            strokeDasharray="5 4"
            dot={{ r: 3, fill: BUDGET_COLOR }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
};
