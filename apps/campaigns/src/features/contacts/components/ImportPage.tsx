import { useState } from "react";
import { buttonVariants, ImportPanel, TextField } from "@soroi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { decodeCsv, readContacts } from "~/features/contacts/read-contacts";
import { trpcClient, useTRPC } from "~/platform/trpc-client";
import { Page } from "~/ui/Page";

const BATCH = 2_000;

export function ImportPage() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [source, setSource] = useState("");
  const [tags, setTags] = useState("");

  async function read([file]: File[]) {
    const { people, skipped } = readContacts(
      decodeCsv(await file!.arrayBuffer()),
      { agreed: Boolean(source.trim()), tags },
    );
    const agreed = people.filter((person) => person.consentAt).length;
    return {
      counts: [
        {
          count: agreed,
          one: "person gets your mail",
          other: "people get your mail",
        },
        {
          count: people.length - agreed,
          one: "person never agreed, and gets nothing",
          other: "people never agreed, and get nothing",
        },
      ],
      notes: [],
      skipped,
      total: people.length,
      run: async (onProgress: (done: number) => void) => {
        try {
          for (let at = 0; at < people.length; at += BATCH) {
            const rows = people.slice(at, at + BATCH);
            await trpcClient.contacts.import.mutate({
              rows,
              consentSource: source.trim() || file!.name,
            });
            onProgress(at + rows.length);
          }
        } finally {
          await queryClient.invalidateQueries(trpc.contacts.pathFilter());
        }
        return [];
      },
    };
  }

  return (
    <Page title="Import contacts">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Where they agreed to get your mail"
          placeholder="Sign-up form in the shop"
          value={source}
          maxLength={300}
          onChange={(event) => setSource(event.target.value)}
        />
        <TextField
          label="Tags for everybody in the file"
          placeholder="shop, 2026"
          value={tags}
          onChange={(event) => setTags(event.target.value)}
        />
      </div>
      <ImportPanel
        key={`${source}\n${tags}`}
        accept=".csv,.txt,text/csv"
        hint="A CSV file with the columns E-mail, Name, Tags and Consent date. Only E-mail is a must."
        read={read}
        finished={
          <Link
            to="/contacts"
            search={{ offset: 0 }}
            className={buttonVariants({ variant: "primary" })}
          >
            See the contacts
          </Link>
        }
      />
    </Page>
  );
}
