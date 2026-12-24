import { screenViews } from "~/features/landing/demo-board";

// One screen of the example board, as the agent wrote it.
export function DemoScreen({ id, small }: { id: string; small?: boolean }) {
  const View = screenViews[id]!;
  return (
    <div className="mahl">
      <View small={small} />
    </div>
  );
}
