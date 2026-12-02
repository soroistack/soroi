import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, rename, rm, stat, statfs } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { MoveFileKind } from "~/features/apps/host-protocol";
import type { DbOrTx } from "~/platform/db";
import { eq } from "drizzle-orm";
import { z } from "zod/v4";
import { MOVE_FILE_KINDS } from "~/features/apps/host-protocol";
import { authenticateHost } from "~/features/apps/server/host-agent";
import { AppMove } from "~/features/apps/server/schema";
import { hashToken } from "~/platform/encryption";

// Dokkr's relay for the files of an app move. The old server sends its encrypted dump and folder
// here and the new server fetches them, so no server ever holds a storage key. Dokkr keeps only
// the gpg ciphertext, and only until the move ends.

export interface MoveFileStore {
  dir: string;
  // Bytes free on the disk that holds `dir`.
  freeBytes: () => Promise<number>;
  // What must stay free after an upload, so Dokkr itself keeps working.
  reserveBytes: number;
}

export function defaultMoveFileStore(): MoveFileStore {
  const dir = join(tmpdir(), "dokkr-move-files");
  return {
    dir,
    freeBytes: async () => {
      await mkdir(dir, { recursive: true, mode: 0o700 });
      const stats = await statfs(dir);
      return stats.bavail * stats.bsize;
    },
    reserveBytes: 2 * 2 ** 30,
  };
}

export function moveFileOnDisk(
  store: MoveFileStore,
  moveId: string,
  kind: MoveFileKind,
) {
  return join(store.dir, `${moveId}-${kind}.gpg`);
}

export async function removeMoveFiles(store: MoveFileStore, moveId: string) {
  for (const kind of MOVE_FILE_KINDS) {
    await rm(moveFileOnDisk(store, moveId, kind), { force: true });
    await rm(`${moveFileOnDisk(store, moveId, kind)}.part`, { force: true });
  }
}

export interface RelayResponse {
  status: number;
  body: unknown;
}

const request = z.object({
  moveId: z.uuid(),
  kind: z.enum(MOVE_FILE_KINDS),
});

function bearer(header: string | null) {
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  return token.length >= 20 && token.length <= 200 ? token : null;
}

const DENIED: RelayResponse = { status: 404, body: { error: "unknown_move" } };

// The caller must be the agent of the right server, in the right phase, with the move's token.
async function authorize(
  db: DbOrTx,
  input: {
    authorization: string | null;
    transferToken: string | null;
    moveId: string;
    kind: string;
  },
  direction: "upload" | "download",
) {
  const parsed = request.safeParse(input);
  const token = bearer(input.authorization);
  if (!parsed.success || !token || !input.transferToken) return null;
  const server = await authenticateHost(db, hashToken(token));
  if (!server) return null;
  const [move] = await db
    .select()
    .from(AppMove)
    .where(eq(AppMove.id, parsed.data.moveId));
  if (move?.status !== "running") return null;
  const expected =
    direction === "upload"
      ? {
          phase: "export",
          server: move.sourceAppServerId,
          hash: move.uploadTokenHash,
        }
      : {
          phase: "import",
          server: move.targetAppServerId,
          hash: move.downloadTokenHash,
        };
  if (
    move.phase !== expected.phase ||
    expected.server !== server.id ||
    expected.hash === null ||
    expected.hash !== hashToken(input.transferToken)
  ) {
    return null;
  }
  if (parsed.data.kind === "database" && move.sourceDatabaseId === null) {
    return null;
  }
  if (parsed.data.kind === "volume" && !move.volume) return null;
  return { move, kind: parsed.data.kind };
}

// PUT /api/agent/move-file/:moveId/:kind from the old server. The file lands under a temporary
// name and takes its place only when complete, so the new server never reads half a file.
export async function receiveMoveFile(
  db: DbOrTx,
  input: {
    authorization: string | null;
    transferToken: string | null;
    moveId: string;
    kind: string;
    contentLength: string | null;
    body: ReadableStream<Uint8Array> | null;
  },
  store: MoveFileStore,
): Promise<RelayResponse> {
  const allowed = await authorize(db, input, "upload");
  if (!allowed) return DENIED;
  const length = Number(input.contentLength);
  if (!input.body || !Number.isSafeInteger(length) || length < 0) {
    return { status: 411, body: { error: "length_required" } };
  }
  if (length > (await store.freeBytes()) - store.reserveBytes) {
    return {
      status: 507,
      body: { error: "Soroi Deploy has no room for this file." },
    };
  }
  await mkdir(store.dir, { recursive: true, mode: 0o700 });
  const path = moveFileOnDisk(store, allowed.move.id, allowed.kind);
  const part = `${path}.part`;
  try {
    await pipeline(
      Readable.fromWeb(input.body as Parameters<typeof Readable.fromWeb>[0]),
      createWriteStream(part, { mode: 0o600 }),
    );
    const written = (await stat(part)).size;
    if (written !== length) {
      await rm(part, { force: true });
      return { status: 400, body: { error: "The upload was cut short." } };
    }
    await rename(part, path);
    return { status: 200, body: { ok: true, sizeBytes: written } };
  } catch (error) {
    await rm(part, { force: true });
    throw new Error("The move file could not be stored.", { cause: error });
  }
}

// GET /api/agent/move-file/:moveId/:kind from the new server.
export async function openMoveFile(
  db: DbOrTx,
  input: {
    authorization: string | null;
    transferToken: string | null;
    moveId: string;
    kind: string;
  },
  store: MoveFileStore,
) {
  const allowed = await authorize(db, input, "download");
  if (!allowed) return null;
  const path = moveFileOnDisk(store, allowed.move.id, allowed.kind);
  const size = await stat(path).then(
    (stats) => stats.size,
    () => null,
  );
  if (size === null) return null;
  return {
    size,
    body: Readable.toWeb(createReadStream(path)) as ReadableStream<Uint8Array>,
  };
}
