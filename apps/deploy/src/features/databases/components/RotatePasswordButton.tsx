import type { DatabaseDetailData } from "~/features/databases/database-types";
import { useQueryClient } from "@tanstack/react-query";
import { RotateCw } from "lucide-react";
import { toast } from "sonner";
import { useT } from "~/features/i18n/use-t";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { cn } from "~/ui/class-names";

interface RotatePasswordButtonProps {
  database: DatabaseDetailData;
  // Shows as an inline text link instead of a button.
  asLink?: boolean;
  className?: string;
}

export function RotatePasswordButton({
  database,
  asLink = false,
  className,
}: RotatePasswordButtonProps) {
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const flow = usePlannedChange(trpc.databases, {
    onExecuted: async () => {
      await queryClient.invalidateQueries({
        queryKey: trpc.databases.pendingReveals.queryKey({ id: database.id }),
      });
      toast.success(
        t(
          "databases.rotatePasswordButton.newPasswordSetReveal",
        ),
      );
    },
  });
  const start = () =>
    void flow.start({
      operation: "database.rotate_password",
      input: { id: database.id },
    });

  return (
    <>
      {asLink ? (
        <button
          type="button"
          onClick={start}
          disabled={flow.planning}
          className={cn(
            "text-fg-muted hover:text-fg cursor-pointer text-sm underline underline-offset-4 disabled:opacity-50",
            className,
          )}
        >
          {t("databases.rotatePasswordButton.rotatePassword")}
        </button>
      ) : (
        <Button
          size="sm"
          loading={flow.planning}
          onClick={start}
          className={className}
        >
          <RotateCw />
          {t("databases.rotatePasswordButton.rotatePassword")}
        </Button>
      )}
      <PlanConfirmDialog
        change={flow}
        confirmLabel={t("databases.rotatePasswordButton.rotatePassword")}
      />
    </>
  );
}
