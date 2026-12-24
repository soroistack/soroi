import type { FormEvent } from "react";
import { useState } from "react";
import { hostBelongsTo, parsePage } from "~/features/ingest/ingest";
import { BarList } from "~/ui/BarList";
import { Button } from "~/ui/Button";
import { TextInput } from "~/ui/TextInput";

const DOMAIN = "liisisavi.ee";
const places = [
  { name: "A chat", referrer: "" },
  { name: "google.com", referrer: "https://www.google.com/" },
  { name: "raamaturing.ee", referrer: "https://raamaturing.ee/" },
];
const start = [
  { key: "google.com", label: "google.com", value: 7 },
  { key: "Direct", label: "Direct", value: 5 },
  { key: "jaan", label: "jaan", value: 3 },
];

function sourceOf(link: string, referrer: string) {
  const url = /^https?:\/\//.test(link) ? link : `https://${link}`;
  const page = parsePage({
    s: DOMAIN,
    n: "pageview",
    u: url,
    r: referrer,
    e: true,
  });
  if (!page || !hostBelongsTo(page.host, DOMAIN)) return null;
  return page.utmSource || page.referrerHost || "Direct";
}

// The visitor writes a link and opens it from some place. The visit is read like a real one.
export function SourcesDemo() {
  const [link, setLink] = useState(`${DOMAIN}/?utm_source=mari`);
  const [referrer, setReferrer] = useState("");
  const [sources, setSources] = useState(start);
  const source = sourceOf(link, referrer);

  function open(e: FormEvent) {
    e.preventDefault();
    if (!source) return;
    const counted = sources.some((s) => s.key === source)
      ? sources.map((s) =>
          s.key === source ? { ...s, value: s.value + 1 } : s,
        )
      : [...sources, { key: source, label: source, value: 1 }];
    setSources(counted.sort((a, b) => b.value - a.value).slice(0, 5));
  }

  return (
    <form
      onSubmit={open}
      className="bg-raised/60 rounded-panel flex flex-col gap-5 p-4 sm:p-6"
    >
      <label className="flex flex-col gap-2">
        <span className="text-sm font-semibold">The link you share</span>
        <TextInput
          value={link}
          onChange={(e) => setLink(e.target.value)}
          spellCheck={false}
          autoCapitalize="none"
          autoComplete="off"
          inputMode="url"
          className="analytics-field font-mono"
        />
      </label>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-semibold">
          Someone finds it in
        </legend>
        <div className="flex flex-wrap gap-2">
          {places.map((place) => (
            <button
              key={place.name}
              type="button"
              aria-pressed={place.referrer === referrer}
              onClick={() => setReferrer(place.referrer)}
              className="analytics-choice rounded-control h-10 cursor-pointer px-3.5 text-sm font-medium"
            >
              {place.name}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button variant="primary" disabled={!source}>
          Open the link
        </Button>
        <p aria-live="polite" className="text-fg-muted text-sm">
          {source ? (
            <>
              counts for <span className="text-fg font-semibold">{source}</span>
            </>
          ) : (
            `does not count, this is not a page on ${DOMAIN}`
          )}
        </p>
      </div>
      <div className="flex min-h-54 flex-col gap-2">
        <p className="text-sm font-semibold">Sources</p>
        <div className="analytics-bars">
          <BarList items={sources} />
        </div>
      </div>
    </form>
  );
}
