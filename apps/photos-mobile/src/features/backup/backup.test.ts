/// <reference types="node" />
import { createHash } from "node:crypto";
import { createServer, request } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import type { RollItem, RollPart } from "~/features/backup/camera-roll.shared";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

// The backup against a real HTTP server that breaks on command, and a camera roll in memory.

const phone = vi.hoisted(() => ({
  items: new Map<string, { bytes: Buffer[]; modified: number }>(),
  connection: "wifi" as "none" | "wifi" | "mobile",
  /** Runs when the first half of an upload is on its way. */
  halfway: null as null | (() => void),
  saysNo: false,
  /** An iPhone hides some files of an item from the app, so it may not delete there. */
  canFreeUp: true,
  asked: [] as string[][],
}));

const sha256 = (bytes: Buffer) =>
  createHash("sha256").update(bytes).digest("hex");

const saved = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (key: string) => saved.get(key) ?? null,
  setItem: (key: string, value: string) => saved.set(key, value),
});

vi.mock("~/features/backup/network", () => ({
  connection: async () => phone.connection,
}));

vi.mock("~/features/backup/camera-roll", () => {
  const bytesOf = (part: RollPart) => {
    const [id, index] = part.uri.split("#") as [string, string];
    const bytes = phone.items.get(id)?.bytes[Number(index)];
    if (!bytes) throw new Error(`${part.name} could not be read.`);
    return bytes;
  };
  return {
    get canFreeUp() {
      return phone.canFreeUp;
    },
    rollAccess: async () => "all",
    listRoll: async () =>
      [...phone.items].map(([id, { modified }]) => ({
        id,
        name: `${id}.JPG`,
        kind: "photo",
        created: 1_700_000_000_000,
        modified,
        thumb: "",
      })),
    partsOf: async (item: RollItem) =>
      phone.items.get(item.id)!.bytes.map((bytes, index) => ({
        uri: `${item.id}#${index}`,
        name: index ? `${item.id}.MOV` : item.name,
        mime: index ? "video/quicktime" : "image/jpeg",
        size: bytes.length,
        temporary: false,
        exported: false,
      })),
    releaseParts: () => undefined,
    hashOf: async (part: RollPart) => sha256(bytesOf(part)),
    sendPart: (
      part: RollPart,
      url: string,
      headers: Record<string, string>,
      onProgress: (sent: number) => void,
      signal: AbortSignal,
    ) =>
      new Promise((resolve, reject) => {
        const bytes = bytesOf(part);
        const half = Math.floor(bytes.length / 2);
        const req = request(
          url,
          {
            method: "POST",
            headers: { ...headers, "Content-Length": bytes.length },
            signal,
          },
          (res) => {
            let body = "";
            res.on("data", (chunk: Buffer) => (body += chunk.toString()));
            res.on("end", () => resolve({ status: res.statusCode, body }));
          },
        );
        req.on("error", reject);
        req.write(bytes.subarray(0, half), () => {
          onProgress(half);
          phone.halfway?.();
          setTimeout(() => req.end(bytes.subarray(half)), 20);
        });
      }),
    deleteFromPhone: async (ids: string[]) => {
      phone.asked.push(ids);
      if (phone.saysNo) throw new Error("The person said no.");
      for (const id of ids) phone.items.delete(id);
    },
  };
});

const { signIn } = await import("~/features/account/session");
const { backupStatus, retryNow, runBackup, stopBackup } =
  await import("~/features/backup/engine");
const { findFreeable, freeUp } = await import("~/features/backup/free-up");
const { changeSettings } = await import("~/features/backup/settings");

// The server's side: what it holds, and how it breaks.
const library = {
  files: new Map<string, { bytes: Buffer; trashed: boolean }>(),
  uploads: 0,
  answer: null as null | ((name: string) => number | "cut" | "login" | null),
  /** Runs when the phone has told its hashes, before it uploads. */
  asked: null as null | (() => void),
  /** Takes the hashes and never answers. */
  silent: false,
};

async function handle(req: IncomingMessage, res: ServerResponse) {
  const send = (status: number, body: unknown) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(typeof body === "string" ? body : JSON.stringify(body));
  };
  const name = decodeURIComponent(String(req.headers["x-file-name"] ?? ""));
  const broken =
    req.url === "/api/upload" ? (library.answer?.(name) ?? null) : null;
  const chunks: Buffer[] = [];
  try {
    for await (const chunk of req) {
      chunks.push(chunk as Buffer);
      if (broken === "cut") return void req.socket.destroy();
    }
  } catch {
    return;
  }
  const bytes = Buffer.concat(chunks);
  if (req.url === "/api/known") {
    const { hashes, stored } = JSON.parse(bytes.toString()) as {
      hashes: string[];
      stored: boolean;
    };
    library.asked?.();
    if (library.silent) return;
    const known = hashes.filter((hash) => {
      const file = library.files.get(hash);
      return file && !(stored && file.trashed);
    });
    return send(200, { known });
  }
  if (req.url !== "/api/upload") return send(200, { result: { data: {} } });
  library.uploads += 1;
  if (broken === "login") return send(200, "<html>Hotel Wi-Fi</html>");
  if (typeof broken === "number") return send(broken, { message: "Broken." });
  const hash = sha256(bytes);
  if (hash !== req.headers["x-content-sha256"])
    return send(409, { message: "Arrived different." });
  library.files.set(hash, { bytes, trashed: false });
  return send(200, { status: "added", id: hash, sha256: hash });
}

let server: Server;
let person = 0;

function photo(id: string, text = `photo ${id} `.repeat(4000)) {
  phone.items.set(id, { bytes: [Buffer.from(text)], modified: 1000 });
}

function onServer(id: string) {
  return phone.items
    .get(id)!
    .bytes.every((bytes) =>
      library.files.get(sha256(bytes))?.bytes.equals(bytes),
    );
}

const pass = () => runBackup({ until: Date.now() + 60_000, manual: true });
const waitingIds = () => backupStatus().waiting.map((item) => item.id);

beforeAll(async () => {
  server = createServer((req, res) => void handle(req, res));
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
});

afterAll(() => server.close());

beforeEach(async () => {
  phone.items.clear();
  phone.asked = [];
  library.files.clear();
  library.uploads = 0;
  person += 1;
  const { port } = server.address() as AddressInfo;
  await signIn({
    base: `http://127.0.0.1:${port}`,
    token: "ph_test",
    email: `person${person}@soroi.test`,
    workspace: "Kodu",
  });
});

afterEach(() => {
  phone.connection = "wifi";
  phone.halfway = null;
  phone.saysNo = false;
  phone.canFreeUp = true;
  library.answer = null;
  library.asked = null;
  library.silent = false;
  vi.useRealTimers();
});

describe("backup", () => {
  it("uploads what the server does not have, once", async () => {
    photo("a");
    photo("b");
    const known = phone.items.get("b")!.bytes[0]!;
    library.files.set(sha256(known), { bytes: known, trashed: false });
    await pass();
    expect(library.uploads).toBe(1);
    expect(onServer("a")).toBe(true);
    expect(backupStatus()).toMatchObject({ phase: "idle", waiting: [] });
    await pass();
    expect(library.uploads).toBe(1);
  });

  it("uploads nothing over mobile data with Wi-Fi only, or while it is off", async () => {
    photo("a");
    phone.connection = "mobile";
    await pass();
    expect(backupStatus().phase).toBe("waiting-wifi");
    phone.connection = "wifi";
    await runBackup({ until: Date.now() + 60_000, manual: false });
    expect(backupStatus().phase).toBe("off");
    expect(library.uploads).toBe(0);
    expect(waitingIds()).toEqual(["a"]);
    changeSettings({ wifiOnly: false });
    phone.connection = "mobile";
    await pass();
    expect(onServer("a")).toBe(true);
  });

  it("sends the file again after the connection breaks halfway", async () => {
    photo("a");
    library.answer = () => "cut";
    phone.halfway = () => (phone.connection = "none");
    await pass();
    expect(backupStatus().phase).toBe("offline");
    expect(waitingIds()).toEqual(["a"]);
    expect(await findFreeable()).toEqual([]);

    library.answer = null;
    phone.halfway = null;
    phone.connection = "wifi";
    retryNow();
    await pass();
    expect(onServer("a")).toBe(true);
    expect(waitingIds()).toEqual([]);
  });

  it("sends the file again after the app stops halfway", async () => {
    photo("a");
    phone.halfway = () => void stopBackup();
    await pass();
    expect(library.files.size).toBe(0);
    expect(waitingIds()).toEqual(["a"]);
    phone.halfway = null;
    await pass();
    expect(onServer("a")).toBe(true);
  });

  it("stops when asked while the server does not answer", async () => {
    photo("a");
    library.silent = true;
    const asked = new Promise<void>((done) => (library.asked = done));
    const running = pass();
    await asked;
    await stopBackup();
    await running;
    expect(backupStatus().phase).toBe("idle");
    expect(waitingIds()).toEqual(["a"]);
  });

  it("gives up on a server that does not answer, and tries again later", async () => {
    photo("a");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    library.silent = true;
    const asked = new Promise<void>((done) => (library.asked = done));
    const running = pass();
    await asked;
    vi.advanceTimersByTime(60_000);
    await running;
    expect(backupStatus()).toMatchObject({
      phase: "error",
      message: "Soroi Photos did not answer.",
    });
    vi.useRealTimers();
    library.silent = false;
    await pass();
    expect(onServer("a")).toBe(true);
  });

  it("goes on past a file the server fails on, and keeps it waiting", async () => {
    for (const id of ["a", "b", "c"]) photo(id);
    library.answer = (name) => (name === "a.JPG" ? 500 : null);
    await pass();
    expect(waitingIds()).toEqual(["a"]);
    expect(backupStatus()).toMatchObject({
      phase: "error",
      message: "Broken.",
    });
    expect(onServer("b") && onServer("c")).toBe(true);
    expect((await findFreeable()).map(({ item }) => item.id)).not.toContain(
      "a",
    );
    library.answer = null;
    retryNow();
    await pass();
    expect(onServer("a")).toBe(true);
  });

  it("stops after three failures in a row, and does not believe a Wi-Fi login page", async () => {
    for (const id of ["a", "b", "c", "d", "e"]) photo(id);
    library.answer = () => "login";
    await pass();
    expect(library.uploads).toBe(3);
    expect(waitingIds()).toHaveLength(5);
    expect(await findFreeable()).toEqual([]);
  });

  it("backs up the new bytes when a file changes between the hash and the upload", async () => {
    photo("a");
    library.asked = () => {
      const bytes = [Buffer.from("edited ".repeat(900))];
      phone.items.set("a", { bytes, modified: 2000 });
    };
    await pass();
    expect(library.files.size).toBe(0);
    expect(backupStatus().message).toBe("Arrived different.");
    expect(waitingIds()).toEqual(["a"]);
    library.asked = null;
    retryNow();
    await pass();
    expect(onServer("a")).toBe(true);
  });

  it("backs up an edited photo again and keeps the first version on the server", async () => {
    photo("a");
    await pass();
    phone.items.set("a", { bytes: [Buffer.from("edited")], modified: 2000 });
    await pass();
    expect(onServer("a")).toBe(true);
    expect(library.files.size).toBe(2);
  });

  it("starts over for another person", async () => {
    photo("a");
    await pass();
    library.files.clear();
    const { port } = server.address() as AddressInfo;
    await signIn({
      base: `http://127.0.0.1:${port}`,
      token: "ph_other",
      email: "jaan@soroi.test",
      workspace: "Kodu",
    });
    await pass();
    expect(onServer("a")).toBe(true);
  });
});

describe("free up space", () => {
  const offer = async () => (await findFreeable()).map(({ item }) => item);

  it("offers and deletes only what the server confirms", async () => {
    photo("a");
    photo("b");
    photo("trashed");
    await pass();
    photo("new");
    const trashed = phone.items.get("trashed")!.bytes[0]!;
    library.files.get(sha256(trashed))!.trashed = true;
    const items = await offer();
    expect(items.map((item) => item.id).sort()).toEqual(["a", "b"]);
    // It goes to the trash after the offer, before the delete.
    const b = phone.items.get("b")!.bytes[0]!;
    library.files.get(sha256(b))!.trashed = true;
    const gone = await freeUp(items, () => undefined);
    expect(gone.map((item) => item.id)).toEqual(["a"]);
    expect(phone.asked).toEqual([["a"]]);
    expect([...phone.items.keys()].sort()).toEqual(["b", "new", "trashed"]);
  });

  it("keeps a photo that changed after the backup, also with the same time", async () => {
    photo("a");
    photo("b");
    await pass();
    const items = await offer();
    phone.items.set("a", { bytes: [Buffer.from("same time")], modified: 1000 });
    phone.items.set("b", { bytes: [Buffer.from("new time")], modified: 2000 });
    expect(await freeUp(items, () => undefined)).toEqual([]);
    expect(phone.asked).toEqual([]);
    await pass();
    expect(onServer("a") && onServer("b")).toBe(true);
  });

  it("keeps a Live Photo while its video is not on the server", async () => {
    photo("live");
    phone.items.get("live")!.bytes.push(Buffer.from("the video"));
    library.answer = (name) => (name === "live.MOV" ? 500 : null);
    await pass();
    expect(library.files.size).toBe(1);
    expect(await offer()).toEqual([]);
    library.answer = null;
    retryNow();
    await pass();
    expect((await offer()).map((item) => item.id)).toEqual(["live"]);
  });

  it("offers and deletes nothing on a phone that hides files from the app", async () => {
    photo("a");
    await pass();
    const items = await offer();
    phone.canFreeUp = false;
    expect(await offer()).toEqual([]);
    expect(await freeUp(items, () => undefined)).toEqual([]);
    expect(phone.asked).toEqual([]);
  });

  it("deletes nothing when the person or the server says no", async () => {
    photo("a");
    await pass();
    const items = await offer();
    phone.saysNo = true;
    expect(await freeUp(items, () => undefined)).toEqual([]);
    expect(phone.items.has("a")).toBe(true);
    phone.saysNo = false;
    library.files.clear();
    expect(await freeUp(items, () => undefined)).toEqual([]);
    expect(phone.asked).toHaveLength(1);
    expect(phone.items.has("a")).toBe(true);
  });
});
