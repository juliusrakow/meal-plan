// Calendar dates are "YYYY-MM-DD" strings; arithmetic is done in UTC so DST cannot shift a day.
const parse = (d: string) => new Date(d + 'T00:00:00Z');
const format = (d: Date) => d.toISOString().slice(0, 10);

export const addDays = (d: string, n: number) => format(new Date(parse(d).getTime() + n * 86_400_000));
export const diffDays = (a: string, b: string) => Math.round((parse(a).getTime() - parse(b).getTime()) / 86_400_000);
export const weekday = (d: string) => parse(d).getUTCDay();
export const weekStart = (d: string, startDay: number) => addDays(d, -((weekday(d) - startDay + 7) % 7));
export const weekDates = (start: string) => Array.from({ length: 7 }, (_, i) => addDays(start, i));

export function today(now = new Date()): string {
  return format(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
}

export const label = (d: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(parse(d));
