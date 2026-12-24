import type { DemoPerson } from "~/features/landing/demo-call";
import { DemoStage } from "~/features/landing/components/DemoStage";
import { MEETING } from "~/features/landing/demo-call";
import { LobbyView } from "~/features/room/components/LobbyView";
import { PreviewView } from "~/features/room/components/PreviewView";

const nothing = () => undefined;

// What one of the others sees: the page before the call, then the same call.
export function JoinerScreen({
  person,
  typed,
  pressed,
  people,
  speaking,
  sharer,
}: {
  person: DemoPerson;
  typed: string;
  pressed: boolean;
  // Everyone in the call, or null while this person is still outside.
  people: DemoPerson[] | null;
  speaking: string | null;
  sharer?: DemoPerson;
}) {
  return (
    <div className="meet-screen">
      <div className="meet-screen-page">
        {people ? (
          <DemoStage
            people={[person, ...people.filter((p) => p.id !== person.id)]}
            speaking={speaking}
            sharer={sharer}
          />
        ) : (
          <div className="meet-lobby" data-pressed={pressed || undefined}>
            <LobbyView
              title={
                <p className="font-display text-title font-medium tracking-tight">
                  {MEETING.title}
                </p>
              }
              member={!person.guest}
              preview={
                <PreviewView
                  name={typed}
                  text="Your camera is off."
                  video={
                    person.picture ? (
                      <img
                        src={person.picture}
                        alt=""
                        className="absolute inset-0 size-full -scale-x-100 object-cover"
                      />
                    ) : undefined
                  }
                />
              }
              camera={person.picture !== undefined}
              microphone
              microphoneText="Your microphone works."
              name={typed}
              onCamera={nothing}
              onMicrophone={nothing}
              onName={nothing}
              onJoin={nothing}
            />
          </div>
        )}
      </div>
    </div>
  );
}
