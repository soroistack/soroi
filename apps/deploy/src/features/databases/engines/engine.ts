import type { DatabaseEngine } from "~/features/databases/databases";
import type { CloudInitInput } from "~/features/databases/engines/postgres/cloud-init";

// What Dokkr needs from a database engine. MySQL or Valkey would add sibling modules with the same shape.
export interface DatabaseEngineModule {
  engine: DatabaseEngine;
  versions: readonly string[];
  defaultVersion: string;
  port: number;
  renderUserData: (input: CloudInitInput) => string;
}
