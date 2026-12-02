import { useState } from "react";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import {
  normalizeOrigin,
  OVERLAY_GRANT_HOURS,
} from "~/features/overlay/overlay";
import { AuthCard } from "~/features/shell/components/AuthCard";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";

const route = getRouteApi("/overlay/connect");

export function OverlayConnectPage() {
  const trpc = useTRPC();
  const search = route.useSearch();
  const { user } = route.useRouteContext();
  const { data: project } = useSuspenseQuery(
    trpc.projects.get.queryOptions({ project: search.project }),
  );
  const origin = normalizeOrigin(search.origin);
  const [done, setDone] = useState(false);
  const grant = useMutation(
    trpc.overlay.grant.mutationOptions({
      onSuccess: (result) => {
        // The token goes only to the page that opened this window, and only if it is on that origin.
        if (!origin || !window.opener) return;
        window.opener.postMessage(
          { type: "copydeck:grant", project: project.slug, ...result },
          origin,
        );
        setDone(true);
        window.close();
      },
    }),
  );

  if (!origin) {
    return (
      <AuthCard title="This link is broken" footer={null}>
        <p className="text-fg-muted text-sm">
          Open it from the Soroi Translate button in your app.
        </p>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Edit texts in your app"
      footer={`Signed in as ${user.name}. The access ends after ${OVERLAY_GRANT_HOURS} hours.`}
    >
      {done ? (
        <p className="text-sm">Done. You can close this window.</p>
      ) : (
        <>
          <p className="text-sm">
            Let <span className="font-mono break-all">{origin}</span> change the
            texts of <span className="font-medium">{project.name}</span> as you?
          </p>
          <p className="text-caption text-fg-muted">
            Every change saves with your name and the reason you give, like any
            other edit. Allow it only for your own dev and staging sites.
          </p>
          {grant.error ? (
            <p className="text-caption text-danger">{grant.error.message}</p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => window.close()}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={grant.isPending}
              onClick={() => grant.mutate({ project: project.slug, origin })}
            >
              Allow
            </Button>
          </div>
        </>
      )}
    </AuthCard>
  );
}
