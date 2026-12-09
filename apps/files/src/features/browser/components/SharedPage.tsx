import { PageHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ItemList } from "~/features/browser/components/ItemList";
import { useTRPC } from "~/platform/trpc-client";

export function SharedPage() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.nodes.shared.queryOptions());
  const roles = new Map(data.items.map((item) => [item.id, item.role]));
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-8 sm:py-8">
      <PageHeader
        title="Shared with me"
        description="Files and folders that people in this workspace shared with you, newest first."
      />
      {data.items.length === 0 ? (
        <div className="bg-surface/60 rounded-panel px-6 py-8">
          <p className="font-medium">Nothing shared with you yet</p>
          <p className="text-fg-muted text-sm">
            When someone shares a file or folder with you, it shows up here.
          </p>
        </div>
      ) : (
        <ItemList
          items={data.items}
          now={data.now}
          mode={{ kind: "member" }}
          roleOf={(item) => roles.get(item.id) ?? "view"}
          sharedRoots
          showOwner
          detailOf={(item) =>
            roles.get(item.id) === "edit" ? "You can edit" : "You can view"
          }
        />
      )}
    </div>
  );
}
