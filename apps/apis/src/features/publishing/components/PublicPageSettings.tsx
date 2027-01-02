import { Button, PageHeader } from "@soroi/ui";
import { getRouteApi } from "@tanstack/react-router";
import { countLabel } from "~/features/projects/count-label";
import { AddressForm } from "~/features/publishing/components/AddressForm";
import { ChoiceRow } from "~/features/publishing/components/ChoiceRow";
import { GroupChoices } from "~/features/publishing/components/GroupChoices";
import { KeptPrivate } from "~/features/publishing/components/KeptPrivate";
import { PageData } from "~/features/publishing/components/PageData";
import { PublishButtons } from "~/features/publishing/components/PublishButtons";
import { usePublishing } from "~/features/publishing/components/use-publishing";

const route = getRouteApi("/_app/p/$projectId/public");

export function PublicPageSettings() {
  const { projectId: id } = route.useParams();
  const { state, choose, chooseServer, setAddress, publish, unpublish } =
    usePublishing(id);
  const locked = !state.canManage;
  const onChoose = (keys: string[], shown: boolean) =>
    choose.mutate({ id, keys, shown });
  const fresh = [
    ...state.groups.flatMap((group) => group.endpoints),
    ...state.flows,
  ].filter((item) => item.fresh);
  return (
    <div className="flex max-w-3xl flex-col gap-12">
      <PageHeader
        title="Public page"
        description={
          state.published
            ? "The page is on. Anybody with the address can read what is ticked below."
            : "The page is off. Pick what goes out, look at the preview, then publish."
        }
        actions={
          <PublishButtons
            state={state}
            pending={publish.isPending || unpublish.isPending}
            onPublish={() => publish.mutate({ id, version: state.version })}
            onUnpublish={() => unpublish.mutate({ id })}
          />
        }
      />
      {locked ? (
        <p className="text-fg-muted">
          Only an owner or admin of the workspace, or the person who added this
          API, can change this page.
        </p>
      ) : (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Address</h2>
          <AddressForm
            key={state.slug}
            slug={state.slug}
            published={state.published}
            pending={setAddress.isPending}
            onSave={(slug) => setAddress.mutate({ id, slug })}
          />
        </section>
      )}
      {fresh.length > 0 && !locked ? (
        <div className="bg-raised rounded-panel flex flex-wrap items-center justify-between gap-4 px-5 py-4">
          <p className="text-sm">
            {countLabel(fresh.length, "new part")} came in after you published.
            Visitors do not see {fresh.length === 1 ? "it" : "them"} yet.
          </p>
          <Button
            size="sm"
            onClick={() =>
              onChoose(
                fresh.map((item) => item.key),
                true,
              )
            }
          >
            Add {fresh.length === 1 ? "it" : "all"} to the page
          </Button>
        </div>
      ) : null}
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Endpoints</h2>
        <div className="flex flex-col gap-4">
          {state.groups.map((group) => (
            <GroupChoices
              key={group.name}
              group={group}
              disabled={locked}
              onChoose={onChoose}
            />
          ))}
        </div>
      </section>
      {state.flows.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Guides</h2>
          <div>
            {state.flows.map((flow) => (
              <ChoiceRow
                key={flow.key}
                checked={flow.shown}
                disabled={locked || (flow.blockedBy !== null && flow.chosen)}
                note={
                  flow.blockedBy
                    ? `Private, because it calls ${flow.blockedBy}`
                    : flow.fresh
                      ? "New, still private"
                      : null
                }
                onChange={(shown) => onChoose([flow.key], shown)}
              >
                {flow.name}
              </ChoiceRow>
            ))}
          </div>
        </section>
      ) : null}
      {state.servers.length > 0 ? (
        <section className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <h2 className="text-lg font-semibold">Servers</h2>
            <p className="text-fg-muted max-w-prose">
              The page shows an address only when you tick it.
            </p>
          </div>
          <div>
            {state.servers.map((server) => (
              <ChoiceRow
                key={server.url}
                checked={server.shown}
                disabled={locked}
                onChange={(shown) =>
                  chooseServer.mutate({ id, url: server.url, shown })
                }
              >
                {server.name ? <span>{server.name}</span> : null}
                <span className="font-mono text-xs wrap-anywhere">
                  {server.url}
                </span>
              </ChoiceRow>
            ))}
          </div>
        </section>
      ) : null}
      <KeptPrivate kept={state.kept} />
      <PageData data={state.open} />
    </div>
  );
}
