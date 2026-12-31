import { TrailShot } from "@soroi/ui";
import { landingShots } from "~/features/landing/landing-shots";

// Work on the computer next to home on the phone. A phone shows home only.
export function ShotPair() {
  return (
    <div className="chat-shots">
      <TrailShot
        wide={landingShots.main}
        phone={landingShots.phone}
        alt="Soroi Chat with the café workspace: the channel list, the channel #kitchen and an open thread"
      />
      <div className="chat-shot-home">
        <TrailShot
          wide={landingShots.phone}
          phone={landingShots.phone}
          alt="Soroi Chat on a phone with the family workspace: the direct messages with Oskar"
        />
      </div>
    </div>
  );
}
