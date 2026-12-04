import { sql } from "drizzle-orm";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { holidaysBetween } from "~/features/holidays/server/holidays";
import { db, pool } from "~/platform/db";

// "XT" is no real country, so the test owns its rows.
const COUNTRY = "XT";

const answer = (rows: object[]) =>
  vi.fn(
    async (_url: string) => new Response(JSON.stringify(rows), { status: 200 }),
  );

afterEach(() => vi.unstubAllGlobals());

afterAll(async () => {
  await db.execute(
    sql`delete from calendar.holiday where country = ${COUNTRY}`,
  );
  await db.execute(
    sql`delete from calendar.holiday_year where country = ${COUNTRY}`,
  );
  await pool.end();
});

describe("holidaysBetween", () => {
  it("keeps only nationwide public days and fetches a year once", async () => {
    const fetch = answer([
      {
        date: "2026-12-24",
        name: "Christmas Eve",
        localName: "jõululaupäev",
        global: true,
        types: ["Public"],
      },
      {
        date: "2026-12-26",
        name: "Regional day",
        localName: "x",
        global: false,
        types: ["Public"],
      },
      {
        date: "2026-12-27",
        name: "Bank day",
        localName: "y",
        global: true,
        types: ["Bank"],
      },
    ]);
    vi.stubGlobal("fetch", fetch);
    const days = await holidaysBetween(db, COUNTRY, "2026-12-21", "2026-12-28");
    expect(days).toEqual([
      { date: "2026-12-24", name: "Christmas Eve", localName: "jõululaupäev" },
    ]);
    await holidaysBetween(db, COUNTRY, "2026-12-01", "2026-12-31");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("asks for both years when the days cross New Year", async () => {
    const fetch = answer([]);
    vi.stubGlobal("fetch", fetch);
    await holidaysBetween(db, COUNTRY, "2027-12-28", "2028-01-04");
    expect(fetch.mock.calls.map((call) => String(call[0]))).toEqual([
      "https://date.nager.at/api/v3/PublicHolidays/2027/XT",
      "https://date.nager.at/api/v3/PublicHolidays/2028/XT",
    ]);
  });

  it("keeps the stored days when the service does not answer", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline");
      }),
    );
    await db.execute(
      sql`update calendar.holiday_year set fetched_at = now() - interval '60 days' where country = ${COUNTRY}`,
    );
    const days = await holidaysBetween(db, COUNTRY, "2026-12-21", "2026-12-28");
    expect(days.map((day) => day.name)).toEqual(["Christmas Eve"]);
  });
});
