import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { requireUser } from "~/features/accounts/session-guards";
import { VIEWPORTS } from "~/features/prototypes/prototypes";
import { OptionEditor } from "~/features/tweak/components/OptionEditor";

export const Route = createFileRoute("/p/$prototypeId/o/$optionId")({
  validateSearch: z.object({
    w: z
      .enum(VIEWPORTS.map((item) => item.id))
      .optional()
      .catch(undefined),
    mode: z.enum(["tweak", "preview"]).optional().catch(undefined),
  }),
  beforeLoad: ({ location }) =>
    requireUser({ data: { redirect: location.href } }),
  loader: async ({ context, params }) => {
    const [prototype, option] = await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.prototypes.get.queryOptions({
          prototypeId: params.prototypeId,
        }),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.prototypes.option.queryOptions({
          optionId: params.optionId,
        }),
      ),
    ]);
    return { title: `${option.name} · ${prototype.title}` };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.title ?? "Option"} · Soroi Design` }],
  }),
  component: OptionRoute,
});

function OptionRoute() {
  const { prototypeId, optionId } = Route.useParams();
  const { w, mode } = Route.useSearch();
  return (
    <OptionEditor
      key={optionId}
      prototypeId={prototypeId}
      optionId={optionId}
      viewport={w ?? "desktop"}
      mode={mode ?? "tweak"}
    />
  );
}
