import { useState } from "react";
import { Button } from "@soroi/ui";
import { Globe, Share } from "lucide-react";
import { ShareDialog } from "~/features/shares/components/ShareDialog";

export function ShareButton({
  deckId,
  shareId,
}: {
  deckId: string;
  shareId: string | null;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        {shareId ? <Globe className="text-accent" /> : <Share />}
        <span className="hidden xl:inline">{shareId ? "Shared" : "Share"}</span>
      </Button>
      {open ? (
        <ShareDialog
          deckId={deckId}
          shareId={shareId}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
