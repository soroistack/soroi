import type { DemoMerge } from "~/features/landing/demo-repo";
import { useState } from "react";
import { DemoGraph } from "~/features/landing/components/DemoGraph";
import { Button } from "~/ui/Button";
import { Icon } from "~/ui/Icon";
import { panel } from "~/ui/panel";

const row = "flex min-h-14 flex-wrap items-center gap-3 px-4 py-2.5 sm:px-5";

export function MergeDemo() {
  const [approved, setApproved] = useState(false);
  const [squash, setSquash] = useState(false);
  const [state, setState] = useState<DemoMerge>("open");
  const open = state === "open";
  return (
    <div className="flex flex-col gap-4">
      <div className={`${panel} divide-line divide-y`}>
        <div className={row}>
          <Icon
            name="check"
            className={`size-4 ${approved ? "text-ion" : "text-fg-subtle"}`}
          />
          <span className={`flex-1 ${approved ? "" : "text-fg-muted"}`}>
            {approved ? "Approved by you" : "No approvals yet"}
          </span>
          {open && (
            <Button size="sm" onClick={() => setApproved(!approved)}>
              {approved ? "Revoke approval" : "Approve"}
            </Button>
          )}
        </div>
        <div className={row}>
          <Icon
            name={open ? "check" : "merge"}
            className={`size-4 ${open ? "text-ion" : "text-plasma"}`}
          />
          <span role="status" className="flex-1">
            {open
              ? "Ready to merge. No conflicts with the target branch."
              : "Merged by you."}
          </span>
        </div>
        <div className={row}>
          {open ? (
            <>
              <label className="flex flex-1 cursor-pointer items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={squash}
                  onChange={(event) => setSquash(event.target.checked)}
                  className="accent-accent size-4 cursor-pointer"
                />
                Squash commits into one
              </label>
              <Button
                variant="primary"
                onClick={() => setState(squash ? "squashed" : "merged")}
              >
                Merge
              </Button>
            </>
          ) : (
            <Button onClick={() => setState("open")}>Do it again</Button>
          )}
        </div>
      </div>
      <div className={`${panel} git-history py-3`}>
        <DemoGraph state={state} />
      </div>
    </div>
  );
}
