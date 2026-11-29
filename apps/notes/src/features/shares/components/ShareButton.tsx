import { useState } from "react";
import { Globe, Share } from "lucide-react";
import { ShareDialog } from "~/features/shares/components/ShareDialog";
import { Button } from "~/ui/Button";

export function ShareButton({
  pageId,
  shareId,
}: {
  pageId: string;
  shareId: string | null;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        {shareId ? <Globe className="text-accent" /> : <Share />}
        {shareId ? "Shared" : "Share"}
      </Button>
      {open ? (
        <ShareDialog
          pageId={pageId}
          shareId={shareId}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
