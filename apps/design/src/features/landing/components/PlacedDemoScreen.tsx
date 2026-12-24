import type { PlacedScreen } from "~/features/board/board-layout";
import { DemoScreen } from "~/features/landing/components/DemoScreen";

export function PlacedDemoScreen({
  placed,
  small,
  className,
}: {
  placed: PlacedScreen;
  small?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`absolute ${className ?? ""}`}
      style={{
        left: placed.x,
        top: placed.y,
        width: placed.width,
        height: placed.height,
      }}
    >
      <DemoScreen id={placed.id} small={small} />
    </div>
  );
}
