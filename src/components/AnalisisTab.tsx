import React, { useState, useEffect } from 'react';
import { useApi } from '@/context/useApi';
import type { MonthlyTrendsResponse, TrendCategory } from '@/types/api';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { BarChart3, ListOrdered } from 'lucide-react';
import { toast } from 'sonner';
import { MonthlyTrendsChart } from './analisis/MonthlyTrendsChart';
import { CategoryTrendsGrid } from './analisis/CategoryTrendsGrid';
import { MonthlyTrendsTable } from './analisis/MonthlyTrendsTable';
import { CATEGORY_LABELS, TREND_CATEGORIES, formatCurrency } from './analisis/category-colors';
import { getMonthValues } from './analisis/trend-utils';

type RangeMonths = 6 | 12;

const RANGE_OPTIONS: RangeMonths[] = [6, 12];

export const AnalisisTab: React.FC = () => {
  const { getMonthlyTrends, expenseVersion } = useApi();

  const [months, setMonths] = useState<RangeMonths>(6);
  const [selectedCategory, setSelectedCategory] = useState<TrendCategory | null>(null);

  // Each result remembers the request it answers; loading is derived from a key mismatch
  // instead of being set synchronously inside the effect.
  const requestKey = `${months}#${expenseVersion}`;
  const [result, setResult] = useState<{ key: string; data: MonthlyTrendsResponse | null }>({
    key: '',
    data: null,
  });
  const trends = result.data;
  const isLoading = result.key !== requestKey;

  useEffect(() => {
    let ignore = false;
    getMonthlyTrends(months)
      .then((data) => {
        if (!ignore) setResult({ key: requestKey, data });
      })
      .catch((err) => {
        if (ignore) return;
        console.error('Error loading monthly trends:', err);
        toast.error('Error al cargar el análisis mensual');
        setResult({ key: requestKey, data: null });
      });
    return () => {
      ignore = true;
    };
  }, [getMonthlyTrends, months, requestKey]);

  const handleSelectCategory = (category: TrendCategory) => {
    setSelectedCategory((prev) => (prev === category ? null : category));
  };

  const series = trends?.series ?? [];
  // Months with neither budget nor spending would distort averages and compliance
  const activeMonths = series
    .map((m) => ({ month: m, ...getMonthValues(m, selectedCategory) }))
    .filter((m) => m.budgeted > 0 || m.spent > 0);
  const budgetedMonths = activeMonths.filter((m) => m.budgeted > 0);

  const avgSpent = activeMonths.length
    ? activeMonths.reduce((sum, m) => sum + m.spent, 0) / activeMonths.length
    : 0;
  const avgBudgeted = activeMonths.length
    ? activeMonths.reduce((sum, m) => sum + m.budgeted, 0) / activeMonths.length
    : 0;
  const compliance = budgetedMonths.length
    ? Math.round((budgetedMonths.filter((m) => m.spent <= m.budgeted).length / budgetedMonths.length) * 100)
    : 0;
  const cumulativeDeviation = activeMonths.reduce((sum, m) => sum + (m.budgeted - m.spent), 0);
  const topMonth = activeMonths.reduce<(typeof activeMonths)[number] | null>(
    (top, m) => (top === null || m.spent > top.spent ? m : top),
    null,
  );

  const scopeLabel = selectedCategory ? CATEGORY_LABELS[selectedCategory] : 'Todas';
  const hasData = activeMonths.length > 0;

  const kpis = [
    {
      label: 'Promedio mensual',
      value: formatCurrency(avgSpent),
      hint: `Presupuestado: ${formatCurrency(avgBudgeted)}`,
      alert: avgSpent > avgBudgeted,
    },
    {
      label: 'Cumplimiento',
      value: `${compliance}%`,
      hint: `${budgetedMonths.length} ${budgetedMonths.length === 1 ? 'mes con presupuesto' : 'meses con presupuesto'}`,
      alert: false,
    },
    {
      label: 'Desvío acumulado',
      value: formatCurrency(cumulativeDeviation),
      hint: cumulativeDeviation >= 0 ? 'Por debajo del presupuesto' : 'Por encima del presupuesto',
      alert: cumulativeDeviation < 0,
    },
    {
      label: 'Mes de mayor gasto',
      value: topMonth ? topMonth.month.label : '-',
      hint: topMonth ? formatCurrency(topMonth.spent) : 'Sin datos',
      alert: false,
    },
  ];

  return (
    <div className="flex flex-col gap-5 h-full min-h-0 overflow-y-auto pr-1 pb-4">
      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-1.5" role="group" aria-label="Rango de meses">
          {RANGE_OPTIONS.map((option) => (
            <Button
              key={option}
              size="sm"
              variant={months === option ? 'default' : 'outline'}
              onClick={() => setMonths(option)}
              aria-pressed={months === option}
              className="cursor-pointer text-xs"
            >
              {option} meses
            </Button>
          ))}
        </div>
        <div className="flex items-center gap-1.5" role="group" aria-label="Categoría">
          <Button
            size="sm"
            variant={selectedCategory === null ? 'default' : 'outline'}
            onClick={() => setSelectedCategory(null)}
            aria-pressed={selectedCategory === null}
            className="cursor-pointer text-xs"
          >
            Todas
          </Button>
          {TREND_CATEGORIES.map((category) => (
            <Button
              key={category}
              size="sm"
              variant={selectedCategory === category ? 'default' : 'outline'}
              onClick={() => setSelectedCategory(category)}
              aria-pressed={selectedCategory === category}
              className="cursor-pointer text-xs"
            >
              {CATEGORY_LABELS[category]}
            </Button>
          ))}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 shrink-0">
        {kpis.map((kpi) => (
          <Card key={kpi.label} className="border-border shadow-xs">
            <CardContent className="p-4 flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                {kpi.label}
              </span>
              {isLoading ? (
                <Skeleton className="h-7 w-28 mt-0.5" />
              ) : (
                <span
                  className={`text-xl font-extrabold tracking-tight font-mono ${kpi.alert ? 'text-destructive' : 'text-foreground'}`}
                >
                  {kpi.value}
                </span>
              )}
              {isLoading ? (
                <Skeleton className="h-3 w-24" />
              ) : (
                <span className="text-[11px] text-muted-foreground">{kpi.hint}</span>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Trend chart */}
      <Card className="border-border shadow-xs shrink-0">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-bold flex items-center gap-2">
            <BarChart3 className="size-4 text-primary" />
            Gastado vs. Presupuestado - {scopeLabel}
          </CardTitle>
          <CardDescription className="text-xs text-muted-foreground">
            Últimos {months} meses
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-2 pb-4">
          {isLoading ? (
            <Skeleton className="w-full h-56 sm:h-64 md:h-72 rounded-xl" />
          ) : !hasData ? (
            <div className="w-full h-40 flex items-center justify-center text-sm text-muted-foreground">
              Todavía no hay datos para mostrar en este período.
            </div>
          ) : (
            <MonthlyTrendsChart series={series} selectedCategory={selectedCategory} />
          )}
        </CardContent>
      </Card>

      {/* Category cards */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 shrink-0">
          {[...Array(3)].map((_, i) => (
            <Skeleton key={i} className="h-28 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        hasData && (
          <CategoryTrendsGrid
            series={series}
            selectedCategory={selectedCategory}
            onSelectCategory={handleSelectCategory}
          />
        )
      )}

      {/* Monthly table */}
      <Card className="border-border shadow-xs shrink-0">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-bold flex items-center gap-2">
            <ListOrdered className="size-4 text-primary" />
            Detalle mensual
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-1">
          {isLoading ? (
            <div className="flex flex-col gap-2">
              {[...Array(4)].map((_, i) => (
                <Skeleton key={i} className="h-9 w-full" />
              ))}
            </div>
          ) : (
            hasData && <MonthlyTrendsTable series={series} selectedCategory={selectedCategory} />
          )}
        </CardContent>
      </Card>
    </div>
  );
};
