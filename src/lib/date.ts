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
