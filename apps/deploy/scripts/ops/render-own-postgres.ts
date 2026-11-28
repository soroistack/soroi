import {
  renderOwnPgbackrest,
  renderOwnPostgresConf,
} from "./own-postgres-config";

// Prints Dokkr's own pgbackrest.conf or postgres conf.d file. ops/server-setup.sh runs it and installs the output.
// Usage: tsx scripts/ops/render-own-postgres.ts pgbackrest|postgres. Inputs come from the environment.
// DOKKR_PG_ARCHIVE=1 turns WAL archiving on (only once pgbackrest.conf is installed).
function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set.`);
  return value;
}

const what = process.argv[2];
const machine = {
  memoryGb: Number(required("DOKKR_PG_MEMORY_GB")),
  cores: Number(required("DOKKR_PG_CORES")),
};

if (what === "postgres") {
  process.stdout.write(
    renderOwnPostgresConf({
      ...machine,
      archive: process.env.DOKKR_PG_ARCHIVE === "1",
    }),
  );
} else if (what === "pgbackrest") {
  process.stdout.write(
    renderOwnPgbackrest({
      ...machine,
      endpoint: required("DOKKR_BACKUP_S3_ENDPOINT"),
      region: required("DOKKR_BACKUP_S3_REGION"),
      bucket: required("DOKKR_BACKUP_S3_BUCKET"),
      accessKey: required("DOKKR_BACKUP_S3_ACCESS_KEY"),
      secretKey: required("DOKKR_BACKUP_S3_SECRET_KEY"),
      cipherPass: required("DOKKR_BACKUP_CIPHER_PASS"),
      pgDataPath: required("DOKKR_PG_DATA"),
    }),
  );
} else {
  throw new Error("Usage: render-own-postgres.ts pgbackrest|postgres");
}
