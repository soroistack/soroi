import { useState } from "react";
import { Button, inputClasses } from "@soroi/ui";
import { FileText, Printer } from "lucide-react";
import { toast } from "sonner";
import { HeroPage } from "~/features/landing/components/HeroPage";
import {
  OFFER_TITLE,
  offerDoc,
  offerPages,
} from "~/features/landing/demo-offer";

// The app makes a new address every time the link is turned on.
const ADDRESSES = ["mV3kQ8", "aZ7tRw", "Pq2Lx9", "e5HnUc"];

async function downloadOffer() {
  try {
    const { downloadDocx } = await import("~/features/documents/docx-download");
    await downloadDocx({ title: OFFER_TITLE, body: offerDoc, pageSize: "a4" });
  } catch {
    toast.error("The .docx file could not be made. Try again.");
  }
}

// landing.css prints only the offer while this mark is on the page.
function printOffer() {
  const root = document.documentElement;
  root.dataset.printOffer = "";
  window.addEventListener("afterprint", () => delete root.dataset.printOffer, {
    once: true,
  });
  window.print();
}

export function SendDemo() {
  const [shared, setShared] = useState(true);
  const [turns, setTurns] = useState(0);
  return (
    <div className="docs-send">
      <div className="flex flex-col gap-7">
        <div className="flex flex-wrap gap-2">
          <Button onClick={downloadOffer}>
            <FileText />
            Word (.docx)
          </Button>
          <Button onClick={printOffer}>
            <Printer />
            PDF or print
          </Button>
        </div>
        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            checked={shared}
            onChange={(event) => {
              setShared(event.target.checked);
              if (event.target.checked) setTurns(turns + 1);
            }}
            className="accent-accent mt-1 size-4"
          />
          <span className="flex flex-col gap-0.5">
            <span className="font-medium">Public link</span>
            <span className="text-fg-muted text-sm">
              Anyone with the link can read the document and its images. Turning
              it off kills the link for good.
            </span>
          </span>
        </label>
      </div>
      <div className="docs-reader paper-canvas rounded-panel">
        <p
          aria-live="polite"
          className={`${inputClasses} flex h-10 shrink-0 items-center truncate font-mono text-xs`}
        >
          docs.soroi.dev/s/{ADDRESSES[turns % ADDRESSES.length]}…
        </p>
        {shared ? (
          <div key={turns} className="docs-arrive">
            <HeroPage doc={offerPages[0]!} number={null} writing={false} />
          </div>
        ) : (
          <div className="docs-arrive flex flex-1 flex-col justify-center gap-2 p-4">
            <p className="text-fg-subtle font-mono text-xs">404</p>
            <p className="font-display text-2xl font-medium tracking-tight">
              No such page
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
