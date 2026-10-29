import { useEffect, useEffectEvent, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import { ActionProgress } from "~/features/operations/components/ActionProgress";
import { useTRPC } from "~/platform/trpc-client";
import { GlassPanel } from "~/ui/GlassPanel";
import { duration, ease } from "~/ui/motion-presets";

interface ServerPlanProgressProps {
  serverId: string;
  planId: string;
  onDone: () => void;
}

const LINGER_MS = 2400;

// Streams the plan's Hetzner actions. When they finish, Orbit reads the server again.
export function ServerPlanProgress({
  serverId,
  planId,
  onDone,
}: ServerPlanProgressProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const refresh = useMutation(trpc.servers.refresh.mutationOptions());
  const [settled, setSettled] = useState(false);
  const done = useEffectEvent(onDone);

  useEffect(() => {
    if (!settled) return;
    const timer = setTimeout(() => done(), LINGER_MS);
    return () => clearTimeout(timer);
  }, [settled]);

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
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: duration.base, ease: ease.out }}
    >
      <GlassPanel className="flex flex-col gap-3 p-4 sm:p-5">
        <h2 className="text-fg text-sm font-semibold">
          {settled ? "Done" : "In progress"}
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
