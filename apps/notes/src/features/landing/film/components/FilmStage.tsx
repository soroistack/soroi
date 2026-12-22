import type { CSSProperties, RefObject } from "react";
import type { FilmScene } from "~/features/landing/film/film-script";
import { cn } from "@soroi/ui";
import { FilmWindow } from "~/features/landing/film/components/FilmWindow";
import phone from "~/features/landing/film/shots/phone.webp";

export function FilmStage({
  scene,
  stage,
}: {
  scene: FilmScene;
  stage: RefObject<HTMLDivElement | null>;
}) {
  const [wideX, wideY, wideS] = scene.shot.wide;
  const [narrowX, narrowY, narrowS] = scene.shot.narrow;
  const [left, top] = scene.pointer ?? [900, 700];
  return (
    <div
      ref={stage}
      role="img"
      aria-label="The app at work: a page about a weekend gets a title, a link to the packing list and a map, and goes to a phone as a secret link."
      className="film-stage"
      data-curtain={scene.curtain || undefined}
    >
      <div
        inert
        className="film-camera"
        style={
          {
            "--wide-x": wideX,
            "--wide-y": wideY,
            "--wide-s": wideS,
            "--narrow-x": narrowX,
            "--narrow-y": narrowY,
            "--narrow-s": narrowS,
          } as CSSProperties
        }
      >
        <FilmWindow scene={scene} />
        <svg
          viewBox="0 0 26 30"
          className={cn("film-pointer", scene.pointer ? "" : "opacity-0")}
          style={{
            translate: `${left}px ${top}px`,
            scale: scene.pressed ? "0.8" : "1",
          }}
        >
          <path
            d="M3 2l19 14-9 1.5L8 26z"
            fill="#fff"
            stroke="#05070d"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
        <div className="film-phone" data-sent={scene.sent || undefined}>
          <img
            src={phone}
            alt=""
            width={640}
            height={1385}
            className="h-auto w-full rounded-4xl"
          />
        </div>
      </div>
    </div>
  );
}
