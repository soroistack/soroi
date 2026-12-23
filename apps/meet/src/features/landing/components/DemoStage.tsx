import type { CSSProperties } from "react";
import type { DemoPerson } from "~/features/landing/demo-call";
import { cn } from "@soroi/ui";
import { SaunaPlan } from "~/features/landing/components/SaunaPlan";
import { TileView } from "~/features/room/components/TileView";

// The stage of a call without a call: the same tiles and places as CallStage, but they move
// to their new place. `people` starts with the person whose screen this is.
export function DemoStage({
  people,
  speaking = null,
  sharer,
}: {
  people: DemoPerson[];
  speaking?: string | null;
  sharer?: DemoPerson;
}) {
  const columns = people.length > 1 ? 2 : 1;
  return (
    <div
      className="meet-stage"
      data-sharing={sharer ? true : undefined}
      style={
        {
          "--count": people.length,
          "--wide-columns": columns,
          "--wide-rows": Math.ceil(people.length / columns),
        } as CSSProperties
      }
    >
      {sharer ? (
        <TileView
          name={sharer.name}
          you={sharer.id === people[0]?.id}
          sharing
          video={<SaunaPlan />}
          className="meet-shared"
        />
      ) : null}
      {people.map((person, index) => (
        <TileView
          key={person.id}
          name={person.name}
          you={index === 0}
          guest={person.guest}
          micOff={person.micOff}
          speaking={speaking === person.id}
          video={
            person.picture ? (
              <img
                src={person.picture}
                alt=""
                className={cn(
                  "absolute inset-0 size-full object-cover",
                  index === 0 && "-scale-x-100",
                )}
              />
            ) : undefined
          }
          className="meet-tile"
          style={
            {
              "--index": index,
              "--wide-column": index % columns,
              "--wide-row": Math.floor(index / columns),
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
