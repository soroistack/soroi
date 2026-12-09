import type { TestRestoreRow } from "~/features/databases/database-types";
import { useSuspenseQuery } from "@tanstack/react-query";
import { CircleCheck, CircleX, Clock } from "lucide-react";
import { useNow } from "~/features/databases/components/use-now";
import type { Format } from "~/features/i18n/format";
import type { MessageKey } from "~/features/i18n/messages";
import type { Translate } from "~/features/i18n/translator";
import { useFormat, useT } from "~/features/i18n/use-t";
import { useTRPC } from "~/platform/trpc-client";
import { Card } from "~/ui/Card";


const STATUS_WORDS: Record<TestRestoreRow["status"], MessageKey> = {
  passed: "databases.testRestoreHistory.status.passed",
  failed: "databases.testRestoreHistory.status.failed",
  running: "databases.testRestoreHistory.status.running",
  scheduled: "databases.testRestoreHistory.status.scheduled",
};

function headline(
  t: Translate,
  format: Format,
  latest: TestRestoreRow | undefined,
  now: Date,
) {
  if (!latest)
    return t(
      "databases.testRestoreHistory.none",
    );
  const at = latest.finishedAt ?? latest.startedAt ?? latest.scheduledAt;
  return t(
    "databases.testRestoreHistory.last",
    { status: t(STATUS_WORDS[latest.status]), ago: format.ago(at, now) },
  );
}

function StatusIcon({ status }: { status: TestRestoreRow["status"] }) {
  if (status === "passed")
    return <CircleCheck className="text-ion size-4 shrink-0" aria-hidden />;
  if (status === "failed")
    return <CircleX className="text-danger size-4 shrink-0" aria-hidden />;
  return <Clock className="text-flare size-4 shrink-0" aria-hidden />;
}

export function TestRestoreHistory({ databaseId }: { databaseId: string }) {
  const format = useFormat();
  const t = useT();
  const trpc = useTRPC();
  const now = useNow();
  const { data: tests } = useSuspenseQuery(
    trpc.databases.testRestores.queryOptions({ id: databaseId }),
  );
  const latest =
    tests.find(
      (test) => test.status === "passed" || test.status === "failed",
    ) ?? tests[0];

  return (
    <Card
      title={t("databases.testRestoreHistory.restoreTests")}
      description={t("databases.testRestoreHistory.eachWeekSoroiDeploy")}
    >
      <p className="text-fg flex items-center gap-2 text-sm font-medium">
        {latest ? <StatusIcon status={latest.status} /> : null}
        {headline(t, format, latest, now)}
      </p>
      {tests.length > 0 ? (
        <ul className="divide-line flex flex-col divide-y">
          {tests.map((test) => (
            <li key={test.id} className="py-2 first:pt-0 last:pb-0">
              <details className="group">
                <summary className="flex cursor-pointer items-center gap-2 text-sm">
                  <StatusIcon status={test.status} />
                  <span className="text-fg">
                    {format.moment(test.finishedAt ?? test.scheduledAt)}
                  </span>
                  <span className="text-fg-muted ml-auto">
                    {t(STATUS_WORDS[test.status])}
                  </span>
                </summary>
                <dl className="text-fg-muted mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 pl-6 text-[0.8125rem]">
                  {test.targetTime ? (
                    <>
                      <dt>
                        {t("databases.testRestoreHistory.pointInTimeChecked")}
                      </dt>
                      <dd className="text-fg font-mono">
                        {format.moment(test.targetTime)}
                      </dd>
                    </>
                  ) : null}
                  {test.checkedTables !== null ? (
                    <>
                      <dt>{t("databases.testRestoreHistory.tablesChecked")}</dt>
                      <dd className="text-fg font-mono">
                        {test.checkedTables}
                      </dd>
                    </>
                  ) : null}
                  {test.checkedRows !== null ? (
                    <>
                      <dt>{t("databases.testRestoreHistory.rowsChecked")}</dt>
                      <dd className="text-fg font-mono">
                        {format.number(test.checkedRows)}
                      </dd>
                    </>
                  ) : null}
                  {(test.checks ?? []).map((check) => (
                    <div key={check.name} className="contents">
                      <dt>
                        {check.name === "latest"
                          ? t(
                              "databases.testRestoreHistory.latestState",
                            )
                          : t(
                              "databases.testRestoreHistory.pointInTime",
                            )}
                      </dt>
                      <dd className={check.ok ? "text-ion" : "text-danger"}>
                        {check.ok
                          ? check.amcheckOk
                            ? t("databases.testRestoreHistory.passedWithIndex")
                            : t("databases.testRestoreHistory.passed")
                          : (check.error ?? t("databases.testRestoreHistory.failed"))}
                      </dd>
                    </div>
                  ))}
                  {test.error ? (
                    <>
                      <dt>{t("databases.testRestoreHistory.error")}</dt>
                      <dd className="text-danger">{test.error}</dd>
                    </>
                  ) : null}
                </dl>
              </details>
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  );
}
