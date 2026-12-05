export const PUBLISHED_DATE_TIME_ZONE = "Asia/Shanghai";
export const PUBLISHED_DATE_UTC_OFFSET = "+08:00";

export type ParsedPublishedDate = {
  year: string;
  month: string;
  day: string;
  sortKey: string;
  dateLabel: string;
  iso: string;
  hasTime: boolean;
  hasExplicitTimeZone: boolean;
};

const datePattern =
  /^(\d{4})\s*(?:[-/.]|年)\s*(\d{1,2})\s*(?:[-/.]|月)\s*(\d{1,2})\s*(?:日)?(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?)?(?:\s*(Z|[+-]\d{2}:?\d{2}))?$/i;

const shanghaiDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: PUBLISHED_DATE_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function normalizeTimeZone(value?: string) {
  if (!value) return "";
  if (value.toUpperCase() === "Z") return "Z";

  const sign = value[0];
  const digits = value.slice(1).replace(":", "");
  return `${sign}${digits.slice(0, 2)}:${digits.slice(2)}`;
}

function validTimeZone(value: string) {
  if (!value || value === "Z") return true;
  const hours = Number(value.slice(1, 3));
  const minutes = Number(value.slice(4, 6));
  return hours <= 14 && minutes <= 59 && !(hours === 14 && minutes > 0);
}

function validCalendarDate(year: number, month: number, day: number) {
  if (year < 1000 || year > 9999 || month < 1 || month > 12) {
    return false;
  }

  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

function shanghaiParts(value: Date) {
  return Object.fromEntries(
    shanghaiDateFormatter
      .formatToParts(value)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value]),
  ) as { year: string; month: string; day: string };
}

/**
 * Parses source dates without relying on the browser/server host timezone.
 *
 * Date-only and wall-clock values without an offset are interpreted as
 * Asia/Shanghai calendar values. An explicit `Z` or numeric offset keeps its
 * instant and is displayed using the Asia/Shanghai calendar date.
 */
export function parsePublishedDate(
  value?: string | null,
): ParsedPublishedDate | null {
  const input = (value ?? "").normalize("NFKC").trim();
  if (!input) return null;

  const match = input.match(datePattern);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hasTime = match[4] != null;
  const hour = hasTime ? Number(match[4]) : 0;
  const minute = hasTime ? Number(match[5]) : 0;
  const second = hasTime ? Number(match[6] ?? 0) : 0;
  const millisecond = hasTime
    ? Number((match[7] ?? "").padEnd(3, "0") || 0)
    : 0;
  const explicitTimeZone = Boolean(match[8]);
  const timeZone = normalizeTimeZone(match[8]);

  if (
    !validCalendarDate(year, month, day) ||
    hour > 23 ||
    minute > 59 ||
    second > 59 ||
    !validTimeZone(timeZone)
  ) {
    return null;
  }

  const datePart = `${String(year).padStart(4, "0")}-${String(month).padStart(
    2,
    "0",
  )}-${String(day).padStart(2, "0")}`;
  const timePart = `${String(hour).padStart(2, "0")}:${String(
    minute,
  ).padStart(2, "0")}:${String(second).padStart(2, "0")}.${String(
    millisecond,
  ).padStart(3, "0")}`;
  const isoCandidate = `${datePart}T${timePart}${
    timeZone || PUBLISHED_DATE_UTC_OFFSET
  }`;
  const timestamp = Date.parse(isoCandidate);
  if (!Number.isFinite(timestamp)) return null;

  const instant = new Date(timestamp);
  const parts = shanghaiParts(instant);
  return {
    ...parts,
    sortKey: `${parts.year}${parts.month}${parts.day}`,
    dateLabel: `${parts.year}.${parts.month}.${parts.day}`,
    iso: instant.toISOString(),
    hasTime,
    hasExplicitTimeZone: explicitTimeZone,
  };
}
