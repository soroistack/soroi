import { TRPCError } from "@trpc/server";
import { localDate } from "~/features/clock/zone";
import { isAdminRole } from "~/features/members/roles";
import { resolveTimeZone } from "~/features/people/server/service";
import { timeZoneFromCookie } from "~/features/people/time-zone-cookie";
import {
  linesCsv,
  reportFileName,
  summaryCsv,
} from "~/features/report/report-csv";
import { validateReportSearch } from "~/features/report/report-search";
import { reportPdf } from "~/features/report/server/report-pdf";
import { hoursReport } from "~/features/report/server/service";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";

const FORMATS = {
  csv: "text/csv; charset=utf-8",
  lines: "text/csv; charset=utf-8",
  pdf: "application/pdf",
} as const;

// GET /api/export?client=&from=&to=&format=csv|lines|pdf. Signed-in admins only.
export async function handleExport(request: Request) {
  const user = await auth.user();
  const current = user ? await auth.workspaces.current() : null;
  if (!user || !current || !isAdminRole(current.role)) {
    return new Response("Not allowed.", { status: 403 });
  }
  const url = new URL(request.url);
  const params = Object.fromEntries(url.searchParams);
  const search = validateReportSearch(params);
  const format = params.format as keyof typeof FORMATS;
  if (!search.from || !search.to || !search.client || !FORMATS[format]) {
    return new Response("Give client, from, to and format.", { status: 400 });
  }
  const actor = {
    userId: user.id,
    workspaceId: current.workspace.id,
    isAdmin: true,
    timeZone: await resolveTimeZone(
      db,
      user.id,
      timeZoneFromCookie(request.headers.get("cookie")),
    ),
  };
  try {
    const report = await hoursReport(db, actor, {
      client: search.client,
      from: search.from,
      to: search.to,
    });
    const body =
      format === "pdf"
        ? new Blob([
            new Uint8Array(
              await reportPdf(report, {
                workspace: current.workspace.name,
                preparedOn: localDate(new Date(), actor.timeZone),
              }),
            ),
          ])
        : format === "lines"
          ? linesCsv(report)
          : summaryCsv(report);
    const name = reportFileName(
      report,
      format === "pdf" ? "pdf" : "csv",
    ).replace(/\.csv$/, format === "lines" ? "-entries.csv" : ".csv");
    return new Response(body, {
      headers: {
        "content-type": FORMATS[format],
        "content-disposition": `attachment; filename="${name}"`,
        "cache-control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof TRPCError && error.code !== "INTERNAL_SERVER_ERROR") {
      return new Response(error.message, { status: 400 });
    }
    throw error;
  }
}
