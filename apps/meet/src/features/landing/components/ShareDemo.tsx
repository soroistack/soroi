import { useState } from "react";
import { DemoCall } from "~/features/landing/components/DemoCall";
import { jaan, liis, mari, toomas } from "~/features/landing/demo-call";

const others = [toomas, mari, liis];

export function ShareDemo() {
  const [camera, setCamera] = useState(false);
  return (
    <DemoCall
      you={jaan}
      others={others}
      startsInCall
      startsSharing
      canShare
      camera={camera}
      onCamera={() => setCamera(!camera)}
    />
  );
}
