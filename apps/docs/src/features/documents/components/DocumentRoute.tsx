import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { DocumentScreen } from "~/features/documents/components/DocumentScreen";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/d/$documentId");

// The key remounts the editor and the autosave queue when you open another document.
export function DocumentRoute() {
  const { documentId } = route.useParams();
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.documents.get.queryOptions({ documentId }),
  );
  return <DocumentScreen key={documentId} data={data} />;
}
