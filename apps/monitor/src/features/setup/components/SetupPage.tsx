import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { Send } from "lucide-react";
import { EmailAlertsSetting } from "~/features/alerts/components/EmailAlertsSetting";
import { GuideSteps } from "~/features/docs/components/GuideSteps";
import { LocalInstallNote } from "~/features/docs/components/LocalInstallNote";
import { findGuide, GUIDE_GROUPS, GUIDES } from "~/features/docs/guides";
import { FirstEventStatus } from "~/features/setup/components/FirstEventStatus";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { cn } from "~/ui/class-names";
import { CodeBlock } from "~/ui/CodeBlock";
import { inputClasses } from "~/ui/input-classes";

const route = getRouteApi("/_app/p/$project/setup");

export function SetupPage() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { project: slug } = route.useParams();
  const search = route.useSearch();
  const { data: project } = useSuspenseQuery(
    trpc.projects.get.queryOptions({ project: slug }),
  );
  const guide =
    findGuide(search.guide ?? project.platform) ?? findGuide("javascript");
  const sendTest = useMutation(
    trpc.issues.sendTestEvent.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries(),
    }),
  );
  if (!guide) return null;

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-8">
      <FirstEventStatus project={slug} />

      <section className="flex flex-col gap-2">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-col">
            <h2 className="font-medium">DSN</h2>
            <p className="text-caption text-fg-muted">
              It tells the SDK where to send errors. It is safe in browser code.
            </p>
          </div>
          <Button
            size="sm"
            loading={sendTest.isPending}
            onClick={() => sendTest.mutate({ project: slug })}
          >
            <Send />
            Send a test error
          </Button>
        </div>
        <CodeBlock label="DSN" code={project.dsn} />
      </section>

      <EmailAlertsSetting project={slug} />

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-medium tracking-tight">
            {guide.name} guide
          </h2>
          <label className="flex items-center gap-2">
            <span className="text-caption text-fg-muted">Framework</span>
            <select
              value={guide.id}
              onChange={(event) =>
                void navigate({
                  to: "/p/$project/setup",
                  params: { project: slug },
                  search: { guide: event.target.value },
                })
              }
              className={cn(inputClasses, "h-9 w-48")}
            >
              {GUIDE_GROUPS.map((group) => (
                <optgroup key={group} label={group}>
                  {GUIDES.filter((item) => item.group === group).map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
        </div>
        <LocalInstallNote sdk={guide.sdk} />
        <GuideSteps
          guide={guide}
          values={{
            dsn: project.dsn,
            baseUrl: project.baseUrl,
            project: project.id,
            key: project.publicKey,
          }}
        />
        <p className="text-caption text-fg-subtle">
          All guides are also on the{" "}
          <Link to="/docs" className="text-accent hover:underline">
            docs page
          </Link>
          .
        </p>
      </section>
    </main>
  );
}
