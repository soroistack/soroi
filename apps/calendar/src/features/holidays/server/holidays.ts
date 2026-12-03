import type { Holiday, HolidayCountry } from "~/features/holidays/holiday";
import type { DayKey } from "~/features/views/days";
import type { DbOrTx } from "~/platform/db";
import { and, asc, eq, gte, like, lt } from "drizzle-orm";
import { holiday, holidayYear } from "~/features/holidays/server/schema";
import { addDays } from "~/features/views/days";

// Nager.Date is a free public API without a key. See https://date.nager.at.
const API = "https://date.nager.at/api/v3";
const REFRESH_MS = 30 * 86_400_000;
const TIMEOUT_MS = 5000;

type ApiHoliday = {
  date: string;
  name: string;
  localName: string;
  global: boolean;
  types: string[];
};

// Null when the API cannot answer. The caller then keeps what it has.
async function fetchYear(country: string, year: number) {
  try {
    const response = await fetch(`${API}/PublicHolidays/${year}/${country}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status === 204) return [];
    if (!response.ok) return null;
    const rows = (await response.json()) as ApiHoliday[];
    // Only days off for the whole country. Regional days would show for everyone.
    return rows
      .filter((row) => row.global && row.types.includes("Public"))
      .map((row) => ({
        date: row.date,
        name: row.name,
        localName: row.localName,
      }));
  } catch {
    return null;
  }
}

async function ensureYear(db: DbOrTx, country: string, year: number) {
  const [known] = await db
    .select({ fetchedAt: holidayYear.fetchedAt })
    .from(holidayYear)
    .where(and(eq(holidayYear.country, country), eq(holidayYear.year, year)));
  if (known && Date.now() - known.fetchedAt.getTime() < REFRESH_MS) return;
  const rows = await fetchYear(country, year);
  if (!rows) return;
  await db.transaction(async (tx) => {
    await tx
      .delete(holiday)
      .where(
        and(eq(holiday.country, country), like(holiday.date, `${year}-%`)),
      );
    if (rows.length > 0) {
      await tx
        .insert(holiday)
        .values(rows.map((row) => ({ ...row, country })))
        .onConflictDoNothing();
    }
    await tx
      .insert(holidayYear)
      .values({ country, year, fetchedAt: new Date() })
      .onConflictDoUpdate({
        target: [holidayYear.country, holidayYear.year],
        set: { fetchedAt: new Date() },
      });
  });
}

// The public holidays of a country in the days [start, end).
export async function holidaysBetween(
  db: DbOrTx,
  country: string,
  start: DayKey,
  end: DayKey,
): Promise<Holiday[]> {
  const first = Number(start.slice(0, 4));
  const last = Number(addDays(end, -1).slice(0, 4));
  for (let year = first; year <= last; year++) {
    await ensureYear(db, country, year);
  }
  return db
    .select({
      date: holiday.date,
      name: holiday.name,
      localName: holiday.localName,
    })
    .from(holiday)
    .where(
      and(
        eq(holiday.country, country),
        gte(holiday.date, start),
        lt(holiday.date, end),
      ),
    )
    .orderBy(asc(holiday.date), asc(holiday.name));
}

let countries: { at: number; list: HolidayCountry[] } | null = null;

// The countries Nager.Date knows. Kept in memory for a day; an old list is better than none.
export async function holidayCountries(): Promise<HolidayCountry[]> {
  if (countries && Date.now() - countries.at < 86_400_000)
    return countries.list;
  try {
    const response = await fetch(`${API}/AvailableCountries`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return countries?.list ?? [];
    const rows = (await response.json()) as {
      countryCode: string;
      name: string;
    }[];
    const list = rows
      .map((row) => ({ code: row.countryCode, name: row.name }))
      .sort((a, b) => a.name.localeCompare(b.name));
    countries = { at: Date.now(), list };
    return list;
  } catch {
    return countries?.list ?? [];
  }
}

const regionNames = new Intl.DisplayNames(["en"], { type: "region" });

// Named on the server, so the sidebar renders the same text on the server and in the browser.
export function countryName(code: string) {
  return regionNames.of(code) ?? code;
}
