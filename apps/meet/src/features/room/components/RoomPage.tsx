import type { CallView as CallViewType } from "~/features/room/components/CallView";
import type { JoinedCall } from "~/features/room/components/Lobby";
import { lazy, Suspense, useState } from "react";
import { appLogos } from "@soroi/suite";
import { Button, buttonVariants } from "@soroi/ui";
import { getRouteApi, Link } from "@tanstack/react-router";
import { Lobby } from "~/features/room/components/Lobby";

// The call code loads only when someone joins, and only in the browser. The server never renders
// a call; without the SSR branch the server build bundles LiveKit too and needs over 2 GB.
const CallView = lazy(async () => {
  if (import.meta.env.SSR)
    return { default: (() => null) as unknown as typeof CallViewType };
  const module = await import("~/features/room/components/CallView");
  return { default: module.CallView };
});

const route = getRouteApi("/$code");

type Stage =
  | { name: "lobby" }
  | { name: "call"; call: JoinedCall }
  | { name: "left"; reason: "left" | "failed" };

export function RoomPage() {
  const meeting = route.useLoaderData();
  const [stage, setStage] = useState<Stage>({ name: "lobby" });
  const member = meeting.viewer?.member ?? false;

  if (stage.name === "call") {
    return (
      <Suspense fallback={<p className="text-fg-muted p-6">Joining…</p>}>
        <CallView
          call={stage.call}
          title={meeting.title}
          code={meeting.code}
          member={member}
          onLeft={(reason) => setStage({ name: "left", reason })}
        />
      </Suspense>
    );
  }
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center gap-2.5 px-4 py-3 sm:px-6">
        {member ? (
          <Link to="/" className="flex items-center gap-2.5 font-medium">
            <img src={appLogos.meet} alt="" className="size-7 rounded-md" />
            Soroi Meet
          </Link>
        ) : (
          <span className="flex items-center gap-2.5 font-medium">
            <img src={appLogos.meet} alt="" className="size-7 rounded-md" />
            Soroi Meet
          </span>
        )}
      </header>
      <main className="flex flex-1 items-center">
        {stage.name === "lobby" ? (
          <Lobby
            code={meeting.code}
            title={meeting.title}
            defaultName={meeting.viewer?.name ?? ""}
            member={member}
            onJoined={(call) => setStage({ name: "call", call })}
          />
        ) : (
          <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 text-center">
            <h1 className="font-display text-title font-medium tracking-tight">
              {stage.reason === "left"
                ? "You left the meeting"
                : "The call ended"}
            </h1>
            <p className="text-fg-muted">
              {stage.reason === "left"
                ? `${meeting.title} goes on without you. Join again with the same link.`
                : "The connection to the meeting broke. Join again to go back in."}
            </p>
            <div className="flex gap-2">
              <Button
                variant="primary"
                onClick={() => setStage({ name: "lobby" })}
              >
                Join again
              </Button>
              {member ? (
                <Link
                  to="/"
                  className={buttonVariants({ variant: "secondary" })}
                >
                  Meetings
                </Link>
              ) : null}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
