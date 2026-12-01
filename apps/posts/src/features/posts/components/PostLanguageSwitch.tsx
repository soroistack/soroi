import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { LanguagePicker } from "~/features/languages/components/LanguagePicker";
import { useTRPC } from "~/platform/trpc-client";

// Switching restyles every design of the post at once.
export function PostLanguageSwitch({
  postId,
  languageId,
}: {
  postId: string;
  languageId: string | null;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: languages } = useSuspenseQuery(
    trpc.languages.list.queryOptions(),
  );
  const change = useMutation(
    trpc.posts.setLanguage.mutationOptions({
      onSuccess: () =>
        Promise.all([
          queryClient.invalidateQueries({
            queryKey: trpc.posts.get.queryKey({ postId }),
          }),
          queryClient.invalidateQueries({
            queryKey: trpc.posts.list.queryKey(),
          }),
        ]),
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <LanguagePicker
      languages={languages}
      value={languageId}
      onChange={(next) => change.mutate({ postId, languageId: next })}
      className="w-48"
    />
  );
}
