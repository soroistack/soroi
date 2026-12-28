import type { JoinedCall } from "~/features/room/components/Lobby";
import { CallStage } from "~/features/room/components/CallStage";
import { CallTopBar } from "~/features/room/components/CallTopBar";
import { ControlBar } from "~/features/room/components/ControlBar";
import { AiSummaryButton } from "~/features/summary/components/AiSummaryButton";
import { AiSummaryNote } from "~/features/summary/components/AiSummaryNote";
import { AiTile } from "~/features/summary/components/AiTile";
import { AiView } from "~/features/summary/components/AiView";
import { useAiSummary } from "~/features/summary/components/use-ai-summary";

// A call: the top bar, the people with the AI among them, and the controls.
export function CallBody({
  call,
  title,
  code,
  member,
}: {
  call: JoinedCall;
  title: string;
  code: string;
  member: boolean;
}) {
  const ai = useAiSummary(call.ticket, member);
  return (
    <>
      <CallTopBar title={title} code={code} note={<AiSummaryNote ai={ai} />} />
      <CallStage
        aiTile={
          ai.on
            ? (className) => (
                <AiTile ai={ai} host={member} className={className} />
              )
            : null
        }
        aiView={ai.opened ? <AiView ai={ai} code={code} /> : null}
      />
      <ControlBar
        extra={
          member ? <AiSummaryButton on={ai.on} onClick={ai.toggle} /> : null
        }
      />
    </>
  );
}
