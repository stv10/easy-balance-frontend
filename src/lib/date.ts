export const formatMonthDisplay = (date: Date): string => {
  let str = date.toLocaleDateString('es-ES', { month: 'short', year: 'numeric' });
  str = str.charAt(0).toUpperCase() + str.slice(1);
  return str.replace('.', '');
};

export const toYearMonthString = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
};

/** First and last day of the date's month as `YYYY-MM-DD` strings. */
export const getMonthDateRange = (date: Date): { from: string; to: string } => {
  const yearMonth = toYearMonthString(date);
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  return {
    from: `${yearMonth}-01`,
    to: `${yearMonth}-${String(lastDay).padStart(2, '0')}`,
  };
};
