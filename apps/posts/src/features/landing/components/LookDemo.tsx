import type { LanguageColors } from "~/features/languages/language";
import { useState } from "react";
import { inputClasses } from "@soroi/ui";
import { PostCanvas } from "~/features/designs/components/PostCanvas";
import { updateNode } from "~/features/designs/editor-ops";
import { FONTS } from "~/features/designs/spec";
import {
  bakerPost,
  BRAND,
  bunCopies,
  bunDesign,
  flagDayPost,
  pagarTamm,
} from "~/features/landing/demo-posts";
import { ColorField } from "~/features/languages/components/ColorField";

const COLORS: { key: keyof LanguageColors; label: string; hint: string }[] = [
  { key: "background", label: "Background", hint: "The ground of every post." },
  { key: "accent", label: "Accent", hint: "The buttons, for one." },
];

const HEX = /^#[0-9a-f]{6}$/i;

// Smaller headline than in the film, so the wider fonts fit too.
const bunSpec = updateNode(bunDesign, "headline", { size: 150 });

const posts = [
  { spec: bunSpec, copy: bunCopies[0]!, width: 1080, height: 1350 },
  { ...bakerPost, width: 1080, height: 1080 },
  { ...flagDayPost, width: 1080, height: 1080 },
];

// The fields of the app's design language page, and three posts that use the language.
export function LookDemo() {
  const [draft, setDraft] = useState(pagarTamm);
  const [shown, setShown] = useState(pagarTamm);

  // A half-typed hex keeps the last colour on the posts, as in the app.
  function change(next: typeof pagarTamm) {
    setDraft(next);
    setShown({
      ...next,
      colors: {
        ...next.colors,
        background: HEX.test(next.colors.background)
          ? next.colors.background
          : shown.colors.background,
        accent: HEX.test(next.colors.accent)
          ? next.colors.accent
          : shown.colors.accent,
      },
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="posts-look">
        {posts.map(({ spec, copy, width, height }) => (
          <div key={spec.name} className="design-card">
            <PostCanvas
              spec={spec}
              copy={copy}
              brand={BRAND}
              language={shown}
              width={width}
              height={height}
            />
          </div>
        ))}
      </div>
      <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
        {COLORS.map((color) => (
          <ColorField
            key={color.key}
            label={color.label}
            hint={color.hint}
            value={draft.colors[color.key]}
            onChange={(value) =>
              change({
                ...draft,
                colors: { ...draft.colors, [color.key]: value },
              })
            }
          />
        ))}
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Headline font</span>
          <select
            value={draft.headlineFont}
            onChange={(event) =>
              change({
                ...draft,
                headlineFont: event.target.value as typeof draft.headlineFont,
              })
            }
            className={`${inputClasses} h-10`}
          >
            {Object.entries(FONTS).map(([id, font]) => (
              <option key={id} value={id}>
                {font.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="flex justify-between text-sm font-medium">
            Corners
            <span className="text-fg-subtle tabular-nums">
              {draft.radius} px
            </span>
          </span>
          <input
            type="range"
            min={0}
            max={60}
            value={draft.radius}
            onChange={(event) =>
              change({ ...draft, radius: Number(event.target.value) })
            }
            className="accent-accent h-10"
          />
        </label>
      </div>
    </div>
  );
}
