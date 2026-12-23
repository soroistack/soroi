import { useSuspenseQuery } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import { FileView } from "~/features/preview/components/FileView";
import { useTRPC } from "~/platform/trpc-client";

export function FilePage() {
  const { fileId } = useParams({ from: "/_app/file/$fileId" });
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.nodes.get.queryOptions({ id: fileId }),
  );
  return (
    <FileView
      item={data.item}
      role={data.role}
      root={
        data.role === "owner"
          ? { label: "My files", to: "/" }
          : { label: "Shared with me", to: "/shared" }
      }
      crumbs={data.crumbs}
      mode={{ kind: "member" }}
      now={data.now}
    />
  );
}
