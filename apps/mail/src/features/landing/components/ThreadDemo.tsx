import type { DemoBox } from "~/features/landing/demo-mail";
import { useState } from "react";
import { Button, noAutofill } from "@soroi/ui";
import { ChevronDown, Paperclip } from "lucide-react";
import { ThreadMessage } from "~/features/landing/components/ThreadMessage";
import { ADDRESSES } from "~/features/landing/demo-mail";

const FILES = [
  { name: "Offer terrace.pdf", size: "180 KB" },
  { name: "Drawing.png", size: "412 KB" },
];

const addressOf = (box: DemoBox) =>
  ADDRESSES.find((item) => item.box === box)!.address;

export function ThreadDemo() {
  const [box, setBox] = useState<DemoBox>(1);
  const [text, setText] = useState("Yes, please start on the 12th.");
  const [sent, setSent] = useState<{ from: string; text: string } | null>(null);

  function send() {
    if (text.trim()) setSent({ from: addressOf(box), text: text.trim() });
  }

  return (
    <div className="flex flex-col gap-7">
      <h3 className="text-xl font-semibold">Terrace offer</h3>
      <ThreadMessage name="Marko Rand" address="marko@rand.example" at="27 Dec">
        <p>
          Hi Mari! I came by to measure. 6 x 4 m in larch is 4280 €, and it
          takes three days. I can start on 12 January.
        </p>
        <ul className="flex flex-wrap gap-2">
          {FILES.map((file) => (
            <li
              key={file.name}
              className="bg-raised/70 rounded-control flex items-center gap-2 px-3 py-2 text-sm"
            >
              <Paperclip className="text-fg-subtle size-4" />
              {file.name}
              <span className="text-fg-subtle text-2xs font-mono">
                {file.size}
              </span>
            </li>
          ))}
        </ul>
      </ThreadMessage>
      {sent ? (
        <>
          <ThreadMessage name="Mari Tamm" address={sent.from} at="now">
            <p>{sent.text}</p>
          </ThreadMessage>
          <p role="status" className="text-fg-muted sm:pl-11">
            It left through Gmail, and it is in your Sent there too.{" "}
            <button
              type="button"
              onClick={() => setSent(null)}
              className="text-accent cursor-pointer font-medium underline underline-offset-4"
            >
              Write it again
            </button>
          </p>
        </>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            send();
          }}
          className="bg-raised/50 rounded-panel flex flex-col gap-3 p-4"
        >
          <label className="flex items-center gap-3 text-sm">
            <span className="text-fg-subtle">From</span>
            <span className="relative flex min-w-0 items-center">
              <select
                value={box}
                onChange={(event) =>
                  setBox(Number(event.target.value) as DemoBox)
                }
                className="h-10 min-w-0 cursor-pointer appearance-none pr-7 outline-none"
              >
                {ADDRESSES.map((item) => (
                  <option key={item.box} value={item.box}>
                    {item.address}
                  </option>
                ))}
              </select>
              <ChevronDown className="text-fg-subtle pointer-events-none absolute right-0 size-4" />
            </span>
          </label>
          <textarea
            {...noAutofill}
            aria-label="Your answer"
            value={text}
            rows={3}
            maxLength={600}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey))
                return;
              event.preventDefault();
              send();
            }}
            className="text-mail w-full resize-none outline-none"
          />
          <Button
            type="submit"
            variant="primary"
            disabled={!text.trim()}
            className="self-start"
          >
            Send
          </Button>
        </form>
      )}
    </div>
  );
}
