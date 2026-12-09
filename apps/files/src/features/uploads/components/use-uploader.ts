import type { PickedFile } from "~/features/uploads/upload-queue";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { uploadAll } from "~/features/uploads/upload-queue";
import { useTRPC } from "~/platform/trpc-client";

/**
 * Starts uploads into a folder (null: the top of My files). A share link passes its token.
 * Lists refresh as files arrive.
 */
export function useUploader(token?: string) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const memberPath = useMutation(trpc.nodes.ensurePath.mutationOptions());
  const linkPath = useMutation(trpc.shares.ensurePath.mutationOptions());
  return (files: PickedFile[], parentId: string | null) => {
    if (files.length === 0) return;
    void uploadAll(
      files,
      { parentId, token },
      async (path) => {
        const result =
          token && parentId
            ? await linkPath.mutateAsync({ token, parentId, path })
            : await memberPath.mutateAsync({ parentId, path });
        return result.folderId;
      },
      () => {
        void queryClient.invalidateQueries(trpc.nodes.pathFilter());
        void queryClient.invalidateQueries(trpc.shares.open.pathFilter());
      },
    );
  };
}
