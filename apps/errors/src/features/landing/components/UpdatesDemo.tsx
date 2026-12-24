import type { IncidentStatus } from "~/features/incidents/statuses";
import type { DemoCall } from "~/features/landing/demo-api";
import { useState } from "react";
import { cn } from "@soroi/ui";
import { StatusLabel } from "~/features/incidents/components/StatusLabel";
import { Timeline } from "~/features/incidents/components/Timeline";
import { UpdateForm } from "~/features/incidents/components/UpdateForm";
import { DemoApi } from "~/features/landing/components/DemoApi";
import {
  BAKERY,
  incidentAfter,
  incidentTitle,
  onTheDay,
} from "~/features/landing/demo-bakery";
import { STATE_RING } from "~/features/monitors/components/state-colors";
import { StateDot } from "~/features/monitors/components/StateMark";
import { summaryOf } from "~/features/monitors/states";
import { useZone } from "~/features/session/components/use-zone";

type Post = { status: IncidentStatus; body: string };

// The visitor writes an update in the app's form, and the bakery's status page shows it.
export function UpdatesDemo() {
  const zone = useZone();
  const [posts, setPosts] = useState<Post[]>([]);
  const onCall: DemoCall = (path, input) => {
    if (path === "incidents.postUpdate")
      setPosts((old) => [...old, input as Post]);
  };
  const status = posts.at(-1)?.status ?? "investigating";
  const summary = summaryOf([status === "resolved" ? "operational" : "down"]);
  const updates = [
    ...posts
      .map((post, index) => ({
        ...post,
        id: String(index),
        createdAt: onTheDay("14:12", zone, index * 240),
      }))
      .reverse(),
    ...incidentAfter(1, zone).updates,
  ];
  return (
    <DemoApi onCall={onCall}>
      <div className="mon-updates flex flex-col gap-4">
        <UpdateForm
          key={posts.length}
          incidentId="order-page"
          kind="incident"
          status={status}
        />
        <div
          aria-live="polite"
          className="rounded-panel bg-canvas flex min-h-80 flex-col gap-6 p-5 sm:p-6"
        >
          <p className="font-display text-sm font-medium tracking-tight">
            {BAKERY}
          </p>
          <p className="font-display flex items-center gap-4 pl-1.5 text-2xl font-medium tracking-tight">
            <StateDot
              state={summary.state}
              className={cn("size-3 ring-6", STATE_RING[summary.state])}
            />
            {summary.text}
          </p>
          <div className="flex flex-col gap-1">
            <StatusLabel kind="incident" status={status} impact="down" />
            <p className="text-lg font-medium">{incidentTitle}</p>
          </div>
          <Timeline updates={updates} zone={zone} />
        </div>
      </div>
    </DemoApi>
  );
}
