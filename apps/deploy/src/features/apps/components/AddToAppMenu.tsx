import type { LucideIcon } from "lucide-react";
import type { AppTab } from "~/features/apps/components/app-tabs";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { useCanManage } from "~/features/workspaces/components/use-can-manage";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { buttonVariants } from "~/ui/button-variants";
import { DropdownMenu } from "~/ui/DropdownMenu";

interface AddToAppMenuProps {
  label: string;
  icon: LucideIcon;
  // The app tab where the thing is added.
  tab: AppTab;
}

// Databases and domains always belong to an app. The button picks the app and opens its tab.
export function AddToAppMenu({ label, icon: Icon, tab }: AddToAppMenuProps) {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const { data: apps } = useSuspenseQuery(trpc.apps.list.queryOptions());
  if (!useCanManage()) return null;

  if (apps.length === 0) {
    return (
      <Link to="/apps/new" className={buttonVariants({ variant: "primary" })}>
        <Icon aria-hidden />
        {label}
      </Link>
    );
  }

  return (
    <DropdownMenu
      trigger={
        <Button variant="primary">
          <Icon aria-hidden />
          {label}
          <ChevronDown aria-hidden />
        </Button>
      }
      items={[
        { kind: "label", label: "Pick an app" },
        ...apps.map((app) => ({
          label: app.name,
          onSelect: () =>
            void navigate({
              to: "/apps/$appId",
              params: { appId: app.id },
              search: { tab },
            }),
        })),
      ]}
    />
  );
}
