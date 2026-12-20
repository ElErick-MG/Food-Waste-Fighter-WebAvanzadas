const DAY_MS = 86_400_000;

export const dateInput = (date: Date): string => date.toISOString().slice(0, 10);

export const displayDate = (date: Date): string => dateInput(date).split('-').reverse().join('/');

// SQL DATE values are civil dates, not instants in the server's timezone.
export function businessToday(
  timeZone = process.env.BUSINESS_TIMEZONE || 'America/Guayaquil',
  now = new Date(),
): Date {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const value = (type: string) => parts.find((part) => part.type === type)!.value;
  return new Date(`${value('year')}-${value('month')}-${value('day')}T00:00:00.000Z`);
}

export const addDays = (date: Date, days: number): Date => new Date(date.getTime() + days * DAY_MS);

export interface ExpirationInfo {
  code: 'expired' | 'critical' | 'warning' | 'normal';
  label: string;
  days: number;
}

export function computeExpiration(date: Date, today: Date): ExpirationInfo {
  const days = Math.round((date.getTime() - today.getTime()) / DAY_MS);
  if (days < 0) return { code: 'expired', label: 'Caducado', days };
  if (days <= 2) {
    return {
      code: 'critical',
      label: days === 0 ? 'Crítico: caduca hoy' : `Crítico: ${days} ${days === 1 ? 'día' : 'días'}`,
      days,
    };
  }
  if (days <= 5) return { code: 'warning', label: `Advertencia: ${days} días`, days };
  return { code: 'normal', label: 'Normal (6+ días)', days };
}

export function expirationWhere(status: string, today: Date): Record<string, unknown> {
  switch (status) {
    case 'expired':
      return { expiresDate: { lt: today } };
    case 'critical':
      return { expiresDate: { gte: today, lte: addDays(today, 2) } };
    case 'warning':
      return { expiresDate: { gte: addDays(today, 3), lte: addDays(today, 5) } };
    case 'soon':
      return { expiresDate: { gte: today, lte: addDays(today, 5) } };
    case 'normal':
      return { expiresDate: { gte: addDays(today, 6) } };
    default:
      return {};
  }
}
