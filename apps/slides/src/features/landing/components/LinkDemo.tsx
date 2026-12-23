import { useState } from "react";
import { appUrl } from "@soroi/suite/urls";
import { inputClasses } from "@soroi/ui";
import { demoDeck, demoLook } from "~/features/landing/demo-deck";
import { SlideView } from "~/features/slides/components/SlideView";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

const FIRST_LINK = "k7w2mrt9xq4d";
const newLink = () => crypto.randomUUID().replaceAll("-", "").slice(0, 12);

// The public link of a deck. Off and on again gives a new link, as in the app.
export function LinkDemo() {
  const [link, setLink] = useState<string | null>(FIRST_LINK);
  return (
    <div className="slides-follow bg-raised rounded-control flex flex-col gap-5 p-4 sm:p-6">
      <label className="flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          checked={link !== null}
          onChange={(event) => setLink(event.target.checked ? newLink() : null)}
          className="accent-accent mt-1 size-4"
        />
        <span className="flex flex-col gap-0.5">
          <span className="text-sm font-medium">Public link</span>
          <span className="text-fg-muted text-caption">
            Turning it off kills the link for good. Try it.
          </span>
        </span>
      </label>
      <input
        readOnly
        value={
          link
            ? appUrl("slides", SOROI_DOMAIN, `/s/${link}`)
            : "Only your workspace sees this deck"
        }
        disabled={link === null}
        aria-label="Public link"
        className={`${inputClasses} h-10 font-mono`}
      />
      <div
        data-off={link === null || undefined}
        className="slides-pages grid grid-cols-2 gap-2 sm:gap-3"
      >
        {demoDeck.map((slide) => (
          <SlideView
            key={slide.id}
            slide={slide}
            look={demoLook}
            className="rounded-chip"
          />
        ))}
      </div>
    </div>
  );
}
