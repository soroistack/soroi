import { useState } from "react";
import { DemoCall } from "~/features/landing/components/DemoCall";
import {
  jaan,
  liis,
  mari,
  MEETING,
  visitorPicture,
} from "~/features/landing/demo-call";
import { LobbyView } from "~/features/room/components/LobbyView";
import { PreviewView } from "~/features/room/components/PreviewView";

const others = [mari, liis, { ...jaan, picture: undefined }];

export function JoinDemo() {
  const [name, setName] = useState("");
  const [camera, setCamera] = useState(true);
  const onCamera = () => setCamera(!camera);
  return (
    <DemoCall
      you={{
        id: "you",
        name: name.trim(),
        guest: true,
        picture: visitorPicture,
      }}
      others={others}
      startsInCall={false}
      canShare={false}
      camera={camera}
      onCamera={onCamera}
      lobby={(controls) => (
        <LobbyView
          title={
            <p className="font-display text-title font-medium tracking-tight">
              {MEETING.title}
            </p>
          }
          member={false}
          preview={
            <PreviewView
              name={name}
              text="Your camera is off."
              video={
                camera ? (
                  <img
                    src={visitorPicture}
                    alt=""
                    className="absolute inset-0 size-full -scale-x-100 object-cover"
                  />
                ) : undefined
              }
            />
          }
          camera={camera}
          name={name}
          onCamera={onCamera}
          onName={setName}
          microphoneText={
            controls.microphone
              ? "Your microphone works."
              : "Your microphone is off."
          }
          {...controls}
        />
      )}
    />
  );
}
