// Formatting utilities

export const formatCurrency = (value: number | string | null | undefined): string => {
  const num = typeof value === 'string' ? parseFloat(value) : (value || 0);
  return `$${num.toFixed(2)}`;
};

export const formatNumber = (value: number | string | null | undefined): string => {
  const num = typeof value === 'string' ? parseInt(value) : (value || 0);
  return num.toLocaleString();
};

export const formatDate = (date: string | Date | null | undefined): string => {
  if (!date) return '-';
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toLocaleDateString();
};

export const formatShortDate = (date: string | Date | null | undefined): string => {
  if (!date) return '-';
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

