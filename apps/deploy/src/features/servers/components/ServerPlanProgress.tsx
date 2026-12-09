import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import { ActionProgress } from "~/features/operations/components/ActionProgress";
import { useTRPC } from "~/platform/trpc-client";
import { GlassPanel } from "~/ui/GlassPanel";
import { duration, ease } from "~/ui/motion-presets";
import { useT } from "~/features/i18n/use-t";

interface ServerPlanProgressProps {
  serverId: string;
  planId: string;
  onDone: () => void;
}

const LINGER_MS = 2400;

// Streams the plan's Hetzner actions. When they finish, Dokkr reads the server again.
export function ServerPlanProgress({
  serverId,
  planId,
  onDone,
}: ServerPlanProgressProps) {
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const refresh = useMutation(trpc.servers.refresh.mutationOptions());
  const [settled, setSettled] = useState(false);
  const linger = useRef<ReturnType<typeof setTimeout>>(undefined);

  async function finish() {
    try {
      await refresh.mutateAsync({ id: serverId });
    } finally {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: trpc.servers.get.queryKey({ id: serverId }),
        }),
        queryClient.invalidateQueries({
          queryKey: trpc.servers.list.queryKey(),
        }),
      ]);
      setSettled(true);
      // "Done" stays a moment, then the panel goes. Leaving the page earlier cancels it.
      linger.current = setTimeout(onDone, LINGER_MS);
    }
  }

  return (
    <motion.div
      ref={() => () => clearTimeout(linger.current)}
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: duration.base, ease: ease.out }}
    >
      <GlassPanel className="flex flex-col gap-3 p-4 sm:p-5">
        <h2 className="text-fg text-sm font-semibold">
          {settled ? "Done" : t("servers.serverPlanProgress.inProgress")}
        </h2>
        <ActionProgress
          planId={planId}
          onSettled={() => {
            if (!settled && !refresh.isPending) void finish();
          }}
        />
      </GlassPanel>
    </motion.div>
  );
}
