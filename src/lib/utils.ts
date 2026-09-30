export function formatCompactNumber(num: number | undefined | null): string {
  if (num == null) return '0';
  return Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: 1
  }).format(num);
}
