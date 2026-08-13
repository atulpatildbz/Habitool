import { endOfWeek, format, parse, startOfWeek } from 'date-fns';

export function localDateFromTimestamp(timestamp = Date.now()): string {
  return format(new Date(timestamp), 'yyyy-MM-dd');
}

export function parseLocalDate(value: string): Date {
  return parse(value, 'yyyy-MM-dd', new Date());
}

export function localWeekRange(localDate: string): { from: string; to: string } {
  const date = parseLocalDate(localDate);
  return {
    from: format(startOfWeek(date, { weekStartsOn: 1 }), 'yyyy-MM-dd'),
    to: format(endOfWeek(date, { weekStartsOn: 1 }), 'yyyy-MM-dd'),
  };
}
