import { useState } from "react";
import { Button } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Globe, Share } from "lucide-react";
import { AccessPeople } from "~/features/access/components/AccessPeople";
import { ShareDialog } from "~/features/shares/components/ShareDialog";
import { useTRPC } from "~/platform/trpc-client";

// The people with access show next to the button, so everyone sees who else reads the page.
export function ShareButton({
  pageId,
  shareId,
  guest,
  sharedBy,
}: {
  pageId: string;
  shareId: string | null;
  guest: boolean;
  sharedBy: string | null;
}) {
  const trpc = useTRPC();
  const { data: people } = useSuspenseQuery(
    trpc.access.list.queryOptions({ pageId }),
  );
  const [open, setOpen] = useState(false);
  return (
    <>
      <AccessPeople
        people={people}
        sharedBy={sharedBy}
        onOpen={() => setOpen(true)}
      />
      {guest ? null : (
        <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
          {shareId ? <Globe className="text-accent" /> : <Share />}
          {shareId ? "Shared" : "Share"}
        </Button>
      )}
      {open ? (
        <ShareDialog
          pageId={pageId}
          shareId={shareId}
          guest={guest}
          sharedBy={sharedBy}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
