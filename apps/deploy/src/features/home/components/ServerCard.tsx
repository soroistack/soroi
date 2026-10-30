import type { ProjectSize } from "~/features/projects/projects";
import type { LaunchOptions } from "~/features/projects/server/service";
import { useState } from "react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Server } from "lucide-react";
import { LaunchCard } from "~/features/home/components/LaunchCard";
import { nextFreeName } from "~/features/home/home";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { ChoiceGroup } from "~/features/projects/components/ChoiceGroup";
import {
  PROJECT_SIZES,
  PROJECT_SIZE_NAMES,
} from "~/features/projects/projects";
import { AddSshKeyDialog } from "~/features/ssh-keys/components/AddSshKeyDialog";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";

interface ServerCardProps {
  location: LaunchOptions["locations"][number];
  image: string | null;
}

// One click to a running server: Ubuntu LTS, daily backups, the workspace's SSH keys, the "default" firewall.
export function ServerCard({ location, image }: ServerCardProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: servers } = useSuspenseQuery(trpc.servers.list.queryOptions());
  const { data: sshKeys } = useSuspenseQuery(trpc.sshKeys.list.queryOptions());
  const [size, setSize] = useState<ProjectSize>("small");
  const pick = location.sizes.find((entry) => entry.size === size)?.server;
  const change = usePlannedChange(trpc.servers, {
    onExecuted: async ({ result }) => {
      await queryClient.invalidateQueries({
        queryKey: trpc.servers.list.queryKey(),
      });
      const id = (result as { id?: string } | null)?.id;
      if (id)
        await navigate({ to: "/servers/$serverId", params: { serverId: id } });
    },
  });

  function launch() {
    if (!pick || !image) return;
    void change.start({
      operation: "server.create",
      input: {
        name: nextFreeName(
          "web",
          servers.map((server) => server.name),
        ),
        location: location.code,
        serverType: pick.type,
        image,
        sshKeyIds: sshKeys.map((key) => key.id),
        backups: true,
        appServer: true,
      },
    });
  }

  return (
    <LaunchCard
      icon={Server}
      title="Server"
      description={`Ubuntu, daily backups and your SSH key, in ${location.city}.`}
      monthlyCents={pick?.monthlyCents ?? null}
      priceNote={`Not available in ${location.city}`}
      action={
        sshKeys.length === 0 ? (
          <AddSshKeyDialog variant="secondary" />
        ) : (
          <Button
            size="sm"
            onClick={launch}
            loading={change.planning}
            disabled={!pick || !image}
          >
            Launch server
          </Button>
        )
      }
    >
      <ChoiceGroup
        id="home-server-size"
        label="Server size"
        value={size}
        onChange={setSize}
        choices={PROJECT_SIZE_NAMES.map((name) => {
          const server = location.sizes.find(
            (entry) => entry.size === name,
          )?.server;
          return {
            value: name,
            label: PROJECT_SIZES[name].label,
            detail: server ? `${server.memoryGb} GB` : "—",
            disabled: !server,
          };
        })}
      />
      {sshKeys.length === 0 ? (
        <p className="text-fg-muted text-[0.8125rem]">
          Add your SSH key first. It is how you log in: Orbit never sets a root
          password.
        </p>
      ) : null}
      <PlanConfirmDialog change={change} confirmLabel="Launch server" />
    </LaunchCard>
  );
}
