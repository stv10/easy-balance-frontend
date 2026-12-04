import React from 'react';
import type { MonthlyTrend, TrendCategory } from '@/types/api';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { formatCurrency } from './category-colors';
import { getMonthValues } from './trend-utils';

interface MonthlyTrendsTableProps {
  series: MonthlyTrend[];
  selectedCategory: TrendCategory | null;
}

export const MonthlyTrendsTable: React.FC<MonthlyTrendsTableProps> = ({ series, selectedCategory }) => {
  // Newest month first
  const rows = [...series].reverse();

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Mes</TableHead>
          <TableHead className="text-right">Presupuestado</TableHead>
          <TableHead className="text-right">Gastado</TableHead>
          <TableHead className="text-right">Diferencia</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((month) => {
          const { budgeted, spent } = getMonthValues(month, selectedCategory);
          const difference = budgeted - spent;
          return (
            <TableRow key={month.yearMonth}>
              <TableCell className="font-medium">
                <span className="flex items-center gap-2">
                  {month.label}
                  {!month.hasBudgetSnapshot && budgeted > 0 && (
                    <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-medium">
                      Global
                    </Badge>
                  )}
                </span>
              </TableCell>
              <TableCell className="text-right font-mono">{formatCurrency(budgeted)}</TableCell>
              <TableCell className="text-right font-mono">{formatCurrency(spent)}</TableCell>
              <TableCell
                className={`text-right font-mono font-semibold ${difference < 0 ? 'text-destructive' : ''}`}
              >
                {formatCurrency(difference)}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
};
