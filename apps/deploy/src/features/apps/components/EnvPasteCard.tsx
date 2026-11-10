import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { parseEnvPaste } from "~/features/apps/env-paste";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Field } from "~/ui/Field";
import { Textarea } from "~/ui/Textarea";

export function EnvPasteCard({ appId }: { appId: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [text, setText] = useState("");
  const parsed = parseEnvPaste(text);
  const count = Object.keys(parsed.vars).length;
  const setEnv = useMutation(
    trpc.apps.setEnv.mutationOptions({
      onSuccess: async () => {
        toast.success(
          `Saved ${count} ${count === 1 ? "variable" : "variables"}. Deploy to use them.`,
        );
        setText("");
        await queryClient.invalidateQueries({
          queryKey: trpc.apps.get.queryKey({ id: appId }),
        });
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <Card
      title="Paste a .env file"
      description="Copy the app's .env from the old server. Existing names get the new value."
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (count > 0) setEnv.mutate({ appId, vars: parsed.vars });
        }}
      >
        <Field
          label=".env contents"
          hint={
            parsed.problems.length > 0
              ? parsed.problems.join(" ")
              : "One NAME=value per line. Comments and PORT are skipped."
          }
        >
          <Textarea
            mono
            autoComplete="off"
            spellCheck={false}
            placeholder={"DATABASE_URL=postgres://…\nAPI_KEY=…"}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </Field>
        <Button
          type="submit"
          variant="secondary"
          disabled={count === 0}
          loading={setEnv.isPending}
        >
          {count > 0
            ? `Save ${count} ${count === 1 ? "variable" : "variables"}`
            : "Save variables"}
        </Button>
      </form>
    </Card>
  );
}
