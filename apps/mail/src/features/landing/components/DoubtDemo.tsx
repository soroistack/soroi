import { useState } from "react";
import { Button } from "@soroi/ui";
import { ImageOff, Landmark, ShieldAlert } from "lucide-react";
import { ThreadMessage } from "~/features/landing/components/ThreadMessage";

export function DoubtDemo() {
  const [images, setImages] = useState(false);
  const [spam, setSpam] = useState(false);
  if (spam)
    return (
      <div
        role="status"
        className="bg-canvas rounded-panel flex min-h-96 flex-col items-center justify-center gap-4 p-6 text-center"
      >
        <p className="text-lg">
          It is in Spam, and so is the next mail from this sender.
        </p>
        <Button onClick={() => setSpam(false)}>Undo</Button>
      </div>
    );
  return (
    <div className="flex min-h-96 flex-col gap-5">
      <h3 className="text-xl font-semibold">
        Your account is limited, confirm your details
      </h3>
      <ThreadMessage
        name="Põhjala Bank"
        address="help@pohjala-bank.example"
        at="14:50"
      >
        <p className="bg-danger/12 rounded-control flex items-start gap-3 px-4 py-3 text-base whitespace-normal">
          <ShieldAlert className="text-danger mt-1 size-4 shrink-0" />
          We could not confirm that this mail really comes from
          pohjala-bank.example. Be careful with its links and files.
        </p>
        {images ? (
          <div className="bg-raised rounded-control text-fg-muted flex h-24 items-center justify-center gap-3 text-xl font-semibold">
            <Landmark className="size-7" />
            Põhjala Bank
          </div>
        ) : (
          <div className="bg-raised/60 rounded-control flex flex-wrap items-center gap-3 px-4 py-3 text-base whitespace-normal">
            <ImageOff className="text-fg-subtle size-4 shrink-0" />
            <span className="text-fg-muted min-w-52 flex-1">
              Images are off. Loading them tells the sender that you opened this
              mail.
            </span>
            <Button size="sm" variant="ghost" onClick={() => setImages(true)}>
              Show images
            </Button>
          </div>
        )}
        <p>
          Dear customer! Your account was limited today. Confirm your details in
          24 hours, or it is closed.
        </p>
      </ThreadMessage>
      <Button onClick={() => setSpam(true)} className="self-start sm:ml-11">
        Move to spam
      </Button>
    </div>
  );
}
