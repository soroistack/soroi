import type { DatabaseEngineModule } from "~/features/databases/engines/engine";
import {
  POSTGRES_PORT,
  POSTGRES_VERSIONS,
} from "~/features/databases/databases";
import { renderCloudInit } from "~/features/databases/engines/postgres/cloud-init";

export const postgresEngine: DatabaseEngineModule = {
  engine: "postgres",
  versions: POSTGRES_VERSIONS,
  defaultVersion: "17",
  port: POSTGRES_PORT,
  renderUserData: renderCloudInit,
};
