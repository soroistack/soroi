import type { DemoDeploy } from "~/features/landing/demo-deploys";
import { useEffect, useState } from "react";
import { DeployLogLine } from "~/features/apps/components/DeployLogLine";
import { DeploymentRow } from "~/features/apps/components/DeploymentRow";
import {
  cheese,
  DEMO_NOW,
  demoDeploy,
  potatoes,
  saturdays,
  say,
  switchLines,
} from "~/features/landing/demo-deploys";

const SWITCH_MS = 1600;
const SHOWN = 3;

function logOf({ commitSha, status, trigger }: DemoDeploy) {
  if (status === "releasing") return switchLines.slice(0, 1);
  if (trigger === "rollback") return switchLines;
  return [
    say("build", `Fetching commit ${commitSha?.slice(0, 12)}`),
    ...switchLines,
  ];
}

// The real list of deploys. A rollback adds a deploy that runs the earlier version again.
export function RollbackDemo() {
  const [deploys, setDeploys] = useState([cheese, saturdays, potatoes]);
  const [open, setOpen] = useState<string | null>(null);
  const newest = deploys[0];
  const switching = newest?.status === "releasing";
  const current = deploys.find((deploy) => deploy.status === "live");
  const opened = deploys.find((deploy) => deploy.id === open);

  // effect: the new container passes its check after a moment, on a timer.
  useEffect(() => {
    if (!switching) return;
    const timer = setTimeout(
      () =>
        setDeploys(([first, ...rest]) =>
          first
            ? [
                { ...first, status: "live", durationMs: 14_000 },
                ...rest.map((deploy) =>
                  deploy.status === "live"
                    ? { ...deploy, status: "superseded" as const }
                    : deploy,
                ),
              ]
            : rest,
        ),
      SWITCH_MS,
    );
    return () => clearTimeout(timer);
  }, [switching]);

  function rollBack(earlier: DemoDeploy) {
    if (!switching) {
      setOpen(null);
      setDeploys([
        demoDeploy({
          number: (newest?.number ?? 0) + 1,
          status: "releasing",
          trigger: "rollback",
          commitSha: earlier.commitSha,
          commitMessage: earlier.commitMessage,
          commitAuthor: earlier.commitAuthor,
          image: earlier.image,
          rollbackOfNumber: earlier.number,
        }),
        ...deploys,
      ]);
    }
    return Promise.resolve();
  }

  return (
    <div className="flex flex-col gap-3">
      <ol
        aria-label="Deploys"
        className="deploy-list bg-raised/60 rounded-panel min-h-80"
      >
        {deploys.slice(0, SHOWN).map((deployment) => (
          <DeploymentRow
            key={deployment.id}
            deployment={deployment}
            provider={null}
            repo={null}
            currentDeploymentId={current?.id ?? null}
            selected={deployment.id === open}
            now={DEMO_NOW}
            onOpen={() =>
              setOpen(deployment.id === open ? null : deployment.id)
            }
            onRollback={() => rollBack(deployment)}
          />
        ))}
      </ol>
      {opened ? (
        <ol
          aria-label={`Log of deploy #${opened.number}`}
          className="bg-canvas rounded-control py-2.5 font-mono text-xs leading-5"
        >
          {logOf(opened).map((line) => (
            <DeployLogLine key={line.text} line={line} />
          ))}
        </ol>
      ) : null}
    </div>
  );
}
