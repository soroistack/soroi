import type { ReactNode } from "react";
import type { z } from "zod/v4";
import type { planAppDatabaseInput } from "~/features/app-databases/app-databases";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";

interface DatabasePlanButtonProps {
  request: z.input<typeof planAppDatabaseInput>;
  label: ReactNode;
  confirmLabel: string;
  done: string;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  disabled?: boolean;
}

// One shared Postgres change: plan, confirm, then refresh the database views.
export function DatabasePlanButton({
  request,
  label,
  confirmLabel,
  done,
  variant = "secondary",
  disabled,
}: DatabasePlanButtonProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const flow = usePlannedChange(trpc.appDatabases, {
    onExecuted: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: trpc.appDatabases.pathKey(),
        }),
        queryClient.invalidateQueries({ queryKey: trpc.apps.pathKey() }),
      ]);
      toast.success(done);
    },
  });
  return (
    <>
      <Button
        size="sm"
        variant={variant}
        disabled={disabled}
        loading={flow.planning}
        onClick={() => void flow.start(request)}
      >
        {label}
      </Button>
      <PlanConfirmDialog change={flow} confirmLabel={confirmLabel} />
    </>
  );
}
