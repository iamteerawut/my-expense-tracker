const TIME_ZONE = "Asia/Bangkok";

export function bangkokToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function bangkokMonth(now = new Date()): string {
  return bangkokToday(now).slice(0, 7);
}

export function bangkokNowIso(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}:${get("second")}+07:00`;
}

export function formatThaiDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  if (!year || !month || !day) return isoDate;
  const utc = new Date(Date.UTC(year, month - 1, day, 12));
  return new Intl.DateTimeFormat("th-TH", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(utc);
}

export function formatThaiMonth(yearMonth: string): string {
  const [year, month] = yearMonth.split("-").map(Number);
  if (!year || !month) return yearMonth;
  const utc = new Date(Date.UTC(year, month - 1, 1, 12));
  return new Intl.DateTimeFormat("th-TH", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(utc);
}

export function monthOptions(entries: { date: string }[], currentMonth: string): string[] {
  const months = new Set<string>([currentMonth]);
  for (const entry of entries) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) {
      months.add(entry.date.slice(0, 7));
    }
  }
  return [...months].sort((a, b) => b.localeCompare(a));
}
