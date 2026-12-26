import type { ComponentProps } from "react";
import { NameTag } from "~/features/room/components/NameTag";

// The name in the corner of a section. It lights up as in a call while the section is on screen.
export function PersonTag(props: ComponentProps<typeof NameTag>) {
  return (
    <div className="meet-person">
      <NameTag {...props} />
    </div>
  );
}
