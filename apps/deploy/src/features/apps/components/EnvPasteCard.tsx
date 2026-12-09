import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { parseEnvPaste } from "~/features/apps/env-paste";
import { useT } from "~/features/i18n/use-t";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Field } from "~/ui/Field";
import { Textarea } from "~/ui/Textarea";

export function EnvPasteCard({ appId }: { appId: string }) {
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [text, setText] = useState("");
  const parsed = parseEnvPaste(text);
  const count = Object.keys(parsed.vars).length;
  const setEnv = useMutation(
    trpc.apps.setEnv.mutationOptions({
      onSuccess: async () => {
        toast.success(
          t("apps.envPasteCard.saved", { count }),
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
      title={t("apps.envPasteCard.pasteAEnvFile")}
      description={t("apps.envPasteCard.copyTheAppS")}
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (count > 0) setEnv.mutate({ appId, vars: parsed.vars });
        }}
      >
        <Field
          label={t("apps.envPasteCard.envContents")}
          hint={
            parsed.problems.length > 0
              ? parsed.problems.join(" ")
              : t("apps.envPasteCard.oneNameValuePer")
          }
        >
          <Textarea
            mono
            autoComplete="off"
            spellCheck={false}
            placeholder={t("apps.envPasteCard.databaseUrlPostgresApi")}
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
            ? t("apps.envPasteCard.saveCount", { count })
            : t("apps.envPasteCard.saveVariables")}
        </Button>
      </form>
    </Card>
  );
}
