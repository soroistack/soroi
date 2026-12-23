import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";

// A new event keeps one id while its dialog is open, so saving again after a lost answer makes no second one.
export function useCreateEvent(options: {
  onSuccess: () => void;
  onError: (error: { message: string }) => void;
}) {
  const trpc = useTRPC();
  const [id] = useState(() => crypto.randomUUID());
  const create = useMutation(trpc.events.create.mutationOptions(options));
  type Fields = Omit<Parameters<typeof create.mutate>[0], "id">;
  return {
    mutate: (fields: Fields) => create.mutate({ ...fields, id }),
    isPending: create.isPending,
  };
}
