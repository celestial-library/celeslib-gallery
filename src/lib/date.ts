/**
 * Format relative time ago helper.
 * Aturan format:
 * - < 1 jam: "Baru saja"
 * - 1~24 jam: "X jam"
 * - 1~30 hari: "X hari"
 * - 1~12 bulan: "X bulan"
 * - > 12 bulan: "X tahun"
 * (Tidak menggunakan unit minggu)
 */
export function timeAgo(dateStr?: string | null): string {
  if (!dateStr) return '';
  const now = new Date();
  const date = new Date(dateStr);
  const diffMs = now.getTime() - date.getTime();
  if (isNaN(diffMs) || diffMs < 0) return 'Baru saja';

  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffHours / 24);
  const diffMonths = Math.floor(diffDays / 30);
  const diffYears = Math.floor(diffDays / 365);

  if (diffHours < 1) {
    return 'Baru saja';
  }
  if (diffHours < 24) {
    return `${diffHours} jam`;
  }
  if (diffDays <= 30) {
    return `${diffDays} hari`;
  }
  if (diffMonths <= 12) {
    return `${diffMonths} bulan`;
  }
  return `${diffYears || 1} tahun`;
}
