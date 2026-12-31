import { useRef } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { ChangeCard } from "~/features/landing/components/ChangeCard";
import { HeroCell } from "~/features/landing/components/HeroCell";
import { HeroRows } from "~/features/landing/components/HeroRows";
import { HeroSave } from "~/features/landing/components/HeroSave";
import {
  demoKeys,
  englishChange,
  LOCALES,
  othersChange,
  toSheetRow,
} from "~/features/landing/demo-project";
import { heroFrames } from "~/features/landing/hero-script";
import { useHeroArcs } from "~/features/landing/use-hero-arcs";

const rows = demoKeys.map((row) => toSheetRow({ ...row, stale: {} }));
const at = rows.findIndex((row) => row.key === "booking.cancel");
const above = rows.slice(at - 1, at);
const below = rows.slice(at + 1, at + 3);

const saves = [
  { id: "first", rows: englishChange },
  { id: "second", rows: othersChange },
];

export function HeroDemo({ signInHref }: { signInHref: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const film = useFrames({
    frames: heroFrames,
    still: heroFrames.length - 1,
    loop: false,
    stage,
  });
  const arcs = useHeroArcs(row);
  const scene = heroFrames[film.index]!.scene;

  const form = (save: number) => (
    <HeroSave
      open={scene.reason !== null && scene.saved === save}
      count={save + 1}
      message={saves[save]?.rows[0]?.message ?? ""}
      typed={scene.reason ?? 0}
      pressed={scene.pressed}
      className={save === 1 ? "lg:right-4 lg:left-auto" : undefined}
    />
  );

  return (
    <TrailHero
      title={
        <>
          Say the <TrailWord>same</TrailWord> in every language
        </>
      }
      lead="One sheet for the texts of your app, a column per language. Change one, and the others are marked until someone checks them."
      signInHref={signInHref}
      shown={["hub", ...saves.slice(0, scene.saved).map((save) => save.id)]}
    >
      <div
        ref={stage}
        role="img"
        aria-label="The English text changes from 24 to 48 hours. The Estonian and Finnish texts are marked as out of sync, get the new number too, and both changes are saved with a reason."
      >
        <div inert className="tr-desk">
          <div className="tr-panel rounded-panel bg-surface shadow-menu">
            <HeroRows rows={above} header />
            <div ref={row} className="tr-row tr-active">
              <p className="font-mono text-sm">booking.cancel</p>
              {LOCALES.map(({ code, name }) => (
                <HeroCell
                  key={code}
                  code={code}
                  name={name}
                  hours={scene.hours[code]}
                  editing={scene.editing === code}
                  pending={scene.pending.includes(code)}
                  stale={
                    code !== "en" &&
                    scene.saved === 1 &&
                    !scene.pending.includes(code)
                  }
                >
                  {code === "en" ? form(0) : code === "fi" ? form(1) : null}
                </HeroCell>
              ))}
              <svg aria-hidden className="trail-threads">
                {arcs.map((arc, i) => (
                  <g key={i} data-drawn={scene.reached > i || undefined}>
                    <path d={arc.d} pathLength={1} />
                    <circle cx={arc.end[0]} cy={arc.end[1]} r="4" />
                  </g>
                ))}
              </svg>
            </div>
            <HeroRows rows={below} />
            <div className="tr-row tr-saved">
              {saves.map((save, i) => (
                <p
                  key={save.id}
                  data-on={scene.saved > i || undefined}
                  className="text-fg-muted text-sm"
                >
                  <span className="max-sm:hidden">Saved as change </span>
                  <span className="sm:hidden">Saved </span>
                  <span
                    data-link={save.id}
                    data-exit="down"
                    className="trail-link font-mono"
                  >
                    #{save.rows[0]?.changeNumber}
                  </span>
                </p>
              ))}
            </div>
          </div>
          {saves.map((save, i) => (
            <div
              key={save.id}
              data-sheet={save.id}
              data-out={scene.saved > i || undefined}
              className="trail-sheet rounded-panel bg-surface shadow-menu px-5 py-5 sm:px-6"
            >
              <ChangeCard rows={save.rows} />
            </div>
          ))}
        </div>
      </div>
      <TrailReplay film={film} again="Change it again" />
    </TrailHero>
  );
}
