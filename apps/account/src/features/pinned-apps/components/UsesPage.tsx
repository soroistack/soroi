import type { UseId } from "~/features/pinned-apps/uses";
import { useState } from "react";
import { messages } from "@soroi/auth/errors";
import { useNavigate } from "@tanstack/react-router";
import { UseOption } from "~/features/pinned-apps/components/UseOption";
import { saveUses } from "~/features/pinned-apps/functions";
import { starterApps, uses } from "~/features/pinned-apps/uses";
import { AuthLayout } from "~/features/session/components/AuthLayout";
import { Button } from "~/ui/Button";

export function UsesPage() {
  const navigate = useNavigate();
  const [picked, setPicked] = useState<UseId[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<"save" | "skip" | null>(null);

  const finish = async (action: "save" | "skip") => {
    setPending(action);
    const result = await saveUses({
      data: { uses: action === "save" ? picked : [] },
    });
    if (result.ok) return navigate({ to: "/" });
    setPending(null);
    setError(messages.en[result.error]);
  };

  return (
    <AuthLayout
      title="What will you use Soroi for?"
      description="Pick one or more. Their apps come first in your app menu, and all the others stay one click away. You can change this in Account at any time."
    >
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          {uses.map((use) => (
            <UseOption
              key={use.id}
              name={use.name}
              apps={starterApps([use.id])}
              picked={picked.includes(use.id)}
              onToggle={() =>
                setPicked((ids) =>
                  ids.includes(use.id)
                    ? ids.filter((id) => id !== use.id)
                    : [...ids, use.id],
                )
              }
            />
          ))}
        </div>
        {error ? <p className="text-danger text-sm">{error}</p> : null}
        <div className="flex flex-col gap-2">
          <Button
            variant="primary"
            disabled={picked.length === 0 || pending !== null}
            loading={pending === "save"}
            onClick={() => void finish("save")}
          >
            Continue
          </Button>
          <Button
            variant="ghost"
            disabled={pending !== null}
            loading={pending === "skip"}
            onClick={() => void finish("skip")}
          >
            Skip
          </Button>
        </div>
      </div>
    </AuthLayout>
  );
}
