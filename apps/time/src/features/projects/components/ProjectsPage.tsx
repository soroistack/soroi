import { useState } from "react";
import {
  Button,
  cn,
  inputClasses,
  ListFilter,
  matchesText,
  PageHeader,
} from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { useRefresh } from "~/features/entries/components/use-refresh";
import { ClientSection } from "~/features/projects/components/ClientSection";
import { useProjects } from "~/features/projects/components/use-projects";
import { useSession } from "~/features/session/components/use-session";
import { useTRPC } from "~/platform/trpc-client";

export function ProjectsPage() {
  const trpc = useTRPC();
  const refresh = useRefresh();
  const { isAdmin } = useSession();
  const { clients, projects } = useProjects();
  const [showArchived, setShowArchived] = useState(false);
  const [projectName, setProjectName] = useState("");
  const [projectClient, setProjectClient] = useState<string | null>(null);
  const [clientName, setClientName] = useState("");
  const [query, setQuery] = useState("");
  const onError = (error: { message: string }) => toast.error(error.message);
  const createProject = useMutation(
    trpc.projects.createProject.mutationOptions({
      onSuccess: async () => {
        setProjectName("");
        await refresh();
      },
      onError,
    }),
  );
  const createClient = useMutation(
    trpc.projects.createClient.mutationOptions({
      onSuccess: async ({ id }) => {
        setClientName("");
        setProjectClient(id);
        await refresh();
      },
      onError,
    }),
  );
  const visible = projects.filter((item) => showArchived || !item.archived);
  const archivedCount =
    projects.filter((item) => item.archived).length +
    clients.filter((item) => item.archived).length;
  const allSections = [
    { client: null, projects: visible.filter((item) => !item.clientId) },
    ...clients
      .filter((client) => showArchived || !client.archived)
      .map((client) => ({
        client,
        projects: visible.filter((item) => item.clientId === client.id),
      })),
  ];
  // A client that matches the filter shows all its projects.
  const sections = query.trim()
    ? allSections
        .map((section) =>
          section.client && matchesText(query, section.client.name)
            ? section
            : {
                ...section,
                projects: section.projects.filter((item) =>
                  matchesText(query, item.name),
                ),
              },
        )
        .filter((section) => section.projects.length > 0)
    : allSections;

  return (
    <>
      <PageHeader
        title="Projects"
        description={
          isAdmin
            ? "Clients and their projects. The export adds up hours per client."
            : "The projects you can track time on. Owners and admins change them."
        }
        actions={
          projects.length > 0 ? (
            <ListFilter
              value={query}
              onChange={setQuery}
              placeholder="Filter projects and clients"
            />
          ) : undefined
        }
      />
      {isAdmin ? (
        <div className="grid gap-3 md:grid-cols-[2fr_1fr]">
          <form
            className="rounded-panel border-line bg-surface flex flex-wrap gap-2 border p-3"
            onSubmit={(event) => {
              event.preventDefault();
              createProject.mutate({
                name: projectName,
                clientId: projectClient,
              });
            }}
          >
            <input
              required
              value={projectName}
              maxLength={120}
              onChange={(event) => setProjectName(event.target.value)}
              placeholder="New project"
              aria-label="Project name"
              className={cn(inputClasses, "h-10 min-w-40 flex-1")}
            />
            <select
              value={projectClient ?? ""}
              onChange={(event) => setProjectClient(event.target.value || null)}
              aria-label="Client"
              className={cn(inputClasses, "h-10 w-44 cursor-pointer")}
            >
              <option value="">No client</option>
              {clients
                .filter((item) => !item.archived)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
            </select>
            <Button
              type="submit"
              variant="primary"
              disabled={createProject.isPending}
            >
              <Plus /> Add project
            </Button>
          </form>
          <form
            className="rounded-panel border-line bg-surface flex gap-2 border p-3"
            onSubmit={(event) => {
              event.preventDefault();
              createClient.mutate({ name: clientName });
            }}
          >
            <input
              required
              value={clientName}
              maxLength={120}
              onChange={(event) => setClientName(event.target.value)}
              placeholder="New client"
              aria-label="Client name"
              className={cn(inputClasses, "h-10 min-w-0 flex-1")}
            />
            <Button type="submit" disabled={createClient.isPending}>
              <Plus /> Add
            </Button>
          </form>
        </div>
      ) : null}
      <div className="flex flex-col gap-4">
        {sections
          .filter((section) => section.client || section.projects.length)
          .map((section) => (
            <ClientSection
              key={section.client?.id ?? "internal"}
              client={section.client}
              projects={section.projects}
              canEdit={isAdmin}
            />
          ))}
        {query.trim() && sections.length === 0 ? (
          <p className="text-fg-subtle text-sm">
            No project or client matches the filter.
          </p>
        ) : null}
      </div>
      {archivedCount ? (
        <button
          type="button"
          onClick={() => setShowArchived((value) => !value)}
          className="text-fg-muted hover:text-fg w-fit cursor-pointer text-sm"
        >
          {showArchived ? "Hide archived" : `Show archived (${archivedCount})`}
        </button>
      ) : null}
    </>
  );
}
