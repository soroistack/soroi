import type { ContactStatus } from "~/features/contacts/contact-status";
import type { ContactItem } from "~/features/contacts/server/service";
import { useState } from "react";
import {
  Button,
  buttonVariants,
  cn,
  inputClasses,
  ListFilter,
} from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { ContactDialog } from "~/features/contacts/components/ContactDialog";
import { ContactRow } from "~/features/contacts/components/ContactRow";
import {
  CONTACT_LABELS,
  CONTACT_STATUSES,
} from "~/features/contacts/contact-status";
import { useTRPC } from "~/platform/trpc-client";
import { EmptyNote } from "~/ui/EmptyNote";
import { Page } from "~/ui/Page";

const PAGE = 100;
const route = getRouteApi("/_app/contacts/");
const selectClasses = cn(inputClasses, "h-9 w-auto max-w-44");

export function ContactsPage() {
  const trpc = useTRPC();
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const [open, setOpen] = useState<ContactItem | "new" | null>(null);
  const { data } = useSuspenseQuery(trpc.contacts.list.queryOptions(search));
  const { data: tags } = useSuspenseQuery(trpc.contacts.tags.queryOptions());
  const filtered = Boolean(search.query || search.tag || search.status);
  // A new filter starts at the first page.
  const filter = (patch: Omit<Partial<typeof search>, "offset">) =>
    void navigate({
      search: (prev) => ({ ...prev, ...patch, offset: 0 }),
      replace: true,
    });
  const turn = (by: number) =>
    void navigate({
      search: (prev) => ({ ...prev, offset: Math.max(0, search.offset + by) }),
    });

  return (
    <Page
      title="Contacts"
      actions={
        <>
          <Button onClick={() => setOpen("new")}>Add one</Button>
          <Link
            to="/contacts/import"
            className={buttonVariants({ variant: "primary" })}
          >
            Import CSV
          </Link>
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <ListFilter
          value={search.query ?? ""}
          onChange={(query) => filter({ query: query || undefined })}
          placeholder="Name or address"
        />
        <select
          aria-label="Tag"
          value={search.tag ?? ""}
          onChange={(event) => filter({ tag: event.target.value || undefined })}
          className={selectClasses}
        >
          <option value="">Every tag</option>
          {tags.map((tag) => (
            <option key={tag}>{tag}</option>
          ))}
        </select>
        <select
          aria-label="Status"
          value={search.status ?? ""}
          onChange={(event) =>
            filter({
              status: (event.target.value || undefined) as
                | ContactStatus
                | undefined,
            })
          }
          className={selectClasses}
        >
          <option value="">Every status</option>
          {CONTACT_STATUSES.map((status) => (
            <option key={status} value={status}>
              {CONTACT_LABELS[status]}
            </option>
          ))}
        </select>
        <span className="text-fg-muted ml-auto text-sm tabular-nums">
          {data.total} {data.total === 1 ? "person" : "people"}
        </span>
      </div>
      {data.contacts.length ? (
        <ul className="-mx-3 flex flex-col">
          {data.contacts.map((item) => (
            <ContactRow
              key={item.id}
              item={item}
              onOpen={() => setOpen(item)}
            />
          ))}
        </ul>
      ) : (
        <EmptyNote>
          {filtered
            ? "Nobody matches."
            : "No contacts yet. Import a CSV file from your shop or your old newsletter tool."}
        </EmptyNote>
      )}
      {data.total > PAGE ? (
        <div className="flex justify-center gap-2">
          <Button disabled={!search.offset} onClick={() => turn(-PAGE)}>
            Newer
          </Button>
          <Button
            disabled={search.offset + PAGE >= data.total}
            onClick={() => turn(PAGE)}
          >
            Older
          </Button>
        </div>
      ) : null}
      {open ? (
        <ContactDialog
          contact={open === "new" ? null : open}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </Page>
  );
}
