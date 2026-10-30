import {
  renderOwnPgbackrest,
  renderOwnPostgresConf,
} from "./own-postgres-config";

// Prints Orbit's own pgbackrest.conf or postgres conf.d file. ops/server-setup.sh runs it and installs the output.
// Usage: tsx scripts/ops/render-own-postgres.ts pgbackrest|postgres. Inputs come from the environment.
// ORBIT_PG_ARCHIVE=1 turns WAL archiving on (only once pgbackrest.conf is installed).
function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set.`);
  return value;
}

const what = process.argv[2];
const machine = {
  memoryGb: Number(required("ORBIT_PG_MEMORY_GB")),
  cores: Number(required("ORBIT_PG_CORES")),
};

if (what === "postgres") {
  process.stdout.write(
    renderOwnPostgresConf({
      ...machine,
      archive: process.env.ORBIT_PG_ARCHIVE === "1",
    }),
  );
} else if (what === "pgbackrest") {
  process.stdout.write(
    renderOwnPgbackrest({
      ...machine,
      endpoint: required("ORBIT_BACKUP_S3_ENDPOINT"),
      region: required("ORBIT_BACKUP_S3_REGION"),
      bucket: required("ORBIT_BACKUP_S3_BUCKET"),
      accessKey: required("ORBIT_BACKUP_S3_ACCESS_KEY"),
      secretKey: required("ORBIT_BACKUP_S3_SECRET_KEY"),
      cipherPass: required("ORBIT_BACKUP_CIPHER_PASS"),
      pgDataPath: required("ORBIT_PG_DATA"),
    }),
  );
} else {
  throw new Error("Usage: render-own-postgres.ts pgbackrest|postgres");
}
