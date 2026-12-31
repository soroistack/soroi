import { TrailShot } from "@soroi/ui";
import { landingShots } from "~/features/landing/landing-shots";

export function ShotPair() {
  return (
    <div className="chat-shots">
      <TrailShot
        wide={landingShots.main}
        phone={landingShots.phone}
        alt="Soroi Chat with a café's workspace: the channel list, the channel #kitchen and an open thread"
      />
      <div className="chat-shot-home">
        <TrailShot
          wide={landingShots.phone}
          phone={landingShots.phone}
          alt="Personal chats in Soroi Chat on a phone: the group Tamm family"
        />
      </div>
    </div>
  );
}
