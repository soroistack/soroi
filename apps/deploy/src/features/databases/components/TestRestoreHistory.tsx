import type { TestRestoreRow } from "~/features/databases/database-types";
import { useSuspenseQuery } from "@tanstack/react-query";
import { CircleCheck, CircleX, Clock } from "lucide-react";
import { useNow } from "~/features/databases/components/use-now";
import { timeAgo } from "~/features/databases/database-status";
import { formatMoment } from "~/features/databases/restores";
import { useTRPC } from "~/platform/trpc-client";
import { Card } from "~/ui/Card";

const STATUS_WORDS: Record<TestRestoreRow["status"], string> = {
  passed: "passed",
  failed: "failed",
  running: "running",
  scheduled: "scheduled",
};

function headline(latest: TestRestoreRow | undefined, now: Date) {
  if (!latest)
    return "No automatic restore test yet. The first runs a day after setup.";
  const at = latest.finishedAt ?? latest.startedAt ?? latest.scheduledAt;
  return `Last automatic restore test: ${STATUS_WORDS[latest.status]} ${timeAgo(at, now)}`;
}

function StatusIcon({ status }: { status: TestRestoreRow["status"] }) {
  if (status === "passed")
    return <CircleCheck className="text-ion size-4 shrink-0" aria-hidden />;
  if (status === "failed")
    return <CircleX className="text-danger size-4 shrink-0" aria-hidden />;
  return <Clock className="text-flare size-4 shrink-0" aria-hidden />;
}

export function TestRestoreHistory({ databaseId }: { databaseId: string }) {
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
      title="Restore tests"
      description="Each week Soroi Deploy restores the newest backup on a separate server and reads every table. You do not need to do anything."
    >
      <p className="text-fg flex items-center gap-2 text-sm font-medium">
        {latest ? <StatusIcon status={latest.status} /> : null}
        {headline(latest, now)}
      </p>
      {tests.length > 0 ? (
        <ul className="divide-line flex flex-col divide-y">
          {tests.map((test) => (
            <li key={test.id} className="py-2 first:pt-0 last:pb-0">
              <details className="group">
                <summary className="flex cursor-pointer items-center gap-2 text-sm">
                  <StatusIcon status={test.status} />
                  <span className="text-fg">
                    {formatMoment(test.finishedAt ?? test.scheduledAt)}
                  </span>
                  <span className="text-fg-muted ml-auto">
                    {STATUS_WORDS[test.status]}
                  </span>
                </summary>
                <dl className="text-fg-muted mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 pl-6 text-[0.8125rem]">
                  <dt>Backup of</dt>
                  <dd className="text-fg font-mono">
                    {formatMoment(test.backupAt)}
                  </dd>
                  {test.checkedTables !== null ? (
                    <>
                      <dt>Tables checked</dt>
                      <dd className="text-fg font-mono">
                        {test.checkedTables}
                      </dd>
                    </>
                  ) : null}
                  {test.checkedRows !== null ? (
                    <>
                      <dt>Rows checked</dt>
                      <dd className="text-fg font-mono">
                        {test.checkedRows.toLocaleString("en-US")}
                      </dd>
                    </>
                  ) : null}
                  {test.error ? (
                    <>
                      <dt>Error</dt>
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
