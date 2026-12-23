import { useState } from "react";
import { Button } from "@soroi/ui";
import { Globe, Share } from "lucide-react";
import { ShareDialog } from "~/features/shares/components/ShareDialog";

export function ShareButton({
  workbookId,
  shareId,
}: {
  workbookId: string;
  shareId: string | null;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        {shareId ? <Globe className="text-accent" /> : <Share />}
        <span className="hidden lg:inline">{shareId ? "Shared" : "Share"}</span>
      </Button>
      {open ? (
        <ShareDialog
          workbookId={workbookId}
          shareId={shareId}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
