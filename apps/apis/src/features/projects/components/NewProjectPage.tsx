import { PageHeader } from "@soroi/ui";
import { AddWays } from "~/features/projects/components/AddWays";

export function NewProjectPage() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 py-8 sm:px-6 sm:py-12">
      <PageHeader title="Add an API" />
      <AddWays />
    </main>
  );
}
