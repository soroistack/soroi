import { answerSignature } from "~/features/email/email-text";
import { useSession } from "~/features/session/components/use-session";

export function CustomerPreview({
  name,
  greeting,
}: {
  name: string;
  greeting: string;
}) {
  const { user } = useSession();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="flex flex-col gap-1.5">
        <p className="text-sm font-medium">At the top of the chat</p>
        <div className="bg-raised/60 rounded-control flex flex-1 flex-col gap-1 p-4 text-sm break-words">
          <p className="font-semibold">{name}</p>
          <p className="text-fg-muted whitespace-pre-wrap">{greeting}</p>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <p className="text-sm font-medium">In the e-mail with your answer</p>
        <div className="bg-raised/60 rounded-control flex flex-1 flex-col gap-3 p-4 text-sm break-words">
          <p>
            <span className="text-fg-muted">From:</span>{" "}
            <span className="font-semibold">{name}</span>
          </p>
          <p>Your answer</p>
          <p className="text-fg-muted">{answerSignature(user.name, name)}</p>
        </div>
      </div>
    </div>
  );
}
