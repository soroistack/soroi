import type { CardFix } from "~/features/patching/patching";
import type { PatchView } from "~/features/vulnerabilities/vulnerabilities";
import { useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { useT } from "~/features/i18n/use-t";
import { PatchDetails } from "~/features/vulnerabilities/components/PatchDetails";
import { IconButton } from "~/ui/IconButton";

interface PatchPanelProps {
  patch: PatchView | undefined;
  fixes: Record<string, CardFix>;
  onClose: () => void;
}

// A panel that slides in from the right (a sheet from the bottom on phones). The page under it stays put.
export function PatchPanel({ patch, fixes, onClose }: PatchPanelProps) {
  const t = useT();
  // Keep the last patch while the panel slides out, so its content does not vanish mid-animation.
  // Setting state during render is React's way to derive state from a changed prop.
  const [shown, setShown] = useState(patch);
  if (patch && patch !== shown) setShown(patch);

  return (
    <Dialog.Root open={!!patch} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-[oklch(0.08_0.03_262/0.6)] transition-opacity duration-300 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup className="border-line-strong bg-surface-solid fixed inset-x-0 top-[8dvh] bottom-0 z-50 overflow-y-auto overscroll-contain rounded-t-[20px] border px-5 pt-5 pb-[calc(2rem+env(safe-area-inset-bottom))] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] outline-none data-ending-style:translate-y-full data-ending-style:duration-200 data-starting-style:translate-y-full sm:inset-y-0 sm:right-0 sm:left-auto sm:w-[36rem] sm:rounded-none sm:border-y-0 sm:border-r-0 sm:px-8 sm:pt-7 sm:data-ending-style:translate-x-full sm:data-ending-style:translate-y-0 sm:data-starting-style:translate-x-full sm:data-starting-style:translate-y-0">
          <IconButton
            label={t("vulnerabilities.patchPanel.close")}
            icon={<X />}
            size="sm"
            onClick={onClose}
            className="float-right -mt-1 -mr-2"
          />
          {shown ? <PatchDetails patch={shown} fix={fixes[shown.id]} /> : null}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
