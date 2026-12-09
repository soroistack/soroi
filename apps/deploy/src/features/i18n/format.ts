import type { Locale } from "~/features/i18n/locales";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// Dates print in UTC, so the server render and hydration show the same text (AGENTS.md "Data flow").
// English uses British formats ("20 Nov 2026", 24-hour time): the product serves the EU.
function intlLocale(locale: Locale) {
  return locale === "en" ? "en-GB" : locale;
}

function create(appLocale: Locale) {
  const locale = intlLocale(appLocale);
  const euros = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "EUR",
  });
  const preciseEuros = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 5,
  });
  const dates = new Map<string, Intl.DateTimeFormat>();
  const dateFormat = (options: Intl.DateTimeFormatOptions) => {
    const id = JSON.stringify(options);
    let format = dates.get(id);
    if (!format) {
      format = new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...options });
      dates.set(id, format);
    }
    return format;
  };
  const numbers = new Map<string, Intl.NumberFormat>();
  const numberFormat = (options: Intl.NumberFormatOptions = {}) => {
    const id = JSON.stringify(options);
    let format = numbers.get(id);
    if (!format) {
      format = new Intl.NumberFormat(locale, options);
      numbers.set(id, format);
    }
    return format;
  };
  const relative = new Intl.RelativeTimeFormat(locale, {
    numeric: "always",
    style: "short",
  });
  const lists = new Intl.ListFormat(locale, { type: "conjunction" });

  return {
    locale: appLocale,
    // Money is stored in cents. Prices are always in euros.
    money: (cents: number) => euros.format(cents / 100),
    // Hourly prices are below a cent, so they keep up to 5 decimals.
    hourlyMoney: (millicents: number) =>
      preciseEuros.format(millicents / 100_000),
    // "€0.0082/h". The hour symbol is the same in every language here.
    perHour: (millicents: number) =>
      `${preciseEuros.format(millicents / 100_000)}/h`,
    number: (value: number, options?: Intl.NumberFormatOptions) =>
      numberFormat(options).format(value),
    percent: (ratio: number, maximumFractionDigits = 0) =>
      numberFormat({ style: "percent", maximumFractionDigits }).format(ratio),
    date: (
      value: Date | string | number,
      options: Intl.DateTimeFormatOptions = { dateStyle: "medium" },
    ) => dateFormat(options).format(new Date(value)),
    dateTime: (value: Date | string | number) =>
      dateFormat({ dateStyle: "medium", timeStyle: "short" }).format(
        new Date(value),
      ),
    // "9 Dec 2026, 14:05 UTC". UTC is written the same in every language here.
    utc: (value: Date | string | number) =>
      `${dateFormat({ dateStyle: "medium", timeStyle: "short" }).format(new Date(value))} UTC`,
    // "28 Oct, 14:05 UTC": a moment in the last weeks, without the year.
    moment: (value: Date | string | number) =>
      `${dateFormat({ month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(value))} UTC`,
    day: (value: Date | string | number) =>
      dateFormat({ month: "short", day: "numeric" }).format(new Date(value)),
    time: (value: Date | string | number) =>
      dateFormat({
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).format(new Date(value)),
    // "2 h ago". Future times count as now, so clock skew never shows "in 3 s".
    ago: (at: Date | string | number, now: Date | number) => {
      const elapsed = Math.max(
        0,
        new Date(now).getTime() - new Date(at).getTime(),
      );
      if (elapsed < MINUTE) return relative.format(0, "second");
      if (elapsed < HOUR)
        return relative.format(-Math.floor(elapsed / MINUTE), "minute");
      if (elapsed < DAY)
        return relative.format(-Math.floor(elapsed / HOUR), "hour");
      return relative.format(-Math.floor(elapsed / DAY), "day");
    },
    // "in 3 days" for times ahead.
    inTime: (at: Date | string | number, now: Date | number) => {
      const ahead = Math.max(
        0,
        new Date(at).getTime() - new Date(now).getTime(),
      );
      if (ahead < HOUR)
        return relative.format(Math.ceil(ahead / MINUTE), "minute");
      if (ahead < DAY) return relative.format(Math.ceil(ahead / HOUR), "hour");
      return relative.format(Math.ceil(ahead / DAY), "day");
    },
    list: (items: string[]) => lists.format(items),
    region: (code: string) => regionName(appLocale, code),
  };
}

export type Format = ReturnType<typeof create>;

const cache = new Map<Locale, Format>();

export function createFormat(locale: Locale): Format {
  let format = cache.get(locale);
  if (!format) {
    format = create(locale);
    cache.set(locale, format);
  }
  return format;
}

const regionNames = new Map<Locale, Intl.DisplayNames>();

function regionName(locale: Locale, code: string) {
  let names = regionNames.get(locale);
  if (!names) {
    names = new Intl.DisplayNames([locale], { type: "region" });
    regionNames.set(locale, names);
  }
  return names.of(code) ?? code;
}
