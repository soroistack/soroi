import type { DatabaseDetailData } from "~/features/databases/database-types";
import { DeleteDatabaseCard } from "~/features/databases/components/DeleteDatabaseCard";
import { PublicAccessCard } from "~/features/databases/components/PublicAccessCard";
import { ResizeDatabaseCard } from "~/features/databases/components/ResizeDatabaseCard";

export function SettingsPanel({ database }: { database: DatabaseDetailData }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <ResizeDatabaseCard database={database} />
        <PublicAccessCard database={database} />
      </div>
      <DeleteDatabaseCard database={database} />
    </div>
  );
}
